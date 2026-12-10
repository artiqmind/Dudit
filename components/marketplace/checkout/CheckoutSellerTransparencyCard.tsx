"use client"

import React, { useState } from "react"
import { Button, ListItem } from "@/components/reusable"
import { UserProfileImage } from "@/lib/utils/UserProfileImage"
import { StorePoliciesModal, prefetchStorePoliciesModalData } from "@/components/marketplace/StorePoliciesModal"
import { StoreVerificationIcon } from "@/components/marketplace/StoreVerificationIcon"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import type { StoreVerificationStatus } from "@/lib/marketplace/seller-level"

interface CheckoutSellerTransparencyCardProps {
  partnerId: string
  storeName: string
  storeLogoUrl?: string | null
  cnpjLabel?: string | null
  verificationStatus?: StoreVerificationStatus
  isOnlinePayment?: boolean
}

export function CheckoutSellerTransparencyCard({
  partnerId,
  storeName,
  storeLogoUrl,
  cnpjLabel,
  verificationStatus = "standard",
  isOnlinePayment = true,
}: CheckoutSellerTransparencyCardProps) {
  const [showPolicies, setShowPolicies] = useState(false)

  const avatarUrl =
    storeLogoUrl && !storeLogoUrl.includes("Placeholder.png")
      ? getR2ImageUrl(storeLogoUrl, "thumb")
      : null

  const paymentLine = isOnlinePayment
    ? "Pagamento direto à loja"
    : "Pagamento combinado com a loja"

  const descriptionText = cnpjLabel
    ? `CNPJ ${cnpjLabel} • ${paymentLine}`
    : paymentLine

  return (
    <>
      <div onMouseEnter={() => prefetchStorePoliciesModalData(partnerId)}>
        <ListItem
          onClick={() => setShowPolicies(true)}
        wrapRight={false}
        className="px-4 py-3"
        left={
          <UserProfileImage
            fullName={storeName}
            imageUrl={avatarUrl}
            className="w-10 h-10 shrink-0"
          />
        }
        title={
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <span className="truncate">{storeName}</span>
            <StoreVerificationIcon status={verificationStatus} size="sm" />
          </span>
        }
        description={descriptionText}
        right={
          <Button
            type="button"
            variant="link"
            size="sm"
            onFocus={() => prefetchStorePoliciesModalData(partnerId)}
            onClick={(e) => {
              e.stopPropagation()
              setShowPolicies(true)
            }}
            className="shrink-0 !px-0 !h-auto text-xs"
          >
            Saiba mais
          </Button>
        }
      />
      </div>

      <StorePoliciesModal
        isOpen={showPolicies}
        onClose={() => setShowPolicies(false)}
        partnerId={partnerId}
        storeName={storeName}
      />
    </>
  )
}
