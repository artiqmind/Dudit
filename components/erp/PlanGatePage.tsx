"use client"

import { useEffect } from "react"
import { Button } from "@/components/reusable"
import { usePlanUpgrade } from "@/components/erp/subscription/PlanUpgradeModal"
import { getHardcodedPlan } from "@/lib/subscription/feature-labels"
import { PLAN_UPGRADE_ICONS, PLAN_UPGRADE_MASCOTS } from "@/lib/subscription/plan-tier"
import { trackEvent } from "@/lib/analytics"

export type PlanGatePreviewVariant =
  | "dre"
  | "cash-register"
  | "transactions"
  | "payables"
  | "receivables"
  | "recurring-plans"
  | "recurring-subscriptions"
  | "generic"

interface PlanGatePageProps {
  title: string
  subtitle: string
  requiredPlan: "crescer" | "escalar"
  preview?: PlanGatePreviewVariant
}

function PreviewSkeletonBackdrop({ variant }: { variant: PlanGatePreviewVariant }) {
  if (variant === "dre") {
    return (
      <div className="space-y-4">
        {/* KPIs superiores */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[68, 52, 74, 46].map((w, i) => (
            <div
              key={i}
              className="rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-4 space-y-3"
            >
              <div className="h-2.5 rounded-full bg-brand-border/50 dark:bg-dark-border/50" style={{ width: `${w}%` }} />
              <div className="h-6 w-28 rounded-lg bg-brand-border/70 dark:bg-dark-border/70" />
              <div className="h-2 w-20 rounded-full bg-brand-border/35 dark:bg-dark-border/35" />
            </div>
          ))}
        </div>

        {/* Estrutura hierárquica da DRE */}
        <div className="rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 space-y-3.5">
          <div className="flex items-center justify-between pb-3 border-b border-brand-border/60 dark:border-dark-border/60">
            <div className="h-3.5 w-44 rounded-full bg-brand-border/65 dark:bg-dark-border/65" />
            <div className="flex gap-6">
              <div className="h-3 w-16 rounded-full bg-brand-border/50 dark:bg-dark-border/50" />
              <div className="h-3 w-12 rounded-full bg-brand-border/40 dark:bg-dark-border/40" />
            </div>
          </div>
          {[
            { indent: 0, w: 34, bold: true },
            { indent: 20, w: 28, bold: false },
            { indent: 20, w: 24, bold: false },
            { indent: 0, w: 30, bold: true },
            { indent: 20, w: 36, bold: false },
            { indent: 20, w: 22, bold: false },
            { indent: 0, w: 28, bold: true },
            { indent: 0, w: 32, bold: true },
          ].map((row, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between py-1.5 border-b border-brand-border/30 dark:border-dark-border/30 last:border-b-0"
            >
              <div
                className={`h-2.5 rounded-full ${row.bold ? "bg-brand-border/75 dark:bg-dark-border/75" : "bg-brand-border/45 dark:bg-dark-border/45"}`}
                style={{ width: `${row.w}%`, marginLeft: `${row.indent}px` }}
              />
              <div className="flex items-center gap-6">
                <div className={`h-2.5 w-20 rounded-full ${row.bold ? "bg-brand-border/70 dark:bg-dark-border/70" : "bg-brand-border/40 dark:bg-dark-border/40"}`} />
                <div className="h-2.5 w-10 rounded-full bg-brand-border/35 dark:bg-dark-border/35" />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (variant === "cash-register") {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[58, 66, 50].map((w, i) => (
            <div
              key={i}
              className="rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-2.5 rounded-full bg-brand-border/50 dark:bg-dark-border/50" style={{ width: `${w}%` }} />
                <div className="w-8 h-8 rounded-xl bg-brand-border/35 dark:bg-dark-border/35" />
              </div>
              <div className="h-7 w-32 rounded-lg bg-brand-border/70 dark:bg-dark-border/70" />
              <div className="h-2 w-24 rounded-full bg-brand-border/35 dark:bg-dark-border/35" />
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-40 rounded-full bg-brand-border/65 dark:bg-dark-border/65" />
            <div className="h-8 w-28 rounded-xl bg-brand-border/45 dark:bg-dark-border/45" />
          </div>
          <div className="space-y-3">
            {[72, 60, 80, 54, 68].map((w, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between py-2.5 border-b border-brand-border/35 dark:border-dark-border/35 last:border-b-0"
              >
                <div className="flex items-center gap-3 flex-1">
                  <div className="w-8 h-8 rounded-full bg-brand-border/40 dark:bg-dark-border/40 shrink-0" />
                  <div className="space-y-1.5 flex-1 max-w-[260px]">
                    <div className="h-2.5 rounded-full bg-brand-border/60 dark:bg-dark-border/60" style={{ width: `${w}%` }} />
                    <div className="h-2 w-24 rounded-full bg-brand-border/35 dark:bg-dark-border/35" />
                  </div>
                </div>
                <div className="h-3 w-20 rounded-full bg-brand-border/65 dark:bg-dark-border/65" />
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (variant === "recurring-plans" || variant === "recurring-subscriptions") {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="h-4 w-28 rounded-full bg-brand-border/65 dark:bg-dark-border/65" />
                <div className="h-5 w-14 rounded-full bg-brand-border/40 dark:bg-dark-border/40" />
              </div>
              <div className="h-7 w-24 rounded-lg bg-brand-border/75 dark:bg-dark-border/75" />
              <div className="space-y-2 pt-2 border-t border-brand-border/40 dark:border-dark-border/40">
                <div className="h-2.5 w-full rounded-full bg-brand-border/40 dark:bg-dark-border/40" />
                <div className="h-2.5 w-4/5 rounded-full bg-brand-border/35 dark:bg-dark-border/35" />
                <div className="h-2.5 w-3/5 rounded-full bg-brand-border/35 dark:bg-dark-border/35" />
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 space-y-3">
          {[76, 62, 70, 58].map((w, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between py-2 border-b border-brand-border/30 dark:border-dark-border/30 last:border-b-0"
            >
              <div className="flex items-center gap-3 flex-1">
                <div className="w-8 h-8 rounded-full bg-brand-border/40 dark:bg-dark-border/40 shrink-0" />
                <div className="h-2.5 rounded-full bg-brand-border/55 dark:bg-dark-border/55" style={{ width: `${w / 2}%` }} />
              </div>
              <div className="flex items-center gap-4">
                <div className="h-5 w-16 rounded-full bg-brand-border/35 dark:bg-dark-border/35" />
                <div className="h-2.5 w-20 rounded-full bg-brand-border/60 dark:bg-dark-border/60" />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // transactions / payables / receivables / generic
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[64, 52, 70].map((w, i) => (
          <div
            key={i}
            className="rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-4 space-y-3"
          >
            <div className="h-2.5 rounded-full bg-brand-border/50 dark:bg-dark-border/50" style={{ width: `${w}%` }} />
            <div className="h-6 w-28 rounded-lg bg-brand-border/70 dark:bg-dark-border/70" />
            <div className="h-2 w-20 rounded-full bg-brand-border/35 dark:bg-dark-border/35" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-brand-border/50 dark:border-dark-border/50">
          <div className="flex items-center gap-2">
            <div className="h-8 w-44 rounded-xl bg-brand-border/35 dark:bg-dark-border/35" />
            <div className="h-8 w-24 rounded-xl bg-brand-border/30 dark:bg-dark-border/30" />
          </div>
          <div className="h-8 w-28 rounded-xl bg-brand-border/45 dark:bg-dark-border/45" />
        </div>

        <div className="space-y-3">
          {[74, 58, 82, 64, 70, 52].map((w, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 py-2 border-b border-brand-border/30 dark:border-dark-border/30 last:border-b-0"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-2.5 h-2.5 rounded-full bg-brand-border/60 dark:bg-dark-border/60 shrink-0" />
                <div className="h-2.5 rounded-full bg-brand-border/55 dark:bg-dark-border/55" style={{ width: `${w / 2}%` }} />
              </div>
              <div className="hidden sm:block h-5 w-20 rounded-full bg-brand-border/35 dark:bg-dark-border/35" />
              <div className="h-2.5 w-20 rounded-full bg-brand-border/65 dark:bg-dark-border/65" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function PlanGatePage({
  title,
  subtitle,
  requiredPlan,
  preview = "generic",
}: PlanGatePageProps) {
  const { openPlanUpgrade } = usePlanUpgrade()
  const planName = getHardcodedPlan(requiredPlan).name
  const mascot = PLAN_UPGRADE_MASCOTS[requiredPlan]
  const starIcon = PLAN_UPGRADE_ICONS[requiredPlan]

  useEffect(() => {
    trackEvent("feature_paywall_viewed", {
      title,
      required_plan: requiredPlan,
    })
  }, [title, requiredPlan])

  return (
    <div className="relative min-h-[540px] w-full p-4 md:p-6 overflow-hidden">
      {/* Preview geométrico borrado ao fundo (mesmo padrão dos gráficos vazios) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none opacity-75 blur-[2px]"
      >
        <PreviewSkeletonBackdrop variant={preview} />
      </div>

      {/* Fade suave na base */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-brand-gray/90 dark:from-dark-background/95 to-transparent"
      />

      {/* Card central de desbloqueio */}
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white/95 dark:bg-dark-surface/95 border border-brand-border dark:border-dark-border shadow-lg backdrop-blur-[2px] p-6 md:p-8 text-center">
          <div className="mx-auto mb-4 w-28 h-28 flex items-center justify-center">
            <img
              src={mascot}
              alt={`Plano ${planName}`}
              className="w-full h-full object-contain"
            />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-gray dark:bg-dark-border/50 border border-brand-border dark:border-dark-border text-xs font-semibold text-brand-dark dark:text-dark-heading mb-3">
            <img src={starIcon} alt="" className="w-3.5 h-3.5 object-contain" />
            <span>Plano {planName}</span>
          </div>

          <h2 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-2">
            {title}
          </h2>

          <p className="text-sm text-brand-inactive-text dark:text-dark-body leading-relaxed mb-6">
            {subtitle}
          </p>

          <Button
            className="w-full h-11"
            onClick={() => {
              trackEvent("plan_upgrade_clicked", {
                title,
                required_plan: requiredPlan,
              })
              openPlanUpgrade(requiredPlan, {
                feature: title,
                description: subtitle,
              })
            }}
          >
            Desbloquear com o plano {planName}
          </Button>
        </div>
      </div>
    </div>
  )
}
