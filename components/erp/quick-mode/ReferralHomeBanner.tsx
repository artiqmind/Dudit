"use client"

import React, { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button, Badge } from "@/components/reusable"
import { CheckIcon, ChevronRightIcon, CopyIcon, GiftIcon, Users } from "@/lib/icons"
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

    return (
        <section className="rounded-2xl bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
                        <GiftIcon size={18} />
                    </span>
                    <div className="min-w-0">
                        <p className="text-sm font-bold text-brand-dark dark:text-dark-heading leading-tight">
                            Indique e ganhe {percentLabel} todo mês
                        </p>
                        <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-snug mt-0.5">
                            Quem você indicar ganha 15 dias grátis na Dudit.
                        </p>
                    </div>
                </div>
                {!loading && pendingAmount > 0 && (
                    <Badge variant="green" className="text-[11px] px-2 py-0.5 shrink-0">
                        {formatCurrency(pendingAmount)}
                    </Badge>
                )}
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-dashed border-brand-border dark:border-dark-border bg-brand-gray/30 dark:bg-dark-background/40 pl-3 pr-1.5 py-1.5">
                {loading ? (
                    <div className="h-5 w-28 rounded bg-brand-gray dark:bg-dark-border/50 animate-pulse" />
                ) : (
                    <span className="flex-1 min-w-0 truncate text-sm font-bold tracking-wider font-mono text-brand-dark dark:text-dark-heading">
                        {data?.referralCode || "-"}
                    </span>
                )}
                <Button
                    onClick={handleCopyLink}
                    disabled={loading || !data?.referralLink}
                    className="h-8 px-3 text-xs shrink-0"
                    leftIcon={copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                >
                    {copied ? "Link copiado!" : "Copiar link"}
                </Button>
            </div>

            <button
                type="button"
                onClick={() => router.push(REFERRAL_TAB_URL)}
                className="group flex items-center justify-between gap-2 text-xs text-brand-inactive-text dark:text-dark-body hover:text-brand-dark dark:hover:text-dark-heading transition-colors cursor-pointer"
            >
                <span className="flex items-center gap-1.5 min-w-0">
                    <Users size={14} className="shrink-0" />
                    {loading
                        ? "Carregando sua rede..."
                        : totalReferrals === 0
                            ? "Nenhum convidado ainda"
                            : `${totalReferrals} ${totalReferrals === 1 ? "convidado" : "convidados"} · ${activePaidReferrals} ${activePaidReferrals === 1 ? "assinante" : "assinantes"}`}
                </span>
                <span className="inline-flex items-center gap-0.5 font-semibold text-brand-green shrink-0">
                    Ver rede
                    <ChevronRightIcon size={14} />
                </span>
            </button>
        </section>
    )
}
