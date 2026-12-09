-- ============================================================================
-- Endurecimento (Fase 1) do Programa Indique e Ganhe
-- - Janela de carência de 15 dias (available_at) antes do repasse
-- - Revogação de vínculos fraudulentos (partner_referrals.status)
-- - Sinalização de fraude (fraud_flag / fraud_reason) e alerta de estorno pós-pago (clawback)
-- - Agregação exata no banco (sem truncamento por .limit())
-- ============================================================================

-- 1. Evolução de partner_referrals
ALTER TABLE public.partner_referrals
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'revoked')),
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz,
  ADD COLUMN IF NOT EXISTS revoked_by_admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS revoked_reason text,
  ADD COLUMN IF NOT EXISTS fraud_flag boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fraud_reason text;

CREATE INDEX IF NOT EXISTS idx_partner_referrals_referred_user_status
  ON public.partner_referrals (referred_user_id, status);

CREATE INDEX IF NOT EXISTS idx_partner_referrals_referrer_status
  ON public.partner_referrals (referrer_user_id, status, created_at DESC);

-- 2. Evolução de referral_commissions (carência 15d, flags de fraude e clawback)
ALTER TABLE public.referral_commissions
  ADD COLUMN IF NOT EXISTS available_at timestamptz,
  ADD COLUMN IF NOT EXISTS fraud_flag boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fraud_reason text,
  ADD COLUMN IF NOT EXISTS clawback_at timestamptz,
  ADD COLUMN IF NOT EXISTS clawback_reason text;

-- Backfill available_at para comissões já existentes (15 dias após criação)
UPDATE public.referral_commissions
SET available_at = created_at + interval '15 days'
WHERE available_at IS NULL;

ALTER TABLE public.referral_commissions
  ALTER COLUMN available_at SET DEFAULT (now() + interval '15 days'),
  ALTER COLUMN available_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_referral_commissions_referrer_status_available
  ON public.referral_commissions (referrer_user_id, status, available_at);

CREATE INDEX IF NOT EXISTS idx_referral_commissions_attention
  ON public.referral_commissions (referrer_user_id, created_at DESC)
  WHERE fraud_flag = true OR clawback_at IS NOT NULL;

-- 3. RPC de agregação exata para evitar totais errados quando passar de .limit()
CREATE OR REPLACE FUNCTION public.get_referral_commission_totals(
  p_referrer_user_id uuid DEFAULT NULL
)
RETURNS TABLE (
  referrer_user_id uuid,
  available_pending_amount numeric(12,2),
  maturing_pending_amount numeric(12,2),
  total_pending_amount numeric(12,2),
  paid_amount numeric(12,2),
  cancelled_amount numeric(12,2),
  clawback_amount numeric(12,2),
  available_pending_count bigint,
  maturing_pending_count bigint,
  flagged_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    rc.referrer_user_id,
    COALESCE(SUM(rc.commission_amount) FILTER (
      WHERE rc.status = 'pending' AND rc.available_at <= now() AND rc.fraud_flag = false
    ), 0)::numeric(12,2) AS available_pending_amount,
    COALESCE(SUM(rc.commission_amount) FILTER (
      WHERE rc.status = 'pending' AND (rc.available_at > now() OR rc.fraud_flag = true)
    ), 0)::numeric(12,2) AS maturing_pending_amount,
    COALESCE(SUM(rc.commission_amount) FILTER (
      WHERE rc.status = 'pending'
    ), 0)::numeric(12,2) AS total_pending_amount,
    COALESCE(SUM(rc.commission_amount) FILTER (
      WHERE rc.status = 'paid'
    ), 0)::numeric(12,2) AS paid_amount,
    COALESCE(SUM(rc.commission_amount) FILTER (
      WHERE rc.status = 'cancelled'
    ), 0)::numeric(12,2) AS cancelled_amount,
    COALESCE(SUM(rc.commission_amount) FILTER (
      WHERE rc.status = 'paid' AND rc.clawback_at IS NOT NULL
    ), 0)::numeric(12,2) AS clawback_amount,
    COUNT(*) FILTER (
      WHERE rc.status = 'pending' AND rc.available_at <= now() AND rc.fraud_flag = false
    ) AS available_pending_count,
    COUNT(*) FILTER (
      WHERE rc.status = 'pending' AND (rc.available_at > now() OR rc.fraud_flag = true)
    ) AS maturing_pending_count,
    COUNT(*) FILTER (
      WHERE rc.fraud_flag = true OR rc.clawback_at IS NOT NULL
    ) AS flagged_count
  FROM public.referral_commissions rc
  WHERE p_referrer_user_id IS NULL OR rc.referrer_user_id = p_referrer_user_id
  GROUP BY rc.referrer_user_id;
$$;

REVOKE ALL ON FUNCTION public.get_referral_commission_totals(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_referral_commission_totals(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.get_referral_commission_totals(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_referral_commission_totals(uuid) TO service_role;
