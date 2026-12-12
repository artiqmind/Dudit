-- ============================================================================
-- Migration: 20261212_delivery_store_coords_and_address.sql
-- Descrição:
--   Expõe store_latitude, store_longitude, store_city e store_state e corrige
--   a formatação de store_address (incluindo UF e CEP, sem ",  - " quando
--   number está vazio) nas RPCs get_available_delivery_offers e
--   get_my_delivery_assignment, garantindo que o mapa da rota e os botões
--   "Abrir no Maps" apontem para o local exato da loja.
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
      NULLIF(CONCAT_WS(', ',
        NULLIF(TRIM(sa.street), ''),
        NULLIF(TRIM(sa.number), ''),
        NULLIF(TRIM(sa.neighborhood), ''),
        CASE
          WHEN NULLIF(TRIM(sa.city), '') IS NOT NULL AND NULLIF(TRIM(sa.state), '') IS NOT NULL
            THEN TRIM(sa.city) || ' - ' || UPPER(TRIM(sa.state))
          ELSE NULLIF(TRIM(sa.city), '')
        END,
        NULLIF(TRIM(sa.zip_code), '')
      ), '') AS formatted_store_address,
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
      SELECT a.city, a.state, a.latitude, a.longitude, a.street, a.number, a.neighborhood, a.zip_code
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
      AND NOT EXISTS (
        SELECT 1 FROM public.delivery_offers dof_dec
        WHERE dof_dec.assignment_id = da.id
          AND dof_dec.driver_id = v_user
          AND dof_dec.status = 'declined'
      )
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
      COALESCE(dto.formatted_store_address, '') AS store_address,
      dto.store_lat AS store_latitude,
      dto.store_lon AS store_longitude,
      dto.store_city,
      dto.store_state,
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

CREATE OR REPLACE FUNCTION public.get_my_delivery_assignment(p_assignment_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $function$
  WITH target_assignment AS (
    SELECT *
    FROM public.delivery_assignments
    WHERE id = p_assignment_id
      AND (
        driver_id = auth.uid()
        OR (status IN ('available', 'requested') AND driver_id IS NULL)
        OR (status = 'assigned' AND driver_id IS NULL)
      )
    LIMIT 1
  ),
  related_orders AS (
    SELECT
      o.id AS order_id,
      o.order_number,
      COALESCE(NULLIF(o.customer_name, ''), c.name, 'Cliente') AS customer_name,
      COALESCE(c.phone, '') AS customer_phone,
      o.delivery_address,
      o.total_amount,
      o.payment_method,
      o.situation AS payment_status,
      o.delivery_fee,
      COALESCE(do_item.position, 1) AS position,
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
        WHERE oi.order_id = o.id
      ), '[]'::jsonb) AS items
    FROM target_assignment ta
    JOIN public.orders o ON (
      (ta.delivery_id IS NOT NULL AND o.id IN (SELECT do_inner.order_id FROM public.delivery_orders do_inner WHERE do_inner.delivery_id = ta.delivery_id))
      OR (ta.delivery_id IS NULL AND o.id = ta.order_id)
    )
    LEFT JOIN public.customers c ON c.id = o.buyer_id AND c.partner_id = o.partner_id
    LEFT JOIN public.delivery_orders do_item ON do_item.delivery_id = ta.delivery_id AND do_item.order_id = o.id
    ORDER BY COALESCE(do_item.position, 1) ASC, o.created_at ASC
  )
  SELECT to_jsonb(row) FROM (
    SELECT
      ta.id AS assignment_id,
      ta.id,
      ta.delivery_id,
      ta.order_id,
      ta.partner_id,
      ta.status,
      ta.assigned_at,
      ta.accepted_at,
      ta.picked_up_at,
      ta.out_for_delivery_at,
      ta.completed_at,
      ta.failed_at,
      COALESCE((
        SELECT SUM(da_sub.delivery_fee)
        FROM public.delivery_assignments da_sub
        WHERE (ta.delivery_id IS NOT NULL AND da_sub.delivery_id = ta.delivery_id) OR da_sub.id = ta.id
      ), ta.delivery_fee) AS delivery_fee,
      ta.failure_reason,
      ta.notes,
      ta.payment_confirmed_at,
      o_primary.order_number,
      COALESCE(s.name, p.business_info->>'nome_fantasia', p.business_info->>'razao_social', 'Loja') AS partner_name,
      COALESCE(s.name, p.business_info->>'nome_fantasia', p.business_info->>'razao_social', 'Loja') AS store_name,
      COALESCE(s.phone, s.business_info->>'whatsapp', p.business_info->>'telefone', p.business_info->>'whatsapp', '') AS store_phone,
      COALESCE(s.logo_url, s.banner_url, '') AS store_logo_url,
      COALESCE(
        NULLIF(CONCAT_WS(', ',
          NULLIF(TRIM(sa.street), ''),
          NULLIF(TRIM(sa.number), ''),
          NULLIF(TRIM(sa.neighborhood), ''),
          CASE
            WHEN NULLIF(TRIM(sa.city), '') IS NOT NULL AND NULLIF(TRIM(sa.state), '') IS NOT NULL
              THEN TRIM(sa.city) || ' - ' || UPPER(TRIM(sa.state))
            ELSE NULLIF(TRIM(sa.city), '')
          END,
          NULLIF(TRIM(sa.zip_code), '')
        ), ''),
        ''
      ) AS store_address,
      sa.latitude AS store_latitude,
      sa.longitude AS store_longitude,
      sa.city AS store_city,
      sa.state AS store_state,
      COALESCE(NULLIF(o_primary.customer_name, ''), c_primary.name, 'Cliente') AS customer_name,
      COALESCE(c_primary.phone, '') AS customer_phone,
      o_primary.delivery_address,
      COALESCE((SELECT SUM(ro.total_amount) FROM related_orders ro), o_primary.total_amount) AS total_amount,
      o_primary.payment_method,
      o_primary.situation AS payment_status,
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
        WHERE oi.order_id = o_primary.id
      ), '[]'::jsonb) AS items,
      COALESCE((SELECT jsonb_agg(to_jsonb(ro)) FROM related_orders ro), '[]'::jsonb) AS orders,
      COALESCE((SELECT count(*) FROM related_orders), 1::bigint) AS total_orders
    FROM target_assignment ta
    JOIN public.orders o_primary ON o_primary.id = ta.order_id AND o_primary.partner_id = ta.partner_id
    JOIN public.partners p ON p.id = ta.partner_id
    LEFT JOIN public.stores s ON s.id = o_primary.store_id
    LEFT JOIN public.customers c_primary ON c_primary.id = o_primary.buyer_id AND c_primary.partner_id = o_primary.partner_id
    LEFT JOIN LATERAL (
      SELECT a.street, a.number, a.neighborhood, a.city, a.state, a.zip_code, a.latitude, a.longitude
      FROM public.addresses a
      WHERE a.store_id = o_primary.store_id
         OR (o_primary.store_id IS NULL AND a.partner_id = ta.partner_id)
         OR a.partner_id = ta.partner_id
      ORDER BY
        CASE WHEN a.store_id = o_primary.store_id AND a.is_default = true AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 1
             WHEN a.store_id = o_primary.store_id AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 2
             WHEN a.store_id = o_primary.store_id AND a.is_default = true THEN 3
             WHEN a.store_id = o_primary.store_id THEN 4
             WHEN a.is_default = true AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 5
             WHEN a.latitude IS NOT NULL AND a.longitude IS NOT NULL THEN 6
             WHEN a.is_default = true THEN 7
             ELSE 8 END,
        a.created_at ASC
      LIMIT 1
    ) sa ON true
  ) row;
$function$;

REVOKE ALL ON FUNCTION public.get_my_delivery_assignment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_delivery_assignment(uuid) TO authenticated;
