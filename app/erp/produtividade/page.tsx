import { Suspense } from "react"
import { ERPPageHeader } from "@/components/erp/page-header-state"
import { AccessDenied } from "@/components/erp/access-denied"
import { FadeIn } from "@/components/animations/FadeIn"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { requireMinimumPlan } from "@/lib/auth/authorization"
import { normalizeToRoutePermissions } from "@/lib/permissions/route-permissions"
import { canAccessRoute } from "@/lib/permissions/route-permissions"
import type { PartnerRole } from "@/lib/permissions/types"
import { DashboardProvider } from "@/components/erp/dashboard/DashboardContext"
import ProductivityPage from "@/components/erp/produtividade/ProductivityPage"
import { GlobalPeriodFilter } from "@/components/erp/GlobalPeriodFilter"
import type { Period, CompareMode } from "@/lib/period-types"
import { getPeriodDateRange } from "@/lib/period-types"
import {
  getProductivityOverviewAction,
  getProductivityRankingAction,
} from "@/app/actions/erp/produtividade"

export const dynamic = "force-dynamic"

export default async function ProdutividadePage(props: {
  searchParams?: Promise<{ period?: string; compare?: string; compareFrom?: string; compareTo?: string }>
}) {
  const context = await getErpRequestContext()
  if (!context) return <AccessDenied />
  const partnerId = context.partnerId
  const role = (context.role || "DELIVERY") as PartnerRole
  const routePermissions = normalizeToRoutePermissions(role, context.roleId === "owner" ? null : context.permissions)
  if (!canAccessRoute(routePermissions, "productivity_overview")) return <AccessDenied />

  try {
    await requireMinimumPlan(partnerId, "escalar")
  } catch {
    return <AccessDenied />
  }

  const searchParams = await props.searchParams
  const period = (searchParams?.period as Period) || "monthly"
  const compare = (searchParams?.compare as CompareMode) || "none"
  const compareFrom = searchParams?.compareFrom
  const compareTo = searchParams?.compareTo

  const today = new Date().toISOString().slice(0, 10)
  const currentRange = getPeriodDateRange(period, today)
  const startDate = `${currentRange.from}T00:00:00.000Z`
  const endDate = `${currentRange.to}T23:59:59.999Z`

  return (
    <>
      <ERPPageHeader title="Visão Geral" />
      <FadeIn className="p-4">
        <DashboardProvider>
          <div className="w-full px-4 md:px-8 pt-4">
            <header className="hidden lg:flex items-start justify-between gap-4">
              <div className="flex flex-col gap-2 pt-1">
                <h1 className="text-[32px] font-bold text-brand-dark dark:text-dark-heading tracking-tight leading-none">
                  Visão Geral
                </h1>
                <p className="text-brand-inactive-text dark:text-dark-body text-[15px] font-medium">
                  Acompanhe vendas, metas e comissões da sua equipe.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Suspense fallback={<div className="h-8 w-48 animate-pulse rounded-full bg-brand-gray/40 dark:bg-dark-border/20" />}>
                  <GlobalPeriodFilter />
                </Suspense>
              </div>
            </header>
            <div className="w-full lg:hidden">
              <Suspense fallback={<div className="h-8 w-48 animate-pulse rounded-full bg-brand-gray/40 dark:bg-dark-border/20" />}>
                <GlobalPeriodFilter />
              </Suspense>
            </div>
          </div>
          <Suspense fallback={<div className="mt-6 px-4 md:px-8"><div className="h-64 w-full animate-pulse rounded-2xl bg-brand-gray/30 dark:bg-dark-border/20" /></div>}>
            <ProductivityContent
              partnerId={partnerId}
              period={period}
              compare={compare}
              compareFrom={compareFrom}
              compareTo={compareTo}
              startDate={startDate}
              endDate={endDate}
            />
          </Suspense>
        </DashboardProvider>
      </FadeIn>
    </>
  )
}

async function ProductivityContent({
  partnerId,
  period,
  compare,
  compareFrom,
  compareTo,
  startDate,
  endDate,
}: {
  partnerId: string
  period: Period
  compare: CompareMode
  compareFrom?: string
  compareTo?: string
  startDate: string
  endDate: string
}) {
  const [overviewRes, rankingRes] = await Promise.all([
    getProductivityOverviewAction(partnerId, period, compare, compareFrom, compareTo),
    getProductivityRankingAction(partnerId, { startDate, endDate }),
  ])

  const overview = overviewRes.success
    ? {
        totalSold: overviewRes.totalSold || 0,
        totalSalesCount: overviewRes.totalSalesCount || 0,
        averageTicket: overviewRes.averageTicket || 0,
        generalGoal: overviewRes.generalGoal || 0,
        goalAchievedPercent: overviewRes.goalAchievedPercent || 0,
        estimatedCommission: overviewRes.estimatedCommission || 0,
        paidCommission: overviewRes.paidCommission || 0,
        pendingCommission: overviewRes.pendingCommission || 0,
        totalSoldTrend: overviewRes.totalSoldTrend,
        totalSalesCountTrend: overviewRes.totalSalesCountTrend,
        averageTicketTrend: overviewRes.averageTicketTrend,
      }
    : {
        totalSold: 0,
        totalSalesCount: 0,
        averageTicket: 0,
        generalGoal: 0,
        goalAchievedPercent: 0,
        estimatedCommission: 0,
        paidCommission: 0,
        pendingCommission: 0,
      }

  const ranking = rankingRes.success ? rankingRes.ranking : []

  return <ProductivityPage overview={overview} ranking={ranking} />
}
