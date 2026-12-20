-- ============================================================================
-- Seller Mercado Pago Direct Order & Return Refund Verification System
-- Date: 2026-12-18
--
-- Security:
--   1. `seller_refund_verifications` stores single-use, payload-bound 6-digit
--      OTP challenges sent to the seller's email via SMTP2GO. Only salted
--      SHA-256 hashes are stored; RLS is enabled with ZERO client policies
--      (service-role only).
--   2. `return_refunds.return_request_id` becomes nullable so sellers can
--      execute verified Mercado Pago refunds directly from an order even when
--      no return_request exists, while preserving the single in-flight partial
--      unique index (`idx_return_refunds_single_in_flight_order`) and adding
--      direct-order idempotency protection.
-- ============================================================================

-- 1. Seller OTP verification challenges (bound to exact refund payload)
CREATE TABLE IF NOT EXISTS public.seller_refund_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  store_id UUID NULL REFERENCES public.stores(id) ON DELETE SET NULL,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  return_request_id UUID NULL REFERENCES public.return_requests(id) ON DELETE SET NULL,
  refund_type TEXT NOT NULL CHECK (refund_type IN ('full', 'partial')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  refund_plan JSONB NOT NULL DEFAULT '[]'::jsonb,
  reason TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  sent_to_email TEXT NOT NULL,
  attempts INT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INT NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ NULL,
  invalidated_at TIMESTAMPTZ NULL,
  ip_address TEXT NULL,
  user_agent TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.seller_refund_verifications IS
  'Single-use, payload-bound SMTP2GO email OTP challenges for seller-initiated Mercado Pago order/return refunds (service-role only).';

-- Ensure refund_plan exists even if the table was created by an earlier revision of this migration
ALTER TABLE public.seller_refund_verifications
  ADD COLUMN IF NOT EXISTS refund_plan JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.seller_refund_verifications ENABLE ROW LEVEL SECURITY;

-- Explicitly revoke direct access from client roles; only service_role interacts with this table.
REVOKE ALL ON TABLE public.seller_refund_verifications FROM PUBLIC;
REVOKE ALL ON TABLE public.seller_refund_verifications FROM anon;
REVOKE ALL ON TABLE public.seller_refund_verifications FROM authenticated;

CREATE INDEX IF NOT EXISTS idx_seller_refund_verifications_seller_order
  ON public.seller_refund_verifications (seller_user_id, order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_seller_refund_verifications_partner_order
  ON public.seller_refund_verifications (partner_id, order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_seller_refund_verifications_expires_at
  ON public.seller_refund_verifications (expires_at)
  WHERE consumed_at IS NULL AND invalidated_at IS NULL;

-- 2. Allow direct order refunds in return_refunds without requiring a return_request
ALTER TABLE public.return_refunds
  ALTER COLUMN return_request_id DROP NOT NULL;

-- Partial unique index for direct order refund idempotency (when return_request_id IS NULL)
CREATE UNIQUE INDEX IF NOT EXISTS idx_return_refunds_order_idempotency
  ON public.return_refunds (order_id, idempotency_key)
  WHERE return_request_id IS NULL AND idempotency_key IS NOT NULL;

-- Ensure RLS SELECT policy on return_refunds also covers direct order refunds (return_request_id IS NULL)
DROP POLICY IF EXISTS return_refunds_select_visible ON public.return_refunds;
CREATE POLICY return_refunds_select_visible
  ON public.return_refunds FOR SELECT
  USING (
    (
      return_request_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.return_requests rr
        WHERE rr.id = return_refunds.return_request_id
          AND (
            public.active_store_id() IS NULL
            OR rr.store_id = public.active_store_id()
          )
      )
    )
    OR (
      return_request_id IS NULL
      AND (
        EXISTS (
          SELECT 1 FROM public.orders o
          WHERE o.id = return_refunds.order_id
            AND o.buyer_id = (SELECT auth.uid())
        )
        OR EXISTS (
          SELECT 1 FROM public.partners p
          WHERE p.id = return_refunds.partner_id
            AND p.user_id = (SELECT auth.uid())
        )
        OR EXISTS (
          SELECT 1 FROM public.partner_users pu
          WHERE pu.partner_id = return_refunds.partner_id
            AND pu.user_id = (SELECT auth.uid())
            AND (
              public.active_store_id() IS NULL
              OR return_refunds.store_id = public.active_store_id()
            )
        )
      )
    )
  );
