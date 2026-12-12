-- ============================================================================
-- Migration: 20261211_fix_delivery_offers_city_fallback.sql
-- Descrição:
--   Corrige bug em get_available_delivery_offers() e dispatch_tick() onde o
--   fallback por cidade/estado exigia que TANTO o entregador QUANTO a loja
--   estivessem sem coordenadas (lat/lng NULL). Quando o entregador tinha GPS
--   ativo ('live') mas o endereço da loja estava sem lat/lng (ou vice-versa),
--   haversine_distance_km retornava NULL e o fallback falhava, ocultando a
--   entrega completamente mesmo estando na mesma cidade/local.
--
--   Alterações:
--   1. Prioriza endereços da loja com coordenadas preenchidas quando houver
--      mais de um endereço cadastrado.
--   2. Em get_available_delivery_offers(), aplica o fallback por cidade/estado
--      (normalizado com unaccent + lower + trim) sempre que dist.dist_km IS NULL.
--   3. Em dispatch_tick(), permite emitir ofertas via fallback por cidade/estado
--      quando a loja não possui coordenadas cadastradas.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_available_delivery_offers(
  p_limit integer DEFAULT 50
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_driver_city text;
  v_driver_state text;
  v_driver_lat numeric(10, 7);
  v_driver_lon numeric(10, 7);
  v_is_active boolean;
  v_availability_status text;
  v_vehicle_type text;
  v_capacity_orders smallint;
  v_driver_max_pickup_km numeric;
  v_cooldown_until timestamptz;
  v_active_count integer := 0;
  v_position_quality text := 'unknown';
  v_has_partner_links boolean := false;
  v_hour integer := EXTRACT(HOUR FROM (now() AT TIME ZONE 'America/Sao_Paulo'))::integer;
  v_handoff_min integer := 5;
  v_last50m_min integer := 2;
  v_result jsonb;
BEGIN
  IF v_user IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT
    dp.is_active,
    dp.availability_status,
    dp.vehicle_type,
    COALESCE(dp.capacity_orders, 1),
    dp.max_pickup_km,
    dp.cooldown_until,
    dp.active_count,
    dp.lat,
    dp.lng,
    dp.city,
    dp.state,
    dp.position_quality
  INTO
    v_is_active,
    v_availability_status,
    v_vehicle_type,
    v_capacity_orders,
    v_driver_max_pickup_km,
    v_cooldown_until,
    v_active_count,
    v_driver_lat,
    v_driver_lon,
    v_driver_city,
    v_driver_state,
    v_position_quality
  FROM public.delivery_driver_presence dp
  WHERE dp.user_id = v_user;

  IF v_is_active IS NOT TRUE THEN
    RETURN '[]'::jsonb;
  END IF;

  IF v_cooldown_until IS NOT NULL AND v_cooldown_until > now() THEN
    RETURN '[]'::jsonb;
  END IF;

  IF v_active_count >= GREATEST(COALESCE(v_capacity_orders, 1), 1) THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.delivery_driver_partners ddp
    WHERE ddp.driver_id = v_user
      AND ddp.is_active = true
  ) INTO v_has_partner_links;

  WITH distinct_offers AS (
    SELECT DISTINCT ON (COALESCE(da.delivery_id, da.id))
      da.id AS assignment_id,
      da.id,
      da.order_id,
      da.delivery_id,
      da.partner_id,
      da.status,
      da.assigned_at,
      da.delivery_fee AS raw_fee,
      COALESCE(da.bonus_amount, 0) AS bonus_amount,
      da.notes,
      da.dimensions_unknown,
      da.dispatch_tier,
      dof.id AS offer_id,
      dof.tier AS offer_tier,
      dof.mode AS offer_mode,
      dof.expires_at AS offer_expires_at,
      o.order_number,
      o.delivery_address,
      o.total_amount AS raw_amount,
      o.payment_method,
      o.situation,
      o.delivery_status,
      o.delivery_type,
      o.created_at AS order_created_at,
      o.store_id,
      o.buyer_id,
      o.package_weight_kg,
      o.package_volume_l,
      CASE
        WHEN (o.delivery_breakdown->>'distanceKm') ~ '^[0-9]+(\.[0-9]+)?$'
          AND (o.delivery_breakdown->>'distanceKm')::numeric > 0
        THEN ROUND((o.delivery_breakdown->>'distanceKm')::numeric, 2)
        ELSE NULL
      END AS delivery_distance_km,
      sa.city AS store_city,
      sa.state AS store_state,
      sa.latitude AS store_lat,
      sa.longitude AS store_lon,
      dist.dist_km AS pickup_straight_km,
      public.estimate_road_km(dist.dist_km, 1.35) AS pickup_km,
      eff.max_radius_km
    FROM public.delivery_assignments da
    JOIN public.orders o ON o.id = da.order_id AND o.partner_id = da.partner_id
    LEFT JOIN LATERAL (
      SELECT o_row.id, o_row.tier, o_row.mode, o_row.expires_at
      FROM public.delivery_offers o_row
      WHERE o_row.assignment_id = da.id
        AND o_row.driver_id = v_user
        AND o_row.status = 'pending'
        AND o_row.expires_at > now()
      ORDER BY o_row.tier DESC, o_row.created_at DESC
      LIMIT 1
    ) dof ON true
    LEFT JOIN LATERAL (
      SELECT a.city, a.state, a.latitude, a.longitude, a.street, a.number, a.neighborhood
      FROM public.addresses a
      WHERE a.store_id = o.store_id
         OR (o.store_id IS NULL AND a.partner_id = da.partner_id)
         OR a.partner_id = da.partner_id
      ORDER BY
        CASE WHEN a.store_id = o.store_id AND a.is_default = true AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 1
             WHEN a.store_id = o.store_id AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 2
             WHEN a.store_id = o.store_id AND a.is_default = true THEN 3
             WHEN a.store_id = o.store_id THEN 4
             WHEN a.is_default = true AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 5
             WHEN a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 6
             WHEN a.is_default = true THEN 7
             ELSE 8 END,
        a.created_at ASC
      LIMIT 1
    ) sa ON true
    LEFT JOIN LATERAL (
      SELECT ds.max_delivery_km
      FROM public.delivery_settings ds
      WHERE (o.store_id IS NOT NULL AND ds.store_id = o.store_id)
         OR (ds.store_id IS NULL AND ds.partner_id = da.partner_id)
      ORDER BY
        CASE WHEN o.store_id IS NOT NULL AND ds.store_id = o.store_id THEN 1 ELSE 2 END
      LIMIT 1
    ) ds ON true
    CROSS JOIN LATERAL (
      SELECT
        public.haversine_distance_km(v_driver_lat, v_driver_lon, sa.latitude, sa.longitude) AS dist_km
    ) dist
    CROSS JOIN LATERAL (
      SELECT LEAST(
        COALESCE(ds.max_delivery_km, v_driver_max_pickup_km, 20.0),
        COALESCE(v_driver_max_pickup_km, ds.max_delivery_km, 20.0)
      ) AS max_radius_km
    ) eff
    WHERE (da.status IN ('available', 'requested') OR (da.status = 'assigned' AND da.driver_id IS NULL))
      AND o.delivery_status NOT IN ('sent', 'delivered', 'cancelled')
      -- Excluir ofertas que este entregador já recusou
      AND NOT EXISTS (
        SELECT 1 FROM public.delivery_offers dof_dec
        WHERE dof_dec.assignment_id = da.id
          AND dof_dec.driver_id = v_user
          AND dof_dec.status = 'declined'
      )
      -- Se existir oferta dirigida ativa para outro entregador (e nenhuma para este), ocultar
      AND (
        dof.id IS NOT NULL
        OR NOT EXISTS (
          SELECT 1 FROM public.delivery_offers dof_dir
          WHERE dof_dir.assignment_id = da.id
            AND dof_dir.mode = 'directed'
            AND dof_dir.status = 'pending'
            AND dof_dir.expires_at > now()
            AND dof_dir.driver_id <> v_user
        )
      )
      AND (
        NOT v_has_partner_links
        OR EXISTS (
          SELECT 1
          FROM public.delivery_driver_partners ddp
          WHERE ddp.driver_id = v_user
            AND ddp.partner_id = da.partner_id
            AND ddp.is_active = true
        )
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.deliveries d
        WHERE d.id = da.delivery_id
          AND (
            d.status IN ('sent', 'delivered', 'cancelled')
            OR (
              d.delivery_person_id IS NOT NULL
              AND NOT EXISTS (
                SELECT 1 FROM public.partner_users pu
                WHERE pu.id = d.delivery_person_id AND pu.user_id = v_user
              )
            )
          )
      )
      AND (
        (dist.dist_km IS NOT NULL AND dist.dist_km <= eff.max_radius_km)
        OR (
          dist.dist_km IS NULL
          AND v_driver_city IS NOT NULL AND TRIM(v_driver_city) <> ''
          AND v_driver_state IS NOT NULL AND TRIM(v_driver_state) <> ''
          AND sa.city IS NOT NULL AND TRIM(sa.city) <> ''
          AND sa.state IS NOT NULL AND TRIM(sa.state) <> ''
          AND LOWER(unaccent(TRIM(sa.city))) = LOWER(unaccent(TRIM(v_driver_city)))
          AND LOWER(unaccent(TRIM(sa.state))) = LOWER(unaccent(TRIM(v_driver_state)))
        )
      )
    ORDER BY COALESCE(da.delivery_id, da.id), da.assigned_at DESC, da.id DESC
  ),
  aggregated_offers AS (
    SELECT
      dto.id,
      dto.assignment_id,
      dto.offer_id,
      dto.offer_tier,
      COALESCE(dto.offer_mode, 'board') AS offer_mode,
      dto.offer_expires_at,
      dto.dispatch_tier,
      dto.order_id,
      dto.delivery_id,
      dto.partner_id,
      dto.status,
      dto.assigned_at,
      dto.pickup_km,
      dto.pickup_km AS pickup_distance_km,
      COALESCE(dto.pickup_km, 0) AS distance_km,
      eta.pickup_minutes,
      dto.delivery_distance_km AS delivery_km,
      dto.delivery_distance_km,
      eta.delivery_minutes,
      eta.eta_total_minutes,
      public.vehicle_compatible(v_vehicle_type, dto.package_weight_kg, dto.package_volume_l) AS vehicle_compatible,
      v_position_quality AS position_quality,
      calc.route_km,
      CASE
        WHEN calc.route_km IS NOT NULL AND calc.route_km > 0
        THEN ROUND((calc.total_fee + calc.total_bonus) / calc.route_km, 2)
        ELSE NULL
      END AS rs_per_km,
      dto.dimensions_unknown,
      dto.package_weight_kg,
      dto.package_volume_l,
      calc.total_fee AS delivery_fee,
      calc.total_bonus AS bonus_amount,
      dto.order_number,
      COALESCE((
        SELECT count(DISTINCT do_cnt.order_id)
        FROM public.delivery_orders do_cnt
        WHERE do_cnt.delivery_id = dto.delivery_id AND dto.delivery_id IS NOT NULL
      ), 1::bigint) AS order_count,
      COALESCE(s.name, p.business_info->>'nome_fantasia', p.business_info->>'razao_social', 'Loja') AS partner_name,
      COALESCE(s.name, p.business_info->>'nome_fantasia', p.business_info->>'razao_social', 'Loja') AS store_name,
      COALESCE(s.phone, s.business_info->>'whatsapp', p.business_info->>'telefone', p.business_info->>'whatsapp', '') AS store_phone,
      COALESCE(s.logo_url, s.banner_url, '') AS store_logo_url,
      COALESCE(
        (SELECT a.street || ', ' || COALESCE(a.number, 'S/N') || ' - ' || COALESCE(a.neighborhood, '') || ', ' || a.city FROM public.addresses a WHERE a.store_id = s.id OR (s.id IS NULL AND a.partner_id = dto.partner_id) ORDER BY a.is_default DESC NULLS LAST, a.created_at ASC LIMIT 1),
        o_primary.delivery_address,
        ''
      ) AS store_address,
      -- LGPD / Minimização de dados: dados pessoais do cliente ocultados antes do aceite
      'Cliente'::text AS customer_name,
      ''::text AS customer_phone,
      dto.delivery_address,
      COALESCE((
        SELECT SUM(o2.total_amount)
        FROM public.delivery_orders do_sum
        JOIN public.orders o2 ON o2.id = do_sum.order_id
        WHERE do_sum.delivery_id = dto.delivery_id AND dto.delivery_id IS NOT NULL
      ), dto.raw_amount) AS total_amount,
      dto.payment_method,
      dto.situation AS payment_status,
      dto.situation,
      dto.delivery_status,
      dto.delivery_type,
      dto.order_created_at AS created_at,
      dto.notes,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', oi.id,
          'name', oi.product_name,
          'product_name', oi.product_name,
          'quantity', oi.quantity,
          'price', oi.product_price,
          'product_price', oi.product_price,
          'unit_price', oi.product_price,
          'subtotal', COALESCE(oi.subtotal, oi.product_price * oi.quantity),
          'sku', COALESCE(pv.sku, pr.sku, 'N/A'),
          'images', pr.images,
          'image_url', pr.images,
          'unit', COALESCE(pr.unit, 'un')
        ) ORDER BY oi.id)
        FROM public.order_items oi
        LEFT JOIN public.products pr ON pr.id = oi.product_id
        LEFT JOIN public.product_variants pv ON pv.id = oi.variant_id
        WHERE (dto.delivery_id IS NOT NULL AND oi.order_id IN (SELECT do_i.order_id FROM public.delivery_orders do_i WHERE do_i.delivery_id = dto.delivery_id))
           OR (dto.delivery_id IS NULL AND oi.order_id = dto.order_id)
      ), '[]'::jsonb) AS items,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'order_id', o_inner.id,
          'order_number', o_inner.order_number,
          'position', COALESCE(do_inner.position, 1),
          'total_amount', o_inner.total_amount,
          'delivery_fee', COALESCE(o_inner.delivery_fee, 0),
          'delivery_address', o_inner.delivery_address,
          'customer_name', 'Destinatário',
          'customer_phone', '',
          'payment_method', o_inner.payment_method,
          'payment_status', o_inner.situation,
          'situation', o_inner.situation,
          'delivery_status', o_inner.delivery_status,
          'delivery_type', o_inner.delivery_type,
          'created_at', o_inner.created_at,
          'items', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'id', oi_inner.id,
              'name', oi_inner.product_name,
              'product_name', oi_inner.product_name,
              'quantity', oi_inner.quantity,
              'price', oi_inner.product_price,
              'product_price', oi_inner.product_price,
              'unit_price', oi_inner.product_price,
              'subtotal', COALESCE(oi_inner.subtotal, oi_inner.product_price * oi_inner.quantity),
              'sku', COALESCE(pv_inner.sku, pr_inner.sku, 'N/A'),
              'images', pr_inner.images,
              'image_url', pr_inner.images,
              'unit', COALESCE(pr_inner.unit, 'un')
            ) ORDER BY oi_inner.id)
            FROM public.order_items oi_inner
            LEFT JOIN public.products pr_inner ON pr_inner.id = oi_inner.product_id
            LEFT JOIN public.product_variants pv_inner ON pv_inner.id = oi_inner.variant_id
            WHERE oi_inner.order_id = o_inner.id
          ), '[]'::jsonb)
        ) ORDER BY COALESCE(do_inner.position, 1), o_inner.id)
        FROM public.delivery_orders do_inner
        JOIN public.orders o_inner ON o_inner.id = do_inner.order_id
        WHERE do_inner.delivery_id = dto.delivery_id AND dto.delivery_id IS NOT NULL
      ), '[]'::jsonb) AS orders
    FROM distinct_offers dto
    JOIN public.orders o_primary ON o_primary.id = dto.order_id AND o_primary.partner_id = dto.partner_id
    JOIN public.partners p ON p.id = dto.partner_id
    LEFT JOIN public.stores s ON s.id = o_primary.store_id
    CROSS JOIN LATERAL (
      SELECT
        COALESCE((
          SELECT SUM(da2.delivery_fee)
          FROM public.delivery_assignments da2
          WHERE (dto.delivery_id IS NOT NULL AND da2.delivery_id = dto.delivery_id)
             OR (dto.delivery_id IS NULL AND da2.id = dto.id)
        ), dto.raw_fee, 0) AS total_fee,
        COALESCE((
          SELECT SUM(COALESCE(da2.bonus_amount, 0))
          FROM public.delivery_assignments da2
          WHERE (dto.delivery_id IS NOT NULL AND da2.delivery_id = dto.delivery_id)
             OR (dto.delivery_id IS NULL AND da2.id = dto.id)
        ), dto.bonus_amount, 0) AS total_bonus,
        NULLIF(
          ROUND(
            COALESCE(dto.pickup_km, 0) + COALESCE(dto.delivery_distance_km, 0),
            2
          ),
          0
        ) AS route_km
    ) calc
    CROSS JOIN LATERAL (
      SELECT
        public.estimate_travel_min(dto.pickup_km, v_vehicle_type, v_hour) AS pickup_minutes,
        public.estimate_travel_min(dto.delivery_distance_km, v_vehicle_type, v_hour) AS delivery_minutes
    ) raw_eta
    CROSS JOIN LATERAL (
      SELECT
        raw_eta.pickup_minutes,
        raw_eta.delivery_minutes,
        CASE
          WHEN raw_eta.pickup_minutes IS NOT NULL OR raw_eta.delivery_minutes IS NOT NULL
          THEN COALESCE(raw_eta.pickup_minutes, 0)
             + v_handoff_min
             + COALESCE(raw_eta.delivery_minutes, 0)
             + CASE WHEN raw_eta.delivery_minutes IS NOT NULL THEN v_last50m_min ELSE 0 END
          ELSE NULL
        END AS eta_total_minutes
    ) eta
    ORDER BY
      public.vehicle_compatible(v_vehicle_type, dto.package_weight_kg, dto.package_volume_l) DESC,
      COALESCE(eta.pickup_minutes, 9999) ASC,
      dto.assigned_at DESC,
      dto.id DESC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
  )
  SELECT COALESCE(jsonb_agg(row_to_json(ao)::jsonb), '[]'::jsonb)
  INTO v_result
  FROM aggregated_offers ao;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_available_delivery_offers(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_available_delivery_offers(integer) TO authenticated;

-- 2. Atualizar dispatch_tick() para suportar fallback por cidade/estado quando loja não tiver lat/lng
CREATE OR REPLACE FUNCTION public.dispatch_tick()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_now                 timestamptz := now();
  v_hour                integer := EXTRACT(HOUR FROM (now() AT TIME ZONE 'America/Sao_Paulo'))::integer;
  v_processed           integer := 0;
  v_total_offers        integer := 0;
  v_total_exhausted     integer := 0;
  v_rec                 record;
  v_cfg                 public.dispatch_settings%ROWTYPE;
  v_store_max_km        numeric;
  v_store_lat           numeric;
  v_store_lon           numeric;
  v_store_city          text;
  v_store_state         text;
  v_has_store_coords    boolean;
  v_has_store_city      boolean;
  v_delivery_km         numeric;
  v_start_ms            double precision;
  v_took_ms             integer;
  v_age_s               numeric;
  v_cum_wait            numeric;
  v_total_ladder_wait   numeric;
  v_tier_elem           jsonb;
  v_target_tier         smallint;
  v_target_tier_cfg     jsonb;
  v_max_tier            smallint;
  v_tier_km             numeric;
  v_tier_wait_s         integer;
  v_tier_mode           text;
  v_tier_top_n          integer;
  v_taxa_disponivel     numeric;
  v_piso                numeric;
  v_economic_cap_km     numeric;
  v_effective_km        numeric;
  v_tier_changed        boolean;
  v_candidates          integer;
  v_eligible            integer;
  v_offers_created      integer;
  v_pending_count       integer;
  v_drivers_in_store_km integer;
  v_nearest_km          numeric;
  v_suggested_fee       numeric;
  v_outcome             text;
  v_last_logged_outcome text;
  v_last_logged_tier    smallint;
  v_expires_at          timestamptz;
BEGIN
  -- Evita execuções simultâneas do tick em paralelo
  IF NOT pg_try_advisory_xact_lock(hashtext('dudit_dispatch_tick')) THEN
    RETURN jsonb_build_object('skipped', true, 'reason', 'lock_busy');
  END IF;

  -- 1. Expirar ofertas vencidas globalmente
  UPDATE public.delivery_offers
  SET status = 'expired'
  WHERE status = 'pending'
    AND expires_at < v_now;

  -- 2. Processar cada assignment aberto (1 por entrega/assignment)
  FOR v_rec IN
    SELECT DISTINCT ON (COALESCE(da.delivery_id, da.id))
      da.id,
      da.order_id,
      da.delivery_id,
      da.partner_id,
      da.delivery_fee,
      COALESCE(da.bonus_amount, 0) AS bonus_amount,
      da.dispatch_started_at,
      da.dispatch_tier,
      o.store_id,
      o.package_weight_kg,
      o.package_volume_l,
      o.delivery_breakdown
    FROM public.delivery_assignments da
    JOIN public.orders o
      ON o.id = da.order_id
     AND o.partner_id = da.partner_id
    WHERE (da.status IN ('available', 'requested') OR (da.status = 'assigned' AND da.driver_id IS NULL))
      AND da.driver_id IS NULL
      AND da.dispatch_exhausted_at IS NULL
      AND o.delivery_status NOT IN ('sent', 'delivered', 'cancelled')
      AND NOT EXISTS (
        SELECT 1 FROM public.deliveries d
        WHERE d.id = da.delivery_id
          AND d.status IN ('sent', 'delivered', 'cancelled')
      )
    ORDER BY COALESCE(da.delivery_id, da.id), da.assigned_at DESC, da.id DESC
  LOOP
    v_start_ms := EXTRACT(EPOCH FROM clock_timestamp()) * 1000.0;
    v_processed := v_processed + 1;
    v_tier_changed := false;
    v_offers_created := 0;
    v_suggested_fee := NULL;

    -- Inicializar relógio do despacho se primeira passagem
    IF v_rec.dispatch_started_at IS NULL THEN
      UPDATE public.delivery_assignments
      SET dispatch_started_at = v_now,
          dispatch_tier = 0,
          updated_at = v_now
      WHERE id = v_rec.id;
      v_rec.dispatch_started_at := v_now;
      v_rec.dispatch_tier := 0;
      v_tier_changed := true;
    END IF;

    -- Resolver configuração (loja → parceiro → global)
    SELECT * INTO v_cfg
    FROM public.dispatch_settings ds
    WHERE (v_rec.store_id IS NOT NULL AND ds.store_id = v_rec.store_id AND ds.partner_id = v_rec.partner_id)
       OR (ds.store_id IS NULL AND ds.partner_id = v_rec.partner_id)
       OR (ds.partner_id IS NULL AND ds.store_id IS NULL)
    ORDER BY
      CASE
        WHEN v_rec.store_id IS NOT NULL AND ds.store_id = v_rec.store_id THEN 1
        WHEN ds.partner_id = v_rec.partner_id THEN 2
        ELSE 3
      END
    LIMIT 1;

    -- Resolver teto de distância da loja (delivery_settings)
    SELECT COALESCE(ds.max_delivery_km, v_cfg.max_pickup_km, 20.0)
    INTO v_store_max_km
    FROM public.delivery_settings ds
    WHERE (v_rec.store_id IS NOT NULL AND ds.store_id = v_rec.store_id)
       OR (ds.store_id IS NULL AND ds.partner_id = v_rec.partner_id)
    ORDER BY
      CASE WHEN v_rec.store_id IS NOT NULL AND ds.store_id = v_rec.store_id THEN 1 ELSE 2 END
    LIMIT 1;
    v_store_max_km := COALESCE(v_store_max_km, v_cfg.max_pickup_km, 20.0);

    -- Resolver coordenadas e cidade/estado da loja (priorizando endereços com coordenadas)
    v_store_lat := NULL;
    v_store_lon := NULL;
    v_store_city := NULL;
    v_store_state := NULL;

    SELECT a.latitude, a.longitude, a.city, a.state
    INTO v_store_lat, v_store_lon, v_store_city, v_store_state
    FROM public.addresses a
    WHERE a.store_id = v_rec.store_id
       OR (v_rec.store_id IS NULL AND a.partner_id = v_rec.partner_id)
       OR a.partner_id = v_rec.partner_id
    ORDER BY
      CASE WHEN a.store_id = v_rec.store_id AND a.is_default = true AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 1
           WHEN a.store_id = v_rec.store_id AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 2
           WHEN a.store_id = v_rec.store_id AND a.is_default = true THEN 3
           WHEN a.store_id = v_rec.store_id THEN 4
           WHEN a.is_default = true AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 5
           WHEN a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 6
           WHEN a.is_default = true THEN 7
           ELSE 8 END,
      a.created_at ASC
    LIMIT 1;

    v_has_store_coords := (v_store_lat IS NOT NULL AND v_store_lon IS NOT NULL);
    v_has_store_city := (
      v_store_city IS NOT NULL AND TRIM(v_store_city) <> ''
      AND v_store_state IS NOT NULL AND TRIM(v_store_state) <> ''
    );

    -- Distância loja → cliente (quando registrada no delivery_breakdown)
    v_delivery_km := CASE
      WHEN (v_rec.delivery_breakdown->>'distanceKm') ~ '^[0-9]+(\.[0-9]+)?$'
        AND (v_rec.delivery_breakdown->>'distanceKm')::numeric > 0
      THEN ROUND((v_rec.delivery_breakdown->>'distanceKm')::numeric, 2)
      ELSE NULL
    END;

    -- Calcular tier alvo pela idade do despacho
    v_age_s := GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_rec.dispatch_started_at)));
    v_cum_wait := 0;
    v_total_ladder_wait := 0;
    v_target_tier := 0;
    v_target_tier_cfg := NULL;
    v_max_tier := 0;

    FOR v_tier_elem IN
      SELECT elem
      FROM jsonb_array_elements(v_cfg.tier_ladder) AS elem
      ORDER BY (elem->>'tier')::smallint ASC
    LOOP
      v_max_tier := (v_tier_elem->>'tier')::smallint;
      IF v_age_s >= v_cum_wait THEN
        v_target_tier := v_max_tier;
        v_target_tier_cfg := v_tier_elem;
      END IF;
      v_cum_wait := v_cum_wait + COALESCE((v_tier_elem->>'wait_s')::numeric, 45);
      v_total_ladder_wait := v_cum_wait;
    END LOOP;

    IF v_target_tier_cfg IS NULL THEN
      v_target_tier_cfg := '{"tier":0,"km":20,"wait_s":60,"mode":"board","top_n":0}'::jsonb;
    END IF;

    v_tier_wait_s := GREATEST(COALESCE((v_target_tier_cfg->>'wait_s')::integer, 45), 15);
    v_tier_mode   := COALESCE(v_target_tier_cfg->>'mode', 'board');
    v_tier_top_n  := COALESCE((v_target_tier_cfg->>'top_n')::integer, 0);

    -- Avançou de tier: supersede ofertas pendentes do tier anterior
    IF v_target_tier > v_rec.dispatch_tier THEN
      UPDATE public.delivery_offers
      SET status = 'superseded'
      WHERE assignment_id = v_rec.id
        AND status = 'pending';

      UPDATE public.delivery_assignments
      SET dispatch_tier = v_target_tier,
          updated_at = v_now
      WHERE id = v_rec.id;

      v_rec.dispatch_tier := v_target_tier;
      v_tier_changed := true;
    END IF;

    -- Calcular teto econômico (§4.5): min(store_max_km, taxa_disponivel / piso_rs_por_km)
    SELECT COALESCE(
      (SELECT SUM(da2.delivery_fee + COALESCE(da2.bonus_amount, 0))
       FROM public.delivery_assignments da2
       WHERE (v_rec.delivery_id IS NOT NULL AND da2.delivery_id = v_rec.delivery_id)
          OR (v_rec.delivery_id IS NULL AND da2.id = v_rec.id)),
      COALESCE(v_rec.delivery_fee, 0) + COALESCE(v_rec.bonus_amount, 0)
    ) INTO v_taxa_disponivel;

    v_piso := COALESCE(v_cfg.piso_rs_por_km, 1.20);
    IF v_taxa_disponivel > 0 AND v_piso > 0 THEN
      v_economic_cap_km := ROUND(v_taxa_disponivel / v_piso, 2);
    ELSE
      v_economic_cap_km := v_store_max_km;
    END IF;

    v_tier_km := CASE
      WHEN v_target_tier_cfg->>'km' IS NULL OR v_target_tier_cfg->>'km' = 'null'
      THEN LEAST(v_store_max_km, v_economic_cap_km)
      ELSE LEAST((v_target_tier_cfg->>'km')::numeric, v_store_max_km, v_economic_cap_km)
    END;
    v_effective_km := GREATEST(COALESCE(v_tier_km, 0), 0);

    -- Janela de expiração da oferta neste tier
    v_expires_at := v_now + make_interval(secs => v_tier_wait_s);

    -- Contar candidatos no raio efetivo (ou mesma cidade/estado se faltar lat/lng) e emitir ofertas
    v_candidates := 0;
    v_eligible := 0;

    IF v_has_store_coords OR v_has_store_city THEN
      WITH base_candidates AS (
        SELECT
          dp.user_id AS driver_id,
          dp.vehicle_type,
          dp.capacity_orders,
          dp.active_count,
          CASE
            WHEN v_has_store_coords AND dp.lat IS NOT NULL AND dp.lng IS NOT NULL
            THEN public.haversine_distance_km(dp.lat, dp.lng, v_store_lat, v_store_lon)
            ELSE NULL
          END AS straight_km,
          dp.city AS driver_city,
          dp.state AS driver_state
        FROM public.delivery_driver_presence dp
        WHERE dp.is_active = true
          AND dp.availability_status = 'available'
          AND (dp.cooldown_until IS NULL OR dp.cooldown_until < v_now)
          AND dp.active_count < GREATEST(COALESCE(dp.capacity_orders, 1), 1)
          -- Respeita vínculo dedicado se existir; senão rede aberta
          AND (
            NOT EXISTS (
              SELECT 1 FROM public.delivery_driver_partners ddp_any
              WHERE ddp_any.driver_id = dp.user_id AND ddp_any.is_active = true
            )
            OR EXISTS (
              SELECT 1 FROM public.delivery_driver_partners ddp
              WHERE ddp.driver_id = dp.user_id
                AND ddp.partner_id = v_rec.partner_id
                AND ddp.is_active = true
            )
          )
          -- Não reenviar para entregador que já recusou este assignment
          AND NOT EXISTS (
            SELECT 1 FROM public.delivery_offers dof_dec
            WHERE dof_dec.assignment_id = v_rec.id
              AND dof_dec.driver_id = dp.user_id
              AND dof_dec.status = 'declined'
          )
          -- Compatibilidade de veículo
          AND public.vehicle_compatible(dp.vehicle_type, v_rec.package_weight_kg, v_rec.package_volume_l)
      ),
      in_radius AS (
        SELECT
          bc.*,
          public.estimate_road_km(bc.straight_km, v_cfg.circuity_factor) AS pickup_km
        FROM base_candidates bc
        WHERE (bc.straight_km IS NOT NULL AND bc.straight_km <= v_effective_km)
           OR (
             bc.straight_km IS NULL
             AND v_has_store_city
             AND bc.driver_city IS NOT NULL AND TRIM(bc.driver_city) <> ''
             AND bc.driver_state IS NOT NULL AND TRIM(bc.driver_state) <> ''
             AND LOWER(unaccent(TRIM(bc.driver_city))) = LOWER(unaccent(TRIM(v_store_city)))
             AND LOWER(unaccent(TRIM(bc.driver_state))) = LOWER(unaccent(TRIM(v_store_state)))
           )
      ),
      driver_metrics AS (
        SELECT
          ir.*,
          public.estimate_travel_min(ir.pickup_km, ir.vehicle_type, v_hour) AS pickup_minutes,
          public.estimate_travel_min(v_delivery_km, ir.vehicle_type, v_hour) AS delivery_minutes,
          COALESCE((
            SELECT count(*)::integer
            FROM public.delivery_assignments da_t
            WHERE da_t.driver_id = ir.driver_id
              AND da_t.status = 'delivered'
              AND da_t.completed_at >= date_trunc('day', v_now AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'
          ), 0) AS deliveries_today,
          COALESCE((
            SELECT CASE
              WHEN count(*) FILTER (WHERE dof_h.status IN ('accepted', 'declined')) = 0 THEN 0.85
              ELSE (count(*) FILTER (WHERE dof_h.status = 'accepted'))::numeric
                   / (count(*) FILTER (WHERE dof_h.status IN ('accepted', 'declined')))::numeric
            END
            FROM public.delivery_offers dof_h
            WHERE dof_h.driver_id = ir.driver_id
              AND dof_h.created_at >= v_now - interval '30 days'
          ), 0.85) AS acceptance_rate,
          COALESCE((
            SELECT EXTRACT(EPOCH FROM (v_now - MAX(dof_l.created_at))) / 60.0
            FROM public.delivery_offers dof_l
            WHERE dof_l.driver_id = ir.driver_id
          ), 60.0) AS min_since_last_offer
        FROM in_radius ir
      ),
      scored AS (
        SELECT
          dm.*,
          public.dispatch_score(
            dm.pickup_minutes,
            0,
            dm.acceptance_rate,
            dm.deliveries_today,
            dm.active_count,
            dm.capacity_orders,
            dm.min_since_last_offer,
            v_cfg.score_weights
          ) AS score_obj
        FROM driver_metrics dm
      ),
      ranked AS (
        SELECT
          s.*,
          (s.score_obj->>'score')::numeric(8,4) AS score_val,
          s.score_obj->'breakdown' AS score_breakdown,
          ROW_NUMBER() OVER (ORDER BY (s.score_obj->>'score')::numeric DESC, COALESCE(s.pickup_km, 9999) ASC) AS rn
        FROM scored s
      ),
      selected AS (
        SELECT *
        FROM ranked
        WHERE v_tier_mode = 'board'
           OR v_tier_top_n <= 0
           OR rn <= v_tier_top_n
      ),
      inserted AS (
        INSERT INTO public.delivery_offers (
          assignment_id, driver_id, tier, mode, score, score_breakdown,
          pickup_km, pickup_minutes, delivery_km, delivery_minutes,
          expires_at, status
        )
        SELECT
          v_rec.id,
          sel.driver_id,
          v_target_tier,
          v_tier_mode,
          sel.score_val,
          sel.score_breakdown,
          sel.pickup_km,
          sel.pickup_minutes,
          v_delivery_km,
          sel.delivery_minutes,
          v_expires_at,
          'pending'
        FROM selected sel
        ON CONFLICT (assignment_id, driver_id, tier) DO NOTHING
        RETURNING id
      )
      SELECT
        (SELECT count(*)::integer FROM in_radius),
        (SELECT count(*)::integer FROM selected),
        (SELECT count(*)::integer FROM inserted)
      INTO v_candidates, v_eligible, v_offers_created;

      v_total_offers := v_total_offers + COALESCE(v_offers_created, 0);
    END IF;

    -- Verificar ofertas pendentes atuais
    SELECT count(*)::integer
    INTO v_pending_count
    FROM public.delivery_offers dof
    WHERE dof.assignment_id = v_rec.id
      AND dof.status = 'pending'
      AND dof.expires_at >= v_now;

    -- Determinar outcome e exaustão
    IF v_offers_created > 0 OR v_pending_count > 0 THEN
      v_outcome := 'offered';
    ELSIF v_target_tier >= v_max_tier AND v_age_s >= v_total_ladder_wait THEN
      -- Verificar se o bloqueio foi pelo teto econômico (§4.5)
      v_drivers_in_store_km := 0;
      v_nearest_km := NULL;

      IF v_has_store_coords AND v_economic_cap_km < v_store_max_km THEN
        SELECT
          count(*)::integer,
          MIN(public.haversine_distance_km(dp.lat, dp.lng, v_store_lat, v_store_lon))
        INTO v_drivers_in_store_km, v_nearest_km
        FROM public.delivery_driver_presence dp
        WHERE dp.is_active = true
          AND dp.availability_status = 'available'
          AND (dp.cooldown_until IS NULL OR dp.cooldown_until < v_now)
          AND dp.active_count < GREATEST(COALESCE(dp.capacity_orders, 1), 1)
          AND dp.position_quality <> 'unknown'
          AND dp.lat IS NOT NULL
          AND dp.lng IS NOT NULL
          AND public.haversine_distance_km(dp.lat, dp.lng, v_store_lat, v_store_lon) <= v_store_max_km;
      END IF;

      IF v_drivers_in_store_km > 0 AND v_nearest_km IS NOT NULL THEN
        v_outcome := 'no_economically_viable_courier';
        v_suggested_fee := CEIL(v_piso * (public.estimate_road_km(v_nearest_km, v_cfg.circuity_factor) + COALESCE(v_delivery_km, 0)));
      ELSE
        v_outcome := 'exhausted';
      END IF;

      UPDATE public.delivery_assignments
      SET dispatch_exhausted_at = v_now,
          dispatch_exhausted_reason = v_outcome,
          updated_at = v_now
      WHERE id = v_rec.id;

      v_total_exhausted := v_total_exhausted + 1;
    ELSE
      v_outcome := 'no_candidate';
    END IF;

    -- Registrar evento de telemetria quando houve mudança de tier, nova oferta ou mudança de outcome
    SELECT e.outcome, e.tier
    INTO v_last_logged_outcome, v_last_logged_tier
    FROM public.delivery_dispatch_events e
    WHERE e.assignment_id = v_rec.id
    ORDER BY e.created_at DESC, e.id DESC
    LIMIT 1;

    IF v_tier_changed
       OR v_offers_created > 0
       OR v_last_logged_outcome IS DISTINCT FROM v_outcome
       OR v_last_logged_tier IS DISTINCT FROM v_target_tier THEN
      v_took_ms := GREATEST(0, ROUND((EXTRACT(EPOCH FROM clock_timestamp()) * 1000.0) - v_start_ms)::integer);
      INSERT INTO public.delivery_dispatch_events (
        assignment_id, partner_id, tier, candidates, eligible, offers_created,
        effective_max_km, economic_cap_km, suggested_fee, outcome, took_ms
      ) VALUES (
        v_rec.id, v_rec.partner_id, v_target_tier, COALESCE(v_candidates, 0),
        COALESCE(v_eligible, 0), COALESCE(v_offers_created, 0),
        v_effective_km, v_economic_cap_km, v_suggested_fee, v_outcome, v_took_ms
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'processed', v_processed,
    'offers_created', v_total_offers,
    'exhausted', v_total_exhausted,
    'ticked_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_tick() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_tick() TO service_role;
