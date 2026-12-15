"use client"

import React, { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import { XIcon } from "@/lib/icons"
import { Button } from "@/components/reusable"
import { usePlanUpgrade } from "@/components/erp/subscription/PlanUpgradeModal"
import { trackEvent } from "@/lib/analytics"

const TIP_ID = "national_selling_products"
const STORAGE_LAST_SEEN_KEY = "dudit:dino_tip:national_selling:last_seen"
const STORAGE_NEVER_KEY = "dudit:dino_tip:national_selling:never"
const SESSION_CHECKED_KEY = "dudit:dino_tip:national_selling:session_checked"

const COOLDOWN_MS = 5 * 24 * 60 * 60 * 1000 // 5 dias entre aparições
const SHOW_PROBABILITY = 0.35 // ~35% de chance ao entrar na página de produtos
const SHOW_DELAY_MS = 1800

export interface DinoNationalTipWidgetProps {
    planSlug: string
    hasSuperFreteAccess: boolean
}

export function DinoNationalTipWidget({
    planSlug,
    hasSuperFreteAccess,
}: DinoNationalTipWidgetProps) {
    const router = useRouter()
    const { openPlanUpgrade } = usePlanUpgrade()
    const [isOpen, setIsOpen] = useState(false)

    const isFree = planSlug === "free"
    const isCrescer = planSlug === "crescer"
    const isEligible = (isFree || isCrescer) && !hasSuperFreteAccess

    const recommendedAddon = isFree ? "national_selling_pack" : "national_shipping"
    const utmParams = {
        utm_source: "erp_dino_tip",
        utm_medium: "popup",
        utm_campaign: recommendedAddon,
        utm_content: "products_page",
    }

    useEffect(() => {
        if (!isEligible) return
        if (typeof window === "undefined") return

        try {
            if (window.localStorage.getItem(STORAGE_NEVER_KEY) === "1") return
            if (window.sessionStorage.getItem(SESSION_CHECKED_KEY) === "1") return

            const lastSeenRaw = window.localStorage.getItem(STORAGE_LAST_SEEN_KEY)
            if (lastSeenRaw) {
                const lastSeen = Number(lastSeenRaw)
                if (Number.isFinite(lastSeen) && Date.now() - lastSeen < COOLDOWN_MS) {
                    return
                }
            }

            // Marca a sessão como avaliada para não re-sortear a cada ida e volta na aba
            window.sessionStorage.setItem(SESSION_CHECKED_KEY, "1")

            if (Math.random() >= SHOW_PROBABILITY) return
        } catch {
            return
        }

        const timer = window.setTimeout(() => {
            // Não sobrepõe o widget de limite próximo se ele estiver visível na tela
            if (document.getElementById("limit-widget-btn")) return

            try {
                window.localStorage.setItem(STORAGE_LAST_SEEN_KEY, String(Date.now()))
            } catch {
                // ignore storage errors
            }

            setIsOpen(true)
            trackEvent("dino_tip_shown", {
                tip_id: TIP_ID,
                plan_slug: planSlug,
                recommended_addon: recommendedAddon,
                ...utmParams,
            })
        }, SHOW_DELAY_MS)

        return () => window.clearTimeout(timer)
    }, [isEligible, planSlug, recommendedAddon])

    const handleDismiss = useCallback(
        (dismissType: "close" | "never") => {
            setIsOpen(false)
            try {
                window.localStorage.setItem(STORAGE_LAST_SEEN_KEY, String(Date.now()))
                if (dismissType === "never") {
                    window.localStorage.setItem(STORAGE_NEVER_KEY, "1")
                }
            } catch {
                // ignore
            }
            trackEvent("dino_tip_dismissed", {
                tip_id: TIP_ID,
                dismiss_type: dismissType,
                plan_slug: planSlug,
                recommended_addon: recommendedAddon,
                ...utmParams,
            })
        },
        [planSlug, recommendedAddon]
    )

    const handleOpenAddon = useCallback(() => {
        setIsOpen(false)
        trackEvent("dino_tip_cta_clicked", {
            tip_id: TIP_ID,
            cta: "addon",
            plan_slug: planSlug,
            recommended_addon: recommendedAddon,
            ...utmParams,
        })
        const query = new URLSearchParams({
            tab: "integracoes",
            section: "aplicativos",
            ...utmParams,
        })
        router.push(`/erp/configuracoes?${query.toString()}`)
    }, [planSlug, recommendedAddon, router])

    const handleOpenPlan = useCallback(() => {
        const targetPlan = isFree ? "crescer" : "escalar"
        setIsOpen(false)
        trackEvent("dino_tip_cta_clicked", {
            tip_id: TIP_ID,
            cta: "plan",
            target_plan: targetPlan,
            plan_slug: planSlug,
            recommended_addon: recommendedAddon,
            ...utmParams,
        })
        openPlanUpgrade(targetPlan)
    }, [isFree, openPlanUpgrade, planSlug, recommendedAddon])

    if (!isEligible) return null

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0, scale: 0.92, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.92, y: 12 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    role="dialog"
                    aria-label="Dica do Dino sobre vendas para todo o Brasil"
                    className="fixed bottom-6 right-6 z-[89] w-[340px] max-w-[calc(100vw-2rem)] bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-2xl shadow-2xl overflow-hidden"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-5 py-4 border-b border-brand-border dark:border-dark-border">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-brand-green/10 border border-brand-green/20 flex items-center justify-center shrink-0 p-1">
                                <img
                                    src="/images/Icon.png"
                                    alt="Dino Dudit"
                                    className="w-full h-full object-contain"
                                />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                    <h3 className="text-sm font-bold text-brand-dark dark:text-dark-heading leading-tight">
                                        Dica do Dino
                                    </h3>
                                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-brand-green shrink-0" />
                                </div>
                                <p className="text-xs text-brand-inactive-text truncate">
                                    Venda pro Brasil todo
                                </p>
                            </div>
                        </div>
                        <Button
                            variant="filled"
                            onClick={() => handleDismiss("close")}
                            size="icon"
                            aria-label="Fechar dica"
                        >
                            <XIcon className="w-5 h-5" />
                        </Button>
                    </div>

                    {/* Body */}
                    <div className="px-5 py-4 space-y-2.5">
                        {isFree ? (
                            <>
                                <p className="text-sm font-semibold text-brand-dark dark:text-dark-heading leading-snug">
                                    Depender só de clientes da sua cidade limita suas vendas.
                                </p>
                                <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-relaxed">
                                    Você não precisa assinar um plano completo pra vender na cidade e pro Brasil todo. Com o{" "}
                                    <strong className="text-brand-dark dark:text-dark-heading">
                                        Pacote Venda Online (R$ 19,90/mês)
                                    </strong>
                                    , você libera Mercado Pago, delivery local, SuperFrete e sobe seu limite pra 30 itens e 50 pedidos/mês.
                                </p>
                                <p className="text-[11px] text-brand-inactive-text/80 leading-relaxed">
                                    E se quiser variações, cupons e gestão completa, também pode subir de plano quando fizer sentido.
                                </p>
                            </>
                        ) : (
                            <>
                                <p className="text-sm font-semibold text-brand-dark dark:text-dark-heading leading-snug">
                                    Você já recebe online — falta pouco pra vender pro Brasil todo!
                                </p>
                                <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-relaxed">
                                    Sem frete automático no checkout, muita gente desiste antes de fechar. No plano Crescer você pode adicionar só o{" "}
                                    <strong className="text-brand-dark dark:text-dark-heading">
                                        SuperFrete por R$ 9,90/mês
                                    </strong>{" "}
                                    e enviar pelos Correios e transportadoras sem trocar de plano.
                                </p>
                                <p className="text-[11px] text-brand-inactive-text/80 leading-relaxed">
                                    Ou subir pro Escalar (R$ 49,90) pra ter tudo ilimitado + os 4 apps de vendas já inclusos.
                                </p>
                            </>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="px-5 py-3.5 border-t border-brand-border dark:border-dark-border bg-brand-gray/20 dark:bg-dark-border/20 space-y-2.5">
                        <Button
                            variant="default"
                            className="w-full h-9 text-xs font-semibold"
                            onClick={handleOpenAddon}
                        >
                            {isFree ? "Ver pacote de R$ 19,90/mês" : "Ativar SuperFrete (R$ 9,90/mês)"}
                        </Button>
                        <div className="flex items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={handleOpenPlan}
                                className="text-xs font-semibold text-brand-green hover:underline"
                            >
                                {isFree ? "Conhecer planos" : "Ver plano Escalar"}
                            </button>
                            <button
                                type="button"
                                onClick={() => handleDismiss("never")}
                                className="text-[11px] text-brand-inactive-text hover:text-brand-dark dark:hover:text-dark-heading transition-colors"
                            >
                                Não mostrar mais
                            </button>
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    )
}
