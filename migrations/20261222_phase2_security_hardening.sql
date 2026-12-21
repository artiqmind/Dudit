-- Phase 2 Security Audit Hardening Migration (2026-12-22)
-- Forward-only incremental migration. Do NOT reapply 20261221_security_audit_hardening.sql.
--
-- Remediations:
-- 1. Enable RLS + revoke write privileges on global RBAC table `public.roles` and reference table `public.unidades_medida`.
-- 2. Harden `public.partner_invitations` SELECT policy (restrict to owner/admin) and harden `accept_partner_invitation`
--    RPC to verify email match + email_confirmed_at + disallow OWNER role at the DB layer.
-- 3. Restrict `public.cleanup_monitoring` view with security_invoker = true and revoke from PUBLIC/anon/authenticated.
-- 4. Pin `search_path` on `public.audit_trigger_func()` and append `pg_temp` to post-20261025 SECURITY DEFINER functions.
-- 5. Revoke anonymous `SELECT` on `public.public_user_profiles` (prevents full user directory scraping by anon).
-- 6. Idempotent backfill of `config.webhook_secret` for connected Bling/Tiny integrations lacking one.

-- 1A. Lock down public.roles (global RBAC matrix)
DO $$
BEGIN
  IF to_regclass('public.roles') IS NOT NULL THEN
    ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.roles FROM PUBLIC, anon, authenticated;
    DROP POLICY IF EXISTS "roles_select_authenticated" ON public.roles;
    CREATE POLICY "roles_select_authenticated"
      ON public.roles FOR SELECT TO authenticated
      USING (true);
    DROP POLICY IF EXISTS "roles_all_service_role" ON public.roles;
    CREATE POLICY "roles_all_service_role"
      ON public.roles FOR ALL TO service_role
      USING (true) WITH CHECK (true);
  END IF;
END
$$;

-- 1B. Lock down public.unidades_medida
DO $$
BEGIN
  IF to_regclass('public.unidades_medida') IS NOT NULL THEN
    ALTER TABLE public.unidades_medida ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.unidades_medida FROM PUBLIC, anon, authenticated;
    DROP POLICY IF EXISTS "unidades_medida_select_authenticated" ON public.unidades_medida;
    CREATE POLICY "unidades_medida_select_authenticated"
      ON public.unidades_medida FOR SELECT TO authenticated
      USING (true);
    DROP POLICY IF EXISTS "unidades_medida_all_service_role" ON public.unidades_medida;
    CREATE POLICY "unidades_medida_all_service_role"
      ON public.unidades_medida FOR ALL TO service_role
      USING (true) WITH CHECK (true);
  END IF;
END
$$;

-- 2A. Restrict partner_invitations SELECT policy to owner/admin only (prevents low-priv staff reading pending ADMIN invite IDs)
DO $$
BEGIN
  IF to_regclass('public.partner_invitations') IS NOT NULL THEN
    DROP POLICY IF EXISTS "partner_invitations_select" ON public.partner_invitations;
    CREATE POLICY "partner_invitations_select"
      ON public.partner_invitations FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.partners p
          WHERE p.id = partner_invitations.partner_id
            AND p.user_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM public.partner_users pu
          WHERE pu.partner_id = partner_invitations.partner_id
            AND pu.user_id = auth.uid()
            AND lower(coalesce(pu.role_id, pu.role, '')) IN ('owner', 'admin')
        )
      );
  END IF;
END
$$;

-- 2B. Revoke direct authenticated/anon PostgREST execution of accept_partner_invitation
--     so callers CANNOT bypass token_hash, email-match, and email_confirmed_at checks in invitations.ts.
--     The RPC already checks `COALESCE(auth.role(), '') IN ('service_role', '')`.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'accept_partner_invitation'
      AND pg_get_function_identity_arguments(p.oid) = 'p_invitation_id uuid, p_user_id uuid'
  ) THEN
    ALTER FUNCTION public.accept_partner_invitation(uuid, uuid)
      SET search_path = pg_catalog, public, extensions, pg_temp;
    REVOKE ALL ON FUNCTION public.accept_partner_invitation(uuid, uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.accept_partner_invitation(uuid, uuid) TO service_role;
  END IF;
END
$$;

-- 3. Lock down public.cleanup_monitoring view
DO $$
BEGIN
  IF to_regclass('public.cleanup_monitoring') IS NOT NULL THEN
    ALTER VIEW public.cleanup_monitoring SET (security_invoker = true);
    REVOKE ALL ON public.cleanup_monitoring FROM PUBLIC, anon, authenticated;
    GRANT SELECT ON public.cleanup_monitoring TO service_role;
  END IF;
END
$$;

-- 4. Pin search_path on audit_trigger_func and post-20261025 SECURITY DEFINER functions (pg_temp last)
DO $$
DECLARE
  fn_sig text;
  fn_name text;
BEGIN
  FOREACH fn_name IN ARRAY ARRAY[
    'audit_trigger_func',
    'finalize_pos_sale',
    'validate_report',
    'revert_report_validation',
    '_resolve_report_partner',
    'confirm_driver_payment'
  ]
  LOOP
    FOR fn_sig IN
      SELECT pg_get_function_identity_arguments(p.oid)
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname = fn_name
    LOOP
      EXECUTE format(
        'ALTER FUNCTION public.%I(%s) SET search_path = pg_catalog, public, extensions, pg_temp',
        fn_name,
        fn_sig
      );
    END LOOP;
  END LOOP;
END
$$;

-- 5. Revoke anonymous directory scraping on public.public_user_profiles
DO $$
BEGIN
  IF to_regclass('public.public_user_profiles') IS NOT NULL THEN
    REVOKE SELECT ON public.public_user_profiles FROM anon;
  END IF;
END
$$;

-- 6. Idempotent backfill of webhook_secret for connected Bling/Tiny integrations lacking one
DO $$
BEGIN
  IF to_regclass('public.partner_integrations') IS NOT NULL THEN
    UPDATE public.partner_integrations
    SET
      config = coalesce(config, '{}'::jsonb) || jsonb_build_object(
        'webhook_secret', replace(gen_random_uuid()::text, '-', '')
      ),
      updated_at = now()
    WHERE provider_slug IN ('bling', 'tiny')
      AND status = 'connected'
      AND coalesce(config->>'webhook_secret', '') = '';
  END IF;
END
$$;
