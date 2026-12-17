-- Fix account deletion FK blockers on auth.users:
-- 1. partner_referrals.referrer_user_id (was NOT NULL ON DELETE RESTRICT)
-- 2. referral_commissions.referrer_user_id (was NOT NULL ON DELETE RESTRICT)
-- 3. delivery_assignments.bonus_authorized_by (was ON DELETE NO ACTION)
-- Preserves historical/paid referral records while detaching deleted users cleanly.

BEGIN;

ALTER TABLE public.partner_referrals
  ALTER COLUMN referrer_user_id DROP NOT NULL;

ALTER TABLE public.partner_referrals
  DROP CONSTRAINT IF EXISTS partner_referrals_referrer_user_id_fkey,
  ADD CONSTRAINT partner_referrals_referrer_user_id_fkey
    FOREIGN KEY (referrer_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.referral_commissions
  ALTER COLUMN referrer_user_id DROP NOT NULL;

ALTER TABLE public.referral_commissions
  DROP CONSTRAINT IF EXISTS referral_commissions_referrer_user_id_fkey,
  ADD CONSTRAINT referral_commissions_referrer_user_id_fkey
    FOREIGN KEY (referrer_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.delivery_assignments
  DROP CONSTRAINT IF EXISTS delivery_assignments_bonus_authorized_by_fkey,
  ADD CONSTRAINT delivery_assignments_bonus_authorized_by_fkey
    FOREIGN KEY (bonus_authorized_by) REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.execute_account_deletion_db(
  p_user_id UUID,
  p_partner_id UUID
) RETURNS INT AS $$

DECLARE
  v_affected_rows INT := 0;
  v_temp_rows INT := 0;
  v_return_ids UUID[];
  v_appt_ids UUID[];
  v_rec_sub_ids UUID[];
  v_rec_plan_ids UUID[];
  v_quote_ids UUID[];
  v_err_msg TEXT;
  v_err_detail TEXT;
BEGIN
  -- Bypass protective triggers during account deletion
  PERFORM set_config('dudit.bypass_payment_method_guard', 'true', true);

  -- 1. Lock the account_deletions row to prevent concurrent worker execution
  PERFORM 1 FROM public.account_deletions
  WHERE user_id = p_user_id AND status != 'completed'
  FOR UPDATE;

  IF p_partner_id IS NOT NULL THEN
    -- A. Collect and delete Return Requests & related tables
    SELECT array_agg(id) INTO v_return_ids FROM public.return_requests WHERE partner_id = p_partner_id;

    IF v_return_ids IS NOT NULL AND array_length(v_return_ids, 1) > 0 THEN
      DELETE FROM public.return_evidence WHERE return_request_id = ANY(v_return_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;

      DELETE FROM public.return_items WHERE return_request_id = ANY(v_return_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;

      DELETE FROM public.audit_logs WHERE entity_type = 'return_request' AND entity_id = ANY(v_return_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    DELETE FROM public.return_messages WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    DELETE FROM public.return_notifications WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    DELETE FROM public.return_refunds WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    DELETE FROM public.return_requests WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    -- B. Collect and delete Appointments
    SELECT array_agg(id) INTO v_appt_ids FROM public.appointments WHERE partner_id = p_partner_id;
    IF v_appt_ids IS NOT NULL AND array_length(v_appt_ids, 1) > 0 THEN
      DELETE FROM public.appointment_items WHERE appointment_id = ANY(v_appt_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    DELETE FROM public.appointments WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    -- C. Collect and delete Customer Subscriptions / Plans
    DELETE FROM public.subscription_item_credit_ledger WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    DELETE FROM public.subscription_item_credits WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    SELECT array_agg(id) INTO v_rec_sub_ids FROM public.recurring_subscriptions WHERE partner_id = p_partner_id;
    IF v_rec_sub_ids IS NOT NULL AND array_length(v_rec_sub_ids, 1) > 0 THEN
      DELETE FROM public.recurring_subscription_items WHERE subscription_id = ANY(v_rec_sub_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    DELETE FROM public.recurring_subscriptions WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    SELECT array_agg(id) INTO v_rec_plan_ids FROM public.recurring_plans WHERE partner_id = p_partner_id;
    IF v_rec_plan_ids IS NOT NULL AND array_length(v_rec_plan_ids, 1) > 0 THEN
      DELETE FROM public.recurring_plan_items WHERE plan_id = ANY(v_rec_plan_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    DELETE FROM public.recurring_plans WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    -- D. Delete Store Credits
    DELETE FROM public.store_credits WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    -- E. Delete Quotes & Quote Items before Partner delete
    SELECT array_agg(id) INTO v_quote_ids FROM public.quotes WHERE partner_id = p_partner_id;
    IF v_quote_ids IS NOT NULL AND array_length(v_quote_ids, 1) > 0 THEN
      DELETE FROM public.quote_items WHERE quote_id = ANY(v_quote_ids);
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    END IF;

    DELETE FROM public.quotes WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    -- F. Delete Delivery Assignments of Partner
    DELETE FROM public.delivery_assignments WHERE partner_id = p_partner_id;
    GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
    v_affected_rows := v_affected_rows + v_temp_rows;

    -- G. Zero circular references
    UPDATE public.product_categories SET parent_id = NULL WHERE partner_id = p_partner_id;
    UPDATE public.financial_categories SET parent_id = NULL WHERE partner_id = p_partner_id;
    UPDATE public.service_categories SET parent_id = NULL WHERE partner_id = p_partner_id;

    -- H0. Detach retained orders from partner-owned entities before cascade deletes.
    -- Multiple ON DELETE SET NULL cascades (stores, customers, coupons) can otherwise
    -- re-check orders_store_id_fkey after the store row was already deleted.
    UPDATE public.orders o
    SET store_id = NULL,
        customer_id = NULL,
        partner_id = NULL,
        seller_partner_user_id = NULL,
        coupon_id = NULL
    WHERE o.partner_id = p_partner_id
       OR o.store_id IN (SELECT s.id FROM public.stores s WHERE s.partner_id = p_partner_id)
       OR o.customer_id IN (SELECT c.id FROM public.customers c WHERE c.partner_id = p_partner_id)
       OR o.seller_partner_user_id IN (SELECT pu.id FROM public.partner_users pu WHERE pu.partner_id = p_partner_id)
       OR o.coupon_id IN (SELECT cp.id FROM public.coupons cp WHERE cp.partner_id = p_partner_id);

    -- H. Delete Partner
    BEGIN
      DELETE FROM public.partners WHERE id = p_partner_id;
      GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
      v_affected_rows := v_affected_rows + v_temp_rows;
    EXCEPTION WHEN foreign_key_violation THEN
      GET STACKED DIAGNOSTICS v_err_msg = MESSAGE_TEXT, v_err_detail = PG_EXCEPTION_DETAIL;
      RAISE EXCEPTION 'Exclusão abortada: FK RESTRICT ativa detectada. Detalhe: %, Mensagem: %', v_err_detail, v_err_msg;
    END;
  END IF;

  -- 2. Detach user from any remaining staff / delivery assignments across other partners
  UPDATE public.appointments
  SET staff_partner_user_id = NULL
  WHERE staff_partner_user_id IN (SELECT id FROM public.partner_users WHERE user_id = p_user_id);

  UPDATE public.recurring_plan_items
  SET staff_partner_user_id = NULL
  WHERE staff_partner_user_id IN (SELECT id FROM public.partner_users WHERE user_id = p_user_id);

  UPDATE public.recurring_subscription_items
  SET staff_partner_user_id = NULL
  WHERE staff_partner_user_id IN (SELECT id FROM public.partner_users WHERE user_id = p_user_id);

  UPDATE public.delivery_assignments SET driver_id = NULL WHERE driver_id = p_user_id;
  UPDATE public.delivery_assignments SET assigned_by = NULL WHERE assigned_by = p_user_id;
  UPDATE public.delivery_assignments SET payment_confirmed_by = NULL WHERE payment_confirmed_by = p_user_id;
  UPDATE public.delivery_assignments SET bonus_authorized_by = NULL WHERE bonus_authorized_by = p_user_id;

  DELETE FROM public.delivery_drivers WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  -- 2.0. Detach referrer from partner_referrals & referral_commissions (preserving financial history)
  UPDATE public.partner_referrals
  SET referrer_user_id = NULL,
      status = 'revoked',
      revoked_at = COALESCE(revoked_at, now()),
      revoked_reason = COALESCE(revoked_reason, 'Conta do indicador excluída')
  WHERE referrer_user_id = p_user_id;

  UPDATE public.referral_commissions
  SET status = 'cancelled',
      payout_note = COALESCE(payout_note, 'Cancelada automaticamente: conta do indicador excluída'),
      updated_at = now()
  WHERE referrer_user_id = p_user_id
    AND status = 'pending';

  UPDATE public.referral_commissions
  SET referrer_user_id = NULL,
      updated_at = now()
  WHERE referrer_user_id = p_user_id;

  -- 2.1. Anonymize buyer return_requests across other partners
  UPDATE public.return_requests
  SET customer_user_id = NULL,
      customer_name_snapshot = '[CLIENTE ANONIMIZADO]',
      customer_email_snapshot = NULL
  WHERE customer_user_id = p_user_id;

  UPDATE public.return_requests
  SET created_by = NULL
  WHERE created_by = p_user_id;

  UPDATE public.return_requests
  SET updated_by = NULL
  WHERE updated_by = p_user_id;

  -- 3. Anonymize audit_logs and admin_audit_logs (runs as SECURITY DEFINER postgres)
  UPDATE public.audit_logs
  SET user_id = NULL,
      actor_user_id = NULL,
      actor_name = '[DADOS ANONIMIZADOS]',
      actor_email = NULL,
      change_lines = ARRAY['[DADOS ANONIMIZADOS - CONTA EXCLUÍDA]'],
      old_values = NULL,
      new_values = NULL,
      metadata = NULL
  WHERE user_id = p_user_id OR actor_user_id = p_user_id;

  IF p_partner_id IS NOT NULL THEN
    UPDATE public.audit_logs
    SET user_id = NULL,
        actor_user_id = NULL,
        partner_id = NULL,
        store_id = NULL,
        actor_name = '[DADOS ANONIMIZADOS]',
        actor_email = NULL,
        partner_name = NULL,
        store_name = NULL,
        change_lines = ARRAY['[DADOS ANONIMIZADOS - CONTA EXCLUÍDA]'],
        old_values = NULL,
        new_values = NULL,
        metadata = NULL
    WHERE partner_id = p_partner_id;
  END IF;

  UPDATE public.admin_audit_logs
  SET admin_user_id = NULL
  WHERE admin_user_id = p_user_id;

  -- 4. Delete User Addresses and Profiles
  DELETE FROM public.addresses WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  DELETE FROM public.user_profiles WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_temp_rows = ROW_COUNT;
  v_affected_rows := v_affected_rows + v_temp_rows;

  RETURN v_affected_rows;
END;

$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.execute_account_deletion_db(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.execute_account_deletion_db(UUID, UUID) TO service_role;

COMMIT;
