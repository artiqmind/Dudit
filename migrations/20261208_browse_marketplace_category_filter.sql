-- Add optional p_category filter to browse_marketplace_by_score so category
-- browse pages (/explorar/<loc>/<categoria>) filter directly in Postgres and
-- remain fast and accurate at 10,000+ catalog items.
-- Backwards-compatible: p_category defaults to NULL.

CREATE OR REPLACE FUNCTION public.browse_marketplace_by_score(
  p_type TEXT DEFAULT 'produtos',
  p_limit INT DEFAULT 20,
  p_cursor_score REAL DEFAULT NULL,
  p_cursor_id UUID DEFAULT NULL,
  p_partner_ids UUID[] DEFAULT NULL,
  p_store_ids UUID[] DEFAULT NULL,
  p_category TEXT DEFAULT NULL
)
RETURNS TABLE (
  item_type TEXT,
  id UUID,
  score REAL,
  created_at TIMESTAMPTZ,
  partner_id UUID,
  store_id UUID
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cat_norm TEXT := NULLIF(public.normalize_search_text(COALESCE(p_category, '')), '');
BEGIN
  RETURN QUERY
  WITH stores_ranked AS (
    SELECT
      'loja'::TEXT AS item_type,
      st.id,
      (COALESCE(st.marketplace_reputation, 0)::REAL
        * CASE WHEN st.is_showcase_active = false THEN 0.01::REAL ELSE 1.0::REAL END
        * COALESCE(public.mp_store_risk_rank_multiplier(st.risk_score), 1.0::REAL)
      )::REAL AS score,
      st.created_at,
      st.partner_id,
      st.id AS store_id
    FROM public.stores st
    JOIN public.partners pt ON pt.id = st.partner_id
    LEFT JOIN public.marketplace_partner_categories mpc ON mpc.id = pt.category_id
    LEFT JOIN public.marketplace_partner_categories mpc_parent ON mpc_parent.id = mpc.parent_id
    WHERE p_type IN ('tudo', 'vitrines')
      AND st.is_active = true
      AND NOT COALESCE(public.mp_store_risk_is_hidden(st.risk_score), false)
      AND NOT COALESCE(public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until), false)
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
        * COALESCE(public.mp_store_risk_rank_multiplier(st.risk_score), 1.0::REAL)
      )::REAL AS score,
      p.created_at,
      p.partner_id,
      p.store_id
    FROM public.products p
    JOIN public.partners pt ON pt.id = p.partner_id
    LEFT JOIN public.stores st ON st.id = p.store_id
    LEFT JOIN public.marketplace_product_categories mpc ON mpc.id = p.marketplace_category_id
    LEFT JOIN public.marketplace_product_categories mpc_parent ON mpc_parent.id = mpc.parent_id
    LEFT JOIN public.product_categories pc ON pc.id = p.category_id
    WHERE p_type IN ('tudo', 'produtos')
      AND p.is_active = true
      AND p.deleted_at IS NULL
      AND p.show_in_marketplace = true
      AND NOT COALESCE(public.mp_store_risk_is_hidden(st.risk_score), false)
      AND NOT COALESCE(public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until), false)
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
        * COALESCE(public.mp_store_risk_rank_multiplier(st.risk_score), 1.0::REAL)
      )::REAL,
      s.created_at,
      s.partner_id,
      s.store_id
    FROM public.services s
    JOIN public.partners pt ON pt.id = s.partner_id
    LEFT JOIN public.stores st ON st.id = s.store_id
    LEFT JOIN public.marketplace_service_categories msc ON msc.id = s.marketplace_category_id
    LEFT JOIN public.marketplace_service_categories msc_parent ON msc_parent.id = msc.parent_id
    WHERE p_type IN ('tudo', 'servicos')
      AND s.is_active = true
      AND s.deleted_at IS NULL
      AND s.show_in_marketplace = true
      AND NOT COALESCE(public.mp_store_risk_is_hidden(st.risk_score), false)
      AND NOT COALESCE(public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until), false)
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
        * COALESCE(public.mp_store_risk_rank_multiplier(st.risk_score), 1.0::REAL)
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
      AND NOT COALESCE(public.mp_store_risk_is_hidden(st.risk_score), false)
      AND NOT COALESCE(public.mp_is_showcase_suspended(st.showcase_suspended_at, st.showcase_suspended_until, pt.showcase_suspended_at, pt.showcase_suspended_until), false)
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
$$;

NOTIFY pgrst, 'reload schema';
