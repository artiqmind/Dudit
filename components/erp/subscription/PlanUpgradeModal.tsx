"use client"

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import Portal from "@/components/Portal"
import BottomSheet from "@/components/BottomSheet"
import { useMediaQuery } from "@/components/erp/hooks"
import { useModalLayer } from "@/lib/modal-stack"
import { Button, EmailInput, ThreeDotsLoader } from "@/components/reusable"
import { CheckIcon, ChevronDownIcon, ChevronUpIcon, XIcon } from "@/lib/icons"
import { toast } from "@/hooks/use-notification"
import { formatCurrency } from "@/lib/utils"
import {
  listPlansAction,
  getSubscriptionStatusAction,
  createSubscriptionAction,
  upgradeSubscriptionAction,
} from "@/app/actions/erp/subscriptions"
import { getHardcodedPlan } from "@/lib/subscription/feature-labels"
import { PLAN_UPGRADE_ICONS, PLAN_UPGRADE_MASCOTS, type PlanTierSlug } from "@/lib/subscription/plan-tier"
import { trackEvent } from "@/lib/analytics"

type UpgradeTarget = PlanTierSlug

export interface PlanUpgradeUsageContext {
  label: string
  current: number
  limit: number
  isMonthly?: boolean
}

export interface PlanUpgradeContext {
  /** Nome curto do recurso que disparou o paywall (ex: "Cupons de Desconto", "DRE Gerencial") */
  feature?: string
  /** Descrição curta contextual (opcional) */
  description?: string
  /** Dados concretos de limite atingido ou próximo do limite */
  usage?: PlanUpgradeUsageContext
}

interface PlanUpgradeContextValue {
  openPlanUpgrade: (target: UpgradeTarget, context?: PlanUpgradeContext) => void
}

const PlanUpgradeContext = createContext<PlanUpgradeContextValue | null>(null)

const HERO_COPY: Record<UpgradeTarget, { title: string; kicker: string }> = {
  free: { title: "", kicker: "" },
  crescer: {
    title: "Desbloqueie o Crescer",
    kicker: "Leve sua operação para o próximo nível",
  },
  escalar: {
    title: "Desbloqueie o Escalar",
    kicker: "Escala, logística e finanças avançadas",
  },
}

const TRUST_TIMELINE = [
  {
    title: "Agora",
    description: "Liberação imediata após a confirmação",
  },
  {
    title: "Sem perder nada",
    description: "Seus produtos, pedidos e clientes continuam salvos",
  },
  {
    title: "Cancele quando quiser",
    description: "Sem fidelidade, direto nas configurações",
  },
] as const

const FEATURE_HIGHLIGHT_MAP: Record<string, string> = {
  "Cupons de Desconto": "Crie cupons personalizados para aumentar a conversão e o ticket médio.",
  "Campanhas e Promoções": "Monte campanhas promocionais com regras e datas programadas.",
  "DRE Gerencial": "Acompanhe margens, custos e lucro líquido da operação em tempo real.",
  "Movimentações": "Controle entradas, saídas e extrato financeiro completo em um só lugar.",
  "Contas a Pagar": "Organize despesas, vencimentos e compromissos financeiros sem planilhas.",
  "Contas a Receber": "Acompanhe recebíveis e cobranças pendentes com clareza.",
  "Caixa (PDV)": "Abra e feche sessões de caixa com conferência de valores.",
  "Expedição e Entregas": "Gerencie entregas locais, rotas e status de envio dos pedidos.",
  "Importar XML (NF-e)": "Cadastre produtos e dê entrada no estoque automaticamente via XML.",
  "Ordens de Serviço": "Gerencie atendimentos técnicos, status e anexos em um só lugar.",
  "Planos Recorrentes": "Crie planos de assinatura com cobrança recorrente automática.",
  "Assinaturas de Clientes": "Gerencie assinantes ativos, ciclos de cobrança e créditos.",
  "Estatísticas": "Veja indicadores detalhados de vendas, ticket médio e crescimento.",
  "Relatórios": "Exporte relatórios completos para acompanhar o desempenho da loja.",
  "Fornecedores": "Centralize fornecedores e histórico de compras do seu catálogo.",
  "Devoluções": "Organize trocas e devoluções mantendo estoque e financeiro alinhados.",
  "Metas": "Defina metas mensais e acompanhe o desempenho da sua equipe.",
  "Comissões": "Calcule comissões de vendas e serviços automaticamente.",
  "Vídeos da Comunidade": "Publique vídeos dos seus produtos para destacar sua vitrine.",
}

const COMPACT_FEATURE_COUNT = 4

function PlanUpgradeModalInner({
  target,
  context,
  isOpen,
  onClose,
  plans,
  subData,
  loading,
}: {
  target: UpgradeTarget | null
  context: PlanUpgradeContext | null
  isOpen: boolean
  onClose: () => void
  plans: any[]
  subData: any
  loading: boolean
}) {
  const isMobile = useMediaQuery("(max-width: 1023px)")
  const [anim, setAnim] = useState(false)
  // z-index dinâmico: este modal abre acima de tudo que já estava aberto.
  const zIndex = useModalLayer(anim)
  const [visible, setVisible] = useState(false)

  const [selectedTier, setSelectedTier] = useState<"crescer" | "escalar">("crescer")
  const [showAllFeatures, setShowAllFeatures] = useState(false)
  const [editingEmail, setEditingEmail] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [billingEmail, setBillingEmail] = useState("")
  const [emailError, setEmailError] = useState("")

  useEffect(() => {
    if (isOpen) {
      if (target === "crescer" || target === "escalar") {
        setSelectedTier(target)
      }
      setShowAllFeatures(false)
      setEditingEmail(false)
      setEmailError("")
      setVisible(true)
      const id = setTimeout(() => setAnim(true), 50)
      return () => clearTimeout(id)
    }
    setAnim(false)
    const id = setTimeout(() => setVisible(false), 200)
    return () => clearTimeout(id)
  }, [isOpen, target])

  const defaultEmail = useMemo(() => {
    return (
      subData?.subscription?.billing_email ||
      subData?.user_email ||
      ""
    )
  }, [subData])

  useEffect(() => {
    if (defaultEmail && !billingEmail) {
      setBillingEmail(defaultEmail)
    }
  }, [defaultEmail, billingEmail])

  const currentPlanSlug: string = subData?.plan?.slug || "free"
  const canSwitchTier = currentPlanSlug === "free" && target === "crescer"

  const activeTier: "crescer" | "escalar" =
    target === "escalar" ? "escalar" : selectedTier

  const targetPlan = useMemo(() => {
    if (!plans.length) return null
    return plans.find((p) => p.slug === activeTier) || null
  }, [plans, activeTier])

  const planMeta = useMemo(() => getHardcodedPlan(activeTier), [activeTier])

  const featureLines = useMemo(() => {
    return planMeta.features
  }, [planMeta])

  const visibleFeatures = useMemo(() => {
    return showAllFeatures ? featureLines : featureLines.slice(0, COMPACT_FEATURE_COUNT)
  }, [featureLines, showAllFeatures])

  const remainingFeaturesCount = Math.max(0, featureLines.length - COMPACT_FEATURE_COUNT)

  const contextualDescription = useMemo(() => {
    if (context?.description) return context.description
    if (context?.feature && FEATURE_HIGHLIGHT_MAP[context.feature]) {
      return FEATURE_HIGHLIGHT_MAP[context.feature]
    }
    return null
  }, [context])

  const storeActivitySummary = useMemo(() => {
    if (context?.usage || currentPlanSlug !== "free") return null
    const usage = subData?.usage
    if (!usage) return null
    const products = Number(usage.products_count || 0)
    const orders = Number(usage.orders_month_count || 0)
    if (products >= 5 && orders >= 3) {
      return `Sua loja já tem ${products} produtos cadastrados e ${orders} pedidos neste mês.`
    }
    if (products >= 5) {
      return `Sua loja já tem ${products} produtos cadastrados.`
    }
    if (orders >= 3) {
      return `Sua loja já registrou ${orders} pedidos neste mês.`
    }
    return null
  }, [context?.usage, currentPlanSlug, subData?.usage])

  const hasValidEmail = useMemo(() => {
    const email = billingEmail.trim()
    return Boolean(email && email.includes("@") && email.includes("."))
  }, [billingEmail])

  const hasActivePaidSub = Boolean(
    subData?.subscription &&
      ["active", "trialing", "past_due"].includes(subData.subscription.status) &&
      subData?.plan?.slug !== "free",
  )

  const handleSubscribe = async () => {
    if (!targetPlan) return
    const email = billingEmail.trim().toLowerCase()
    if (!email || !email.includes("@") || !email.includes(".")) {
      setEditingEmail(true)
      setEmailError("Por favor, informe um email válido.")
      return
    }
    setEmailError("")
    setActionLoading(true)
    try {
      const result = hasActivePaidSub
        ? await upgradeSubscriptionAction(targetPlan.id)
        : await createSubscriptionAction(targetPlan.id, email)

      if (!result.success) {
        toast.error(result.error)
        return
      }
      const data = result.data as { initPoint?: string; message?: string }
      if (data?.initPoint) {
        trackEvent("plan_upgrade_started", {
          target_plan: targetPlan.slug,
          had_active_subscription: hasActivePaidSub,
          feature: context?.feature || undefined,
        })
        toast.success("Redirecionando para o pagamento...")
        window.location.href = data.initPoint
        return
      }
      trackEvent("plan_upgrade_completed", {
        target_plan: targetPlan.slug,
        had_active_subscription: hasActivePaidSub,
        feature: context?.feature || undefined,
      })
      toast.success(data?.message || "Plano atualizado!")
      onClose()
    } catch {
      toast.error("Erro inesperado. Tente novamente.")
    } finally {
      setActionLoading(false)
    }
  }

  if (!visible || !target || target === "free") return null

  const hero = HERO_COPY[activeTier]
  const mascot = PLAN_UPGRADE_MASCOTS[activeTier] || PLAN_UPGRADE_MASCOTS.crescer
  const starIcon = PLAN_UPGRADE_ICONS[activeTier]
  const usagePct = context?.usage
    ? context.usage.limit > 0
      ? Math.min(100, Math.round((context.usage.current / context.usage.limit) * 100))
      : 100
    : 0

  const ctaLabel = actionLoading
    ? "Processando…"
    : hasActivePaidSub
      ? `Fazer upgrade para ${planMeta.name}`
      : `Desbloquear plano ${planMeta.name}`

  const leftPanelActions = (
    <>
      {loading ? (
        <div className="flex items-center gap-2 text-brand-inactive-text py-3">
          <ThreeDotsLoader />
        </div>
      ) : hasValidEmail && !editingEmail ? (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-brand-gray/60 dark:bg-dark-border/30 border border-brand-border dark:border-dark-border">
          <span className="text-xs text-brand-inactive-text dark:text-dark-body truncate">
            Recibo em <strong className="text-brand-dark dark:text-dark-heading font-medium">{billingEmail}</strong>
          </span>
          <button
            type="button"
            onClick={() => setEditingEmail(true)}
            className="text-xs font-semibold text-brand-dark dark:text-dark-heading hover:underline shrink-0 cursor-pointer"
          >
            Alterar
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <EmailInput
            label="Email de cobrança"
            value={billingEmail}
            onChange={(e) => {
              setBillingEmail(e.target.value)
              if (emailError) setEmailError("")
            }}
            className="w-full"
          />
          {emailError ? <p className="text-xs text-brand-red">{emailError}</p> : null}
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row gap-3 pt-1">
        <Button variant="outline" className="h-11 sm:w-auto sm:px-5" onClick={onClose} disabled={actionLoading}>
          Agora não
        </Button>
        <Button className="h-11 flex-1" onClick={handleSubscribe} disabled={actionLoading || loading}>
          {ctaLabel}
        </Button>
      </div>

      <p className="text-[11px] text-center text-brand-inactive-text dark:text-dark-body">
        Pagamento seguro via Mercado Pago • Cancele quando quiser
      </p>
    </>
  )

  const leftPanelBody = (
    <>
      {/* Seletor discreto Crescer / Escalar quando o usuário está no plano gratuito */}
      {canSwitchTier && (
        <div className="inline-flex items-center gap-1 bg-brand-gray dark:bg-dark-border/40 p-1 rounded-full border border-brand-border dark:border-dark-border mb-5 self-start">
          {(["crescer", "escalar"] as const).map((tier) => {
            const active = activeTier === tier
            const meta = getHardcodedPlan(tier)
            return (
              <button
                key={tier}
                type="button"
                onClick={() => {
                  setSelectedTier(tier)
                  setShowAllFeatures(false)
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? "bg-white dark:bg-zinc-800 text-brand-dark dark:text-dark-heading shadow-sm"
                    : "text-brand-inactive-text hover:text-brand-dark dark:hover:text-dark-heading"
                }`}
              >
                {meta.name}
              </button>
            )
          })}
        </div>
      )}

      {/* Cabeçalho contextual */}
      <div className="flex items-center gap-2 mb-1">
        {starIcon ? <img src={starIcon} alt="" className="w-5 h-5 object-contain shrink-0" /> : null}
        <h2 className="text-2xl font-bold text-brand-dark dark:text-dark-heading leading-tight">
          {context?.feature ? context.feature : `Plano ${planMeta.name}`}
        </h2>
      </div>

      <p className="text-xs font-semibold text-brand-green mb-3">
        {context?.feature ? `Disponível no plano ${planMeta.name}` : planMeta.objective}
      </p>

      {contextualDescription ? (
        <p className="text-sm text-brand-inactive-text dark:text-dark-body mb-4 leading-relaxed">
          {contextualDescription}
        </p>
      ) : (
        <p className="text-sm text-brand-inactive-text dark:text-dark-body mb-4 leading-relaxed">
          {planMeta.objective}
        </p>
      )}

      {/* Barra de uso concreto (quando disparado por limite) */}
      {context?.usage && (
        <div className="mb-4 p-3.5 rounded-xl bg-brand-gray/50 dark:bg-dark-border/30 border border-brand-border dark:border-dark-border">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-brand-dark dark:text-dark-heading">
              {context.usage.label}: {context.usage.current} / {context.usage.limit}
            </span>
            <span className="font-bold text-brand-red">{usagePct}%</span>
          </div>
          <div className="w-full h-1.5 bg-brand-border/60 dark:bg-dark-border rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-brand-red transition-all duration-300"
              style={{ width: `${usagePct}%` }}
            />
          </div>
        </div>
      )}

      {/* Contexto discreto com dados reais da loja */}
      {storeActivitySummary && (
        <p className="text-xs text-brand-inactive-text dark:text-dark-body mb-4 px-3 py-2 rounded-lg bg-brand-gray/50 dark:bg-dark-border/30 border border-brand-border/70 dark:border-dark-border">
          {storeActivitySummary}
        </p>
      )}

      {/* Bloco de preço em destaque */}
      {targetPlan?.price != null && (
        <div className="flex items-baseline justify-between gap-3 py-3 px-4 mb-5 rounded-xl border border-brand-border dark:border-dark-border bg-brand-gray/30 dark:bg-dark-border/20">
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-bold text-brand-dark dark:text-dark-heading">
              {formatCurrency(Number(targetPlan.price))}
            </span>
            <span className="text-xs text-brand-inactive-text dark:text-dark-body">/mês</span>
          </div>
          <span className="text-xs font-semibold text-brand-green">
            0% de comissão
          </span>
        </div>
      )}

      {/* Lista enxuta de benefícios */}
      <p className="text-xs font-bold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body mb-3">
        O que você libera no {planMeta.name}
      </p>
      <ul className="space-y-2.5 mb-3">
        {visibleFeatures.map((line) => (
          <li key={line} className="flex items-start gap-2.5 text-sm text-brand-dark dark:text-dark-heading">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-green/15 text-brand-green">
              <CheckIcon className="w-3 h-3" />
            </span>
            <span className="leading-snug">{line}</span>
          </li>
        ))}
      </ul>

      {remainingFeaturesCount > 0 && (
        <button
          type="button"
          onClick={() => setShowAllFeatures((prev) => !prev)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-inactive-text hover:text-brand-dark dark:text-dark-body dark:hover:text-dark-heading transition-colors mb-6 self-start cursor-pointer"
        >
          {showAllFeatures ? (
            <>
              Mostrar menos
              <ChevronUpIcon className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              Ver mais {remainingFeaturesCount} recursos inclusos
              <ChevronDownIcon className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      )}
    </>
  )

  const leftPanel = (
    <div className="flex flex-col h-full bg-white dark:bg-dark-surface p-6 md:p-8 overflow-y-auto flex-1">
      {leftPanelBody}

      <div className="mt-auto pt-3 space-y-2.5 border-t border-brand-border/60 dark:border-dark-border/60">
        {leftPanelActions}
      </div>
    </div>
  )

  const rightPanel = (
    <div className="relative flex flex-col items-center justify-between bg-brand-dark text-white p-8 min-h-[280px] md:min-h-0 md:w-[44%] shrink-0">
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
        aria-label="Fechar"
      >
        <XIcon className="w-5 h-5 text-white" />
      </button>

      <div className="text-center pt-4 md:pt-6 px-2">
        <p className="text-xs uppercase tracking-wider text-white/60 mb-1.5">{hero.kicker}</p>
        <h3 className="text-xl md:text-2xl font-bold leading-tight">{hero.title}</h3>
      </div>

      <div className="flex items-center justify-center py-4 w-full max-w-[180px] md:max-w-[210px]">
        <img src={mascot} alt="" className="w-full h-auto object-contain drop-shadow-lg" />
      </div>

      {/* Timeline de transparência */}
      <div className="w-full pt-4 border-t border-white/10">
        <ol className="space-y-3">
          {TRUST_TIMELINE.map((step, index) => (
            <li key={step.title} className="relative flex items-start gap-3">
              {index < TRUST_TIMELINE.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute left-[9px] top-5 bottom-[-12px] w-px bg-white/15"
                />
              )}
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-green/20 text-brand-green">
                <CheckIcon className="w-3 h-3" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white leading-tight">{step.title}</p>
                <p className="text-[11px] text-white/65 leading-snug mt-0.5">{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )

  if (isMobile) {
    return (
      <BottomSheet
        isOpen={anim}
        onClose={onClose}
        footer={<div className="space-y-2.5">{leftPanelActions}</div>}
      >
        <div className="flex flex-col gap-4 pt-2 pb-6">
          <div className="rounded-2xl overflow-hidden border border-brand-border dark:border-dark-border">
            <div className="bg-brand-dark px-5 pt-4 pb-4 relative">
              <button type="button" onClick={onClose} className="absolute top-3 right-3 z-10 p-2 rounded-full bg-white/10" aria-label="Fechar">
                <XIcon className="w-4 h-4 text-white" />
              </button>
              <div className="flex items-center justify-between gap-4">
                <div className="text-left">
                  <p className="text-[11px] uppercase tracking-wider text-white/60 mb-1">{hero.kicker}</p>
                  <h3 className="text-lg font-bold text-white leading-tight">{hero.title}</h3>
                </div>
                <img src={mascot} alt="" className="w-24 h-auto object-contain shrink-0" />
              </div>
              <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap gap-x-4 gap-y-1.5">
                {TRUST_TIMELINE.map((step) => (
                  <span key={step.title} className="inline-flex items-center gap-1.5 text-[11px] text-white/80">
                    <CheckIcon className="w-3 h-3 text-brand-green shrink-0" />
                    {step.title}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-col">{leftPanelBody}</div>
        </div>
      </BottomSheet>
    )
  }

  return (
    <Portal>
      <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" style={{ zIndex }}>
        <div className={`fixed inset-0 bg-black/60 transition-opacity duration-200 ${anim ? "opacity-100" : "opacity-0"}`} onClick={onClose} />
        <div
          className={`relative z-10 flex w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl shadow-2xl transition-all duration-200 ease-out bg-white dark:bg-dark-surface ${anim ? "scale-100 opacity-100" : "scale-95 opacity-0"
            }`}
        >
          <div className="flex flex-col md:flex-row w-full min-h-[500px]">{leftPanel}{rightPanel}</div>
        </div>
      </div>
    </Portal>
  )
}

export function PlanUpgradeProvider({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<UpgradeTarget | null>(null)
  const [context, setContext] = useState<PlanUpgradeContext | null>(null)
  const [open, setOpen] = useState(false)

  const [plans, setPlans] = useState<any[]>([])
  const [subData, setSubData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const hasLoadedRef = React.useRef(false)

  const fetchPlansAndStatus = useCallback(async () => {
    if (hasLoadedRef.current) return
    hasLoadedRef.current = true
    setLoading(true)
    try {
      const [plansRes, statusRes] = await Promise.all([listPlansAction(), getSubscriptionStatusAction()])
      if (plansRes.success && plansRes.data) {
        setPlans([...plansRes.data].sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0)))
      }
      if (statusRes.success && statusRes.data) {
        setSubData(statusRes.data)
      }
    } catch {
      hasLoadedRef.current = false
    } finally {
      setLoading(false)
    }
  }, [])

  const openPlanUpgrade = useCallback((t: UpgradeTarget, ctx?: PlanUpgradeContext) => {
    if (t === "free") return
    setTarget(t)
    setContext(ctx ?? null)
    setOpen(true)
    void fetchPlansAndStatus()
  }, [fetchPlansAndStatus])

  const close = useCallback(() => {
    setOpen(false)
    setTimeout(() => {
      setTarget(null)
      setContext(null)
    }, 220)
  }, [])

  const value = useMemo(() => ({ openPlanUpgrade }), [openPlanUpgrade])

  return (
    <PlanUpgradeContext.Provider value={value}>
      {children}
      <PlanUpgradeModalInner
        target={target}
        context={context}
        isOpen={open}
        onClose={close}
        plans={plans}
        subData={subData}
        loading={loading}
      />
    </PlanUpgradeContext.Provider>
  )
}

export function usePlanUpgrade(): PlanUpgradeContextValue {
  const ctx = useContext(PlanUpgradeContext)
  if (!ctx) {
    return { openPlanUpgrade: () => { } }
  }
  return ctx
}

/** Star icon URL for sidebar / tabs (crescer vs escalar). */
export function planStarIconForTarget(target: UpgradeTarget): string | null {
  if (target === "crescer") return PLAN_UPGRADE_ICONS.crescer
  if (target === "escalar") return PLAN_UPGRADE_ICONS.escalar
  return null
}
