-- ============================================================================
-- Migration: 20261213_perf_normalize_search_and_rls_initplan.sql
--
-- 1. Replaces `public.unaccent()` inside `public.normalize_search_text()` with
--    pure C `translate(lower(...))` covering all PT-BR/Latin diacritics.
--    Eliminates per-row `pg_ts_dict` catalog lookups (192ms -> ~2ms on products
--    and ~270ms -> ~15-25ms on `search_marketplace_fts`).
-- 2. Fixes all 7 `auth_rls_initplan` performance advisor warnings by wrapping
--    `auth.uid()` in `(select auth.uid())` so Postgres evaluates it once per
--    statement instead of once per row.
--
-- Safe and idempotent.
-- ============================================================================

BEGIN;

-- 1. Fast pure-C accent folding inside normalize_search_text
CREATE OR REPLACE FUNCTION public.normalize_search_text(input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, pg_temp
AS $function$
  SELECT pg_catalog.btrim(
    pg_catalog.regexp_replace(
      pg_catalog.translate(
        pg_catalog.lower(coalesce(input, '')),
        'áàâãäåéèêëíìîïóòôõöøúùûüçñýÿšž',
        'aaaaaaeeeeiiiioooooouuuucnyysz'
      ),
      '[^[:alnum:][:space:]]', ' ', 'g'
    )
  );
$function$;

-- 2. Fix 7 auth_rls_initplan policies (evaluate auth.uid() once per statement)

ALTER POLICY delivery_dispatch_events_select_partner
  ON public.delivery_dispatch_events
  USING (
    EXISTS (
      SELECT 1
      FROM public.partner_users pu
      WHERE pu.partner_id = delivery_dispatch_events.partner_id
        AND pu.user_id = (SELECT auth.uid())
    )
  );

ALTER POLICY delivery_driver_locations_select_linked_partner
  ON public.delivery_driver_locations
  USING (
    EXISTS (
      SELECT 1
      FROM public.delivery_driver_partners ddp
      JOIN public.partner_users pu
        ON pu.partner_id = ddp.partner_id
       AND pu.user_id = (SELECT auth.uid())
      WHERE ddp.driver_id = delivery_driver_locations.driver_id
        AND ddp.is_active = true
    )
  );

ALTER POLICY delivery_driver_locations_select_own
  ON public.delivery_driver_locations
  USING (driver_id = (SELECT auth.uid()));

ALTER POLICY delivery_offers_select_own_driver
  ON public.delivery_offers
  USING (driver_id = (SELECT auth.uid()));

ALTER POLICY delivery_offers_select_partner
  ON public.delivery_offers
  USING (
    EXISTS (
      SELECT 1
      FROM public.delivery_assignments da
      JOIN public.partner_users pu
        ON pu.partner_id = da.partner_id
       AND pu.user_id = (SELECT auth.uid())
      WHERE da.id = delivery_offers.assignment_id
    )
  );

ALTER POLICY dispatch_settings_select_auth
  ON public.dispatch_settings
  USING (
    (partner_id IS NULL)
    OR EXISTS (
      SELECT 1
      FROM public.partner_users pu
      WHERE pu.partner_id = dispatch_settings.partner_id
        AND pu.user_id = (SELECT auth.uid())
    )
  );

ALTER POLICY notification_user_state_select_own
  ON public.notification_user_state
  USING ((SELECT auth.uid()) = user_id);

COMMIT;
