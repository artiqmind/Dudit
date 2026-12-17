-- =============================================================================
-- Migration: 20261217_default_receipt_sections_off.sql
-- Altera o padrão dos blocos opcionais do recibo para desativado:
--   - Termo de recebimento + assinatura do cliente (receipt_show_acknowledgment)
--   - Resumo da política de trocas (receipt_show_policy_block)
-- Configurações já salvas explicitamente pelos parceiros são preservadas.
-- =============================================================================

BEGIN;

ALTER TABLE public.partner_return_policies
  ALTER COLUMN receipt_show_policy_block SET DEFAULT FALSE,
  ALTER COLUMN receipt_show_acknowledgment SET DEFAULT FALSE;

CREATE OR REPLACE FUNCTION public.build_return_policy_snapshot(p_partner_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_policy public.partner_return_policies%ROWTYPE;
  v_store_name TEXT;
BEGIN
  SELECT s.name INTO v_store_name
  FROM public.stores s
  WHERE s.partner_id = p_partner_id
  ORDER BY s.created_at ASC
  LIMIT 1;

  SELECT * INTO v_policy
  FROM public.partner_return_policies
  WHERE partner_id = p_partner_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'version', 1,
      'captured_at', NOW(),
      'partner_id', p_partner_id,
      'store_name', v_store_name,
      'legal_reference', jsonb_build_object(
        'online_regret_days', 7,
        'durable_product_days', 90,
        'non_durable_product_days', 30
      ),
      'commercial', jsonb_build_object(
        'accepts_size_exchange', TRUE,
        'accepts_color_exchange', TRUE,
        'accepts_store_credit', TRUE,
        'store_credit_validity_days', 180,
        'accepts_in_person_return', TRUE,
        'accepts_shipping_return', TRUE,
        'shipping_payer', 'case_by_case',
        'commercial_deadline_days', 30,
        'additional_warranty_days', 0
      ),
      'full_policy_text', public.default_return_policy_text(v_store_name),
      'receipt_message', NULL,
      'receipt_show_policy_block', FALSE,
      'receipt_show_acknowledgment', FALSE,
      'sla_response_days', 2,
      'sla_unit', 'business_days'
    );
  END IF;

  RETURN jsonb_build_object(
    'version', 1,
    'captured_at', NOW(),
    'partner_id', p_partner_id,
    'store_name', v_store_name,
    'legal_reference', jsonb_build_object(
      'online_regret_days', 7,
      'durable_product_days', 90,
      'non_durable_product_days', 30
    ),
    'commercial', jsonb_build_object(
      'accepts_size_exchange', v_policy.accepts_size_exchange,
      'accepts_color_exchange', v_policy.accepts_color_exchange,
      'accepts_store_credit', v_policy.accepts_store_credit,
      'store_credit_validity_days', COALESCE(v_policy.store_credit_validity_days, 180),
      'accepts_in_person_return', v_policy.accepts_in_person_return,
      'accepts_shipping_return', v_policy.accepts_shipping_return,
      'shipping_payer', v_policy.shipping_payer,
      'commercial_deadline_days', v_policy.commercial_deadline_days,
      'additional_warranty_days', v_policy.additional_warranty_days
    ),
    'full_policy_text', COALESCE(NULLIF(TRIM(v_policy.full_policy_text), ''), public.default_return_policy_text(v_store_name)),
    'receipt_message', v_policy.receipt_message,
    'receipt_show_policy_block', COALESCE(v_policy.receipt_show_policy_block, FALSE),
    'receipt_show_acknowledgment', COALESCE(v_policy.receipt_show_acknowledgment, FALSE),
    'sla_response_days', 2,
    'sla_unit', 'business_days'
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.build_return_policy_snapshot(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.build_return_policy_snapshot(UUID) TO service_role;

COMMIT;
