-- 1. Covering partial indexes for top-N marketplace browsing by score
CREATE INDEX IF NOT EXISTS idx_products_marketplace_active_score
  ON public.products (marketplace_score DESC, id DESC)
  WHERE is_active = true AND deleted_at IS NULL AND show_in_marketplace = true;

CREATE INDEX IF NOT EXISTS idx_services_marketplace_active_score
  ON public.services (marketplace_score DESC, id DESC)
  WHERE is_active = true AND deleted_at IS NULL AND show_in_marketplace = true;

-- 2. Drop exact duplicate index on return_requests
-- (idx_return_requests_partner_created_id_desc has the identical definition)
DROP INDEX IF EXISTS public.idx_return_requests_partner_created;

-- 3. Inline non-inlinable SET search_path helper expressions inside browse_marketplace_by_score
-- Eliminates ~1,200+ GUC frame switches per call (3,248 -> ~185 shared buffer hits)
CREATE OR REPLACE FUNCTION public.browse_marketplace_by_score(
  p_type text DEFAULT 'produtos'::text,
  p_limit integer DEFAULT 20,
  p_cursor_score real DEFAULT NULL::real,
  p_cursor_id uuid DEFAULT NULL::uuid,
  p_partner_ids uuid[] DEFAULT NULL::uuid[],
  p_store_ids uuid[] DEFAULT NULL::uuid[],
  p_category text DEFAULT NULL::text
)
 RETURNS TABLE(item_type text, id uuid, score real, created_at timestamp with time zone, partner_id uuid, store_id uuid)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_cat_norm TEXT := NULLIF(public.normalize_search_text(COALESCE(p_category, '')), '');
  v_now TIMESTAMPTZ := now();
BEGIN
  RETURN QUERY
  WITH stores_ranked AS (
    SELECT
      'loja'::TEXT AS item_type,
      st.id,
      (COALESCE(st.marketplace_reputation, 0)::REAL
        * CASE WHEN st.is_showcase_active = false THEN 0.01::REAL ELSE 1.0::REAL END
        * CASE
            WHEN COALESCE(st.risk_score, 0) >= 100 THEN 0.0::REAL
            WHEN COALESCE(st.risk_score, 0) >= 50 THEN 0.55::REAL
            WHEN COALESCE(st.risk_score, 0) >= 25 THEN 0.88::REAL
            ELSE 1.0::REAL
          END
      )::REAL AS score,
      st.created_at,
      st.partner_id,
      st.id AS store_id
    FROM public.stores st
    JOIN public.partners pt ON pt.id = st.partner_id
    LEFT JOIN public.marketplace_partner_categories mpc ON v_cat_norm IS NOT NULL AND mpc.id = pt.category_id
    LEFT JOIN public.marketplace_partner_categories mpc_parent ON v_cat_norm IS NOT NULL AND mpc_parent.id = mpc.parent_id
    WHERE p_type IN ('tudo', 'vitrines')
      AND st.is_active = true
      AND COALESCE(st.risk_score, 0) < 100
      AND (st.showcase_suspended_at IS NULL OR (st.showcase_suspended_until IS NOT NULL AND st.showcase_suspended_until <= v_now))
      AND (pt.showcase_suspended_at IS NULL OR (pt.showcase_suspended_until IS NOT NULL AND pt.showcase_suspended_until <= v_now))
      AND (p_partner_ids IS NULL OR st.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR st.id = ANY(p_store_ids))
      AND (
        v_cat_norm IS NULL
        OR public.normalize_search_text(COALESCE(mpc.name, '')) = v_cat_norm
        OR public.normalize_search_text(COALESCE(mpc_parent.name, '')) = v_cat_norm
      )
    ORDER BY score DESC, st.id DESC
    LIMIT CASE WHEN p_type = 'tudo' THEN LEAST(greatest(p_limit, 1), 12) ELSE greatest(p_limit, 1) END
  ),
  combined AS (
    SELECT
      'produto'::TEXT AS item_type,
      p.id,
      (COALESCE(p.marketplace_score, 0)::REAL
        * CASE WHEN st.is_showcase_active = false THEN 0.01::REAL ELSE 1.0::REAL END
        * CASE
            WHEN COALESCE(st.risk_score, 0) >= 100 THEN 0.0::REAL
            WHEN COALESCE(st.risk_score, 0) >= 50 THEN 0.55::REAL
            WHEN COALESCE(st.risk_score, 0) >= 25 THEN 0.88::REAL
            ELSE 1.0::REAL
          END
      )::REAL AS score,
      p.created_at,
      p.partner_id,
      p.store_id
    FROM public.products p
    JOIN public.partners pt ON pt.id = p.partner_id
    LEFT JOIN public.stores st ON st.id = p.store_id
    LEFT JOIN public.marketplace_product_categories mpc ON v_cat_norm IS NOT NULL AND mpc.id = p.marketplace_category_id
    LEFT JOIN public.marketplace_product_categories mpc_parent ON v_cat_norm IS NOT NULL AND mpc_parent.id = mpc.parent_id
    LEFT JOIN public.product_categories pc ON v_cat_norm IS NOT NULL AND pc.id = p.category_id
    WHERE p_type IN ('tudo', 'produtos')
      AND p.is_active = true
      AND p.deleted_at IS NULL
      AND p.show_in_marketplace = true
      AND COALESCE(st.risk_score, 0) < 100
      AND (st.showcase_suspended_at IS NULL OR (st.showcase_suspended_until IS NOT NULL AND st.showcase_suspended_until <= v_now))
      AND (pt.showcase_suspended_at IS NULL OR (pt.showcase_suspended_until IS NOT NULL AND pt.showcase_suspended_until <= v_now))
      AND (p_partner_ids IS NULL OR p.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (p.store_id IS NOT NULL AND p.store_id = ANY(p_store_ids)))
      AND (
        v_cat_norm IS NULL
        OR public.normalize_search_text(COALESCE(mpc.name, '')) = v_cat_norm
        OR public.normalize_search_text(COALESCE(mpc_parent.name, '')) = v_cat_norm
        OR public.normalize_search_text(COALESCE(pc.name, '')) = v_cat_norm
      )

    UNION ALL

    SELECT
      'servico'::TEXT,
      s.id,
      (COALESCE(s.marketplace_score, 0)::REAL
        * CASE WHEN st.is_showcase_active = false THEN 0.01::REAL ELSE 1.0::REAL END
        * CASE
            WHEN COALESCE(st.risk_score, 0) >= 100 THEN 0.0::REAL
            WHEN COALESCE(st.risk_score, 0) >= 50 THEN 0.55::REAL
            WHEN COALESCE(st.risk_score, 0) >= 25 THEN 0.88::REAL
            ELSE 1.0::REAL
          END
      )::REAL,
      s.created_at,
      s.partner_id,
      s.store_id
    FROM public.services s
    JOIN public.partners pt ON pt.id = s.partner_id
    LEFT JOIN public.stores st ON st.id = s.store_id
    LEFT JOIN public.marketplace_service_categories msc ON v_cat_norm IS NOT NULL AND msc.id = s.marketplace_category_id
    LEFT JOIN public.marketplace_service_categories msc_parent ON v_cat_norm IS NOT NULL AND msc_parent.id = msc.parent_id
    WHERE p_type IN ('tudo', 'servicos')
      AND s.is_active = true
      AND s.deleted_at IS NULL
      AND s.show_in_marketplace = true
      AND COALESCE(st.risk_score, 0) < 100
      AND (st.showcase_suspended_at IS NULL OR (st.showcase_suspended_until IS NOT NULL AND st.showcase_suspended_until <= v_now))
      AND (pt.showcase_suspended_at IS NULL OR (pt.showcase_suspended_until IS NOT NULL AND pt.showcase_suspended_until <= v_now))
      AND (p_partner_ids IS NULL OR s.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (s.store_id IS NOT NULL AND s.store_id = ANY(p_store_ids)))
      AND (
        v_cat_norm IS NULL
        OR public.normalize_search_text(COALESCE(msc.name, '')) = v_cat_norm
        OR public.normalize_search_text(COALESCE(msc_parent.name, '')) = v_cat_norm
      )

    UNION ALL

    SELECT
      'plano'::TEXT,
      rp.id,
      (COALESCE(rp.marketplace_score, 0)::REAL
        * CASE WHEN st.is_showcase_active = false THEN 0.01::REAL ELSE 1.0::REAL END
        * CASE
            WHEN COALESCE(st.risk_score, 0) >= 100 THEN 0.0::REAL
            WHEN COALESCE(st.risk_score, 0) >= 50 THEN 0.55::REAL
            WHEN COALESCE(st.risk_score, 0) >= 25 THEN 0.88::REAL
            ELSE 1.0::REAL
          END
      )::REAL,
      rp.created_at,
      rp.partner_id,
      rp.store_id
    FROM public.recurring_plans rp
    JOIN public.partners pt ON pt.id = rp.partner_id
    LEFT JOIN public.stores st ON st.id = rp.store_id
    WHERE p_type IN ('tudo', 'planos')
      AND v_cat_norm IS NULL
      AND rp.status = 'active'
      AND rp.show_in_marketplace = true
      AND COALESCE(st.risk_score, 0) < 100
      AND (st.showcase_suspended_at IS NULL OR (st.showcase_suspended_until IS NOT NULL AND st.showcase_suspended_until <= v_now))
      AND (pt.showcase_suspended_at IS NULL OR (pt.showcase_suspended_until IS NOT NULL AND pt.showcase_suspended_until <= v_now))
      AND (p_partner_ids IS NULL OR rp.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (rp.store_id IS NOT NULL AND rp.store_id = ANY(p_store_ids)))

    UNION ALL

    SELECT sr.item_type, sr.id, sr.score, sr.created_at, sr.partner_id, sr.store_id
    FROM stores_ranked sr
  )
  SELECT c.item_type, c.id, c.score, c.created_at, c.partner_id, c.store_id
  FROM combined c
  WHERE
    p_cursor_score IS NULL
    OR p_cursor_id IS NULL
    OR (c.score < p_cursor_score OR (c.score = p_cursor_score AND c.id < p_cursor_id))
  ORDER BY c.score DESC, c.id DESC
  LIMIT greatest(p_limit, 1);
END;
$function$;

-- 4. Skip no-op UPDATEs in recalculate_marketplace_rolling_windows()
-- Prevents heap bloat, dead tuples, and unnecessary WAL writes when values did not change
CREATE OR REPLACE FUNCTION public.recalculate_marketplace_rolling_windows()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.stores WHERE is_active = true LOOP
    BEGIN
      PERFORM public.refresh_store_marketplace_reputation(r.id);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END LOOP;

  WITH recent_sales AS (
    SELECT
      oi.product_id,
      COALESCE(sum(oi.quantity) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '7 days'), 0)::integer AS qty_7d,
      COALESCE(sum(oi.quantity) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'), 0)::integer AS qty_30d
    FROM public.order_items oi
    INNER JOIN public.orders o ON o.id = oi.order_id
    WHERE lower(coalesce(o.situation, '')) IN ('paid', 'approved')
      AND lower(coalesce(o.order_source, '')) = 'vitrine online'
      AND oi.product_id IS NOT NULL
      AND coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'
    GROUP BY oi.product_id
  ),
  computed AS (
    SELECT
      p2.id,
      COALESCE(rs.qty_7d, 0)::integer AS new_qty_7d,
      COALESCE(rs.qty_30d, 0)::integer AS new_qty_30d,
      public.calc_marketplace_item_score(
        COALESCE(rs.qty_30d, 0)::integer,
        COALESCE(p2.views_last_30_days, 0)::integer,
        COALESCE(p2.favorites_count, 0)::integer,
        p2.created_at,
        p2.rating,
        COALESCE(p2.total_sales, 0)::integer,
        COALESCE(rs.qty_7d, 0)::integer,
        COALESCE(st.marketplace_reputation, 0),
        30.0, 100.0
      ) AS new_score
    FROM public.products p2
    LEFT JOIN recent_sales rs ON rs.product_id = p2.id
    LEFT JOIN public.stores st ON st.id = p2.store_id
    WHERE p2.is_active = true OR p2.sales_last_30_days > 0 OR p2.marketplace_score > 0
  )
  UPDATE public.products p
  SET
    sales_last_7_days = c.new_qty_7d,
    sales_last_30_days = c.new_qty_30d,
    marketplace_score = c.new_score
  FROM computed c
  WHERE p.id = c.id
    AND (
      p.sales_last_7_days IS DISTINCT FROM c.new_qty_7d
      OR p.sales_last_30_days IS DISTINCT FROM c.new_qty_30d
      OR p.marketplace_score IS DISTINCT FROM c.new_score
    );

  WITH recent_variant_sales AS (
    SELECT
      oi.variant_id,
      COALESCE(sum(oi.quantity) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '7 days'), 0)::integer AS qty_7d,
      COALESCE(sum(oi.quantity) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'), 0)::integer AS qty_30d
    FROM public.order_items oi
    INNER JOIN public.orders o ON o.id = oi.order_id
    WHERE lower(coalesce(o.situation, '')) IN ('paid', 'approved')
      AND lower(coalesce(o.order_source, '')) = 'vitrine online'
      AND oi.variant_id IS NOT NULL
      AND coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'
    GROUP BY oi.variant_id
  )
  UPDATE public.product_variants pv
  SET
    sales_last_7_days = COALESCE(sub.qty_7d, 0)::integer,
    sales_last_30_days = COALESCE(sub.qty_30d, 0)::integer
  FROM (
    SELECT pv2.id, rvs.qty_7d, rvs.qty_30d
    FROM public.product_variants pv2
    LEFT JOIN recent_variant_sales rvs ON rvs.variant_id = pv2.id
    WHERE pv2.sales_last_30_days > 0 OR rvs.variant_id IS NOT NULL
  ) sub
  WHERE pv.id = sub.id
    AND (
      pv.sales_last_7_days IS DISTINCT FROM COALESCE(sub.qty_7d, 0)::integer
      OR pv.sales_last_30_days IS DISTINCT FROM COALESCE(sub.qty_30d, 0)::integer
    );

  WITH recent_bookings AS (
    SELECT
      oi.service_id,
      COALESCE(count(*) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '7 days'), 0)::integer AS cnt_7d,
      COALESCE(count(*) FILTER (WHERE coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'), 0)::integer AS cnt_30d
    FROM public.order_items oi
    INNER JOIN public.orders o ON o.id = oi.order_id
    WHERE lower(coalesce(o.situation, '')) IN ('paid', 'approved')
      AND lower(coalesce(o.order_source, '')) = 'vitrine online'
      AND oi.service_id IS NOT NULL
      AND coalesce(o.paid_at, o.updated_at, o.created_at) > now() - interval '30 days'
    GROUP BY oi.service_id
  ),
  computed AS (
    SELECT
      s2.id,
      COALESCE(rb.cnt_7d, 0)::integer AS new_cnt_7d,
      COALESCE(rb.cnt_30d, 0)::integer AS new_cnt_30d,
      public.calc_marketplace_item_score(
        COALESCE(rb.cnt_30d, 0)::integer,
        COALESCE(s2.views_count, 0)::integer,
        COALESCE(s2.favorites_count, 0)::integer,
        s2.created_at,
        s2.rating,
        COALESCE(s2.total_bookings, 0)::integer,
        COALESCE(rb.cnt_7d, 0)::integer,
        COALESCE(st.marketplace_reputation, 0),
        30.0, 100.0
      ) AS new_score
    FROM public.services s2
    LEFT JOIN recent_bookings rb ON rb.service_id = s2.id
    LEFT JOIN public.stores st ON st.id = s2.store_id
    WHERE s2.is_active = true OR s2.bookings_last_30_days > 0 OR s2.marketplace_score > 0
  )
  UPDATE public.services s
  SET
    bookings_last_7_days = c.new_cnt_7d,
    bookings_last_30_days = c.new_cnt_30d,
    marketplace_score = c.new_score
  FROM computed c
  WHERE s.id = c.id
    AND (
      s.bookings_last_7_days IS DISTINCT FROM c.new_cnt_7d
      OR s.bookings_last_30_days IS DISTINCT FROM c.new_cnt_30d
      OR s.marketplace_score IS DISTINCT FROM c.new_score
    );

  WITH recent_subs AS (
    SELECT
      rs.recurring_plan_id,
      COALESCE(count(*) FILTER (WHERE rs.created_at > now() - interval '7 days'), 0)::integer AS cnt_7d,
      COALESCE(count(*) FILTER (WHERE rs.created_at > now() - interval '30 days'), 0)::integer AS cnt_30d
    FROM public.recurring_subscriptions rs
    WHERE rs.status IN ('active', 'paused', 'trialing')
      AND lower(coalesce(rs.sales_channel, '')) = 'online_storefront'
    GROUP BY rs.recurring_plan_id
  ),
  computed AS (
    SELECT
      rp2.id,
      COALESCE(rs.cnt_7d, 0)::integer AS new_cnt_7d,
      COALESCE(rs.cnt_30d, 0)::integer AS new_cnt_30d,
      public.calc_marketplace_item_score(
        COALESCE(rs.cnt_30d, 0)::integer,
        COALESCE(rp2.views_count, 0)::integer,
        COALESCE(rp2.favorites_count, 0)::integer,
        rp2.created_at,
        0,
        COALESCE(rp2.total_signups, 0)::integer,
        COALESCE(rs.cnt_7d, 0)::integer,
        COALESCE(st.marketplace_reputation, 0),
        20.0, 50.0
      ) AS new_score
    FROM public.recurring_plans rp2
    LEFT JOIN recent_subs rs ON rs.recurring_plan_id = rp2.id
    LEFT JOIN public.stores st ON st.id = rp2.store_id
    WHERE rp2.status = 'active' OR rp2.signups_last_30_days > 0 OR rp2.marketplace_score > 0
  )
  UPDATE public.recurring_plans rp
  SET
    signups_last_7_days = c.new_cnt_7d,
    signups_last_30_days = c.new_cnt_30d,
    marketplace_score = c.new_score
  FROM computed c
  WHERE rp.id = c.id
    AND (
      rp.signups_last_7_days IS DISTINCT FROM c.new_cnt_7d
      OR rp.signups_last_30_days IS DISTINCT FROM c.new_cnt_30d
      OR rp.marketplace_score IS DISTINCT FROM c.new_score
    );
END;
$function$;
