-- Restrict city-scoped marketplace searches to stores with an address in the
-- requested city/state before hydrating store and product details in the app.

CREATE INDEX IF NOT EXISTS idx_addresses_marketplace_city_scope_store
  ON public.addresses (
    public.normalize_search_text(state),
    public.normalize_search_text(city),
    store_id
  )
  WHERE store_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_addresses_marketplace_city_scope_partner
  ON public.addresses (
    public.normalize_search_text(state),
    public.normalize_search_text(city),
    partner_id
  )
  WHERE partner_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.search_marketplace_city_store_ids(
  p_city text,
  p_state text
)
RETURNS TABLE(store_id uuid)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
  WITH normalized AS (
    SELECT
      NULLIF(public.normalize_search_text(p_city), '') AS city_norm,
      public.normalize_search_text(p_state) AS state_norm
  ),
  candidate_store_ids AS (
    SELECT a.store_id AS id
    FROM public.addresses AS a
    CROSS JOIN normalized AS n
    WHERE a.store_id IS NOT NULL
      AND public.normalize_search_text(a.state) = n.state_norm
      AND (n.city_norm IS NULL OR public.normalize_search_text(a.city) = n.city_norm)

    UNION

    SELECT s.id
    FROM public.addresses AS a
    JOIN public.stores AS s ON s.partner_id = a.partner_id
    CROSS JOIN normalized AS n
    WHERE a.partner_id IS NOT NULL
      AND public.normalize_search_text(a.state) = n.state_norm
      AND (n.city_norm IS NULL OR public.normalize_search_text(a.city) = n.city_norm)
  )
  SELECT DISTINCT s.id
  FROM public.stores AS s
  JOIN candidate_store_ids AS c ON c.id = s.id
  WHERE s.is_active = true;
$function$;

CREATE OR REPLACE FUNCTION public.resolve_marketplace_city_coords(
  p_city text,
  p_state text
)
RETURNS TABLE(latitude double precision, longitude double precision)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
  WITH normalized AS (
    SELECT
      NULLIF(public.normalize_search_text(p_city), '') AS city_norm,
      public.normalize_search_text(p_state) AS state_norm
  )
  SELECT a.latitude::double precision, a.longitude::double precision
  FROM public.addresses AS a
  CROSS JOIN normalized AS n
  WHERE a.store_id IS NOT NULL
    AND a.latitude IS NOT NULL
    AND a.longitude IS NOT NULL
    AND public.normalize_search_text(a.state) = n.state_norm
    AND (n.city_norm IS NULL OR public.normalize_search_text(a.city) = n.city_norm)

  UNION ALL

  SELECT a.latitude::double precision, a.longitude::double precision
  FROM public.addresses AS a
  CROSS JOIN normalized AS n
  WHERE a.partner_id IS NOT NULL
    AND a.latitude IS NOT NULL
    AND a.longitude IS NOT NULL
    AND public.normalize_search_text(a.state) = n.state_norm
    AND (n.city_norm IS NULL OR public.normalize_search_text(a.city) = n.city_norm)
  LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.search_marketplace_city_store_ids(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.resolve_marketplace_city_coords(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_marketplace_city_store_ids(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.resolve_marketplace_city_coords(text, text) TO service_role;

NOTIFY pgrst, 'reload schema';
