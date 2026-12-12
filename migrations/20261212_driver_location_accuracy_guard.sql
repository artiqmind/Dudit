-- ============================================================================
-- Migration: 20261212_driver_location_accuracy_guard.sql
-- Descrição:
--   Evita que leituras de geolocalização grosseiras (ex.: IP de desktop/Wi-Fi
--   com accuracy_m = 50000m / 50 km) sobrescrevam o endereço exato do
--   entregador e distorçam a distância até a loja (ex.: 9,14 km quando a loja
--   está a ~500m).
--
--   Alterações:
--   1. delivery_driver_presence só considera posição 'live' quando
--      accuracy_m IS NULL OR accuracy_m <= 1000 (1 km). Acima disso, usa o
--      endereço cadastrado do entregador.
--   2. upsert_my_driver_location faz downgrade automático para
--      'address_fallback' quando recebe p_accuracy > 1000m e o entregador
--      possui endereço cadastrado com coordenadas.
-- ============================================================================

-- 1. Atualizar view delivery_driver_presence com guarda de precisão (<= 1000m)
CREATE OR REPLACE VIEW public.delivery_driver_presence
WITH (security_invoker = true) AS
SELECT
  dd.user_id,
  dd.is_active,
  dd.availability_status,
  dd.vehicle_type,
  dd.capacity_orders,
  dd.has_thermal_bag,
  dd.max_pickup_km,
  dd.reject_streak,
  dd.cooldown_until,
  COALESCE(act.active_count, 0)::integer AS active_count,
  CASE
    WHEN l.source IN ('gps', 'network')
      AND l.updated_at > now() - interval '15 minutes'
      AND (l.accuracy_m IS NULL OR l.accuracy_m <= 1000)
      THEN l.latitude
    ELSE COALESCE(a.latitude::numeric(10,7), dd.latitude)
  END AS lat,
  CASE
    WHEN l.source IN ('gps', 'network')
      AND l.updated_at > now() - interval '15 minutes'
      AND (l.accuracy_m IS NULL OR l.accuracy_m <= 1000)
      THEN l.longitude
    ELSE COALESCE(a.longitude::numeric(10,7), dd.longitude)
  END AS lng,
  COALESCE(a.city, dd.city) AS city,
  COALESCE(a.state, dd.state) AS state,
  CASE
    WHEN l.source IN ('gps', 'network')
      AND l.updated_at > now() - interval '15 minutes'
      AND (l.accuracy_m IS NULL OR l.accuracy_m <= 1000)
      THEN 'live'
    WHEN COALESCE(a.latitude, dd.latitude) IS NOT NULL
      AND COALESCE(a.longitude, dd.longitude) IS NOT NULL
      THEN 'address'
    ELSE 'unknown'
  END AS position_quality,
  l.source AS location_source,
  l.accuracy_m,
  l.updated_at AS located_at
FROM public.delivery_drivers dd
LEFT JOIN public.delivery_driver_locations l
  ON l.driver_id = dd.user_id
LEFT JOIN LATERAL (
  SELECT addr.latitude, addr.longitude, addr.city, addr.state
  FROM public.addresses addr
  WHERE addr.user_id = dd.user_id
  ORDER BY addr.is_default DESC, addr.updated_at DESC
  LIMIT 1
) a ON true
LEFT JOIN LATERAL (
  SELECT count(DISTINCT COALESCE(da.delivery_id, da.id)) AS active_count
  FROM public.delivery_assignments da
  JOIN public.orders o ON o.id = da.order_id
  WHERE da.driver_id = dd.user_id
    AND da.status IN ('accepted', 'picked_up', 'out_for_delivery')
    AND COALESCE(o.situation, '') <> 'cancelled'
    AND COALESCE(o.delivery_status, '') NOT IN ('delivered', 'cancelled')
) act ON true;

GRANT SELECT ON public.delivery_driver_presence TO authenticated, service_role;

-- 2. Atualizar upsert_my_driver_location para rejeitar leituras > 1000m como 'live'
CREATE OR REPLACE FUNCTION public.upsert_my_driver_location(
  p_lat numeric DEFAULT NULL,
  p_lng numeric DEFAULT NULL,
  p_accuracy numeric DEFAULT NULL,
  p_heading numeric DEFAULT NULL,
  p_speed numeric DEFAULT NULL,
  p_source text DEFAULT 'gps'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_is_active boolean;
  v_fallback_lat numeric(10,7);
  v_fallback_lng numeric(10,7);
  v_final_lat numeric(10,7);
  v_final_lng numeric(10,7);
  v_source text := COALESCE(NULLIF(TRIM(p_source), ''), 'gps');
  v_now timestamptz := now();
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF v_source NOT IN ('gps', 'network', 'address_fallback') THEN
    RAISE EXCEPTION 'invalid_location_source';
  END IF;

  SELECT dd.is_active, dd.latitude, dd.longitude
  INTO v_is_active, v_fallback_lat, v_fallback_lng
  FROM public.delivery_drivers dd
  WHERE dd.user_id = v_user;

  IF v_is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'delivery_driver_not_active';
  END IF;

  -- Leituras com precisão pior que 1000m (ex.: IP de desktop com 50km)
  -- fazem downgrade para address_fallback para não distorcer distâncias.
  IF v_source IN ('gps', 'network') AND p_accuracy IS NOT NULL AND p_accuracy > 1000 THEN
    v_source := 'address_fallback';
  END IF;

  IF v_source = 'address_fallback' THEN
    SELECT COALESCE(a.latitude::numeric(10,7), v_fallback_lat),
           COALESCE(a.longitude::numeric(10,7), v_fallback_lng)
    INTO v_final_lat, v_final_lng
    FROM public.addresses a
    WHERE a.user_id = v_user
      AND a.latitude IS NOT NULL
      AND a.longitude IS NOT NULL
    ORDER BY a.is_default DESC, a.updated_at DESC
    LIMIT 1;

    v_final_lat := COALESCE(v_final_lat, v_fallback_lat);
    v_final_lng := COALESCE(v_final_lng, v_fallback_lng);

    IF v_final_lat IS NULL OR v_final_lng IS NULL THEN
      RETURN jsonb_build_object(
        'success', true,
        'position_quality', 'unknown',
        'source', v_source,
        'updated_at', v_now
      );
    END IF;
  ELSIF p_lat IS NOT NULL AND p_lng IS NOT NULL THEN
    IF p_lat < -90 OR p_lat > 90 OR p_lng < -180 OR p_lng > 180 THEN
      RAISE EXCEPTION 'invalid_coordinates';
    END IF;
    v_final_lat := ROUND(p_lat, 7);
    v_final_lng := ROUND(p_lng, 7);
  ELSE
    RAISE EXCEPTION 'invalid_coordinates';
  END IF;

  INSERT INTO public.delivery_driver_locations (
    driver_id, latitude, longitude, accuracy_m, heading_deg, speed_kmh, source, updated_at
  ) VALUES (
    v_user,
    v_final_lat,
    v_final_lng,
    CASE WHEN p_accuracy IS NOT NULL AND p_accuracy >= 0 THEN ROUND(LEAST(p_accuracy, 999999), 2) ELSE NULL END,
    CASE WHEN p_heading IS NOT NULL AND p_heading >= 0 AND p_heading <= 360 THEN ROUND(p_heading, 2) ELSE NULL END,
    CASE WHEN p_speed IS NOT NULL AND p_speed >= 0 THEN ROUND(LEAST(p_speed, 999), 2) ELSE NULL END,
    v_source,
    v_now
  )
  ON CONFLICT (driver_id) DO UPDATE SET
    latitude    = EXCLUDED.latitude,
    longitude   = EXCLUDED.longitude,
    accuracy_m  = EXCLUDED.accuracy_m,
    heading_deg = EXCLUDED.heading_deg,
    speed_kmh   = EXCLUDED.speed_kmh,
    source      = EXCLUDED.source,
    updated_at  = EXCLUDED.updated_at;

  RETURN jsonb_build_object(
    'success', true,
    'position_quality', CASE WHEN v_source IN ('gps', 'network') THEN 'live' ELSE 'address' END,
    'source', v_source,
    'updated_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_my_driver_location(numeric, numeric, numeric, numeric, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_my_driver_location(numeric, numeric, numeric, numeric, numeric, text) TO authenticated;
