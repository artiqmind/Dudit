-- Security Audit Hardening Migration (2026-12-21)
-- Forward-only migration:
-- 1. Restrict SECURITY DEFINER RPC `verify_and_consume_delivery_otp` to `service_role` only
--    (prevents any authenticated user from locking out or probing arbitrary delivery OTPs via PostgREST).
-- 2. Harden 14-arg SECURITY DEFINER RPC `process_return_request` with explicit `search_path`
--    and restrict execution to `service_role` only.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'verify_and_consume_delivery_otp'
      AND pg_get_function_identity_arguments(p.oid) = 'p_order_id uuid, p_code_hash text, p_confirmed_by uuid, p_max_attempts integer'
  ) THEN
    REVOKE ALL ON FUNCTION public.verify_and_consume_delivery_otp(uuid, text, uuid, integer) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.verify_and_consume_delivery_otp(uuid, text, uuid, integer) TO service_role;
  END IF;
END
$$;

DO $$
DECLARE
  fn_sig text;
BEGIN
  FOR fn_sig IN
    SELECT pg_get_function_identity_arguments(p.oid)
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'process_return_request'
  LOOP
    EXECUTE format(
      'ALTER FUNCTION public.process_return_request(%s) SET search_path = pg_catalog, public, extensions, pg_temp',
      fn_sig
    );
    EXECUTE format(
      'REVOKE ALL ON FUNCTION public.process_return_request(%s) FROM PUBLIC, anon, authenticated',
      fn_sig
    );
    EXECUTE format(
      'GRANT EXECUTE ON FUNCTION public.process_return_request(%s) TO service_role',
      fn_sig
    );
  END LOOP;
END
$$;
