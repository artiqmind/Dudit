-- 1) Entrega local desativada por padrão para novas configurações/contas.
-- 2) Estados atendidos pela transportadora (NULL = todos os estados).
-- 3) Deduplica métodos "Dinheiro" criados em duplicidade (trigger + app)
--    e garante no máximo um método cash por parceiro.
--    O padrão para novas contas passa a ser somente "Dinheiro" (aplicação).

BEGIN;

ALTER TABLE public.delivery_settings
  ADD COLUMN IF NOT EXISTS carrier_allowed_states TEXT[] NULL;

COMMENT ON COLUMN public.delivery_settings.carrier_allowed_states IS
  'UFs atendidas pela transportadora. NULL ou vazio = todos os estados.';

ALTER TABLE public.delivery_settings
  ALTER COLUMN is_delivery_enabled SET DEFAULT false;

-- Remove duplicatas de "Dinheiro" mantendo a mais relevante/antiga.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_prevent_cash_payment_method_delete'
      AND tgrelid = 'public.payment_methods'::regclass
  ) THEN
    ALTER TABLE public.payment_methods DISABLE TRIGGER trg_prevent_cash_payment_method_delete;
  END IF;
END $$;

WITH ranked AS (
  SELECT
    pm.id,
    row_number() OVER (
      PARTITION BY pm.partner_id
      ORDER BY
        COALESCE(pm.is_default, false) DESC,
        COALESCE(pm.is_active, false) DESC,
        pm.created_at ASC NULLS LAST,
        pm.id ASC
    ) AS rn
  FROM public.payment_methods pm
  WHERE COALESCE(pm.type, '') = 'cash'
     OR lower(COALESCE(pm.payment_type, '')) IN ('dinheiro', 'cash')
)
DELETE FROM public.payment_methods pm
USING ranked r
WHERE pm.id = r.id
  AND r.rn > 1;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_prevent_cash_payment_method_delete'
      AND tgrelid = 'public.payment_methods'::regclass
  ) THEN
    ALTER TABLE public.payment_methods ENABLE TRIGGER trg_prevent_cash_payment_method_delete;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_methods_one_cash_per_partner
  ON public.payment_methods (partner_id)
  WHERE (COALESCE(type, '') = 'cash' OR lower(COALESCE(payment_type, '')) IN ('dinheiro', 'cash'));

COMMIT;
