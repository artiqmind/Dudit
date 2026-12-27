"use client"

import React, { memo } from "react"
import { IntentPrefetchLink } from "@/components/navigation/IntentPrefetchLink"
import { StarIcon, ClockIcon, TruckIcon, MapPinIcon } from "@/lib/icons"
import { StoreVerificationIcon } from "@/components/marketplace/StoreVerificationIcon"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { getAvatarColor, getBannerUrlByColor, UserProfileImage } from "@/lib/utils/UserProfileImage"
import { getDefaultBannerSeeded } from "@/lib/utils/banner"
import { getStoreUrl } from "@/lib/utils/url-generator"
import { formatCurrency } from "@/lib/utils"
import {
    calculateDistance,
    estimateAverageDeliveryTime,
    estimateDeliveryFeeLabel,
    formatAverageDeliveryTimeFromRange,
    formatDistanceLabel,
    isStoreDeliveryActive,
} from "@/lib/services/location.service"
import { getEffectiveDeliveryRadiusLimit } from "@/lib/delivery/fee"
import { getLocationLabel, normalizeStateUf, type LocationContext } from "@/lib/utils/location-label"
import { resolveStoreVerificationStatus } from "@/lib/marketplace/seller-level"
import { getOpenNowStatus } from "@/lib/utils/opening-hours"

export interface DeliveryStoreCardProps {
    store: any
    userCoords?: { lat: number; lng: number } | null
    locationContext?: LocationContext | null
    className?: string
    priority?: boolean
}

export const DeliveryStoreCard: React.FC<DeliveryStoreCardProps> = memo(({
    store,
    userCoords = null,
    locationContext = null,
    className = "",
    priority = false,
}) => {
    const rawPartner = Array.isArray(store.partners) ? store.partners[0] : store.partners
    const partner = rawPartner || {}
    const storeName = store.name || store.store_name || "Loja"
    const rawStoreAvatar = store.logo_url || store.store_image_url || null
    const storeAvatar = rawStoreAvatar ? getR2ImageUrl(rawStoreAvatar, "thumb") : null
    const hasPartnerLogo = !!rawStoreAvatar && !String(rawStoreAvatar).includes("Placeholder.png")

    const rawBanner = store.banner_url || partner?.banner_url || null
    const bannerUrl = rawBanner && !String(rawBanner).includes("Placeholder.png") ? rawBanner : null
    const fallbackBanner = hasPartnerLogo
        ? getDefaultBannerSeeded(store.id || storeName)
        : getBannerUrlByColor(getAvatarColor(storeName))
    const bannerImage = bannerUrl ? getR2ImageUrl(bannerUrl, "medium") : fallbackBanner

    const city = store.city || partner?.city || ""
    const state = store.state || partner?.state || ""
    const neighborhood = store.neighborhood || partner?.neighborhood || ""
    const isBroadScope = locationContext?.scope === "country" || locationContext?.scope === "state"

    const storeLat = store.latitude ?? partner?.latitude ?? store.addresses?.[0]?.latitude ?? null
    const storeLng = store.longitude ?? partner?.longitude ?? store.addresses?.[0]?.longitude ?? null

    let distanceKm: number | null = null
    if (!isBroadScope) {
        if (typeof partner.distance_km === "number") {
            distanceKm = partner.distance_km
        } else if (typeof store.distance_km === "number") {
            distanceKm = store.distance_km
        } else if (userCoords?.lat && userCoords?.lng && storeLat != null && storeLng != null) {
            distanceKm = Number(calculateDistance(userCoords, { lat: storeLat, lng: storeLng }).toFixed(1))
        }
    }

    const distanceLabel = !isBroadScope
        ? (distanceKm != null ? formatDistanceLabel(distanceKm) : (store.distance_km_formatted || null))
        : null

    const locationLabel = getLocationLabel(
        { city: city || null, state: state || null, neighborhood: neighborhood || null },
        locationContext,
        { full: isBroadScope }
    ) || (city ? (state ? `${city}, ${normalizeStateUf(state)}` : city) : null)

    const rawDeliverySettings = store.delivery_settings ?? partner?.delivery_settings ?? null
    const deliverySettings = Array.isArray(rawDeliverySettings) ? rawDeliverySettings[0] : rawDeliverySettings
    const isDeliveryEnabled = isStoreDeliveryActive(deliverySettings)
    const maxDeliveryKm = isDeliveryEnabled ? getEffectiveDeliveryRadiusLimit(deliverySettings) : null
    const outOfRadius = isDeliveryEnabled && maxDeliveryKm != null && distanceKm != null && distanceKm > maxDeliveryKm

    const deliveryTime = isDeliveryEnabled && !outOfRadius
        ? (distanceKm != null
            ? estimateAverageDeliveryTime(distanceKm)
            : (store.delivery_time_formatted ? formatAverageDeliveryTimeFromRange(store.delivery_time_formatted) : "30-45 min"))
        : null

    const deliveryFeeLabel = isDeliveryEnabled && !outOfRadius
        ? (estimateDeliveryFeeLabel({
            distanceKm,
            baseFee: deliverySettings?.base_fee ?? deliverySettings?.baseFee,
            includedKm: deliverySettings?.included_km ?? deliverySettings?.includedKm,
            extraKmPrice: deliverySettings?.extra_km_price ?? deliverySettings?.extraKmPrice,
            maxDeliveryKm: deliverySettings?.max_delivery_km ?? deliverySettings?.maxDeliveryKm,
            isDeliveryEnabled: true,
            deliveryPayer: deliverySettings?.delivery_payer ?? deliverySettings?.deliveryPayer,
        }) || store.delivery_fee_formatted || null)
        : null

    const isFreeDelivery = deliveryFeeLabel
        ? (deliveryFeeLabel.toLowerCase().includes("grátis") || deliveryFeeLabel.toLowerCase().includes("gratis"))
        : false

    const freeThreshold = Number(deliverySettings?.free_delivery_threshold ?? 0)
    const showFreeThreshold = !isFreeDelivery && freeThreshold > 0

    const openStatus = getOpenNowStatus(store.opening_hours, new Date(), store.timezone || undefined)
    const isClosed = openStatus?.status === "closed"
    const acceptsWhenClosed = Boolean(store.accept_orders_when_closed)

    const rawCategory = typeof store.category === "string" ? store.category.trim() : ""
    const categoryLabel = rawCategory && rawCategory.toLowerCase() !== "loja parceira" ? rawCategory : null

    const showRating = (store.rating ?? 0) > 0
    const verificationStatus = resolveStoreVerificationStatus({
        isVerified: Boolean(store.is_verified || partner?.is_verified),
        isManuallyVerified: Boolean(store.is_manually_verified || partner?.is_manually_verified),
        mpHolderVerified: Boolean(store.mp_holder_verified || partner?.mp_holder_verified),
        createdAt: store.created_at || partner?.created_at || null,
    })

    const statusBadgeClass = openStatus?.status === "open"
        ? "bg-emerald-500 text-white"
        : openStatus?.status === "closing_soon"
            ? "bg-amber-500 text-white"
            : "bg-gray-900/80 text-gray-100"

    return (
        <IntentPrefetchLink
            href={getStoreUrl({ ...store })}
            className={`group flex flex-col rounded-2xl border border-gray-100 dark:border-dark-border bg-white dark:bg-dark-surface overflow-hidden hover:border-brand-green/50 hover:shadow-md transition-all duration-200 ${
                isClosed && !acceptsWhenClosed ? "opacity-80 hover:opacity-100" : ""
            } ${className}`}
        >
            {/* Banner com status ao vivo */}
            <div className="relative w-full aspect-[16/5] bg-gray-100 dark:bg-dark-border/50 overflow-hidden">
                <img
                    src={bannerImage}
                    alt={storeName}
                    width={400}
                    height={125}
                    className={`w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03] ${
                        isClosed && !acceptsWhenClosed ? "grayscale-[35%]" : ""
                    }`}
                    loading={priority ? "eager" : "lazy"}
                />
                {openStatus && (
                    <span
                        className={`absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm ${statusBadgeClass}`}
                    >
                        <span
                            className={`w-1.5 h-1.5 rounded-full ${
                                openStatus.status === "open"
                                    ? "bg-white animate-pulse"
                                    : openStatus.status === "closing_soon"
                                        ? "bg-white"
                                        : "bg-gray-400"
                            }`}
                        />
                        {openStatus.label}
                    </span>
                )}
                {isClosed && acceptsWhenClosed && (
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/95 text-brand-dark shadow-sm">
                        Aceita encomenda
                    </span>
                )}
            </div>

            {/* Corpo do card */}
            <div className="p-3.5 flex flex-col gap-2.5 flex-1">
                <div className="flex items-start gap-3">
                    <UserProfileImage
                        fullName={storeName}
                        imageUrl={storeAvatar && !String(storeAvatar).includes("Placeholder.png") ? storeAvatar : null}
                        className="w-12 h-12 shrink-0 rounded-full ring-2 ring-gray-100 dark:ring-dark-border"
                    />
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                                <h3 className="font-bold text-brand-dark dark:text-dark-heading text-[15px] truncate group-hover:text-brand-green transition-colors">
                                    {storeName}
                                </h3>
                                <StoreVerificationIcon status={verificationStatus} size="sm" />
                            </div>
                            {showRating && (
                                <div className="flex items-center gap-0.5 shrink-0">
                                    <StarIcon size={12} className="text-brand-green fill-brand-green" />
                                    <span className="text-xs font-bold text-brand-dark dark:text-dark-heading">
                                        {Number(store.rating).toFixed(1)}
                                    </span>
                                </div>
                            )}
                        </div>

                        <p className="text-xs text-brand-inactive-text dark:text-dark-body truncate mt-0.5">
                            {[categoryLabel, distanceLabel || locationLabel].filter(Boolean).join(" • ")}
                        </p>
                    </div>
                </div>

                {/* Linha de entrega: tempo + taxa */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-2 border-t border-gray-100 dark:border-dark-border/60 text-xs">
                    {deliveryTime && (
                        <span className="inline-flex items-center gap-1 text-brand-dark dark:text-dark-heading font-semibold">
                            <ClockIcon size={13} className="text-brand-inactive-text dark:text-dark-body" />
                            {deliveryTime}
                        </span>
                    )}
                    {deliveryFeeLabel && (
                        <span
                            className={`inline-flex items-center gap-1 font-bold ${
                                isFreeDelivery
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-brand-dark dark:text-dark-heading"
                            }`}
                        >
                            <TruckIcon size={13} className={isFreeDelivery ? "text-emerald-600 dark:text-emerald-400" : "text-brand-inactive-text dark:text-dark-body"} />
                            {deliveryFeeLabel}
                        </span>
                    )}
                    {!deliveryTime && !deliveryFeeLabel && locationLabel && (
                        <span className="inline-flex items-center gap-1 text-brand-inactive-text dark:text-dark-body">
                            <MapPinIcon size={13} />
                            {locationLabel}
                        </span>
                    )}
                    {showFreeThreshold && (
                        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 ml-auto">
                            Grátis acima de {formatCurrency(freeThreshold)}
                        </span>
                    )}
                </div>
            </div>
        </IntentPrefetchLink>
    )
})

DeliveryStoreCard.displayName = "DeliveryStoreCard"
