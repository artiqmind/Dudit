-- =============================================================================
-- Migration: 20261209_buyer_abuse_score.sql
-- Proteção anti-abuso para vendedores honestos: perfil de risco do comprador
-- (ocorrências abusivas/rejeitadas + chargebacks em pedidos com OTP confirmado)
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.get_buyer_abuse_profile(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_total_orders INTEGER := 0;
  v_total_returns INTEGER := 0;
  v_rejected_returns INTEGER := 0;
  v_abuse_reports INTEGER := 0;
  v_chargebacks_after_otp INTEGER := 0;
  v_score INTEGER := 0;
  v_risk_level TEXT := 'low';
BEGIN
  SELECT count(*)::INTEGER INTO v_total_orders
  FROM public.orders o
  WHERE o.buyer_id = p_user_id
    AND o.created_at > NOW() - INTERVAL '180 days';

  SELECT
    count(*)::INTEGER,
    count(*) FILTER (WHERE rr.status = 'REJECTED')::INTEGER
  INTO v_total_returns, v_rejected_returns
  FROM public.return_requests rr
  WHERE (rr.customer_user_id = p_user_id OR rr.customer_id = p_user_id)
    AND rr.deleted_at IS NULL
    AND rr.created_at > NOW() - INTERVAL '180 days';

  SELECT count(*)::INTEGER INTO v_abuse_reports
  FROM public.reports r
  WHERE r.reason_code = 'return_abuse'
    AND r.created_at > NOW() - INTERVAL '180 days'
    AND EXISTS (
      SELECT 1 FROM public.return_requests rr
      WHERE rr.id = r.target_id
        AND (rr.customer_user_id = p_user_id OR rr.customer_id = p_user_id)
    );

  SELECT count(*)::INTEGER INTO v_chargebacks_after_otp
  FROM public.payment_chargebacks pc
  JOIN public.orders o ON o.id = pc.order_id
  JOIN public.order_delivery_otps otp ON otp.order_id = o.id AND otp.confirmed_at IS NOT NULL
  WHERE o.buyer_id = p_user_id
    AND pc.created_at > NOW() - INTERVAL '180 days';

  v_score := LEAST(
    100,
    (v_rejected_returns * 15)
    + (v_abuse_reports * 25)
    + (v_chargebacks_after_otp * 40)
    + CASE WHEN v_total_orders >= 3 AND (v_total_returns::NUMERIC / GREATEST(1, v_total_orders)::NUMERIC) > 0.5 THEN 20 ELSE 0 END
  );

  IF v_score >= 60 THEN
    v_risk_level := 'high';
  ELSIF v_score >= 30 THEN
    v_risk_level := 'medium';
  ELSE
    v_risk_level := 'low';
  END IF;

  RETURN jsonb_build_object(
    'user_id', p_user_id,
    'window_days', 180,
    'total_orders', v_total_orders,
    'total_returns', v_total_returns,
    'rejected_returns', v_rejected_returns,
    'abuse_reports', v_abuse_reports,
    'chargebacks_after_otp', v_chargebacks_after_otp,
    'abuse_score', v_score,
    'risk_level', v_risk_level
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_buyer_abuse_profile(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_buyer_abuse_profile(UUID) TO service_role;

COMMIT;
