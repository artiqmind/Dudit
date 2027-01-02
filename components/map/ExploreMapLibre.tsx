"use client"

import { useEffect, useRef, useState } from "react"
import { useTheme } from "next-themes"
import "maplibre-gl/dist/maplibre-gl.css"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { getAvatarColor, getUserInitials } from "@/lib/utils/UserProfileImage"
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

const STYLE_LIGHT = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json"
const STYLE_DARK = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"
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
    const { resolvedTheme } = useTheme()
    const isDark = resolvedTheme === "dark"
    const containerRef = useRef<HTMLDivElement>(null)
    const mapRef = useRef<any>(null)
    const activeStyleRef = useRef<string>(isDark ? STYLE_DARK : STYLE_LIGHT)
    const markersRef = useRef<Array<{ id: string; marker: any }>>([])
    const [mapReady, setMapReady] = useState(false)
    const [mapError, setMapError] = useState(false)

    // Inicializa MapLibre + OpenFreeMap (bright / fiord) com worker estático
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

                const initialStyle = isDark ? STYLE_DARK : STYLE_LIGHT
                activeStyleRef.current = initialStyle
                const zoomByRadius = radiusKm <= 5 ? 13 : radiusKm <= 10 ? 12 : radiusKm <= 15 ? 11.2 : 10.5

                const map = new maplibregl.Map({
                    container: containerRef.current,
                    style: initialStyle,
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

    // Alterna estilo claro/escuro suavemente quando o tema muda
    useEffect(() => {
        const map = mapRef.current
        if (!map || !mapReady) return
        const nextStyle = isDark ? STYLE_DARK : STYLE_LIGHT
        if (activeStyleRef.current !== nextStyle) {
            activeStyleRef.current = nextStyle
            map.setStyle(nextStyle)
        }
    }, [isDark, mapReady])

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

    // Renderiza pins via DOM seguro (wrapper externo para o MapLibre posicionar com transform,
    // botão interno para hover:scale sem deslocar o marker!)
    useEffect(() => {
        const map = mapRef.current
        if (!map || !mapReady) return

        let cancelled = false

        const syncMarkers = async () => {
            const maplibregl = await import("maplibre-gl")
            if (cancelled || !mapRef.current) return

            markersRef.current.forEach(({ marker }) => marker.remove())
            markersRef.current = []

            // Pin do endereço do usuário
            const userWrapper = document.createElement("div")
            const userDot = document.createElement("div")
            userDot.className = "w-4 h-4 rounded-full bg-brand-green border-2 border-white shadow-md"
            userDot.title = "Seu endereço"
            userWrapper.appendChild(userDot)
            const userMarker = new maplibregl.Marker({ element: userWrapper })
                .setLngLat([centerLng, centerLat])
                .addTo(map)
            markersRef.current.push({ id: "__user__", marker: userMarker })

            for (const store of stores) {
                if (!Number.isFinite(store.latitude) || !Number.isFinite(store.longitude)) continue

                const isSelected = store.id === selectedStoreId

                // Wrapper externo: gerenciado pelo MapLibre (nunca aplicar transform aqui!)
                const wrapper = document.createElement("div")
                wrapper.style.zIndex = isSelected ? "20" : "10"

                // Botão interno: herda a fonte Plus Jakarta Sans real do body e hover:scale seguro no lugar
                const btn = document.createElement("button")
                btn.type = "button"
                btn.setAttribute("aria-label", store.name)
                const bodyFont = typeof window !== "undefined" ? window.getComputedStyle(document.body).fontFamily : ""
                btn.style.fontFamily = bodyFont || "var(--font-sans), 'Plus Jakarta Sans', sans-serif"
                btn.className = [
                    "font-sans flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full shadow-[0_2px_10px_rgba(0,0,0,0.18)] border transition-transform duration-150 ease-out cursor-pointer origin-bottom",
                    isSelected
                        ? "bg-brand-dark text-white border-brand-dark scale-105"
                        : "bg-white text-brand-dark border-gray-200/90 hover:scale-105",
                ].join(" ")

                const avatarWrap = document.createElement("span")
                avatarWrap.className = `w-6 h-6 rounded-full overflow-hidden flex items-center justify-center shrink-0 text-[10px] font-bold text-white ${getAvatarColor(store.name)}`

                const rawLogo = store.logo_url || store.raw?.logo_url || store.raw?.store_image_url || store.raw?.partners?.store_image_url || null
                const safeLogo = rawLogo && !String(rawLogo).includes("Placeholder.png")
                    ? getR2ImageUrl(rawLogo, "thumb")
                    : null

                const renderInitials = () => {
                    avatarWrap.textContent = getUserInitials(store.name)
                }

                if (safeLogo) {
                    const img = document.createElement("img")
                    img.src = safeLogo
                    img.alt = ""
                    img.className = "w-full h-full object-cover"
                    img.onerror = () => {
                        img.remove()
                        renderInitials()
                    }
                    avatarWrap.appendChild(img)
                } else {
                    renderInitials()
                }

                const label = document.createElement("span")
                label.className = "text-[12px] font-bold max-w-[120px] truncate leading-none"
                label.textContent = store.name

                btn.appendChild(avatarWrap)
                btn.appendChild(label)

                btn.addEventListener("click", (e) => {
                    e.stopPropagation()
                    onSelectStore(store)
                })

                wrapper.appendChild(btn)

                const marker = new maplibregl.Marker({ element: wrapper, anchor: "bottom" })
                    .setLngLat([store.longitude, store.latitude])
                    .addTo(map)

                markersRef.current.push({ id: store.id, marker })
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
            <div className={`w-full rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-background flex items-center justify-center text-sm text-brand-inactive-text dark:text-dark-body ${className}`}>
                Não foi possível carregar o mapa agora. Tente novamente em instantes.
            </div>
        )
    }

    return (
        <div className={`relative w-full rounded-2xl overflow-hidden border border-brand-border dark:border-dark-border bg-white dark:bg-dark-background ${className}`}>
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
                <div className="absolute inset-0 flex items-center justify-center bg-white/85 dark:bg-dark-background/85 text-xs font-semibold text-brand-inactive-text dark:text-dark-body">
                    Carregando mapa...
                </div>
            )}
        </div>
    )
}
