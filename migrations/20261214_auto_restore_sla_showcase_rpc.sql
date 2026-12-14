-- =============================================================================
-- Migration: 20261214_auto_restore_sla_showcase_rpc.sql
-- Extrai a reativação automática de vitrines pausadas por 'auto_sla_overdue'
-- para uma RPC dedicada (public.restore_resolved_sla_showcases(p_store_id))
-- com lock seguro (FOR UPDATE SKIP LOCKED), permitindo:
--   1. Reativação IMEDIATA quando o lojista responde a última devolução vencida no ERP
--   2. Reativação como rede de segurança no cron /api/cron/expire-enforcements (a cada 10min)
--   3. Reuso único no job /api/internal/jobs/process-return-slas (a cada hora)
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.restore_resolved_sla_showcases(
  p_store_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_restored_store_ids UUID[] := ARRAY[]::UUID[];
  v_restored_stores JSONB := '[]'::JSONB;
  v_rec RECORD;
BEGIN
  FOR v_rec IN
    SELECT s.id AS store_id, s.partner_id, s.name AS store_name
    FROM public.stores s
    WHERE (p_store_id IS NULL OR s.id = p_store_id)
      AND s.showcase_suspended_at IS NOT NULL
      AND s.showcase_suspended_reason = 'auto_sla_overdue'
      AND NOT EXISTS (
        SELECT 1
        FROM public.return_requests rr
        WHERE rr.store_id = s.id
          AND rr.deleted_at IS NULL
          AND rr.source = 'marketplace'
          AND rr.status = 'PENDING_REVIEW'
          AND (
            rr.sla_status = 'vencido'
            OR (
              rr.sla_status = 'aguardando_vendedor'
              AND rr.sla_due_at IS NOT NULL
              AND rr.sla_due_at < v_now
            )
          )
      )
      AND (
        SELECT count(*)
        FROM public.audit_logs al
        WHERE al.store_id = s.id
          AND al.action = 'AUTO_SUSPEND_SHOWCASE'
          AND al.created_at > v_now - INTERVAL '90 days'
      ) < 3
    FOR UPDATE OF s SKIP LOCKED
  LOOP
    UPDATE public.stores
    SET showcase_suspended_at = NULL,
        showcase_suspended_until = NULL,
        showcase_suspended_reason = NULL,
        updated_at = v_now
    WHERE id = v_rec.store_id
      AND showcase_suspended_at IS NOT NULL
      AND showcase_suspended_reason = 'auto_sla_overdue';

    IF FOUND THEN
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
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'restored_count', COALESCE(array_length(v_restored_store_ids, 1), 0),
    'restored_store_ids', to_jsonb(v_restored_store_ids),
    'restored_stores', v_restored_stores,
    'processed_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.restore_resolved_sla_showcases(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_resolved_sla_showcases(UUID) TO service_role;

-- Atualiza process_overdue_return_slas_and_sanctions() para reutilizar restore_resolved_sla_showcases(NULL)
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
  v_suspended_stores JSONB := '[]'::JSONB;
  v_restore_result JSONB;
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

    IF FOUND THEN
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
    END IF;
  END LOOP;

  -- 1c. Reabilitar automaticamente lojas suspensas por 'auto_sla_overdue' regularizadas
  v_restore_result := public.restore_resolved_sla_showcases(NULL);

  RETURN jsonb_build_object(
    'expired_count', v_expired_count,
    'suspended_count', COALESCE(array_length(v_suspended_store_ids, 1), 0),
    'suspended_store_ids', to_jsonb(v_suspended_store_ids),
    'suspended_stores', v_suspended_stores,
    'restored_count', COALESCE((v_restore_result->>'restored_count')::INTEGER, 0),
    'restored_store_ids', COALESCE(v_restore_result->'restored_store_ids', '[]'::JSONB),
    'restored_stores', COALESCE(v_restore_result->'restored_stores', '[]'::JSONB),
    'processed_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_overdue_return_slas_and_sanctions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_overdue_return_slas_and_sanctions() TO service_role;

COMMIT;
