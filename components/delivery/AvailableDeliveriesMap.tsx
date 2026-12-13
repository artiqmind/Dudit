"use client"

import { useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { supabaseBrowser } from "@/lib/supabase/browser-client"
import { DRIVER_LOCATION_EVENT } from "./DriverLocationBeacon"
import { normalizeBrazilianAddressQuery } from "@/lib/utils/google-maps"

type MapOffer = {
  id?: string
  assignment_id?: string
  order_id?: string
  order_number?: string | number
  delivery_address?: string
  customer_name?: string
  delivery_fee?: number
  total_amount?: number
  store_name?: string
  partner_name?: string
  latitude?: number | null
  longitude?: number | null
  lat?: number | null
  lng?: number | null
  store_address?: string
  store_latitude?: number | null
  store_longitude?: number | null
  store_lat?: number | null
  store_lon?: number | null
  orders?: Array<{
    order_id?: string
    order_number?: string | number
    delivery_address?: string
    customer_name?: string
    total_amount?: number
    latitude?: number | null
    longitude?: number | null
    lat?: number | null
    lng?: number | null
  }>
}

const DeliveryRouteMap = dynamic(
  () => import("@/components/erp/deliveries/DeliveryRouteMap").then((module) => module.DeliveryRouteMap),
  { ssr: false, loading: () => <div className="h-full min-h-[420px] animate-pulse rounded-2xl bg-slate-100 dark:bg-dark-border" /> },
)

export default function AvailableDeliveriesMap({
  offers,
  drawRoute = false,
  includePickup = false,
  bare = false,
}: {
  offers: MapOffer[]
  drawRoute?: boolean
  includePickup?: boolean
  bare?: boolean
}) {
  const [locations, setLocations] = useState<Record<string, { latitude: number; longitude: number }>>({})
  const [pickupLocation, setPickupLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [driverLocation, setDriverLocation] = useState<{ lat: number; lng: number; quality?: "live" | "address" | "unknown" } | null>(null)
  const pickupAddress = offers.find((offer) => offer.store_address)?.store_address || ""

  useEffect(() => {
    let cancelled = false
    const fetchDriverPosition = async () => {
      try {
        const { data: { user } } = await supabaseBrowser.auth.getUser()
        if (cancelled || !user) return
        const { data } = await supabaseBrowser
          .from("delivery_driver_presence")
          .select("lat, lng, position_quality")
          .eq("user_id", user.id)
          .maybeSingle()
        if (cancelled || !data) return
        const lat = Number(data.lat)
        const lng = Number(data.lng)
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          setDriverLocation({
            lat,
            lng,
            quality: (data.position_quality as "live" | "address" | "unknown") || "unknown",
          })
        }
      } catch {
        // Silent fallback if presence query is unavailable
      }
    }

    void fetchDriverPosition()
    const handleLocationUpdate = () => { void fetchDriverPosition() }
    window.addEventListener(DRIVER_LOCATION_EVENT, handleLocationUpdate)
    return () => {
      cancelled = true
      window.removeEventListener(DRIVER_LOCATION_EVENT, handleLocationUpdate)
    }
  }, [])
  const addresses = useMemo(() => offers.flatMap((offer, index) => {
    const stops = offer.orders?.length ? offer.orders : [offer]
    return stops.map((stop, stopIndex) => ({
      id: `${offer.assignment_id || offer.id || offer.order_id || `offer-${index}`}-${stop.order_id || stopIndex}`,
      address: stop.delivery_address || offer.delivery_address || "",
      displayId: stop.order_number || offer.order_number,
      customerName: stop.customer_name || offer.customer_name,
      amount: Number(stop.total_amount || offer.delivery_fee || 0),
      latitude: Number(stop.latitude ?? stop.lat ?? offer.latitude ?? offer.lat),
      longitude: Number(stop.longitude ?? stop.lng ?? offer.longitude ?? offer.lng),
    }))
  }), [offers])

  useEffect(() => {
    let cancelled = false
    const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.replace(/[\'"]/g, "").trim()
    const unresolved = addresses.filter((item) => !Number.isFinite(item.latitude) || !Number.isFinite(item.longitude))
    if (!token || unresolved.length === 0) return

    const proximity = pickupLocation
      ? `&proximity=${pickupLocation.longitude},${pickupLocation.latitude}`
      : driverLocation
        ? `&proximity=${driverLocation.lng},${driverLocation.lat}`
        : ""

    void Promise.all(unresolved.map(async (item) => {
      const query = normalizeBrazilianAddressQuery(item.address)
      if (!query) return null
      try {
        const response = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?limit=1&country=BR&language=pt${proximity}&access_token=${token}`)
        if (!response.ok) return null
        const result = await response.json()
        const [longitude, latitude] = result.features?.[0]?.center || []
        return Number.isFinite(latitude) && Number.isFinite(longitude) ? [item.id, { latitude, longitude }] as const : null
      } catch {
        return null
      }
    })).then((results) => {
      if (cancelled) return
      setLocations((current) => {
        const next = { ...current }
        for (const result of results) if (result) next[result[0]] = result[1]
        return next
      })
    })

    return () => { cancelled = true }
  }, [addresses, pickupLocation, driverLocation])

  useEffect(() => {
    if (!includePickup) return
    const first = offers[0]
    const lat = Number(first?.store_latitude ?? first?.store_lat)
    const lng = Number(first?.store_longitude ?? first?.store_lon)
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      setPickupLocation({ latitude: lat, longitude: lng })
      return
    }
    const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.replace(/[\'"]/g, "").trim()
    const query = normalizeBrazilianAddressQuery(pickupAddress)
    if (!token || !query) return
    const proximity = driverLocation ? `&proximity=${driverLocation.lng},${driverLocation.lat}` : ""
    let cancelled = false
    void fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?limit=1&country=BR&language=pt${proximity}&access_token=${token}`)
      .then((response) => response.ok ? response.json() : null)
      .then((result) => {
        if (cancelled) return
        const [longitude, latitude] = result?.features?.[0]?.center || []
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) setPickupLocation({ latitude, longitude })
      })
      .catch(() => undefined)
    return () => { cancelled = true }
  }, [includePickup, offers, pickupAddress, driverLocation])

  const points = useMemo(() => addresses.flatMap((item, index) => {
    const position = Number.isFinite(item.latitude) && Number.isFinite(item.longitude)
      ? { latitude: item.latitude, longitude: item.longitude }
      : locations[item.id]
    if (!position) return []
    return [{
      orderId: item.id,
      displayId: String(item.displayId || index + 1),
      position: index + 1,
      latitude: position.latitude,
      longitude: position.longitude,
      address: item.address,
      customerName: item.customerName,
      totalAmount: item.amount,
    }]
  }), [addresses, locations, offers])

  const map = points.length || pickupLocation || driverLocation ? <DeliveryRouteMap
    points={points}
    origin={pickupLocation ? { lat: pickupLocation.latitude, lng: pickupLocation.longitude, name: offers[0]?.store_name || offers[0]?.partner_name || "Local de coleta", address: pickupAddress } : undefined}
    driverLocation={driverLocation}
    drawRoute={drawRoute}
  /> : (
    <div className="absolute inset-0 grid place-items-center px-8 text-center text-sm text-brand-inactive-text">
      {offers.length ? "Localizando os endereços das entregas…" : "O mapa aparecerá quando houver entregas disponíveis."}
    </div>
  )

  if (bare) return <div className="relative h-full w-full overflow-hidden">{map}</div>

  return (
    <div className="relative h-full min-h-[420px] overflow-hidden rounded-2xl border border-brand-border bg-slate-50 dark:border-dark-border dark:bg-dark-surface">
      {map}
      {points.length > 0 && <div className="absolute bottom-4 left-4 z-10 rounded-xl border border-brand-border bg-white/95 px-3 py-2 text-xs shadow-sm dark:border-dark-border dark:bg-dark-surface/95">
        <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-brand-green" />{points.length} {points.length === 1 ? "entrega no mapa" : "entregas no mapa"}
      </div>}
    </div>
  )
}
