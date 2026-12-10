-- ============================================================================
-- Migration: Scale-Ready Multi-Store Keyset & Trigram Search Indexes
-- Data: 2026-12-10
-- Objetivo:
--   1. Índices compostos multi-loja (partner_id, store_id, created_at DESC, id DESC)
--      para manter paginação keyset O(log N) em contas com múltiplas filiais.
--   2. Índices keyset para módulos recorrentes (planos e assinaturas).
--   3. Índices Trigram (GIN) para as novas buscas server-side (ILIKE '%termo%')
--      em rastreio, fornecedores, clientes, movimentações e planos recorrentes.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================================================
-- 1. KEYSET MULTI-LOJA (parciais onde store_id IS NOT NULL para menor tamanho)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_orders_partner_store_created_id_desc
  ON public.orders (partner_id, store_id, created_at DESC, id DESC)
  WHERE store_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_partner_store_created_id_desc
  ON public.transactions (partner_id, store_id, created_at DESC, id DESC)
  WHERE store_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_quotes_partner_store_created_id_desc
  ON public.quotes (partner_id, store_id, created_at DESC, id DESC)
  WHERE store_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_stock_movements_partner_store_created_id_desc
  ON public.stock_movements (partner_id, store_id, created_at DESC, id DESC)
  WHERE store_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cash_sessions_partner_store_opened_id_desc
  ON public.cash_sessions (partner_id, store_id, opened_at DESC, id DESC)
  WHERE store_id IS NOT NULL;

-- ============================================================================
-- 2. KEYSET PARA RECORRENTES (PLANOS E ASSINATURAS)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_recurring_plans_partner_created_id_desc
  ON public.recurring_plans (partner_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_recurring_subscriptions_partner_created_id_desc
  ON public.recurring_subscriptions (partner_id, created_at DESC, id DESC);

-- ============================================================================
-- 3. ÍNDICES TRIGRAM (GIN) PARA BUSCAS SERVER-SIDE DO ERP (ILIKE '%termo%')
-- ============================================================================

CREATE INDEX IF NOT EXISTS trgm_idx_order_shipments_tracking_number
  ON public.order_shipments USING gin (tracking_number gin_trgm_ops)
  WHERE tracking_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS trgm_idx_suppliers_cnpj
  ON public.suppliers USING gin (cnpj gin_trgm_ops)
  WHERE cnpj IS NOT NULL;

CREATE INDEX IF NOT EXISTS trgm_idx_suppliers_nome_fantasia
  ON public.suppliers USING gin (nome_fantasia gin_trgm_ops)
  WHERE nome_fantasia IS NOT NULL;

CREATE INDEX IF NOT EXISTS trgm_idx_customers_cnpj
  ON public.customers USING gin (cnpj gin_trgm_ops)
  WHERE cnpj IS NOT NULL;

CREATE INDEX IF NOT EXISTS trgm_idx_customers_nome_fantasia
  ON public.customers USING gin (nome_fantasia gin_trgm_ops)
  WHERE nome_fantasia IS NOT NULL;

CREATE INDEX IF NOT EXISTS trgm_idx_customers_razao_social
  ON public.customers USING gin (razao_social gin_trgm_ops)
  WHERE razao_social IS NOT NULL;

CREATE INDEX IF NOT EXISTS trgm_idx_stock_movements_reference_name
  ON public.stock_movements USING gin (reference_name gin_trgm_ops)
  WHERE reference_name IS NOT NULL;

CREATE INDEX IF NOT EXISTS trgm_idx_stock_movements_reason
  ON public.stock_movements USING gin (reason gin_trgm_ops)
  WHERE reason IS NOT NULL;

CREATE INDEX IF NOT EXISTS trgm_idx_recurring_plans_name
  ON public.recurring_plans USING gin (name gin_trgm_ops);
