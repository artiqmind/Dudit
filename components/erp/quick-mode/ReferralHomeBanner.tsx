"use client"

import React, { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button, ListItem } from "@/components/reusable"
import { CheckIcon, ChevronRightIcon, CopyIcon, GiftIcon } from "@/lib/icons"
import { getMyReferralDashboardAction, type MyReferralDashboardData } from "@/app/actions/referrals"
import { useNotification } from "@/hooks/use-notification"
import { formatCurrency } from "@/lib/utils"

const REFERRAL_TAB_URL = "/erp/configuracoes?tab=assinatura&subtab=indicacoes"

export function ReferralHomeBanner() {
    const router = useRouter()
    const { success: notifySuccess, error: notifyError } = useNotification()
    const [data, setData] = useState<MyReferralDashboardData | null>(null)
    const [loading, setLoading] = useState(true)
    const [copied, setCopied] = useState(false)

    useEffect(() => {
        let active = true
        getMyReferralDashboardAction()
            .then((res) => {
                if (!active) return
                if (res.success && res.data) {
                    setData(res.data)
                }
            })
            .catch(() => { })
            .finally(() => {
                if (active) setLoading(false)
            })
        return () => {
            active = false
        }
    }, [])

    const handleCopyLink = async () => {
        if (!data?.referralLink) return
        try {
            await navigator.clipboard.writeText(data.referralLink)
            setCopied(true)
            notifySuccess("Link copiado!", "Compartilhe seu link e ganhe 20% recorrente em cada assinatura.")
            setTimeout(() => setCopied(false), 2500)
        } catch {
            notifyError("Erro", "Não foi possível copiar o link.")
        }
    }

    const totalReferrals = data?.summary.totalReferrals ?? 0
    const activePaidReferrals = data?.summary.activePaidReferrals ?? 0
    const pendingAmount = data?.summary.pendingAmount ?? 0
    const percentLabel = `${Math.round((data?.commissionRate ?? 0.2) * 100)}%`

    const networkLabel = loading
        ? "Carregando sua rede..."
        : totalReferrals === 0
            ? "Nenhum convidado ainda"
            : `${totalReferrals} ${totalReferrals === 1 ? "convidado" : "convidados"} · ${activePaidReferrals} ${activePaidReferrals === 1 ? "assinante" : "assinantes"}`

    return (
        <ListItem
            icon={<GiftIcon className="text-brand-green w-5 h-5 shrink-0" />}
            title={`Indique e ganhe ${percentLabel} todo mês`}
            description="Quem você indicar ganha 15 dias grátis na Dudit e você recebe comissão recorrente."
            className="px-4 py-3 h-full"
            right={
                <div className="flex flex-col items-start sm:items-end gap-2">
                    <div className="flex items-center gap-2">
                        {loading ? (
                            <div className="h-9 w-32 rounded-xl bg-brand-gray dark:bg-dark-border/50 animate-pulse" />
                        ) : (
                            <span className="px-3 py-2 rounded-xl border border-dashed border-brand-border dark:border-dark-border bg-brand-gray/40 dark:bg-dark-background/40 text-sm font-bold tracking-wider font-mono text-brand-dark dark:text-dark-heading">
                                {data?.referralCode || "-"}
                            </span>
                        )}
                        <Button
                            onClick={handleCopyLink}
                            disabled={loading || !data?.referralLink}
                            leftIcon={copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                        >
                            {copied ? "Link copiado!" : "Copiar link"}
                        </Button>
                    </div>
                    <button
                        type="button"
                        onClick={() => router.push(REFERRAL_TAB_URL)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-green hover:underline cursor-pointer"
                    >
                        {networkLabel}
                        {!loading && pendingAmount > 0 && ` · ${formatCurrency(pendingAmount)} a receber`}
                        <span className="inline-flex items-center gap-0.5">
                            · Ver rede
                            <ChevronRightIcon size={13} />
                        </span>
                    </button>
                </div>
            }
        />
    )
}
