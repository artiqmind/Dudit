-- =============================================================================
-- Migration: 20261209_pickup_and_service_otps.sql
-- 1. Amplia order_delivery_otps.delivery_mode para suportar retirada ('pickup')
-- 2. Cria appointment_confirmation_otps (espelho do padrão de 6 dígitos)
--    + RPC atômica verify_and_consume_appointment_otp
-- =============================================================================

BEGIN;

-- 1. Permitir 'pickup' em order_delivery_otps.delivery_mode
ALTER TABLE public.order_delivery_otps
  DROP CONSTRAINT IF EXISTS order_delivery_otps_delivery_mode_check;

ALTER TABLE public.order_delivery_otps
  ADD CONSTRAINT order_delivery_otps_delivery_mode_check
  CHECK (delivery_mode IN ('dudit_platform', 'store_internal', 'pickup'));

-- 1b. Padronizar threshold padrão de OTP (entrega própria e retirada paga online) para R$ 200,00
ALTER TABLE public.delivery_settings
  ALTER COLUMN otp_min_order_amount SET DEFAULT 200.00;

UPDATE public.delivery_settings
SET otp_min_order_amount = 200.00
WHERE otp_min_order_amount IS NULL OR otp_min_order_amount = 500.00;

-- 2. Tabela de códigos de confirmação para serviços agendados pagos online
CREATE TABLE IF NOT EXISTS public.appointment_confirmation_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  partner_id uuid NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  salt text NOT NULL,
  encrypted_code text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  locked_until timestamptz NULL,
  expires_at timestamptz NOT NULL,
  confirmed_at timestamptz NULL,
  confirmed_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  invalidated_at timestamptz NULL,
  invalidation_reason text NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_active_appointment_confirmation_otp
  ON public.appointment_confirmation_otps (appointment_id)
  WHERE confirmed_at IS NULL AND invalidated_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_appointment_confirmation_otps_appointment_id
  ON public.appointment_confirmation_otps (appointment_id);

CREATE INDEX IF NOT EXISTS idx_appointment_confirmation_otps_partner_id
  ON public.appointment_confirmation_otps (partner_id);

ALTER TABLE public.appointment_confirmation_otps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "appointment_confirmation_otps_service_role" ON public.appointment_confirmation_otps;
CREATE POLICY "appointment_confirmation_otps_service_role"
  ON public.appointment_confirmation_otps
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 3. RPC atômica de verificação e consumo do código de conclusão de serviço
CREATE OR REPLACE FUNCTION public.verify_and_consume_appointment_otp(
  p_appointment_id uuid,
  p_code_hash text,
  p_confirmed_by uuid,
  p_max_attempts int DEFAULT 5
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_otp public.appointment_confirmation_otps%ROWTYPE;
  v_now timestamptz := now();
  v_new_attempts int;
BEGIN
  SELECT * INTO v_otp
  FROM public.appointment_confirmation_otps
  WHERE appointment_id = p_appointment_id
    AND confirmed_at IS NULL
    AND invalidated_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    IF EXISTS (
      SELECT 1 FROM public.appointment_confirmation_otps
      WHERE appointment_id = p_appointment_id AND confirmed_at IS NOT NULL
    ) THEN
      RETURN jsonb_build_object(
        'success', true,
        'already_confirmed', true,
        'message', 'Serviço já confirmado com código anteriormente.'
      );
    END IF;

    RETURN jsonb_build_object(
      'success', false,
      'code', 'OTP_NOT_FOUND',
      'message', 'Código de confirmação do serviço não encontrado ou inválido.'
    );
  END IF;

  IF v_otp.locked_until IS NOT NULL AND v_otp.locked_until > v_now THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'OTP_LOCKED',
      'message', 'Muitas tentativas incorretas. Aguarde alguns minutos antes de tentar novamente.'
    );
  END IF;

  IF v_otp.expires_at <= v_now THEN
    UPDATE public.appointment_confirmation_otps
    SET invalidated_at = v_now,
        invalidation_reason = 'expired',
        updated_at = v_now
    WHERE id = v_otp.id;

    RETURN jsonb_build_object(
      'success', false,
      'code', 'OTP_EXPIRED',
      'message', 'O código de confirmação do serviço expirou.'
    );
  END IF;

  IF v_otp.code_hash = p_code_hash THEN
    UPDATE public.appointment_confirmation_otps
    SET confirmed_at = v_now,
        confirmed_by = p_confirmed_by,
        updated_at = v_now
    WHERE id = v_otp.id;

    RETURN jsonb_build_object(
      'success', true,
      'already_confirmed', false,
      'confirmed_at', v_now,
      'message', 'Serviço confirmado com sucesso.'
    );
  END IF;

  v_new_attempts := v_otp.attempts + 1;
  IF v_new_attempts >= GREATEST(1, COALESCE(p_max_attempts, v_otp.max_attempts, 5)) THEN
    UPDATE public.appointment_confirmation_otps
    SET attempts = v_new_attempts,
        locked_until = v_now + interval '15 minutes',
        updated_at = v_now
    WHERE id = v_otp.id;

    RETURN jsonb_build_object(
      'success', false,
      'code', 'OTP_LOCKED',
      'remaining_attempts', 0,
      'message', 'Limite de tentativas atingido. Tente novamente em 15 minutos.'
    );
  END IF;

  UPDATE public.appointment_confirmation_otps
  SET attempts = v_new_attempts,
      updated_at = v_now
  WHERE id = v_otp.id;

  RETURN jsonb_build_object(
    'success', false,
    'code', 'OTP_INVALID',
    'remaining_attempts', GREATEST(0, COALESCE(p_max_attempts, v_otp.max_attempts, 5) - v_new_attempts),
    'message', 'Código de confirmação incorreto.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_and_consume_appointment_otp(uuid, text, uuid, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_and_consume_appointment_otp(uuid, text, uuid, int) TO service_role;

COMMIT;
