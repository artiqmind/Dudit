-- =============================================================================
-- Migration: 20261216_consolidate_expire_enforcements_sweep_rpc.sql
-- Consolida as 6 chamadas REST do cron /api/cron/expire-enforcements em 1 RPC:
--   1. user_profiles (bans expirados)
--   2. partners (suspensão de conta e/ou ERP desativado expirados)
--   3. stores (suspensão de loja expirada)
--   4. partners (suspensão de vitrine expirada)
--   5. stores (suspensão de vitrine expirada)
--   6. public.restore_resolved_sla_showcases(NULL)
-- Reduz ~864 reqs/dia -> 144 reqs/dia no API Gateway mantendo 100% da lógica.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.expire_all_enforcements_sweep(
  p_now TIMESTAMPTZ DEFAULT NOW()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, NOW());
  v_expired_users INT := 0;
  v_expired_partners INT := 0;
  v_expired_erp_disables INT := 0;
  v_expired_stores INT := 0;
  v_expired_partner_showcases INT := 0;
  v_expired_store_showcases INT := 0;
  v_affected_user_ids UUID[] := ARRAY[]::UUID[];
  v_affected_partner_ids UUID[] := ARRAY[]::UUID[];
  v_tmp_user_ids UUID[];
  v_tmp_partner_ids UUID[];
  v_sla_restore JSONB := '{}'::JSONB;
  v_rec RECORD;
BEGIN
  -- 1. Expired user bans
  WITH cleared_users AS (
    UPDATE public.user_profiles
    SET banned_at = NULL,
        banned_until = NULL,
        banned_reason = NULL,
        banned_by = NULL,
        banned_case_id = NULL
    WHERE banned_at IS NOT NULL
      AND banned_until IS NOT NULL
      AND banned_until <= v_now
    RETURNING user_id
  )
  SELECT COUNT(*)::INT, COALESCE(ARRAY_AGG(user_id) FILTER (WHERE user_id IS NOT NULL), ARRAY[]::UUID[])
  INTO v_expired_users, v_tmp_user_ids
  FROM cleared_users;

  IF array_length(v_tmp_user_ids, 1) IS NOT NULL THEN
    v_affected_user_ids := v_affected_user_ids || v_tmp_user_ids;
  END IF;

  -- 2. Expired partner account suspensions and/or ERP disables
  FOR v_rec IN
    SELECT id, user_id, (suspended_at IS NOT NULL) AS was_suspended, (erp_disabled = TRUE) AS was_erp_disabled
    FROM public.partners
    WHERE suspended_until IS NOT NULL
      AND suspended_until <= v_now
      AND (suspended_at IS NOT NULL OR erp_disabled = TRUE)
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.partners
    SET suspended_until = NULL,
        suspended_reason = NULL,
        suspended_case_id = NULL,
        is_active = CASE WHEN v_rec.was_suspended THEN TRUE ELSE is_active END,
        suspended_at = CASE WHEN v_rec.was_suspended THEN NULL ELSE suspended_at END,
        suspended_by = CASE WHEN v_rec.was_suspended THEN NULL ELSE suspended_by END,
        erp_disabled = CASE WHEN v_rec.was_erp_disabled THEN FALSE ELSE erp_disabled END,
        erp_disabled_at = CASE WHEN v_rec.was_erp_disabled THEN NULL ELSE erp_disabled_at END,
        erp_disabled_by = CASE WHEN v_rec.was_erp_disabled THEN NULL ELSE erp_disabled_by END
    WHERE id = v_rec.id;

    IF v_rec.was_suspended THEN
      v_expired_partners := v_expired_partners + 1;
    END IF;
    IF v_rec.was_erp_disabled THEN
      v_expired_erp_disables := v_expired_erp_disables + 1;
    END IF;

    v_affected_partner_ids := array_append(v_affected_partner_ids, v_rec.id);
    IF v_rec.user_id IS NOT NULL THEN
      v_affected_user_ids := array_append(v_affected_user_ids, v_rec.user_id);
    END IF;
  END LOOP;

  -- 3. Expired store suspensions
  WITH cleared_stores AS (
    UPDATE public.stores
    SET is_active = TRUE,
        suspended_at = NULL,
        suspended_until = NULL,
        suspended_reason = NULL,
        suspended_by = NULL,
        suspended_case_id = NULL
    WHERE suspended_at IS NOT NULL
      AND suspended_until IS NOT NULL
      AND suspended_until <= v_now
    RETURNING partner_id
  )
  SELECT COUNT(*)::INT, COALESCE(ARRAY_AGG(partner_id) FILTER (WHERE partner_id IS NOT NULL), ARRAY[]::UUID[])
  INTO v_expired_stores, v_tmp_partner_ids
  FROM cleared_stores;

  IF array_length(v_tmp_partner_ids, 1) IS NOT NULL THEN
    v_affected_partner_ids := v_affected_partner_ids || v_tmp_partner_ids;
  END IF;

  -- 4. Expired partner showcase suspensions
  WITH cleared_partner_showcases AS (
    UPDATE public.partners
    SET showcase_suspended_at = NULL,
        showcase_suspended_until = NULL,
        showcase_suspended_reason = NULL,
        showcase_suspended_by = NULL,
        showcase_suspended_case_id = NULL
    WHERE showcase_suspended_at IS NOT NULL
      AND showcase_suspended_until IS NOT NULL
      AND showcase_suspended_until <= v_now
    RETURNING id, user_id
  )
  SELECT
    COUNT(*)::INT,
    COALESCE(ARRAY_AGG(id) FILTER (WHERE id IS NOT NULL), ARRAY[]::UUID[]),
    COALESCE(ARRAY_AGG(user_id) FILTER (WHERE user_id IS NOT NULL), ARRAY[]::UUID[])
  INTO v_expired_partner_showcases, v_tmp_partner_ids, v_tmp_user_ids
  FROM cleared_partner_showcases;

  IF array_length(v_tmp_partner_ids, 1) IS NOT NULL THEN
    v_affected_partner_ids := v_affected_partner_ids || v_tmp_partner_ids;
  END IF;
  IF array_length(v_tmp_user_ids, 1) IS NOT NULL THEN
    v_affected_user_ids := v_affected_user_ids || v_tmp_user_ids;
  END IF;

  -- 5. Expired store showcase suspensions
  WITH cleared_store_showcases AS (
    UPDATE public.stores
    SET showcase_suspended_at = NULL,
        showcase_suspended_until = NULL,
        showcase_suspended_reason = NULL,
        showcase_suspended_by = NULL,
        showcase_suspended_case_id = NULL
    WHERE showcase_suspended_at IS NOT NULL
      AND showcase_suspended_until IS NOT NULL
      AND showcase_suspended_until <= v_now
    RETURNING partner_id
  )
  SELECT COUNT(*)::INT, COALESCE(ARRAY_AGG(partner_id) FILTER (WHERE partner_id IS NOT NULL), ARRAY[]::UUID[])
  INTO v_expired_store_showcases, v_tmp_partner_ids
  FROM cleared_store_showcases;

  IF array_length(v_tmp_partner_ids, 1) IS NOT NULL THEN
    v_affected_partner_ids := v_affected_partner_ids || v_tmp_partner_ids;
  END IF;

  -- 6. Restore resolved SLA showcases (reuses existing RPC logic)
  v_sla_restore := public.restore_resolved_sla_showcases(NULL);

  RETURN jsonb_build_object(
    'expired_users', v_expired_users,
    'expired_partners', v_expired_partners,
    'expired_erp_disables', v_expired_erp_disables,
    'expired_stores', v_expired_stores,
    'expired_partner_showcases', v_expired_partner_showcases,
    'expired_store_showcases', v_expired_store_showcases,
    'affected_user_ids', to_jsonb(COALESCE((SELECT ARRAY(SELECT DISTINCT u FROM unnest(v_affected_user_ids) AS u)), ARRAY[]::UUID[])),
    'affected_partner_ids', to_jsonb(COALESCE((SELECT ARRAY(SELECT DISTINCT p FROM unnest(v_affected_partner_ids) AS p)), ARRAY[]::UUID[])),
    'sla_restore', v_sla_restore
  );
END;
$$;

REVOKE ALL ON FUNCTION public.expire_all_enforcements_sweep(TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_all_enforcements_sweep(TIMESTAMPTZ) TO service_role;

COMMIT;
