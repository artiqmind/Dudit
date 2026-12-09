-- =============================================================================
-- Migration: 20261209_payment_chargebacks_and_dossier.sql
-- Tabela de rastreamento de chargebacks do Mercado Pago para defesa do vendedor
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.payment_chargebacks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  store_id UUID NULL REFERENCES public.stores(id) ON DELETE SET NULL,
  order_id UUID NULL REFERENCES public.orders(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'mercadopago',
  mp_chargeback_id TEXT NOT NULL,
  mp_payment_id TEXT NULL,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'BRL',
  status TEXT NOT NULL DEFAULT 'open',
  coverage_applied BOOLEAN NOT NULL DEFAULT FALSE,
  documentation_required BOOLEAN NOT NULL DEFAULT TRUE,
  documentation_status TEXT NULL,
  documentation_deadline TIMESTAMPTZ NULL,
  reason TEXT NULL,
  raw_payload JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, mp_chargeback_id)
);

CREATE INDEX IF NOT EXISTS idx_payment_chargebacks_order_id
  ON public.payment_chargebacks (order_id)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payment_chargebacks_partner_status
  ON public.payment_chargebacks (partner_id, status, created_at DESC);

ALTER TABLE public.payment_chargebacks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payment_chargebacks_service_role" ON public.payment_chargebacks;
CREATE POLICY "payment_chargebacks_service_role"
  ON public.payment_chargebacks
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "payment_chargebacks_partner_select" ON public.payment_chargebacks;
CREATE POLICY "payment_chargebacks_partner_select"
  ON public.payment_chargebacks
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.partner_users pu
      WHERE pu.partner_id = payment_chargebacks.partner_id
        AND pu.user_id = (SELECT auth.uid())
    )
  );

COMMIT;
