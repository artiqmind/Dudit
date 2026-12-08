-- Resolve candidate stores and the location/suspension fields needed by the
-- marketplace in one PostgREST call instead of an RPC followed by /stores.
CREATE OR REPLACE FUNCTION public.search_marketplace_city_store_scope(
  p_city text,
  p_state text
)
RETURNS TABLE(
  store_id uuid,
  partner_id uuid,
  store_showcase_suspended_at timestamptz,
  store_showcase_suspended_until timestamptz,
  store_addresses jsonb,
  partner_showcase_suspended_at timestamptz,
  partner_showcase_suspended_until timestamptz,
  partner_addresses jsonb
)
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
  SELECT
    s.id,
    s.partner_id,
    s.showcase_suspended_at,
    s.showcase_suspended_until,
    COALESCE(store_address_rows.addresses, '[]'::jsonb),
    p.showcase_suspended_at,
    p.showcase_suspended_until,
    COALESCE(partner_address_rows.addresses, '[]'::jsonb)
  FROM public.stores AS s
  JOIN candidate_store_ids AS c ON c.id = s.id
  JOIN public.partners AS p ON p.id = s.partner_id
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object(
      'city', a.city,
      'state', a.state,
      'neighborhood', a.neighborhood,
      'latitude', a.latitude,
      'longitude', a.longitude,
      'is_default', a.is_default
    ) ORDER BY a.is_default DESC NULLS LAST, a.id) AS addresses
    FROM public.addresses AS a
    WHERE a.store_id = s.id
  ) AS store_address_rows ON true
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object(
      'city', a.city,
      'state', a.state,
      'neighborhood', a.neighborhood,
      'latitude', a.latitude,
      'longitude', a.longitude,
      'is_default', a.is_default
    ) ORDER BY a.is_default DESC NULLS LAST, a.id) AS addresses
    FROM public.addresses AS a
    WHERE a.partner_id = p.id
  ) AS partner_address_rows ON true
  WHERE s.is_active = true
    AND NOT (
      s.showcase_suspended_at IS NOT NULL
      AND (s.showcase_suspended_until IS NULL OR s.showcase_suspended_until > now())
    )
    AND NOT (
      p.showcase_suspended_at IS NOT NULL
      AND (p.showcase_suspended_until IS NULL OR p.showcase_suspended_until > now())
    );
$function$;

REVOKE ALL ON FUNCTION public.search_marketplace_city_store_scope(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_marketplace_city_store_scope(text, text) TO service_role;

NOTIFY pgrst, 'reload schema';
