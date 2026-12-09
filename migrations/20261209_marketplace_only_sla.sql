-- =============================================================================
-- Migration: 20261209_marketplace_only_sla.sql
-- Garante que o controle de SLA (2 dias úteis) e as sanções automáticas de
-- vitrine se apliquem SOMENTE a devoluções vindas do marketplace
-- (source = 'marketplace'). Devoluções criadas no ERP não contam para SLA.
-- Também retorna detalhes das lojas suspensas/reativadas na RPC para disparo
-- de notificações in-app e e-mail amigável.
-- =============================================================================

BEGIN;

-- 1. Limpar campos de SLA em devoluções que NÃO vieram do marketplace (ex: erp)
UPDATE public.return_requests
SET sla_due_at = NULL,
    sla_status = NULL,
    sla_expired_at = NULL
WHERE COALESCE(source, 'erp') <> 'marketplace'
  AND (sla_due_at IS NOT NULL OR sla_status IS NOT NULL OR sla_expired_at IS NOT NULL);

-- 2. Atualizar __mvp_unsafe_create_return_request para só definir SLA quando source = 'marketplace'
CREATE OR REPLACE FUNCTION public.__mvp_unsafe_create_return_request(
  p_partner_id UUID,
  p_order_id UUID,
  p_created_by UUID,
  p_source TEXT,
  p_resolution TEXT,
  p_reason TEXT,
  p_message TEXT,
  p_items JSONB,
  p_evidence JSONB DEFAULT '[]'::JSONB,
  p_idempotency_key TEXT DEFAULT NULL,
  p_expires_at TIMESTAMPTZ DEFAULT NULL,
  p_request_type TEXT DEFAULT NULL,
  p_origin_request_id UUID DEFAULT NULL,
  p_origin_type TEXT DEFAULT NULL,
  p_store_id UUID DEFAULT NULL,
  p_customer_id UUID DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing_id UUID;
  v_request_id UUID;
  v_order RECORD;
  v_partner_name TEXT;
  v_item JSONB;
  v_evidence JSONB;
  v_order_item RECORD;
  v_qty INTEGER;
  v_already_requested INTEGER;
  v_already_resolved INTEGER;
  v_total_amount NUMERIC(14,2) := 0;
  v_evidence_count INTEGER;
  v_sku TEXT;
  v_request_type TEXT;
  v_order_subtotal NUMERIC(14,2);
  v_amount_paid NUMERIC(14,2);
  v_line_subtotal NUMERIC(14,2);
  v_line_net NUMERIC(14,2);
  v_return_net NUMERIC(14,2);
  v_parent_item_id UUID;
  v_origin_type TEXT;
  v_policy_snapshot JSONB;
  v_eligibility JSONB;
  v_sla_due TIMESTAMPTZ;
  v_sla_status TEXT;
  v_effective_source TEXT;
  v_store_id UUID;
  v_effective_customer_id UUID;
BEGIN
  v_store_id := COALESCE(p_store_id, (SELECT store_id FROM public.orders WHERE id = p_order_id));
  v_effective_source := COALESCE(NULLIF(p_source, ''), 'erp');

  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_existing_id
    FROM public.return_requests
    WHERE partner_id = p_partner_id
      AND idempotency_key = p_idempotency_key
      AND deleted_at IS NULL;

    IF v_existing_id IS NOT NULL THEN
      RETURN jsonb_build_object('id', v_existing_id, 'idempotent', true);
    END IF;
  END IF;

  IF p_resolution NOT IN ('exchange', 'refund', 'store_credit', 'none', 'rejected') THEN
    RAISE EXCEPTION 'Resolução inválida';
  END IF;

  v_request_type := COALESCE(NULLIF(p_request_type, ''), CASE WHEN p_resolution = 'exchange' THEN 'exchange' WHEN p_resolution = 'store_credit' THEN 'store_credit' WHEN p_resolution = 'refund' THEN 'refund' ELSE 'return' END);
  IF v_request_type NOT IN ('cancellation', 'return', 'exchange', 'refund', 'store_credit') THEN
    RAISE EXCEPTION 'Tipo de solicitação inválido';
  END IF;

  IF v_request_type <> 'cancellation' AND COALESCE(jsonb_array_length(p_items), 0) = 0 THEN
    RAISE EXCEPTION 'Informe ao menos um item';
  END IF;

  IF COALESCE(jsonb_array_length(p_evidence), 0) > 5 THEN
    RAISE EXCEPTION 'Limite de evidências excedido';
  END IF;

  SELECT o.*
  INTO v_order
  FROM public.orders o
  WHERE o.id = p_order_id
    AND o.partner_id = p_partner_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido não encontrado';
  END IF;

  IF v_request_type = 'cancellation' AND (
    LOWER(COALESCE(v_order.situation, '')) IN ('cancelled', 'shipped', 'delivered', 'completed')
    OR LOWER(COALESCE(v_order.delivery_status, '')) IN ('sent', 'shipped', 'out_for_delivery', 'delivered', 'picked_up', 'completed', 'delivery_failed', 'cancelled')
  ) THEN
    RAISE EXCEPTION 'Pedido já está em entrega';
  END IF;

  v_policy_snapshot := COALESCE(v_order.return_policy_snapshot, public.build_return_policy_snapshot(p_partner_id));
  v_eligibility := public.calculate_return_eligibility(p_order_id, NOW());

  -- SLA fixo da plataforma Dudit (2 dias úteis) vale APENAS para devoluções do marketplace.
  -- Devoluções internas do ERP não entram na contagem de SLA.
  IF v_effective_source = 'marketplace' THEN
    v_sla_due := public.add_business_days(NOW(), 2);
    v_sla_status := 'aguardando_vendedor';
  ELSE
    v_sla_due := NULL;
    v_sla_status := NULL;
  END IF;

  SELECT ROUND(COALESCE(SUM(COALESCE(oi.subtotal, oi.product_price * oi.quantity, 0)), 0)::NUMERIC, 2)
  INTO v_order_subtotal
  FROM public.order_items oi
  WHERE oi.order_id = p_order_id;

  v_order_subtotal := COALESCE(NULLIF(v_order.subtotal_original, 0), v_order_subtotal, 0);
  v_amount_paid := COALESCE(NULLIF(v_order.amount_paid, 0), NULLIF(v_order.paid_amount, 0), COALESCE(v_order.total_amount, 0));

  UPDATE public.orders
  SET subtotal_original = v_order_subtotal,
      shipping_total = COALESCE(NULLIF(shipping_total, 0), COALESCE(delivery_fee, 0)),
      amount_paid = v_amount_paid,
      discount_total = GREATEST(0, v_order_subtotal + COALESCE(NULLIF(shipping_total, 0), COALESCE(delivery_fee, 0)) - v_amount_paid),
      return_policy_snapshot = COALESCE(return_policy_snapshot, v_policy_snapshot)
  WHERE id = p_order_id;

  SELECT s.name INTO v_partner_name
  FROM public.stores s
  WHERE s.partner_id = p_partner_id
  ORDER BY s.created_at ASC
  LIMIT 1;

  v_origin_type := NULLIF(p_origin_type, '');
  v_effective_customer_id := COALESCE(p_customer_id, v_order.buyer_id);

  INSERT INTO public.return_requests (
    partner_id, order_id, store_id, customer_id, customer_user_id, source, request_type,
    desired_resolution, approved_resolution, resolution_type, reason, customer_reason,
    customer_message, customer_details, status, order_number_snapshot, order_total_snapshot,
    customer_name_snapshot, seller_name_snapshot, idempotency_key, expires_at, created_by, updated_by,
    policy_snapshot, eligibility_status, eligibility_details, sla_due_at, sla_status
  ) VALUES (
    p_partner_id, p_order_id, v_store_id, v_effective_customer_id,
    CASE WHEN v_effective_source = 'marketplace' THEN v_order.buyer_id ELSE NULL END,
    v_effective_source, v_request_type, p_resolution, NULL, p_resolution,
    LEFT(TRIM(p_reason), 120), LEFT(TRIM(p_reason), 120),
    NULLIF(LEFT(TRIM(COALESCE(p_message, '')), 2000), ''),
    NULLIF(LEFT(TRIM(COALESCE(p_message, '')), 2000), ''),
    'PENDING_REVIEW', v_order.order_number, v_amount_paid, v_order.customer_name, v_partner_name,
    p_idempotency_key, p_expires_at, p_created_by, p_created_by,
    v_policy_snapshot,
    v_eligibility->>'status',
    COALESCE(v_eligibility->'details', '{}'::JSONB),
    v_sla_due,
    v_sla_status
  )
  RETURNING id INTO v_request_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_items, '[]'::JSONB))
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::INTEGER, 0);
    IF v_qty <= 0 THEN RAISE EXCEPTION 'Quantidade inválida'; END IF;

    SELECT oi.* INTO v_order_item
    FROM public.order_items oi
    WHERE oi.id = (v_item->>'order_item_id')::UUID AND oi.order_id = p_order_id
    FOR UPDATE;

    IF NOT FOUND THEN RAISE EXCEPTION 'Item do pedido não encontrado'; END IF;

    SELECT COALESCE(SUM(ri.quantity), 0) INTO v_already_requested
    FROM public.return_items ri
    JOIN public.return_requests rr ON rr.id = ri.return_request_id
    WHERE ri.order_item_id = v_order_item.id AND rr.deleted_at IS NULL
      AND rr.status NOT IN ('REJECTED', 'EXPIRED', 'CANCELLED');

    SELECT COALESCE(SUM(ri.quantity), 0) INTO v_already_resolved
    FROM public.return_items ri
    JOIN public.return_requests rr ON rr.id = ri.return_request_id
    WHERE ri.order_item_id = v_order_item.id AND rr.deleted_at IS NULL
      AND rr.status IN ('RESOLVED', 'APPROVED', 'PROCESSING', 'WAITING_ITEM_RETURN')
      AND COALESCE(rr.approved_resolution, rr.desired_resolution) IN ('exchange', 'refund', 'store_credit');

    IF (v_already_requested + v_qty) > v_order_item.quantity THEN
      RAISE EXCEPTION 'Quantidade solicitada excede a quantidade disponível no pedido para o item %', COALESCE(v_order_item.product_name, 'Produto');
    END IF;

    v_line_subtotal := COALESCE(NULLIF(v_order_item.subtotal, 0), v_order_item.product_price * v_order_item.quantity, 0);
    IF v_order_subtotal > 0 AND v_amount_paid > 0 THEN
      v_line_net := ROUND(((v_line_subtotal / v_order_subtotal) * v_amount_paid)::NUMERIC, 2);
    ELSE
      v_line_net := v_line_subtotal;
    END IF;

    v_return_net := ROUND(((v_line_net / GREATEST(1, v_order_item.quantity)) * v_qty)::NUMERIC, 2);

    v_sku := NULLIF(TRIM(COALESCE(
      v_item->>'sku',
      (SELECT sku FROM public.product_variants WHERE id = v_order_item.variant_id),
      (SELECT sku FROM public.products WHERE id = v_order_item.product_id),
      ''
    )), '');

    INSERT INTO public.return_items (
      return_request_id, order_item_id, product_id, variant_id,
      product_name_snapshot, sku_snapshot, unit_price_snapshot, net_item_value_snapshot,
      ordered_quantity, quantity, condition, reason, desired_resolution
    ) VALUES (
      v_request_id, v_order_item.id, v_order_item.product_id, v_order_item.variant_id,
      COALESCE(v_order_item.product_name, 'Produto'), v_sku, v_order_item.product_price,
      v_return_net, v_order_item.quantity, v_qty,
      COALESCE(NULLIF(v_item->>'condition', ''), 'opened'),
      LEFT(TRIM(COALESCE(v_item->>'reason', p_reason)), 120),
      p_resolution
    );

    v_total_amount := v_total_amount + v_return_net;
  END LOOP;

  UPDATE public.return_requests
  SET refund_amount = CASE WHEN p_resolution = 'refund' THEN v_total_amount ELSE 0 END,
      store_credit_amount = CASE WHEN p_resolution = 'store_credit' THEN v_total_amount ELSE 0 END
  WHERE id = v_request_id;

  v_evidence_count := 0;
  FOR v_evidence IN SELECT * FROM jsonb_array_elements(COALESCE(p_evidence, '[]'::JSONB))
  LOOP
    v_evidence_count := v_evidence_count + 1;
    INSERT INTO public.return_evidence (
      return_request_id, partner_id, file_url, file_key, file_name, file_type, file_size, thumbnail_url, metadata
    ) VALUES (
      v_request_id, p_partner_id,
      v_evidence->>'file_url',
      v_evidence->>'file_key',
      v_evidence->>'file_name',
      v_evidence->>'file_type',
      COALESCE((v_evidence->>'file_size')::BIGINT, 0),
      v_evidence->>'thumbnail_url',
      COALESCE(v_evidence->'metadata', '{}'::JSONB)
    );
  END LOOP;

  INSERT INTO public.audit_logs (
    table_name, action, partner_id, store_id, user_id, actor_user_id,
    entity_type, entity_id, action_type, change_lines, source, metadata
  ) VALUES (
    'return_requests',
    'CREATED',
    p_partner_id,
    v_store_id,
    p_created_by,
    p_created_by,
    'return_request',
    v_request_id,
    'created',
    ARRAY['Solicitação de devolução/troca criada.'],
    CASE WHEN LOWER(COALESCE(p_source, '')) IN ('user', 'system', 'gateway', 'moderation', 'erp', 'marketplace') THEN LOWER(p_source) ELSE 'user' END,
    jsonb_build_object(
      'from_status', NULL,
      'to_status', 'PENDING_REVIEW',
      'resolution', p_resolution,
      'items_count', jsonb_array_length(COALESCE(p_items, '[]'::JSONB)),
      'idempotency_key', p_idempotency_key,
      'sla_business_days', CASE WHEN v_effective_source = 'marketplace' THEN 2 ELSE NULL END
    )
  );

  RETURN jsonb_build_object('id', v_request_id, 'idempotent', false);
END;
$$;

REVOKE ALL ON FUNCTION public.__mvp_unsafe_create_return_request(UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT, JSONB, JSONB, TEXT, TIMESTAMPTZ, TEXT, UUID, TEXT, UUID, UUID) FROM PUBLIC, anon, authenticated;

-- 3. Atualizar process_overdue_return_slas_and_sanctions() para filtrar source = 'marketplace'
--    também na etapa 1a e devolver detalhes das lojas suspensas/reativadas.
CREATE OR REPLACE FUNCTION public.process_overdue_return_slas_and_sanctions()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_expired_count INTEGER := 0;
  v_suspended_store_ids UUID[] := ARRAY[]::UUID[];
  v_restored_store_ids UUID[] := ARRAY[]::UUID[];
  v_suspended_stores JSONB := '[]'::JSONB;
  v_restored_stores JSONB := '[]'::JSONB;
  v_rec RECORD;
BEGIN
  -- 1a. Marcar SLAs vencidos APENAS de solicitações vindas do marketplace
  WITH updated_slas AS (
    UPDATE public.return_requests
    SET sla_status = 'vencido',
        sla_expired_at = COALESCE(sla_expired_at, v_now),
        updated_at = v_now
    WHERE deleted_at IS NULL
      AND source = 'marketplace'
      AND status = 'PENDING_REVIEW'
      AND sla_status = 'aguardando_vendedor'
      AND sla_due_at IS NOT NULL
      AND sla_due_at < v_now
    RETURNING id, partner_id, store_id
  )
  SELECT count(*)::INTEGER INTO v_expired_count FROM updated_slas;

  -- 1b. Congelar automaticamente vitrines com:
  --     - >= 2 SLAs vencidos sem resposta (PENDING_REVIEW, source = 'marketplace')
  --     - OU >= 1 SLA vencido há mais de 48h extras sem resposta
  FOR v_rec IN
    SELECT
      rr.store_id,
      rr.partner_id,
      s.name AS store_name,
      count(*)::INTEGER AS overdue_open_count,
      bool_or(rr.sla_expired_at <= v_now - INTERVAL '48 hours') AS has_critical_overdue
    FROM public.return_requests rr
    JOIN public.stores s ON s.id = rr.store_id
    WHERE rr.deleted_at IS NULL
      AND rr.source = 'marketplace'
      AND rr.status = 'PENDING_REVIEW'
      AND rr.sla_status = 'vencido'
      AND rr.store_id IS NOT NULL
      AND s.showcase_suspended_at IS NULL
    GROUP BY rr.store_id, rr.partner_id, s.name
    HAVING count(*) >= 2 OR bool_or(rr.sla_expired_at <= v_now - INTERVAL '48 hours')
  LOOP
    UPDATE public.stores
    SET showcase_suspended_at = v_now,
        showcase_suspended_until = NULL,
        showcase_suspended_reason = 'auto_sla_overdue',
        updated_at = v_now
    WHERE id = v_rec.store_id
      AND showcase_suspended_at IS NULL;

    INSERT INTO public.audit_logs (
      table_name, action, partner_id, store_id,
      entity_type, entity_id, action_type, change_lines, source, metadata
    ) VALUES (
      'stores',
      'AUTO_SUSPEND_SHOWCASE',
      v_rec.partner_id,
      v_rec.store_id,
      'store',
      v_rec.store_id,
      'auto_sla_suspension',
      ARRAY['Vitrine pausada automaticamente por solicitações de clientes do marketplace com prazo de resposta (SLA) vencido.'],
      'system',
      jsonb_build_object(
        'reason', 'auto_sla_overdue',
        'overdue_open_count', v_rec.overdue_open_count,
        'has_critical_overdue', v_rec.has_critical_overdue
      )
    );

    INSERT INTO public.admin_audit_logs (
      admin_user_id, action_type, target_type, target_id,
      metadata, ip_address, user_agent
    ) VALUES (
      NULL,
      'partner.auto_disable_showcase',
      'partner',
      v_rec.store_id::TEXT,
      jsonb_build_object(
        'storeId', v_rec.store_id,
        'partnerId', v_rec.partner_id,
        'storeName', v_rec.store_name,
        'adminName', 'Sistema Automático Dudit',
        'reason_code', 'auto_sla_overdue',
        'reason', 'Vitrine pausada automaticamente por ' || v_rec.overdue_open_count || CASE WHEN v_rec.overdue_open_count = 1 THEN ' devolução do marketplace com SLA vencido sem resposta.' ELSE ' devoluções do marketplace com SLA vencido sem resposta.' END,
        'overdue_open_count', v_rec.overdue_open_count,
        'has_critical_overdue', v_rec.has_critical_overdue,
        'automated', TRUE
      ),
      'system',
      'dudit-auto-sla-job'
    );

    v_suspended_store_ids := array_append(v_suspended_store_ids, v_rec.store_id);
    v_suspended_stores := v_suspended_stores || jsonb_build_array(
      jsonb_build_object(
        'store_id', v_rec.store_id,
        'partner_id', v_rec.partner_id,
        'store_name', v_rec.store_name,
        'overdue_open_count', v_rec.overdue_open_count,
        'has_critical_overdue', v_rec.has_critical_overdue
      )
    );
  END LOOP;

  -- 1c. Reabilitar automaticamente lojas suspensas por 'auto_sla_overdue'
  --     que já responderam todas as pendências do marketplace (se < 3 suspensões nos últimos 90 dias)
  FOR v_rec IN
    SELECT s.id AS store_id, s.partner_id, s.name AS store_name
    FROM public.stores s
    WHERE s.showcase_suspended_at IS NOT NULL
      AND s.showcase_suspended_reason = 'auto_sla_overdue'
      AND NOT EXISTS (
        SELECT 1
        FROM public.return_requests rr
        WHERE rr.store_id = s.id
          AND rr.deleted_at IS NULL
          AND rr.source = 'marketplace'
          AND rr.status = 'PENDING_REVIEW'
          AND rr.sla_status = 'vencido'
      )
      AND (
        SELECT count(*)
        FROM public.audit_logs al
        WHERE al.store_id = s.id
          AND al.action = 'AUTO_SUSPEND_SHOWCASE'
          AND al.created_at > v_now - INTERVAL '90 days'
      ) < 3
  LOOP
    UPDATE public.stores
    SET showcase_suspended_at = NULL,
        showcase_suspended_until = NULL,
        showcase_suspended_reason = NULL,
        updated_at = v_now
    WHERE id = v_rec.store_id;

    INSERT INTO public.audit_logs (
      table_name, action, partner_id, store_id,
      entity_type, entity_id, action_type, change_lines, source, metadata
    ) VALUES (
      'stores',
      'AUTO_RESTORE_SHOWCASE',
      v_rec.partner_id,
      v_rec.store_id,
      'store',
      v_rec.store_id,
      'auto_sla_restored',
      ARRAY['Vitrine reativada automaticamente após regularização das solicitações com SLA vencido.'],
      'system',
      jsonb_build_object('reason', 'all_overdue_slas_resolved')
    );

    INSERT INTO public.admin_audit_logs (
      admin_user_id, action_type, target_type, target_id,
      metadata, ip_address, user_agent
    ) VALUES (
      NULL,
      'partner.auto_enable_showcase',
      'partner',
      v_rec.store_id::TEXT,
      jsonb_build_object(
        'storeId', v_rec.store_id,
        'partnerId', v_rec.partner_id,
        'storeName', v_rec.store_name,
        'adminName', 'Sistema Automático Dudit',
        'reason_code', 'all_overdue_slas_resolved',
        'reason', 'Vitrine reativada automaticamente após todas as devoluções pendentes do marketplace serem respondidas.',
        'automated', TRUE
      ),
      'system',
      'dudit-auto-sla-job'
    );

    v_restored_store_ids := array_append(v_restored_store_ids, v_rec.store_id);
    v_restored_stores := v_restored_stores || jsonb_build_array(
      jsonb_build_object(
        'store_id', v_rec.store_id,
        'partner_id', v_rec.partner_id,
        'store_name', v_rec.store_name
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'expired_count', v_expired_count,
    'suspended_count', COALESCE(array_length(v_suspended_store_ids, 1), 0),
    'suspended_store_ids', to_jsonb(v_suspended_store_ids),
    'suspended_stores', v_suspended_stores,
    'restored_count', COALESCE(array_length(v_restored_store_ids, 1), 0),
    'restored_store_ids', to_jsonb(v_restored_store_ids),
    'restored_stores', v_restored_stores,
    'processed_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_overdue_return_slas_and_sanctions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_overdue_return_slas_and_sanctions() TO service_role;

COMMIT;
