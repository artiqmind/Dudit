-- Phase 3 Red Team Security Hardening Migration (2026-12-23)
-- 1. Revoke direct authenticated/anon EXECUTE on `lock_subscription_row(uuid)` (prevents PostgREST FOR UPDATE DoS).
-- 2. Revoke direct anon/authenticated EXECUTE on SECURITY DEFINER trigger functions (triggers run internally via Postgres).
-- 3. Pin `search_path = pg_catalog, public, extensions, pg_temp` on all remaining mutable-search_path functions
--    reported by Supabase Security Advisor.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'lock_subscription_row'
      AND pg_get_function_identity_arguments(p.oid) = 'p_subscription_id uuid'
  ) THEN
    REVOKE ALL ON FUNCTION public.lock_subscription_row(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.lock_subscription_row(uuid) TO service_role;
  END IF;
END
$$;

DO $$
DECLARE
  fn_name text;
  fn_sig text;
BEGIN
  FOREACH fn_name IN ARRAY ARRAY[
    'set_order_posting_deadline_on_paid',
    'sync_notification_user_state',
    'sync_partner_integration_history',
    'sync_user_address_to_delivery_drivers',
    'trg_fn_create_delivery_driver_payable',
    'trg_fn_update_store_ready_estimate',
    'update_user_profiles_cpf_hash'
  ]
  LOOP
    FOR fn_sig IN
      SELECT pg_get_function_identity_arguments(p.oid)
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = fn_name
    LOOP
      EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC, anon, authenticated', fn_name, fn_sig);
      EXECUTE format('ALTER FUNCTION public.%I(%s) SET search_path = pg_catalog, public, extensions, pg_temp', fn_name, fn_sig);
    END LOOP;
  END LOOP;
END
$$;

DO $$
DECLARE
  fn_name text;
  fn_sig text;
BEGIN
  FOREACH fn_name IN ARRAY ARRAY[
    'update_partner_rating',
    'prevent_item_change_on_finalized_quote',
    'haversine_distance_km',
    'mask_compliance_email',
    'estimate_road_km',
    'update_product_rating',
    'vehicle_compatible',
    'dispatch_score',
    'validate_delivery_assignment_tenant',
    'lock_finalized_quote'
  ]
  LOOP
    FOR fn_sig IN
      SELECT pg_get_function_identity_arguments(p.oid)
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = fn_name
    LOOP
      EXECUTE format('ALTER FUNCTION public.%I(%s) SET search_path = pg_catalog, public, extensions, pg_temp', fn_name, fn_sig);
    END LOOP;
  END LOOP;
END
$$;
