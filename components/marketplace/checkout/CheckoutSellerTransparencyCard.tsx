"use client"

import React, { useState } from "react"
import { ShieldIcon, CheckCircleIcon } from "@/lib/icons"
import { Badge, Button } from "@/components/reusable"
import { StorePoliciesModal } from "@/components/marketplace/StorePoliciesModal"

interface CheckoutSellerTransparencyCardProps {
  partnerId: string
  storeName: string
  documentLabel?: string | null
  documentType?: "cnpj" | "cpf" | null
  cityState?: string | null
  verificationStatus?: "verified" | "new" | "standard"
  isOnlinePayment?: boolean
  paymentProviderLabel?: string
}

export function CheckoutSellerTransparencyCard({
  partnerId,
  storeName,
  documentLabel,
  documentType,
  cityState,
  verificationStatus = "standard",
  isOnlinePayment = true,
  paymentProviderLabel = "Mercado Pago",
}: CheckoutSellerTransparencyCardProps) {
  const [showPolicies, setShowPolicies] = useState(false)

  const docPrefix = documentType === "cnpj" ? "CNPJ" : documentType === "cpf" ? "CPF" : null

  return (
    <>
      <div className="border border-brand-border dark:border-dark-border rounded-xl bg-white dark:bg-dark-surface p-4 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">
                Vendido e entregue por
              </span>
              {verificationStatus === "verified" ? (
                <Badge variant="green" icon={<CheckCircleIcon className="w-3.5 h-3.5" />}>
                  Loja Verificada
                </Badge>
              ) : verificationStatus === "new" ? (
                <Badge variant="gray">
                  Loja Nova na Dudit
                </Badge>
              ) : null}
            </div>
            <p className="text-sm font-bold text-brand-dark dark:text-dark-heading truncate mt-0.5">
              {storeName}
            </p>
            {(documentLabel || cityState) && (
              <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-0.5">
                {[
                  docPrefix && documentLabel ? `${docPrefix} ${documentLabel}` : null,
                  cityState || null,
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </p>
            )}
          </div>

          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={() => setShowPolicies(true)}
            className="shrink-0 !px-0 !h-auto text-xs"
          >
            Políticas
          </Button>
        </div>

        <div className="flex items-start gap-2 pt-2 border-t border-brand-border dark:border-dark-border text-xs text-brand-inactive-text dark:text-dark-body leading-relaxed">
          <ShieldIcon className="w-3.5 h-3.5 shrink-0 mt-0.5 text-brand-dark dark:text-dark-heading" />
          <span>
            {isOnlinePayment ? (
              <>
                Pagamento processado direto para <strong className="font-semibold text-brand-dark dark:text-dark-heading">{storeName}</strong> via {paymentProviderLabel}. A Dudit fornece a tecnologia da vitrine; entrega, garantia e reembolso são de responsabilidade da loja (prazo de resposta de até 2 dias úteis).
              </>
            ) : (
              <>
                Pagamento combinado direto com <strong className="font-semibold text-brand-dark dark:text-dark-heading">{storeName}</strong>. A Dudit fornece a tecnologia da vitrine; entrega, garantia e reembolso são de responsabilidade da loja (prazo de resposta de até 2 dias úteis).
              </>
            )}
          </span>
        </div>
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
