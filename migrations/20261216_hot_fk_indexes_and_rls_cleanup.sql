-- =============================================================================
-- Migration: 20261216_hot_fk_indexes_and_rls_cleanup.sql
-- 1. Cria índices nas foreign keys mais quentes de JOIN/DELETE identificadas
--    pelo Supabase Performance Advisor (unindexed_foreign_keys).
-- 2. Restringe a policy "Service role full access on favorites" para TO service_role
--    (eliminando avaliação duplicada em anon/authenticated - multiple_permissive_policies).
-- =============================================================================

BEGIN;

-- 1. Hot foreign key indexes
CREATE INDEX IF NOT EXISTS idx_appointments_service_id
  ON public.appointments (service_id)
  WHERE service_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_appointments_customer_id
  ON public.appointments (customer_id)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_appointments_marketplace_order_id
  ON public.appointments (marketplace_order_id)
  WHERE marketplace_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customers_marketplace_user_id
  ON public.customers (marketplace_user_id)
  WHERE marketplace_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_deliveries_delivery_person_id
  ON public.deliveries (delivery_person_id)
  WHERE delivery_person_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_delivery_assignments_delivery_id
  ON public.delivery_assignments (delivery_id);

CREATE INDEX IF NOT EXISTS idx_return_items_product_id
  ON public.return_items (product_id)
  WHERE product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_return_items_variant_id
  ON public.return_items (variant_id)
  WHERE variant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_return_notifications_return_request_id
  ON public.return_notifications (return_request_id);

CREATE INDEX IF NOT EXISTS idx_order_shipments_integration_id
  ON public.order_shipments (integration_id)
  WHERE integration_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_promotion_usages_order_id
  ON public.promotion_usages (order_id)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_promotion_usages_promotion_id
  ON public.promotion_usages (promotion_id);

CREATE INDEX IF NOT EXISTS idx_coupon_usages_order_id
  ON public.coupon_usages (order_id)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sales_customer_id
  ON public.sales (customer_id)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_customer_id
  ON public.payments (customer_id)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_store_id
  ON public.payments (store_id)
  WHERE store_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_quotes_store_id
  ON public.quotes (store_id)
  WHERE store_id IS NOT NULL;

-- 2. Fix overly broad service_role policy on favorites (was TO public)
DROP POLICY IF EXISTS "Service role full access on favorites" ON public.favorites;
CREATE POLICY "Service role full access on favorites"
  ON public.favorites
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

COMMIT;
