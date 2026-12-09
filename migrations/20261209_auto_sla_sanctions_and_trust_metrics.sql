-- =============================================================================
-- Migration: 20261209_auto_sla_sanctions_and_trust_metrics.sql
-- 1. Motor automático de expiração de SLA (2 dias úteis) e congelamento de vitrine
--    - 2+ SLAs vencidos sem resposta OU 1+ SLA vencido há mais de 48h extras
--      -> congela vitrine/checkout (stores.showcase_suspended_at), ERP continua aberto
--    - Reabilitação automática quando a loja responde/resolve todas as pendências
--      (se não tiver >= 3 auto-suspensões nos últimos 90 dias)
-- 2. RPC pública get_store_trust_metrics(p_store_id) para reputação na vitrine
-- =============================================================================

BEGIN;

-- 1. Processamento automático de SLAs vencidos e sanções de vitrine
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
  v_rec RECORD;
BEGIN
  -- 1a. Marcar SLAs vencidos
  WITH updated_slas AS (
    UPDATE public.return_requests
    SET sla_status = 'vencido',
        sla_expired_at = COALESCE(sla_expired_at, v_now),
        updated_at = v_now
    WHERE deleted_at IS NULL
      AND status = 'PENDING_REVIEW'
      AND sla_status = 'aguardando_vendedor'
      AND sla_due_at IS NOT NULL
      AND sla_due_at < v_now
    RETURNING id, partner_id, store_id
  )
  SELECT count(*)::INTEGER INTO v_expired_count FROM updated_slas;

  -- 1b. Congelar automaticamente vitrines com:
  --     - >= 2 SLAs vencidos sem resposta (PENDING_REVIEW)
  --     - OU >= 1 SLA vencido há mais de 48h extras sem resposta
  FOR v_rec IN
    SELECT
      rr.store_id,
      rr.partner_id,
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
    GROUP BY rr.store_id, rr.partner_id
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
      ARRAY['Vitrine congelada automaticamente por solicitações de clientes com prazo de resposta (SLA) vencido.'],
      'system',
      jsonb_build_object(
        'reason', 'auto_sla_overdue',
        'overdue_open_count', v_rec.overdue_open_count,
        'has_critical_overdue', v_rec.has_critical_overdue
      )
    );

    v_suspended_store_ids := array_append(v_suspended_store_ids, v_rec.store_id);
  END LOOP;

  -- 1c. Reabilitar automaticamente lojas suspensas por 'auto_sla_overdue'
  --     que já responderam todas as pendências (se < 3 suspensões nos últimos 90 dias)
  FOR v_rec IN
    SELECT s.id AS store_id, s.partner_id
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

    v_restored_store_ids := array_append(v_restored_store_ids, v_rec.store_id);
  END LOOP;

  RETURN jsonb_build_object(
    'expired_count', v_expired_count,
    'suspended_count', COALESCE(array_length(v_suspended_store_ids, 1), 0),
    'suspended_store_ids', to_jsonb(v_suspended_store_ids),
    'restored_count', COALESCE(array_length(v_restored_store_ids, 1), 0),
    'restored_store_ids', to_jsonb(v_restored_store_ids),
    'processed_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_overdue_return_slas_and_sanctions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_overdue_return_slas_and_sanctions() TO service_role;

-- 2. RPC pública de métricas de confiança e reputação da loja (90 dias)
CREATE OR REPLACE FUNCTION public.get_store_trust_metrics(p_store_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_store RECORD;
  v_mp_verified BOOLEAN := FALSE;
  v_total_orders INTEGER := 0;
  v_total_returns INTEGER := 0;
  v_on_time_returns INTEGER := 0;
  v_fault_returns INTEGER := 0;
  v_on_time_rate NUMERIC := NULL;
  v_issue_free_rate NUMERIC := NULL;
  v_is_new BOOLEAN := FALSE;
  v_is_verified BOOLEAN := FALSE;
BEGIN
  SELECT s.id, s.partner_id, s.name, s.cnpj, s.cpf, s.created_at
  INTO v_store
  FROM public.stores s
  WHERE s.id = p_store_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE((pi.metadata->>'mp_holder_verified')::BOOLEAN, FALSE)
  INTO v_mp_verified
  FROM public.partner_integrations pi
  WHERE pi.partner_id = v_store.partner_id
    AND pi.provider_slug = 'mercadopago'
    AND pi.status = 'connected'
  LIMIT 1;

  v_is_verified := v_mp_verified AND (NULLIF(TRIM(COALESCE(v_store.cnpj, '')), '') IS NOT NULL OR NULLIF(TRIM(COALESCE(v_store.cpf, '')), '') IS NOT NULL);
  v_is_new := (NOW() - v_store.created_at) <= INTERVAL '30 days';

  SELECT count(*)::INTEGER INTO v_total_orders
  FROM public.orders o
  WHERE o.store_id = p_store_id
    AND lower(coalesce(o.order_source, '')) = 'vitrine online'
    AND lower(coalesce(o.situation, '')) IN ('paid', 'approved', 'completed')
    AND o.created_at > NOW() - INTERVAL '90 days';

  SELECT
    count(*)::INTEGER,
    count(*) FILTER (WHERE rr.sla_status = 'respondido')::INTEGER,
    count(*) FILTER (
      WHERE (
        (rr.status = 'RESOLVED' AND coalesce(rr.approved_resolution, rr.desired_resolution) IN ('refund', 'exchange', 'store_credit'))
        OR rr.sla_status = 'vencido'
      )
      AND rr.reason_category IN (
        'wrong_item', 'defective', 'damaged', 'not_as_described', 'missing_parts', 'arrived_late',
        'not_shipped', 'not_delivered', 'service_not_performed', 'subscription_not_delivered'
      )
    )::INTEGER
  INTO v_total_returns, v_on_time_returns, v_fault_returns
  FROM public.return_requests rr
  WHERE rr.store_id = p_store_id
    AND rr.source = 'marketplace'
    AND rr.deleted_at IS NULL
    AND rr.created_at > NOW() - INTERVAL '90 days';

  IF v_total_returns > 0 THEN
    v_on_time_rate := ROUND((v_on_time_returns::NUMERIC / v_total_returns::NUMERIC) * 100, 1);
  END IF;

  IF v_total_orders > 0 THEN
    v_issue_free_rate := ROUND(GREATEST(0, (1.0 - LEAST(v_fault_returns::NUMERIC / v_total_orders::NUMERIC, 1.0))) * 100, 1);
  END IF;

  RETURN jsonb_build_object(
    'store_id', v_store.id,
    'store_created_at', v_store.created_at,
    'is_verified', v_is_verified,
    'is_new_store', v_is_new,
    'total_orders_90d', v_total_orders,
    'on_time_response_rate', v_on_time_rate,
    'issue_free_rate', v_issue_free_rate,
    'sla_business_days', 2
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_store_trust_metrics(UUID) TO anon, authenticated, service_role;

COMMIT;
