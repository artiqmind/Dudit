-- Phase 3.5 Security Hardening Migration (2026-12-24)
-- 1. Enforce DB-level Delivery OTP verification inside `transition_delivery_assignment` when transitioning to `delivered`.
-- 2. Enforce active assignment status, tenant binding, compatible order situation, and monotonic paid_amount in `confirm_driver_payment`.
-- 3. Create atomic, lock-protected, idempotent `claim_coupon_usage` and `claim_promotion_usage` RPCs (service_role only).
-- 4. Revoke `EXECUTE` on legacy stub `process_due_recurring_transactions` from PUBLIC/anon/authenticated.

CREATE OR REPLACE FUNCTION public.transition_delivery_assignment(
  p_assignment_id uuid,
  p_next_status text,
  p_failure_reason text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_assignment public.delivery_assignments%ROWTYPE;
  v_now timestamptz := now();
  v_allowed boolean := false;
  v_order_delivery_status text;
  v_delivery_status text;
  v_driver_name text;
  v_partner_user_id uuid;
  v_has_unconfirmed_otp boolean := false;
BEGIN
  SELECT * INTO v_assignment
  FROM public.delivery_assignments da
  WHERE da.id = p_assignment_id
    AND da.driver_id = v_user
  FOR UPDATE;

  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.delivery_drivers dd
    WHERE dd.user_id = v_user AND dd.is_active = true
  ) THEN
    RAISE EXCEPTION 'delivery_assignment_not_owned';
  END IF;

  IF v_assignment.status = 'cancelled' THEN
    RAISE EXCEPTION 'delivery_assignment_cancelled';
  END IF;

  -- Lookup partner_users.id for this driver
  SELECT pu.id INTO v_partner_user_id
  FROM public.partner_users pu
  WHERE pu.user_id = v_user AND pu.partner_id = v_assignment.partner_id
  LIMIT 1;

  -- Se a entrega no ERP foi atribuída a outro entregador (equipe/próprio)
  IF v_assignment.delivery_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.deliveries d
      WHERE d.id = v_assignment.delivery_id
        AND d.delivery_person_id IS NOT NULL
        AND v_partner_user_id IS NOT NULL
        AND d.delivery_person_id <> v_partner_user_id
    ) THEN
      UPDATE public.delivery_assignments
      SET status = 'cancelled', cancelled_at = v_now, updated_at = v_now
      WHERE delivery_id = v_assignment.delivery_id;

      RAISE EXCEPTION 'delivery_reassigned_to_team_driver';
    END IF;
  END IF;

  SELECT COALESCE(up.full_name, 'Entregador')
  INTO v_driver_name
  FROM public.user_profiles up
  WHERE up.user_id = v_user;

  IF p_next_status = 'accepted' AND v_assignment.status IN ('assigned', 'available', 'requested') THEN v_allowed := true; END IF;
  IF p_next_status = 'picked_up' AND v_assignment.status = 'accepted' THEN v_allowed := true; END IF;
  IF p_next_status = 'out_for_delivery' AND v_assignment.status = 'picked_up' THEN v_allowed := true; END IF;
  IF p_next_status = 'delivered' AND v_assignment.status = 'out_for_delivery' THEN v_allowed := true; END IF;
  IF p_next_status = 'failed' AND v_assignment.status IN ('assigned', 'accepted', 'picked_up', 'out_for_delivery') THEN v_allowed := true; END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'delivery_assignment_invalid_transition';
  END IF;

  IF p_next_status = 'failed' AND NULLIF(trim(COALESCE(p_failure_reason, '')), '') IS NULL THEN
    RAISE EXCEPTION 'delivery_failure_reason_required';
  END IF;

  -- SECURITY: Block PostgREST direct bypass of Delivery OTP verification.
  -- If any order linked to this assignment has an active unconfirmed OTP, block transition to 'delivered'.
  IF p_next_status = 'delivered' THEN
    IF v_assignment.delivery_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.delivery_orders do_item
        JOIN public.order_delivery_otps otp ON otp.order_id = do_item.order_id
        WHERE do_item.delivery_id = v_assignment.delivery_id
          AND otp.confirmed_at IS NULL
          AND otp.invalidated_at IS NULL
          AND otp.expires_at > v_now
      ) INTO v_has_unconfirmed_otp;
    ELSIF v_assignment.order_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.order_delivery_otps otp
        WHERE otp.order_id = v_assignment.order_id
          AND otp.confirmed_at IS NULL
          AND otp.invalidated_at IS NULL
          AND otp.expires_at > v_now
      ) INTO v_has_unconfirmed_otp;
    END IF;

    IF v_has_unconfirmed_otp THEN
      RAISE EXCEPTION 'delivery_otp_required' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  v_order_delivery_status := CASE p_next_status
    WHEN 'out_for_delivery' THEN 'sent'
    WHEN 'delivered' THEN 'delivered'
    WHEN 'failed' THEN 'delivery_failed'
    ELSE 'preparing'
  END;

  v_delivery_status := CASE p_next_status
    WHEN 'out_for_delivery' THEN 'sent'
    WHEN 'delivered' THEN 'delivered'
    WHEN 'failed' THEN 'delivery_failed'
    ELSE 'preparing'
  END;

  IF v_assignment.delivery_id IS NOT NULL THEN
    UPDATE public.delivery_assignments
    SET status = p_next_status,
        accepted_at = CASE WHEN p_next_status = 'accepted' THEN v_now ELSE accepted_at END,
        picked_up_at = CASE WHEN p_next_status = 'picked_up' THEN v_now ELSE picked_up_at END,
        out_for_delivery_at = CASE WHEN p_next_status = 'out_for_delivery' THEN v_now ELSE out_for_delivery_at END,
        completed_at = CASE WHEN p_next_status = 'delivered' THEN v_now ELSE completed_at END,
        failed_at = CASE WHEN p_next_status = 'failed' THEN v_now ELSE failed_at END,
        failure_reason = CASE WHEN p_next_status = 'failed' THEN trim(p_failure_reason) ELSE failure_reason END,
        updated_at = v_now
    WHERE delivery_id = v_assignment.delivery_id
      AND driver_id = v_user;

    UPDATE public.deliveries
    SET status = v_delivery_status,
        started_at = CASE WHEN p_next_status IN ('out_for_delivery', 'delivered') THEN COALESCE(started_at, v_now) ELSE started_at END,
        departure_time = CASE WHEN p_next_status IN ('out_for_delivery', 'delivered') THEN COALESCE(departure_time, v_now) ELSE departure_time END,
        delivered_at = CASE WHEN p_next_status = 'delivered' THEN v_now ELSE delivered_at END,
        completed_at = CASE WHEN p_next_status = 'delivered' THEN v_now ELSE completed_at END
    WHERE id = v_assignment.delivery_id AND partner_id = v_assignment.partner_id;

    UPDATE public.delivery_orders
    SET status = v_delivery_status,
        delivered_at = CASE WHEN p_next_status = 'delivered' THEN v_now ELSE delivered_at END
    WHERE delivery_id = v_assignment.delivery_id;

    UPDATE public.orders
    SET delivery_status = v_order_delivery_status,
        delivery_departure_at = CASE
          WHEN p_next_status IN ('out_for_delivery', 'delivered')
            THEN COALESCE(delivery_departure_at, v_now)
          ELSE delivery_departure_at
        END,
        delivery_arrived_at = CASE WHEN p_next_status = 'delivered' THEN v_now ELSE delivery_arrived_at END,
        delivery_completed_at = CASE WHEN p_next_status = 'delivered' THEN v_now ELSE delivery_completed_at END
    WHERE id IN (
      SELECT do_item.order_id FROM public.delivery_orders do_item WHERE do_item.delivery_id = v_assignment.delivery_id
    ) AND partner_id = v_assignment.partner_id;
  ELSE
    UPDATE public.delivery_assignments
    SET status = p_next_status,
        accepted_at = CASE WHEN p_next_status = 'accepted' THEN v_now ELSE accepted_at END,
        picked_up_at = CASE WHEN p_next_status = 'picked_up' THEN v_now ELSE picked_up_at END,
        out_for_delivery_at = CASE WHEN p_next_status = 'out_for_delivery' THEN v_now ELSE out_for_delivery_at END,
        completed_at = CASE WHEN p_next_status = 'delivered' THEN v_now ELSE completed_at END,
        failed_at = CASE WHEN p_next_status = 'failed' THEN v_now ELSE failed_at END,
        failure_reason = CASE WHEN p_next_status = 'failed' THEN trim(p_failure_reason) ELSE failure_reason END,
        updated_at = v_now
    WHERE id = v_assignment.id;

    UPDATE public.orders
    SET delivery_status = v_order_delivery_status,
        delivery_departure_at = CASE
          WHEN p_next_status IN ('out_for_delivery', 'delivered')
            THEN COALESCE(delivery_departure_at, v_now)
          ELSE delivery_departure_at
        END,
        delivery_arrived_at = CASE WHEN p_next_status = 'delivered' THEN v_now ELSE delivery_arrived_at END,
        delivery_completed_at = CASE WHEN p_next_status = 'delivered' THEN v_now ELSE delivery_completed_at END
    WHERE id = v_assignment.order_id AND partner_id = v_assignment.partner_id;
  END IF;

  INSERT INTO public.audit_logs (
    table_name, action, user_id, actor_user_id, partner_id,
    entity_type, entity_id, action_type, change_lines, metadata, source
  ) VALUES (
    'delivery_assignments', 'DELIVERY_STATUS_CHANGED', v_user, v_user, v_assignment.partner_id,
    'delivery_assignment', v_assignment.id, 'delivery_status_changed',
    ARRAY['Status alterado para: ' || p_next_status],
    jsonb_build_object(
      'order_id', v_assignment.order_id,
      'delivery_id', v_assignment.delivery_id,
      'from_status', v_assignment.status,
      'to_status', p_next_status,
      'driver_name', v_driver_name,
      'failure_reason', p_failure_reason
    ),
    'delivery_driver_app'
  );

  RETURN jsonb_build_object(
    'success', true,
    'assignment_id', v_assignment.id,
    'new_status', p_next_status,
    'message', 'Status atualizado com sucesso'
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_driver_payment(
  p_assignment_id uuid,
  p_payment_method text,
  p_amount_received numeric DEFAULT NULL::numeric,
  p_installments integer DEFAULT 1,
  p_payment_method_id uuid DEFAULT NULL::uuid,
  p_note text DEFAULT NULL::text,
  p_order_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_assignment public.delivery_assignments%ROWTYPE;
  v_user uuid := auth.uid();
  v_now timestamptz := now();
  v_target_order_id uuid;
  v_order public.orders%ROWTYPE;
  v_amount_received numeric;
  v_situation text;
  v_order_total numeric;
  v_note_text text := trim(COALESCE(p_note, ''));
  v_payment_method_normalized text := trim(COALESCE(p_payment_method, 'Não informado'));
  v_breakdown jsonb;
BEGIN
  -- 1. Busca a assignment e verifica ownership + estado ativo
  SELECT * INTO v_assignment
  FROM public.delivery_assignments da
  WHERE da.id = p_assignment_id AND da.driver_id = v_user
  FOR UPDATE;

  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.delivery_drivers dd
    WHERE dd.user_id = v_user AND dd.is_active = true
  ) THEN
    RAISE EXCEPTION 'delivery_assignment_not_owned';
  END IF;

  -- SECURITY: Only allow payment confirmation on active delivery assignments
  IF v_assignment.status NOT IN ('assigned', 'accepted', 'picked_up', 'out_for_delivery', 'arrived') THEN
    RAISE EXCEPTION 'delivery_assignment_not_active';
  END IF;

  -- 2. Determina o pedido específico (caso seja rota com múltiplos pedidos)
  IF p_order_id IS NOT NULL THEN
    IF p_order_id != v_assignment.order_id THEN
      IF v_assignment.delivery_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.delivery_orders do2
        WHERE do2.delivery_id = v_assignment.delivery_id AND do2.order_id = p_order_id
      ) THEN
        RAISE EXCEPTION 'order_not_in_delivery_assignment';
      END IF;
    END IF;
    v_target_order_id := p_order_id;
  ELSE
    v_target_order_id := v_assignment.order_id;
  END IF;

  -- 3. Busca o pedido específico com lock e vínculo estrito ao partner_id da assignment
  SELECT * INTO v_order
  FROM public.orders o
  WHERE o.id = v_target_order_id
    AND o.partner_id = v_assignment.partner_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'delivery_payment_confirmation_not_applicable';
  END IF;

  -- SECURITY: Block overwriting already-paid, cancelled, or refunded orders
  IF lower(COALESCE(v_order.situation, '')) NOT IN (
    'pending', 'unpaid', 'awaiting_payment', 'not_paid', 'partially_paid', 'in_process', 'awaiting_pickup_payment'
  ) THEN
    RAISE EXCEPTION 'order_situation_not_payable';
  END IF;

  -- 4. Calcula valores
  v_order_total := COALESCE(v_order.total_amount, 0);
  v_amount_received := COALESCE(p_amount_received, v_order_total);

  IF v_amount_received > v_order_total THEN
    v_amount_received := v_order_total;
  END IF;

  -- SECURITY: Prevent downgrading/reducing already paid_amount
  IF v_amount_received < COALESCE(v_order.paid_amount, 0) THEN
    RAISE EXCEPTION 'cannot_decrease_paid_amount';
  END IF;

  IF v_amount_received >= v_order_total - 0.01 THEN
    v_situation := 'paid';
  ELSIF v_amount_received > 0.01 THEN
    v_situation := 'partially_paid';
  ELSE
    RAISE EXCEPTION 'invalid_payment_amount';
  END IF;

  -- 5. Preserva ou monta o payment_breakdown
  IF v_order.payment_breakdown IS NOT NULL AND jsonb_typeof(v_order.payment_breakdown) = 'array' AND jsonb_array_length(v_order.payment_breakdown) > 0 THEN
    v_breakdown := v_order.payment_breakdown;
  ELSE
    v_breakdown := jsonb_build_array(
      jsonb_build_object(
        'method', v_payment_method_normalized,
        'amount', v_order_total,
        'effectiveAmount', v_amount_received,
        'amountReceived', v_amount_received,
        'paymentMethodId', p_payment_method_id,
        'installmentNumber', COALESCE(p_installments, 1),
        'adjustmentType', 'none',
        'adjustmentPercent', 0,
        'adjustmentAmount', 0
      )
    );
  END IF;

  -- 6. Atualiza o pedido específico
  UPDATE public.orders
  SET payment_method = COALESCE(NULLIF(v_order.payment_method, ''), v_payment_method_normalized),
      paid_amount = v_amount_received,
      amount_paid = v_amount_received,
      paid_at = CASE WHEN v_situation = 'paid' THEN COALESCE(paid_at, v_now) ELSE paid_at END,
      situation = v_situation,
      payment_breakdown = v_breakdown,
      updated_at = v_now
  WHERE id = v_order.id
    AND partner_id = v_assignment.partner_id;

  -- 7. Se não restarem outros pedidos pendentes de pagamento na entrega, marca payment_confirmed_at
  IF NOT EXISTS (
    SELECT 1 FROM public.delivery_orders do3
    JOIN public.orders o3 ON o3.id = do3.order_id
    WHERE do3.delivery_id = v_assignment.delivery_id
      AND o3.situation NOT IN ('paid', 'concluído', 'concluido', 'approved', 'pago')
      AND o3.id != v_order.id
  ) THEN
    UPDATE public.delivery_assignments
    SET payment_confirmed_at = COALESCE(payment_confirmed_at, v_now),
        payment_confirmed_by = COALESCE(payment_confirmed_by, v_user),
        updated_at = v_now
    WHERE id = v_assignment.id;
  END IF;

  INSERT INTO public.audit_logs (
    table_name, action, user_id, actor_user_id, partner_id,
    entity_type, entity_id, action_type, change_lines, metadata, source
  ) VALUES (
    'delivery_assignments', 'DRIVER_PAYMENT_CONFIRMED', v_user, v_user, v_assignment.partner_id,
    'delivery_assignment', v_assignment.id, 'driver_payment_confirmed',
    ARRAY[
      'Pagamento recebido para o pedido: ' || COALESCE(v_order.order_number, v_order.id::text) || ' via ' || v_payment_method_normalized ||
      ' (R$' || v_amount_received || ', ' || COALESCE(p_installments, 1) || 'x)' ||
      CASE WHEN v_note_text <> '' THEN ' (Obs: ' || v_note_text || ')' ELSE '' END
    ],
    jsonb_build_object(
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'payment_method', v_payment_method_normalized,
      'amount_received', v_amount_received,
      'installments', COALESCE(p_installments, 1),
      'note', NULLIF(v_note_text, ''),
      'driver_id', v_user
    ),
    'delivery_driver_app'
  );

  RETURN jsonb_build_object(
    'confirmed_at', v_now,
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'situation', v_situation,
    'amount_received', v_amount_received,
    'payment_method', v_payment_method_normalized
  );
END;
$function$;

-- 3. Atomic Coupon Usage Claim RPC (service_role only)
CREATE UNIQUE INDEX IF NOT EXISTS idx_coupon_usages_coupon_order_unique
  ON public.coupon_usages (coupon_id, order_id)
  WHERE order_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.claim_coupon_usage(
  p_coupon_id uuid,
  p_order_id uuid,
  p_customer_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_coupon public.coupons%ROWTYPE;
  v_now timestamptz := now();
  v_total_uses integer;
  v_customer_uses integer;
BEGIN
  -- Lock coupon row to serialize concurrent claims
  SELECT * INTO v_coupon
  FROM public.coupons
  WHERE id = p_coupon_id
  FOR UPDATE;

  IF NOT FOUND OR NOT COALESCE(v_coupon.is_active, false) THEN
    RETURN jsonb_build_object('claimed', false, 'error', 'coupon_not_active');
  END IF;

  IF v_coupon.starts_at IS NOT NULL AND v_coupon.starts_at > v_now THEN
    RETURN jsonb_build_object('claimed', false, 'error', 'coupon_not_started');
  END IF;

  IF v_coupon.ends_at IS NOT NULL AND v_coupon.ends_at < v_now THEN
    RETURN jsonb_build_object('claimed', false, 'error', 'coupon_expired');
  END IF;

  -- Idempotency check
  IF p_order_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.coupon_usages
    WHERE coupon_id = p_coupon_id AND order_id = p_order_id
  ) THEN
    RETURN jsonb_build_object('claimed', true, 'idempotent', true);
  END IF;

  IF v_coupon.usage_limit IS NOT NULL THEN
    SELECT count(*) INTO v_total_uses
    FROM public.coupon_usages
    WHERE coupon_id = p_coupon_id;

    IF v_total_uses >= v_coupon.usage_limit THEN
      RETURN jsonb_build_object('claimed', false, 'error', 'coupon_usage_limit_reached');
    END IF;
  END IF;

  IF p_customer_id IS NOT NULL AND v_coupon.usage_per_customer IS NOT NULL THEN
    SELECT count(*) INTO v_customer_uses
    FROM public.coupon_usages
    WHERE coupon_id = p_coupon_id AND customer_id = p_customer_id;

    IF v_customer_uses >= v_coupon.usage_per_customer THEN
      RETURN jsonb_build_object('claimed', false, 'error', 'coupon_customer_limit_reached');
    END IF;
  END IF;

  INSERT INTO public.coupon_usages (coupon_id, customer_id, order_id, used_at)
  VALUES (p_coupon_id, p_customer_id, p_order_id, v_now)
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object('claimed', true, 'idempotent', false);
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_coupon_usage(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_coupon_usage(uuid, uuid, uuid) TO service_role;

-- 4. Atomic Promotion Usage Claim RPC (service_role only)
CREATE UNIQUE INDEX IF NOT EXISTS idx_promotion_usages_promo_order_unique
  ON public.promotion_usages (promotion_id, order_id)
  WHERE order_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.claim_promotion_usage(
  p_promotion_id uuid,
  p_order_id uuid,
  p_customer_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_promo public.promotions%ROWTYPE;
  v_now timestamptz := now();
  v_total_uses integer;
  v_customer_uses integer;
BEGIN
  -- Lock promotion row to serialize concurrent claims
  SELECT * INTO v_promo
  FROM public.promotions
  WHERE id = p_promotion_id
  FOR UPDATE;

  IF NOT FOUND OR NOT COALESCE(v_promo.is_active, false) THEN
    RETURN jsonb_build_object('claimed', false, 'error', 'promotion_not_active');
  END IF;

  -- Idempotency check
  IF p_order_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.promotion_usages
    WHERE promotion_id = p_promotion_id AND order_id = p_order_id
  ) THEN
    RETURN jsonb_build_object('claimed', true, 'idempotent', true);
  END IF;

  IF v_promo.usage_limit IS NOT NULL THEN
    SELECT count(*) INTO v_total_uses
    FROM public.promotion_usages
    WHERE promotion_id = p_promotion_id;

    IF v_total_uses >= v_promo.usage_limit THEN
      RETURN jsonb_build_object('claimed', false, 'error', 'promotion_usage_limit_reached');
    END IF;
  END IF;

  IF p_customer_id IS NOT NULL AND v_promo.usage_limit_per_customer IS NOT NULL THEN
    SELECT count(*) INTO v_customer_uses
    FROM public.promotion_usages
    WHERE promotion_id = p_promotion_id AND customer_id = p_customer_id;

    IF v_customer_uses >= v_promo.usage_limit_per_customer THEN
      RETURN jsonb_build_object('claimed', false, 'error', 'promotion_customer_limit_reached');
    END IF;
  END IF;

  INSERT INTO public.promotion_usages (promotion_id, customer_id, order_id, used_at)
  VALUES (p_promotion_id, p_customer_id, p_order_id, v_now)
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object('claimed', true, 'idempotent', false);
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_promotion_usage(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_promotion_usage(uuid, uuid, uuid) TO service_role;

-- 5. Revoke legacy stub process_due_recurring_transactions from PUBLIC/anon/authenticated
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'process_due_recurring_transactions'
      AND pg_get_function_identity_arguments(p.oid) = 'p_limit integer'
  ) THEN
    REVOKE ALL ON FUNCTION public.process_due_recurring_transactions(integer) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.process_due_recurring_transactions(integer) TO service_role;
  END IF;
END
$$;
