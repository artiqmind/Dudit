"use client"

import React, { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { Badge, Button, Tooltip } from "@/components/reusable"
import { AlertTriangleIcon, ClockIcon, MapPinIcon, MotorbikeIcon, PackageIcon } from "@/lib/icons"
import { getDeliveryLocality } from "@/lib/utils/address"
import { buildGoogleMapsUrl } from "@/lib/utils/google-maps"
import { formatCurrency } from "@/lib/utils"
import { type AvailableDeliveryOffer } from "./AvailableDeliveryListRow"

interface AvailableDeliveryGridCardProps {
    offer: AvailableDeliveryOffer
    onAccept: (assignmentId: string) => void
    onDecline: (assignmentId: string) => void
    onView?: (offer: AvailableDeliveryOffer) => void
    isAccepting?: boolean
    isDeclining?: boolean
}

export default function AvailableDeliveryGridCard({
    offer,
    onAccept,
    onDecline,
    onView,
    isAccepting = false,
    isDeclining = false,
}: AvailableDeliveryGridCardProps) {
    const router = useRouter()
    const assignmentId = offer.assignment_id || offer.id || ""
    const [elapsedMinutes, setElapsedMinutes] = useState<number | null>(null)
    const [tierSecondsLeft, setTierSecondsLeft] = useState<number | null>(null)

    useEffect(() => {
        const calc = () => {
            if (offer.assigned_at) {
                setElapsedMinutes(Math.max(0, Math.floor((Date.now() - new Date(offer.assigned_at).getTime()) / 60000)))
            }
            setTierSecondsLeft(offer.offer_expires_at
                ? Math.max(0, Math.floor((new Date(offer.offer_expires_at).getTime() - Date.now()) / 1000))
                : null)
        }
        calc()
        const interval = setInterval(calc, offer.offer_expires_at ? 1000 : 30000)
        return () => clearInterval(interval)
    }, [offer.assigned_at, offer.offer_expires_at])

    const orderCount = Number(offer.order_count || offer.orders?.length || 1)
    const orderLabel = orderCount > 1
        ? `Rota com ${orderCount} pedidos`
        : offer.order_number
            ? `#${offer.order_number}`
            : `#${String(offer.order_id || assignmentId).slice(0, 8)}`
    const locality = getDeliveryLocality(offer.delivery_address)
    const destination = locality.neighborhood || offer.delivery_address || "Região local"
    const mapsUrl = buildGoogleMapsUrl({
        address: offer.delivery_address,
        latitude: offer.latitude ?? offer.lat,
        longitude: offer.longitude ?? offer.lng,
        city: locality.city || offer.store_city,
        state: locality.state || offer.store_state,
    }) || "https://www.google.com/maps/search/?api=1&query=Brasil"

    const handleView = () => {
        if (onView) onView(offer)
        else if (assignmentId) router.push(`/entregadores/entregas-disponiveis?view=${assignmentId}`)
    }

    const timeLabel = tierSecondsLeft !== null && tierSecondsLeft > 0
        ? `Fecha em ${tierSecondsLeft}s`
        : elapsedMinutes !== null
            ? elapsedMinutes === 0 ? "Agora" : `Há ${elapsedMinutes} min`
            : "-"
    const distanceLabel = offer.pickup_distance_km != null
        ? offer.pickup_distance_km === 0
            ? "No local"
            : `${offer.pickup_distance_km} km${offer.pickup_minutes != null ? ` · ${offer.pickup_minutes} min` : ""}`
        : "-"
    const isBusy = isAccepting || isDeclining

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="group relative flex h-full cursor-pointer flex-col rounded-2xl border border-brand-border bg-white p-4 transition-all duration-300 hover:border-brand-dark/30 dark:border-dark-border dark:bg-dark-surface dark:hover:border-brand-gray/30"
            onClick={handleView}
        >
            <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-brand-border bg-brand-gray dark:border-dark-border dark:bg-dark-border">
                    <MotorbikeIcon className="h-6 w-6 text-brand-inactive-text dark:text-dark-body" />
                </div>

                <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                        <h3 className="min-w-0 flex-1 truncate text-sm font-bold leading-tight text-brand-dark dark:text-dark-heading" title={orderLabel}>
                            {orderLabel}
                        </h3>
                        <div className="flex shrink-0 flex-nowrap items-center gap-1.5">
                            <Tooltip text="Oferta disponível"><Badge variant="orange" icon={<ClockIcon size={14} />} /></Tooltip>
                            {orderCount > 1 && <Tooltip text={`${orderCount} pedidos nesta rota`}><Badge variant="purple" icon={<PackageIcon size={14} />} /></Tooltip>}
                            {offer.dimensions_unknown && <Tooltip text="Dimensões dos itens não informadas"><Badge variant="orange" icon={<PackageIcon size={14} />} /></Tooltip>}
                            {offer.vehicle_compatible === false && <Tooltip text="Volume ou peso acima do recomendado para seu veículo"><Badge variant="red" icon={<AlertTriangleIcon size={14} />} /></Tooltip>}
                        </div>
                    </div>
                    <div className="mt-1 truncate text-sm font-medium text-brand-inactive-text dark:text-dark-body">
                        {offer.store_name || offer.partner_name || "Estabelecimento"}
                    </div>
                </div>
            </div>

            <div className="mt-4 flex items-start justify-between gap-3 border-t border-brand-border pt-3 dark:border-dark-border">
                <div className="min-w-0">
                    <div className="text-sm font-medium text-brand-inactive-text dark:text-dark-body">Destino</div>
                    <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        title="Abrir bairro no Google Maps"
                        onClick={(event) => event.stopPropagation()}
                        className="mt-0.5 inline-flex max-w-full items-center gap-1 text-base font-semibold text-brand-dark hover:text-brand-green dark:text-dark-heading"
                    >
                        <MapPinIcon size={15} className="shrink-0" />
                        <span className="truncate">{destination}</span>
                    </a>
                </div>
                <div className="shrink-0 text-right">
                    <div className="text-sm font-medium text-brand-inactive-text dark:text-dark-body">Até a loja</div>
                    <div className="mt-0.5 whitespace-nowrap text-sm font-semibold text-brand-dark dark:text-dark-heading">{distanceLabel}</div>
                    <div className="whitespace-nowrap text-sm text-brand-inactive-text dark:text-dark-body">{timeLabel}</div>
                </div>
            </div>

            <div className="mt-auto flex flex-wrap items-end justify-between gap-3 border-t border-brand-border pt-3 dark:border-dark-border">
                <div>
                    <div className="text-sm font-medium text-brand-inactive-text dark:text-dark-body">Remuneração</div>
                    <div className="mt-0.5 text-base font-bold text-brand-green">
                        {formatCurrency(offer.delivery_fee || 0)}{offer.bonus_amount ? ` + ${formatCurrency(offer.bonus_amount)}` : ""}
                    </div>
                    {offer.rs_per_km != null && offer.rs_per_km > 0 && <div className="text-sm text-brand-inactive-text dark:text-dark-body">{formatCurrency(offer.rs_per_km)}/km</div>}
                </div>
                <div className="flex shrink-0 items-center gap-2" onClick={(event) => event.stopPropagation()}>
                    <Button variant="destructive" size="sm" onClick={() => onDecline(assignmentId)} disabled={isBusy} isLoading={isDeclining}>
                        Recusar
                    </Button>
                    <Button size="sm" onClick={() => onAccept(assignmentId)} disabled={isBusy} isLoading={isAccepting}>
                        Aceitar
                    </Button>
                </div>
            </div>
        </motion.div>
    )
}
