"use client"

import React, { useState } from "react"
import { useRouter } from "next/navigation"
import { FormSection } from "@/components/reusable/FormSection"
import { IconPlaceholder } from "@/components/reusable"
import type { CityOfferStore } from "@/app/actions/marketplace/city-offers"
import { CouponBannerCard } from "./CityOffersCarousel"

interface CouponsPageClientProps {
  items: CityOfferStore[]
  cityLabel?: string | null
  citySlug?: string | null
}

export function CouponsPageClient({
  items,
  cityLabel,
  citySlug,
}: CouponsPageClientProps) {
  const router = useRouter()
  const [copiedCode, setCopiedCode] = useState<string | null>(null)

  const title =
    cityLabel && cityLabel !== "Brasil"
      ? `Cupons e Cashback em ${cityLabel}`
      : "Cupons e Cashback disponíveis"

  const subtitle =
    cityLabel && cityLabel !== "Brasil"
      ? `Economize direto com cupons e crédito de volta nas lojas de ${cityLabel}`
      : "Economize direto com cupons e crédito de volta nas lojas da sua região"

  const handleCopyCoupon = (e: React.MouseEvent, code: string) => {
    e.preventDefault()
    e.stopPropagation()
    try {
      navigator.clipboard?.writeText(code)
      sessionStorage.setItem("dudit_pending_coupon", code)
    } catch {
      // Ignore clipboard failures
    }
    setCopiedCode(code)
    setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000)
  }

  const exploreHref =
    citySlug && citySlug !== "brasil"
      ? `/explorar/${encodeURIComponent(citySlug)}`
      : "/explorar"

  return (
    <div className="flex-1 flex flex-col container mx-auto px-4 lg:px-2 max-w-[1400px] w-full pt-6 md:pt-10 pb-20 mt-[70px] lg:mt-[108px]">
      <FormSection title={title} description={subtitle}>
        {items.length === 0 ? (
          <div className="flex justify-center py-12">
            <IconPlaceholder
              placeholderType="image"
              imageSrc="/images/mascots/NaoEncontrado.png"
              imageAlt="Nenhum cupom encontrado"
              title="Nenhum cupom disponível no momento"
              subtitle="Ainda não encontramos lojas com cupons ou cashback ativos nesta região."
              buttons={[
                {
                  text: "Explorar lojas",
                  action: () => router.push(exploreHref),
                  variant: "default",
                },
              ]}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-6">
            {items.map((store) => (
              <CouponBannerCard
                key={store.storeId}
                store={store}
                isCopied={Boolean(store.topCoupon && copiedCode === store.topCoupon.code)}
                onCopyCoupon={handleCopyCoupon}
              />
            ))}
          </div>
        )}
      </FormSection>
    </div>
  )
}
