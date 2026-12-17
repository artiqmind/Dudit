"use server"

import { requireUser } from "@/lib/auth/authorization"
import { getAdminClient } from "@/lib/supabase/admin"
import {
  getOrCreateReferralProfile,
  updateReferralPixKey,
  REFERRAL_HOLDING_DAYS,
  REFERRAL_MIN_PAYOUT_AMOUNT,
  REFERRAL_PAYOUT_DAY_OF_MONTH,
  getNextReferralPayoutDate,
  type ReferralPixKeyType,
} from "@/lib/services/referral.service"

export interface MyReferralItem {
  id: string
  referredPartnerId: string
  storeName: string
  planName: string
  subscriptionStatus: string
  referralStatus: "active" | "revoked"
  createdAt: string
}

export interface MyReferralCommissionItem {
  id: string
  referredPartnerId: string
  storeName: string
  planName: string
  cycleKey: string | null
  grossAmount: number
  commissionRate: number
  commissionAmount: number
  status: "pending" | "paid" | "cancelled"
  availableAt: string
  isAvailable: boolean
  fraudFlag: boolean
  paidAt: string | null
  payoutNote: string | null
  createdAt: string
}

export interface MyReferralDashboardData {
  referralCode: string
  referralLink: string
  commissionRate: number
  isActive: boolean
  holdingDays: number
  minPayoutAmount: number
  payoutDayOfMonth: number
  nextPayoutDate: string
  eligibleForNextPayout: boolean
  pixKey: string | null
  pixKeyType: ReferralPixKeyType | null
  summary: {
    totalReferrals: number
    activePaidReferrals: number
    availablePendingAmount: number
    maturingPendingAmount: number
    pendingAmount: number
    paidAmount: number
  }
  referrals: MyReferralItem[]
  commissions: MyReferralCommissionItem[]
}

const REFERRAL_DASHBOARD_MEM_TTL_MS = 60_000
const REFERRAL_DASHBOARD_MEM_MAX = 500
const referralDashboardMemCache = new Map<string, { data: MyReferralDashboardData; expiresAt: number }>()
const referralDashboardInFlight = new Map<string, Promise<MyReferralDashboardData | null>>()

export async function getMyReferralDashboardAction(): Promise<{
  success: boolean
  data?: MyReferralDashboardData
  error?: string
}> {
  try {
    const user = await requireUser()
    if (!user) {
      return { success: false, error: "Não autenticado" }
    }

    const now = Date.now()
    const cached = referralDashboardMemCache.get(user.id)
    if (cached && now < cached.expiresAt) {
      return { success: true, data: cached.data }
    }

    const existing = referralDashboardInFlight.get(user.id)
    if (existing) {
      const inflightData = await existing
      if (!inflightData) {
        return { success: false, error: "Não foi possível carregar seu link de indicação." }
      }
      return { success: true, data: inflightData }
    }

    const loader = (async (): Promise<MyReferralDashboardData | null> => {
    const profile = await getOrCreateReferralProfile(user.id)
    if (!profile) {
      return null
    }

    const admin = getAdminClient()

    const [referralsRes, commissionsRes, totalsRes] = await Promise.all([
      admin
        .from("partner_referrals")
        .select("id, referred_partner_id, status, created_at")
        .eq("referrer_user_id", user.id)
        .order("created_at", { ascending: false }),
      admin
        .from("referral_commissions")
        .select(
          "id, referred_partner_id, plan_name, cycle_key, gross_amount, commission_rate, commission_amount, status, available_at, fraud_flag, paid_at, payout_note, created_at"
        )
        .eq("referrer_user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100),
      admin.rpc("get_referral_commission_totals", { p_referrer_user_id: user.id }),
    ])

    const referralsRaw = referralsRes.data || []
    const commissionsRaw = commissionsRes.data || []

    const partnerIds = Array.from(
      new Set(
        [
          ...referralsRaw.map((r: any) => r.referred_partner_id),
          ...commissionsRaw.map((c: any) => c.referred_partner_id),
        ].filter(Boolean)
      )
    )

    const storeNameByPartner = new Map<string, string>()
    const activePlanByPartner = new Map<string, { planName: string; status: string }>()

    if (partnerIds.length > 0) {
      const [storesRes, subsRes] = await Promise.all([
        admin
          .from("stores")
          .select("partner_id, name, is_headquarters")
          .in("partner_id", partnerIds)
          .order("is_headquarters", { ascending: false }),
        admin
          .from("subscriptions")
          .select("partner_id, status, plan_snapshot, plan:plans!plan_id(name, slug)")
          .in("partner_id", partnerIds)
          .in("status", ["active", "trialing", "past_due"])
          .order("created_at", { ascending: false }),
      ])

      for (const s of (storesRes.data || []) as any[]) {
        if (!storeNameByPartner.has(s.partner_id) && s.name) {
          storeNameByPartner.set(s.partner_id, s.name)
        }
      }

      for (const sub of (subsRes.data || []) as any[]) {
        if (!activePlanByPartner.has(sub.partner_id)) {
          const planObj = Array.isArray(sub.plan) ? sub.plan[0] : sub.plan
          const planName = planObj?.name || sub.plan_snapshot?.name || "Começar"
          const slug = String(planObj?.slug || sub.plan_snapshot?.slug || "free").toLowerCase()
          activePlanByPartner.set(sub.partner_id, {
            planName,
            status: slug === "free" ? "free" : sub.status,
          })
        }
      }
    }

    const nowMs = Date.now()

    const referrals: MyReferralItem[] = referralsRaw.map((r: any) => {
      const subInfo = activePlanByPartner.get(r.referred_partner_id)
      return {
        id: r.id,
        referredPartnerId: r.referred_partner_id,
        storeName: storeNameByPartner.get(r.referred_partner_id) || "Loja indicada",
        planName: subInfo?.planName || "Começar",
        subscriptionStatus: subInfo?.status || "free",
        referralStatus: r.status === "revoked" ? "revoked" : "active",
        createdAt: r.created_at,
      }
    })

    const commissions: MyReferralCommissionItem[] = commissionsRaw.map((c: any) => {
      const fallbackAvailableAt = new Date(
        new Date(c.created_at).getTime() + REFERRAL_HOLDING_DAYS * 24 * 60 * 60 * 1000
      ).toISOString()
      const availableAt = c.available_at || fallbackAvailableAt
      const fraudFlag = Boolean(c.fraud_flag)
      const isAvailable =
        c.status === "pending" && !fraudFlag && new Date(availableAt).getTime() <= nowMs

      return {
        id: c.id,
        referredPartnerId: c.referred_partner_id,
        storeName: storeNameByPartner.get(c.referred_partner_id) || "Loja indicada",
        planName: c.plan_name || "Assinatura",
        cycleKey: c.cycle_key || null,
        grossAmount: Number(c.gross_amount || 0),
        commissionRate: Number(c.commission_rate || 0.2),
        commissionAmount: Number(c.commission_amount || 0),
        status: c.status,
        availableAt,
        isAvailable,
        fraudFlag,
        paidAt: c.paid_at || null,
        payoutNote: c.payout_note || null,
        createdAt: c.created_at,
      }
    })

    // Usa agregação exata do banco (RPC); cai para soma em JS apenas se a migration ainda não tiver sido aplicada
    const rpcRow = Array.isArray(totalsRes.data) ? totalsRes.data[0] : null
    const availablePendingAmount = rpcRow
      ? Number(rpcRow.available_pending_amount || 0)
      : Math.round(
          commissions.filter((c) => c.isAvailable).reduce((acc, c) => acc + c.commissionAmount, 0) * 100
        ) / 100
    const maturingPendingAmount = rpcRow
      ? Number(rpcRow.maturing_pending_amount || 0)
      : Math.round(
          commissions
            .filter((c) => c.status === "pending" && !c.isAvailable)
            .reduce((acc, c) => acc + c.commissionAmount, 0) * 100
        ) / 100
    const pendingAmount = rpcRow
      ? Number(rpcRow.total_pending_amount || 0)
      : Math.round((availablePendingAmount + maturingPendingAmount) * 100) / 100
    const paidAmount = rpcRow
      ? Number(rpcRow.paid_amount || 0)
      : Math.round(
          commissions.filter((c) => c.status === "paid").reduce((acc, c) => acc + c.commissionAmount, 0) * 100
        ) / 100

    const activePaidReferrals = referrals.filter(
      (r) => r.referralStatus === "active" && ["active", "trialing"].includes(r.subscriptionStatus)
    ).length

    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://dudit.com.br").replace(/\/+$/, "")

    const dashboardData: MyReferralDashboardData = {
        referralCode: profile.referral_code,
        referralLink: `${baseUrl}/r/${profile.referral_code}`,
        commissionRate: profile.commission_rate,
        isActive: profile.is_active !== false,
        holdingDays: REFERRAL_HOLDING_DAYS,
        minPayoutAmount: REFERRAL_MIN_PAYOUT_AMOUNT,
        payoutDayOfMonth: REFERRAL_PAYOUT_DAY_OF_MONTH,
        nextPayoutDate: getNextReferralPayoutDate().toISOString(),
        eligibleForNextPayout:
          profile.is_active !== false &&
          availablePendingAmount >= REFERRAL_MIN_PAYOUT_AMOUNT &&
          Boolean(profile.pix_key),
        pixKey: profile.pix_key,
        pixKeyType: profile.pix_key_type,
        summary: {
          totalReferrals: referrals.length,
          activePaidReferrals,
          availablePendingAmount,
          maturingPendingAmount,
          pendingAmount,
          paidAmount,
        },
        referrals,
        commissions,
    }

    if (referralDashboardMemCache.size >= REFERRAL_DASHBOARD_MEM_MAX) {
      referralDashboardMemCache.clear()
    }
    referralDashboardMemCache.set(user.id, {
      data: dashboardData,
      expiresAt: Date.now() + REFERRAL_DASHBOARD_MEM_TTL_MS,
    })
    return dashboardData
    })().finally(() => {
      if (referralDashboardInFlight.get(user.id) === loader) {
        referralDashboardInFlight.delete(user.id)
      }
    })

    referralDashboardInFlight.set(user.id, loader)
    const data = await loader
    if (!data) {
      return { success: false, error: "Não foi possível carregar seu link de indicação." }
    }
    return { success: true, data }
  } catch (err: any) {
    console.error("[getMyReferralDashboardAction] Error:", err)
    return { success: false, error: err?.message || "Erro ao carregar indicações." }
  }
}

export async function saveMyReferralPixKeyAction(
  pixKey: string,
  pixKeyType: ReferralPixKeyType
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await requireUser()
    if (!user) {
      return { success: false, error: "Não autenticado" }
    }
    const res = await updateReferralPixKey(user.id, pixKey, pixKeyType)
    if (res.success) {
      referralDashboardMemCache.delete(user.id)
      referralDashboardInFlight.delete(user.id)
    }
    return res
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao salvar chave Pix." }
  }
}
