"use client"

import { useEffect, useRef, useState } from "react"
import "maplibre-gl/dist/maplibre-gl.css"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { PlusIcon, MinusIcon, XIcon } from "@/lib/icons"
import { Maximize2 } from "lucide-react"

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
    isExpanded?: boolean
    onToggleExpand?: () => void
    onHideMap?: () => void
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
    isExpanded = false,
    onToggleExpand,
    onHideMap,
}: ExploreMapLibreProps) {
    const containerRef = useRef<HTMLDivElement>(null)
    const mapRef = useRef<any>(null)
    const markersRef = useRef<Array<{ id: string; marker: any; el: HTMLElement }>>([])
    const [mapReady, setMapReady] = useState(false)
    const [mapError, setMapError] = useState(false)

    // Inicializa MapLibre + OpenFreeMap usando worker estático em /public
    useEffect(() => {
        let cancelled = false
        let resizeObserver: ResizeObserver | null = null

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

                map.on("load", () => {
                    if (!cancelled) setMapReady(true)
                })

                map.on("error", () => {
                    if (!cancelled) setMapError(true)
                })

                mapRef.current = map

                if (typeof ResizeObserver !== "undefined" && containerRef.current) {
                    resizeObserver = new ResizeObserver(() => {
                        mapRef.current?.resize()
                    })
                    resizeObserver.observe(containerRef.current)
                }
            } catch {
                if (!cancelled) setMapError(true)
            }
        }

        void init()

        return () => {
            cancelled = true
            resizeObserver?.disconnect()
            markersRef.current.forEach(({ marker }) => marker.remove())
            markersRef.current = []
            if (mapRef.current) {
                mapRef.current.remove()
                mapRef.current = null
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // Atualiza zoom suavemente ao mudar o raio ou centro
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
                    "flex items-center gap-1.5 px-2.5 py-1.5 rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.16)] border transition-transform cursor-pointer",
                    isSelected
                        ? "bg-brand-dark text-white border-brand-dark scale-110 z-20"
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
                label.className = "text-[11px] font-bold max-w-[115px] truncate"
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

    const handleZoomIn = () => {
        mapRef.current?.zoomIn({ duration: 250 })
    }

    const handleZoomOut = () => {
        mapRef.current?.zoomOut({ duration: 250 })
    }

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

            {/* Controles flutuantes limpos estilo Airbnb (topo direito) */}
            <div className="absolute top-3 right-3 z-20 flex flex-col items-center gap-2.5">
                {onToggleExpand && (
                    <button
                        type="button"
                        onClick={onToggleExpand}
                        title={isExpanded ? "Sair da tela cheia" : "Expandir mapa"}
                        aria-label={isExpanded ? "Sair da tela cheia" : "Expandir mapa"}
                        className="w-10 h-10 rounded-full bg-white dark:bg-dark-surface text-brand-dark dark:text-dark-heading shadow-[0_2px_8px_rgba(0,0,0,0.16)] border border-gray-200/80 dark:border-dark-border flex items-center justify-center hover:bg-gray-50 dark:hover:bg-dark-border/50 transition-all cursor-pointer"
                    >
                        {isExpanded ? <XIcon size={16} strokeWidth={2.5} /> : <Maximize2 className="w-4 h-4" />}
                    </button>
                )}

                {onHideMap && !isExpanded && (
                    <button
                        type="button"
                        onClick={onHideMap}
                        title="Ocultar mapa"
                        aria-label="Ocultar mapa"
                        className="w-10 h-10 rounded-full bg-white dark:bg-dark-surface text-brand-dark dark:text-dark-heading shadow-[0_2px_8px_rgba(0,0,0,0.16)] border border-gray-200/80 dark:border-dark-border flex items-center justify-center hover:bg-gray-50 dark:hover:bg-dark-border/50 transition-all cursor-pointer"
                    >
                        <XIcon size={16} strokeWidth={2.5} />
                    </button>
                )}

                {/* Pill de Zoom + / - estilo Airbnb */}
                <div className="flex flex-col rounded-full bg-white dark:bg-dark-surface shadow-[0_2px_8px_rgba(0,0,0,0.16)] border border-gray-200/80 dark:border-dark-border overflow-hidden">
                    <button
                        type="button"
                        onClick={handleZoomIn}
                        title="Aumentar zoom"
                        aria-label="Aumentar zoom"
                        className="w-10 h-10 flex items-center justify-center text-brand-dark dark:text-dark-heading hover:bg-gray-50 dark:hover:bg-dark-border/50 transition-colors cursor-pointer"
                    >
                        <PlusIcon size={16} strokeWidth={2.5} />
                    </button>
                    <div className="h-px w-6 mx-auto bg-gray-200 dark:bg-dark-border" />
                    <button
                        type="button"
                        onClick={handleZoomOut}
                        title="Diminuir zoom"
                        aria-label="Diminuir zoom"
                        className="w-10 h-10 flex items-center justify-center text-brand-dark dark:text-dark-heading hover:bg-gray-50 dark:hover:bg-dark-border/50 transition-colors cursor-pointer"
                    >
                        <MinusIcon size={16} strokeWidth={2.5} />
                    </button>
                </div>
            </div>

            {!mapReady && (
                <div className="absolute inset-0 flex items-center justify-center bg-brand-gray/80 dark:bg-dark-surface/80 text-xs font-semibold text-brand-inactive-text dark:text-dark-body">
                    Carregando mapa...
                </div>
            )}
        </div>
    )
}
