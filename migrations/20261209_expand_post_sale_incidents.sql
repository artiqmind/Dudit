-- =============================================================================
-- Migration: 20261209_expand_post_sale_incidents.sql
-- 1. Expande return_requests.reason_category para cobrir não-envio, não-entrega,
--    serviço não realizado e assinatura não entregue
-- 2. Adiciona vínculos opcionais appointment_id e customer_subscription_id
-- 3. Adiciona posting_deadline_at (3 dias úteis) em orders + trigger automático
-- 4. Atualiza calc_marketplace_fault_return_rate para contabilizar novas falhas
-- =============================================================================

BEGIN;

-- 1. Expandir CHECK de reason_category em return_requests
ALTER TABLE public.return_requests
  DROP CONSTRAINT IF EXISTS return_requests_reason_category_check;

ALTER TABLE public.return_requests
  ADD CONSTRAINT return_requests_reason_category_check
  CHECK (reason_category IS NULL OR reason_category IN (
    'buyer_remorse',
    'size_fit',
    'wrong_item',
    'defective',
    'damaged',
    'not_as_described',
    'missing_parts',
    'arrived_late',
    'not_shipped',
    'not_delivered',
    'service_not_performed',
    'subscription_not_delivered',
    'other'
  ));

-- 2. Vínculos opcionais com agendamento e assinatura de cliente
ALTER TABLE public.return_requests
  ADD COLUMN IF NOT EXISTS appointment_id UUID NULL REFERENCES public.appointments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_subscription_id UUID NULL;

CREATE INDEX IF NOT EXISTS idx_return_requests_appointment_id
  ON public.return_requests (appointment_id)
  WHERE appointment_id IS NOT NULL AND deleted_at IS NULL;

-- 3. Prazo padrão de postagem (3 dias úteis) em orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS posting_deadline_at TIMESTAMPTZ NULL;

CREATE OR REPLACE FUNCTION public.set_order_posting_deadline_on_paid()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.posting_deadline_at IS NULL
     AND LOWER(COALESCE(NEW.situation, '')) IN ('paid', 'approved')
     AND COALESCE(NEW.delivery_type, '') <> 'pickup'
     AND LOWER(COALESCE(NEW.order_source, 'vitrine online')) IN ('vitrine online', 'marketplace', '') THEN
    NEW.posting_deadline_at := public.add_business_days(NOW(), 3);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_set_posting_deadline ON public.orders;
CREATE TRIGGER trg_orders_set_posting_deadline
  BEFORE INSERT OR UPDATE OF situation ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_order_posting_deadline_on_paid();

-- 4. Atualizar taxa de falha do vendedor (30 dias) para incluir não-cumprimento
CREATE OR REPLACE FUNCTION public.calc_marketplace_fault_return_rate(p_store_id UUID)
RETURNS NUMERIC
LANGUAGE sql
STABLE
PARALLEL SAFE
SET search_path = public, pg_temp
AS $$
  SELECT round(
    CASE WHEN sales.cnt > 0 THEN LEAST(fault.cnt::numeric / sales.cnt::numeric, 1.0) ELSE 0.0 END,
    4
  )
  FROM (
    SELECT count(*)::INTEGER AS cnt
    FROM public.orders o
    WHERE o.store_id = p_store_id
      AND lower(coalesce(o.order_source, '')) = 'vitrine online'
      AND lower(coalesce(o.situation, '')) IN ('paid', 'approved')
      AND o.updated_at > now() - interval '30 days'
  ) sales,
  (
    SELECT count(*)::INTEGER AS cnt
    FROM public.return_requests rr
    WHERE rr.store_id = p_store_id
      AND rr.source = 'marketplace'
      AND rr.deleted_at IS NULL
      AND (
        (rr.status = 'RESOLVED' AND coalesce(rr.approved_resolution, rr.desired_resolution) IN ('refund', 'exchange', 'store_credit'))
        OR rr.sla_status = 'vencido'
      )
      AND rr.reason_category IN (
        'wrong_item', 'defective', 'damaged', 'not_as_described', 'missing_parts', 'arrived_late',
        'not_shipped', 'not_delivered', 'service_not_performed', 'subscription_not_delivered'
      )
      AND coalesce(rr.resolved_at, rr.sla_expired_at, rr.updated_at) > now() - interval '30 days'
  ) fault;
$$;

COMMIT;
