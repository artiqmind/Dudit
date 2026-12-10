-- =============================================================================
-- Migration: 20261210_manual_store_verification.sql
-- 1. Adiciona verificação manual de loja pelo Admin (para lojas sem Mercado Pago)
-- 2. Atualiza get_store_trust_metrics para considerar is_manually_verified e
--    retornar dados básicos da loja (nome, logo, cidade/UF, avaliação, vendas)
-- =============================================================================

BEGIN;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS is_manually_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS manually_verified_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS manually_verified_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_stores_is_manually_verified
  ON public.stores (id)
  WHERE is_manually_verified = TRUE;

CREATE OR REPLACE FUNCTION public.get_store_trust_metrics(p_store_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_store RECORD;
  v_addr RECORD;
  v_mp_verified BOOLEAN := FALSE;
  v_total_orders_90d INTEGER := 0;
  v_total_sales_all INTEGER := 0;
  v_total_returns INTEGER := 0;
  v_on_time_returns INTEGER := 0;
  v_fault_returns INTEGER := 0;
  v_on_time_rate NUMERIC := NULL;
  v_issue_free_rate NUMERIC := NULL;
  v_is_new BOOLEAN := FALSE;
  v_is_verified BOOLEAN := FALSE;
BEGIN
  SELECT s.id, s.partner_id, s.name, s.logo_url, s.rating, s.cnpj, s.cpf, s.is_manually_verified, s.created_at
  INTO v_store
  FROM public.stores s
  WHERE s.id = p_store_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT a.city, a.state
  INTO v_addr
  FROM public.addresses a
  WHERE a.store_id = p_store_id
  ORDER BY a.is_default DESC, a.created_at ASC
  LIMIT 1;

  SELECT COALESCE((pi.metadata->>'mp_holder_verified')::BOOLEAN, FALSE)
  INTO v_mp_verified
  FROM public.partner_integrations pi
  WHERE pi.partner_id = v_store.partner_id
    AND pi.provider_slug = 'mercadopago'
    AND pi.status = 'connected'
  LIMIT 1;

  v_is_verified :=
    COALESCE(v_store.is_manually_verified, FALSE)
    OR (
      v_mp_verified
      AND (
        NULLIF(TRIM(COALESCE(v_store.cnpj, '')), '') IS NOT NULL
        OR NULLIF(TRIM(COALESCE(v_store.cpf, '')), '') IS NOT NULL
      )
    );
  v_is_new := NOT v_is_verified AND (NOW() - v_store.created_at) <= INTERVAL '30 days';

  SELECT
    count(*) FILTER (WHERE o.created_at > NOW() - INTERVAL '90 days')::INTEGER,
    count(*)::INTEGER
  INTO v_total_orders_90d, v_total_sales_all
  FROM public.orders o
  WHERE o.store_id = p_store_id
    AND lower(coalesce(o.order_source, '')) = 'vitrine online'
    AND lower(coalesce(o.situation, '')) IN ('paid', 'approved', 'completed');

  SELECT
    count(*)::INTEGER,
    count(*) FILTER (WHERE rr.sla_status = 'respondido')::INTEGER,
    count(*) FILTER (
      WHERE (
        (rr.status = 'RESOLVED' AND coalesce(rr.approved_resolution, rr.desired_resolution) IN ('refund', 'exchange', 'store_credit'))
        OR rr.sla_status = 'vencido'
      )
      AND rr.reason_category IN (
        'wrong_item', 'defective', 'damaged', 'not_as_described', 'missing_parts', 'arrived_late',
        'not_shipped', 'not_delivered', 'service_not_performed', 'subscription_not_delivered'
      )
    )::INTEGER
  INTO v_total_returns, v_on_time_returns, v_fault_returns
  FROM public.return_requests rr
  WHERE rr.store_id = p_store_id
    AND rr.source = 'marketplace'
    AND rr.deleted_at IS NULL
    AND rr.created_at > NOW() - INTERVAL '90 days';

  IF v_total_returns > 0 THEN
    v_on_time_rate := ROUND((v_on_time_returns::NUMERIC / v_total_returns::NUMERIC) * 100, 1);
  END IF;

  IF v_total_orders_90d > 0 THEN
    v_issue_free_rate := ROUND(GREATEST(0, (1.0 - LEAST(v_fault_returns::NUMERIC / v_total_orders_90d::NUMERIC, 1.0))) * 100, 1);
  END IF;

  RETURN jsonb_build_object(
    'store_id', v_store.id,
    'store_name', v_store.name,
    'logo_url', v_store.logo_url,
    'city', v_addr.city,
    'state', v_addr.state,
    'rating', COALESCE(v_store.rating, 0),
    'total_sales', v_total_sales_all,
    'store_created_at', v_store.created_at,
    'is_verified', v_is_verified,
    'is_new_store', v_is_new,
    'total_orders_90d', v_total_orders_90d,
    'on_time_response_rate', v_on_time_rate,
    'issue_free_rate', v_issue_free_rate,
    'sla_business_days', 2
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_store_trust_metrics(UUID) TO anon, authenticated, service_role;

COMMIT;
