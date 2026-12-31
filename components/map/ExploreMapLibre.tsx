"use client"

import { useEffect, useRef, useState } from "react"
import "maplibre-gl/dist/maplibre-gl.css"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"

export interface ExploreMapStore {
    id: string
    name: string
    logo_url?: string | null
    latitude: number
    longitude: number
    rating?: number | null
    category?: string | null
    distance_km?: number | null
    raw: any
}

interface ExploreMapLibreProps {
    centerLat: number
    centerLng: number
    stores: ExploreMapStore[]
    selectedStoreId: string | null
    onSelectStore: (store: ExploreMapStore) => void
    radiusKm: number
    className?: string
}

const OPENFREEMAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty"
const MAPLIBRE_WORKER_URL = "/maplibre-gl-worker.js"

export function ExploreMapLibre({
    centerLat,
    centerLng,
    stores,
    selectedStoreId,
    onSelectStore,
    radiusKm,
    className = "h-full min-h-[55vh] lg:min-h-0",
}: ExploreMapLibreProps) {
    const containerRef = useRef<HTMLDivElement>(null)
    const mapRef = useRef<any>(null)
    const markersRef = useRef<Array<{ id: string; marker: any; el: HTMLElement }>>([])
    const [mapReady, setMapReady] = useState(false)
    const [mapError, setMapError] = useState(false)

    // Inicializa MapLibre + OpenFreeMap usando worker estático em /public (evita erro de MIME/chunk no Next.js)
    useEffect(() => {
        let cancelled = false

        const init = async () => {
            if (!containerRef.current) return
            try {
                const maplibregl = await import("maplibre-gl")
                if (cancelled || !containerRef.current) return

                if (typeof maplibregl.setWorkerUrl === "function") {
                    maplibregl.setWorkerUrl(MAPLIBRE_WORKER_URL)
                }

                const zoomByRadius = radiusKm <= 5 ? 13 : radiusKm <= 10 ? 12 : radiusKm <= 15 ? 11.2 : 10.5

                const map = new maplibregl.Map({
                    container: containerRef.current,
                    style: OPENFREEMAP_STYLE_URL,
                    center: [centerLng, centerLat],
                    zoom: zoomByRadius,
                    attributionControl: { compact: true },
                })

                map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right")

                map.on("load", () => {
                    if (!cancelled) setMapReady(true)
                })

                map.on("error", () => {
                    if (!cancelled) setMapError(true)
                })

                mapRef.current = map
            } catch {
                if (!cancelled) setMapError(true)
            }
        }

        void init()

        return () => {
            cancelled = true
            markersRef.current.forEach(({ marker }) => marker.remove())
            markersRef.current = []
            if (mapRef.current) {
                mapRef.current.remove()
                mapRef.current = null
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // Atualiza zoom suavemente ao mudar o raio ou centro (sem recriar o mapa)
    useEffect(() => {
        const map = mapRef.current
        if (!map || !mapReady) return
        const zoomByRadius = radiusKm <= 5 ? 13 : radiusKm <= 10 ? 12 : radiusKm <= 15 ? 11.2 : 10.5
        map.easeTo({
            center: [centerLng, centerLat],
            zoom: zoomByRadius,
            duration: 400,
        })
    }, [centerLat, centerLng, radiusKm, mapReady])

    // Renderiza pins via DOM seguro (sem innerHTML)
    useEffect(() => {
        const map = mapRef.current
        if (!map || !mapReady) return

        let cancelled = false

        const syncMarkers = async () => {
            const maplibregl = await import("maplibre-gl")
            if (cancelled || !mapRef.current) return

            markersRef.current.forEach(({ marker }) => marker.remove())
            markersRef.current = []

            const userDot = document.createElement("div")
            userDot.className = "w-4 h-4 rounded-full bg-brand-green border-2 border-white shadow-md"
            userDot.title = "Seu endereço"
            const userMarker = new maplibregl.Marker({ element: userDot })
                .setLngLat([centerLng, centerLat])
                .addTo(map)
            markersRef.current.push({ id: "__user__", marker: userMarker, el: userDot })

            for (const store of stores) {
                if (!Number.isFinite(store.latitude) || !Number.isFinite(store.longitude)) continue

                const isSelected = store.id === selectedStoreId
                const btn = document.createElement("button")
                btn.type = "button"
                btn.setAttribute("aria-label", store.name)
                btn.className = [
                    "flex items-center gap-1.5 px-2.5 py-1.5 rounded-full shadow-md border transition-transform cursor-pointer",
                    isSelected
                        ? "bg-brand-dark text-white border-brand-green scale-110 z-20"
                        : "bg-white text-brand-dark border-gray-200 hover:scale-105 z-10",
                ].join(" ")

                const avatarWrap = document.createElement("span")
                avatarWrap.className = "w-5 h-5 rounded-full overflow-hidden bg-brand-gray flex items-center justify-center shrink-0"

                const safeLogo = store.logo_url && !String(store.logo_url).includes("Placeholder.png")
                    ? getR2ImageUrl(store.logo_url, "thumb")
                    : null

                if (safeLogo) {
                    const img = document.createElement("img")
                    img.src = safeLogo
                    img.alt = ""
                    img.className = "w-full h-full object-cover"
                    avatarWrap.appendChild(img)
                } else {
                    const pointer = document.createElement("img")
                    pointer.src = "/images/Pointer.png"
                    pointer.alt = ""
                    pointer.className = "w-4 h-4 object-contain"
                    avatarWrap.appendChild(pointer)
                }

                const label = document.createElement("span")
                label.className = "text-[11px] font-bold max-w-[110px] truncate"
                label.textContent = store.name

                btn.appendChild(avatarWrap)
                btn.appendChild(label)

                btn.addEventListener("click", (e) => {
                    e.stopPropagation()
                    onSelectStore(store)
                })

                const marker = new maplibregl.Marker({ element: btn, anchor: "bottom" })
                    .setLngLat([store.longitude, store.latitude])
                    .addTo(map)

                markersRef.current.push({ id: store.id, marker, el: btn })
            }
        }

        void syncMarkers()
        return () => {
            cancelled = true
        }
    }, [stores, selectedStoreId, centerLat, centerLng, mapReady, onSelectStore])

    if (mapError) {
        return (
            <div className={`w-full rounded-2xl border border-brand-border dark:border-dark-border bg-brand-gray dark:bg-dark-surface flex items-center justify-center text-sm text-brand-inactive-text dark:text-dark-body ${className}`}>
                Não foi possível carregar o mapa agora. Tente novamente em instantes.
            </div>
        )
    }

    return (
        <div className={`relative w-full rounded-2xl overflow-hidden border border-brand-border dark:border-dark-border bg-brand-gray dark:bg-dark-surface ${className}`}>
            <div ref={containerRef} className="w-full h-full" />
            {!mapReady && (
                <div className="absolute inset-0 flex items-center justify-center bg-brand-gray/80 dark:bg-dark-surface/80 text-xs font-semibold text-brand-inactive-text dark:text-dark-body">
                    Carregando mapa...
                </div>
            )}
        </div>
    )
}
