"use client"

import React, { useState } from "react"
import { StoreIcon } from "@/lib/icons"
import { Button, IconPlaceholder, SidebarCard } from "@/components/reusable"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { StoreVerificationIcon } from "@/components/marketplace/StoreVerificationIcon"
import { toggleStoreManualVerificationAction } from "@/app/actions/admin/store-verification"
import StepUpModal from "@/components/admin/StepUpModal"
import Link from "next/link"

interface AdminStoreCardProps {
    store: {
        logo_url?: string | null
        name?: string | null
        risk_score?: number | null
        phone?: string | null
        id?: string | null
        cnpj?: string | null
        [key: string]: any
    }
    fallbackStoreId?: string | null
    linkToPartner?: boolean
}

export function AdminStoreCard({ store, fallbackStoreId, linkToPartner = true }: AdminStoreCardProps) {
    const storeId = store.id || fallbackStoreId
    const [manuallyVerified, setManuallyVerified] = useState(Boolean(store.is_manually_verified))
    const [togglingVerify, setTogglingVerify] = useState(false)
    const [isStepUpOpen, setIsStepUpOpen] = useState(false)

    const handleToggleVerify = async () => {
        if (!storeId || togglingVerify) return
        setIsStepUpOpen(true)
    }

    const executeToggleVerify = async (stepUpToken: string) => {
        if (!storeId || togglingVerify) return
        setIsStepUpOpen(false)
        setTogglingVerify(true)
        try {
            const next = !manuallyVerified
            const res = await toggleStoreManualVerificationAction({ storeId, verified: next, stepUpToken })
            if (res.success) {
                setManuallyVerified(next)
            }
        } finally {
            setTogglingVerify(false)
        }
    }

    return (
        <SidebarCard hasTopStrip hasSeparator title="Dados da Loja">
            <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-brand-gray dark:bg-dark-border/50 border border-brand-border dark:border-dark-border flex items-center justify-center overflow-hidden shrink-0">
                    {store.logo_url ? (
                        <img src={getR2ImageUrl(store.logo_url)} alt="" className="w-full h-full object-cover" />
                    ) : (
                        <IconPlaceholder
                            icon={StoreIcon}
                            containerSize="w-12 h-12"
                            iconSize="w-6 h-6"
                        />
                    )}
                </div>
                <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <h3 className="font-bold text-base text-brand-dark dark:text-dark-heading truncate">
                            {store.name || "Loja Parceira"}
                        </h3>
                        {manuallyVerified && <StoreVerificationIcon status="verified" size="sm" />}
                    </div>
                    <span className="text-xs text-brand-inactive-text">
                        Pontuação de Risco: <strong>{store.risk_score || 0} pts</strong>
                    </span>
                </div>
            </div>

            <div className="space-y-2 text-sm">
                {store.phone && (
                    <div className="flex justify-between">
                        <span className="text-brand-inactive-text">Telefone</span>
                        <span className="font-bold text-brand-dark dark:text-dark-heading">{store.phone}</span>
                    </div>
                )}
                {store.cnpj && (
                    <div className="flex justify-between">
                        <span className="text-brand-inactive-text">CNPJ</span>
                        <span className="font-bold text-brand-dark dark:text-dark-heading">{store.cnpj}</span>
                    </div>
                )}
                {storeId && (
                    <div className="flex justify-between text-xs">
                        <span className="text-brand-inactive-text">ID da Loja</span>
                        <span className="font-mono text-brand-dark dark:text-dark-heading">{storeId.slice(0, 8)}...</span>
                    </div>
                )}
                {storeId && (
                    <div className="pt-2 border-t border-brand-border dark:border-dark-border flex items-center justify-between gap-2">
                        <span className="text-xs text-brand-inactive-text">
                            {manuallyVerified ? "Verificada manualmente" : "Verificação manual"}
                        </span>
                        <Button
                            variant={manuallyVerified ? "outline" : "default"}
                            size="sm"
                            onClick={handleToggleVerify}
                            disabled={togglingVerify}
                        >
                            {togglingVerify ? "Salvando..." : manuallyVerified ? "Remover selo" : "Verificar loja"}
                        </Button>
                    </div>
                )}
                {storeId && linkToPartner && (
                    <div className="pt-2">
                        <Link
                            href={`/ddt-admin/partners?view=${storeId}`}
                            className="text-xs font-bold text-brand-green hover:underline"
                        >
                            Ver ficha completa da loja →
                        </Link>
                    </div>
                )}
            </div>
            <StepUpModal
                isOpen={isStepUpOpen}
                onClose={() => setIsStepUpOpen(false)}
                onAuthenticated={executeToggleVerify}
                title="Confirmar selo de verificação"
                description="Digite sua senha de administrador para alterar a verificação manual desta loja."
            />
        </SidebarCard>
    )
}
