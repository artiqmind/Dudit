-- ============================================================================
-- Super-Admin Mercado Pago Return Refund Verification & Audit Metadata
-- Date: 2026-12-17
--
-- Security:
--   1. `admin_refund_verifications` stores single-use, payload-bound OTP
--      challenges sent via Cloudflare Email Sending. Only SHA-256 hashes are
--      stored; RLS is enabled with ZERO policies for anon/authenticated
--      (service-role only).
--   2. `return_refunds` receives provenance metadata (`initiated_by_role`,
--      `admin_reason`, `mp_refund_status`) and a partial unique index
--      preventing concurrent in-flight Mercado Pago refunds on the same order.
-- ============================================================================

-- 1. Super-Admin OTP verification challenges (bound to exact refund payload)
CREATE TABLE IF NOT EXISTS public.admin_refund_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  return_request_id UUID NOT NULL REFERENCES public.return_requests(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  refund_type TEXT NOT NULL CHECK (refund_type IN ('full', 'partial')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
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

COMMENT ON TABLE public.admin_refund_verifications IS
  'Single-use, payload-bound email OTP challenges for Super-Admin Mercado Pago return refunds (service-role only).';

ALTER TABLE public.admin_refund_verifications ENABLE ROW LEVEL SECURITY;

-- Explicitly revoke direct access from client roles; only service_role interacts with this table.
REVOKE ALL ON TABLE public.admin_refund_verifications FROM PUBLIC;
REVOKE ALL ON TABLE public.admin_refund_verifications FROM anon;
REVOKE ALL ON TABLE public.admin_refund_verifications FROM authenticated;

CREATE INDEX IF NOT EXISTS idx_admin_refund_verifications_admin_return
  ON public.admin_refund_verifications (admin_user_id, return_request_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_refund_verifications_expires_at
  ON public.admin_refund_verifications (expires_at)
  WHERE consumed_at IS NULL AND invalidated_at IS NULL;

-- 2. Provenance & anti-double-refund guard on return_refunds
ALTER TABLE public.return_refunds
  ADD COLUMN IF NOT EXISTS initiated_by_role TEXT NOT NULL DEFAULT 'seller';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.return_refunds'::regclass
      AND conname = 'return_refunds_initiated_by_role_check'
  ) THEN
    ALTER TABLE public.return_refunds
      ADD CONSTRAINT return_refunds_initiated_by_role_check
      CHECK (initiated_by_role IN ('seller', 'dudit_super_admin'));
  END IF;
END $$;

ALTER TABLE public.return_refunds
  ADD COLUMN IF NOT EXISTS admin_reason TEXT NULL;

ALTER TABLE public.return_refunds
  ADD COLUMN IF NOT EXISTS mp_refund_status TEXT NULL;

-- Partial unique index: at most ONE in-flight refund without an assigned mp_refund_id
-- per order at any given instant. Prevents race conditions / double-click duplicate MP calls.
CREATE UNIQUE INDEX IF NOT EXISTS idx_return_refunds_single_in_flight_order
  ON public.return_refunds (order_id)
  WHERE status = 'PROCESSING' AND mp_refund_id IS NULL;
