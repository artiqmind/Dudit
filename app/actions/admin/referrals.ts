"use server"

import { requireAdmin, requireAdminScope } from "@/lib/auth/admin-authorization"
import { getAdminClient } from "@/lib/supabase/admin"
import {
  decryptReferralPixKey,
  REFERRAL_HOLDING_DAYS,
  REFERRAL_MIN_PAYOUT_AMOUNT,
  REFERRAL_PAYOUT_DAY_OF_MONTH,
  getNextReferralPayoutDate,
} from "@/lib/services/referral.service"
import { auditLog } from "@/lib/security/audit-logger"
import { revalidatePath } from "next/cache"

export interface AdminReferredPartnerDetail {
  referralId: string
  partnerId: string
  storeName: string
  planName: string
  subscriptionStatus: string
  referralStatus: "active" | "revoked"
  fraudFlag: boolean
  fraudReason: string | null
  revokedReason: string | null
  trialAppliedAt: string | null
  createdAt: string
}

export interface AdminReferralCommissionDetail {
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
  isMature: boolean
  fraudFlag: boolean
  fraudReason: string | null
  clawbackAt: string | null
  clawbackReason: string | null
  paidAt: string | null
  payoutNote: string | null
  createdAt: string
}

export interface AdminReferrerSummary {
  userId: string
  fullName: string
  email: string
  referralCode: string
  isActive: boolean
  pixKey: string | null
  pixKeyType: string | null
  commissionRate: number
  totalReferrals: number
  activePaidReferrals: number
  availablePendingAmount: number
  maturingPendingAmount: number
  pendingAmount: number
  paidAmount: number
  clawbackAmount: number
  pendingCommissionsCount: number
  availablePendingCount: number
  meetsMinPayout: boolean
  flaggedCount: number
  referrals: AdminReferredPartnerDetail[]
  commissions: AdminReferralCommissionDetail[]
}

export interface AdminReferralsOverview {
  stats: {
    totalReferrers: number
    totalReferrals: number
    totalAvailablePendingAmount: number
    totalMaturingPendingAmount: number
    totalPendingAmount: number
    totalPaidAmount: number
    pendingCommissionsCount: number
    flaggedCount: number
    minPayoutAmount: number
    payoutDayOfMonth: number
    nextPayoutDate: string
  }
  referrers: AdminReferrerSummary[]
}

export async function adminGetReferralsOverviewAction(): Promise<{
  success: boolean
  data?: AdminReferralsOverview
  error?: string
}> {
  try {
    await requireAdminScope("billing_control", "admin")
    const admin = getAdminClient()

    const [profilesRes, referralsRes, commissionsRes, totalsRes] = await Promise.all([
      admin
        .from("referral_profiles")
        .select("user_id, referral_code, pix_key, pix_key_type, commission_rate, is_active, created_at")
        .order("created_at", { ascending: false }),
      admin
        .from("partner_referrals")
        .select(
          "id, referrer_user_id, referred_partner_id, referral_code, status, fraud_flag, fraud_reason, revoked_reason, trial_applied_at, created_at"
        )
        .order("created_at", { ascending: false }),
      admin
        .from("referral_commissions")
        .select(
          "id, referrer_user_id, referred_partner_id, plan_name, cycle_key, gross_amount, commission_rate, commission_amount, status, available_at, fraud_flag, fraud_reason, clawback_at, clawback_reason, paid_at, payout_note, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(1000),
      admin.rpc("get_referral_commission_totals", { p_referrer_user_id: null }),
    ])

    if (profilesRes.error) {
      return { success: false, error: profilesRes.error.message }
    }

    const profiles = profilesRes.data || []
    const referrals = referralsRes.data || []
    const commissions = commissionsRes.data || []

    const totalsByReferrer = new Map<string, any>()
    if (Array.isArray(totalsRes.data)) {
      for (const row of totalsRes.data as any[]) {
        if (row?.referrer_user_id) {
          totalsByReferrer.set(row.referrer_user_id, row)
        }
      }
    }

    const referrerUserIds = Array.from(
      new Set(
        [
          ...profiles.map((p: any) => p.user_id),
          ...referrals.map((r: any) => r.referrer_user_id),
          ...commissions.map((c: any) => c.referrer_user_id),
        ].filter(Boolean)
      )
    )

    const referredPartnerIds = Array.from(
      new Set(
        [
          ...referrals.map((r: any) => r.referred_partner_id),
          ...commissions.map((c: any) => c.referred_partner_id),
        ].filter(Boolean)
      )
    )

    const userMetaMap = new Map<string, { fullName: string; email: string }>()
    const storeNameByPartner = new Map<string, string>()
    const activePlanByPartner = new Map<string, { planName: string; status: string }>()

    const [userProfilesRes, profileEmailsRes, storesRes, subsRes] = await Promise.all([
      referrerUserIds.length > 0
        ? admin.from("user_profiles").select("user_id, full_name").in("user_id", referrerUserIds)
        : Promise.resolve({ data: [] as any[] }),
      referrerUserIds.length > 0
        ? admin.from("profiles").select("id, email").in("id", referrerUserIds)
        : Promise.resolve({ data: [] as any[] }),
      referredPartnerIds.length > 0
        ? admin
            .from("stores")
            .select("partner_id, name, is_headquarters")
            .in("partner_id", referredPartnerIds)
            .order("is_headquarters", { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
      referredPartnerIds.length > 0
        ? admin
            .from("subscriptions")
            .select("partner_id, status, plan_snapshot, plan:plans!plan_id(name, slug)")
            .in("partner_id", referredPartnerIds)
            .in("status", ["active", "trialing", "past_due"])
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
    ])

    const emailByUserId = new Map<string, string>(
      ((profileEmailsRes.data || []) as any[]).map((profile) => [profile.id, profile.email || ""])
    )

    for (const u of (userProfilesRes.data || []) as any[]) {
      userMetaMap.set(u.user_id, {
        fullName: u.full_name || "Usuário",
        email: emailByUserId.get(u.user_id) || "",
      })
    }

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

    const profileByUser = new Map<string, any>()
    for (const p of profiles as any[]) {
      const decryptedPix = await decryptReferralPixKey(p.pix_key, p.pix_key_type)
      profileByUser.set(p.user_id, { ...p, pix_key: decryptedPix })
    }

    const nowMs = Date.now()

    const referralsByReferrer = new Map<string, AdminReferredPartnerDetail[]>()
    for (const r of referrals as any[]) {
      if (!r.referrer_user_id) continue
      const subInfo = activePlanByPartner.get(r.referred_partner_id)
      const list = referralsByReferrer.get(r.referrer_user_id) || []
      list.push({
        referralId: r.id,
        partnerId: r.referred_partner_id,
        storeName: storeNameByPartner.get(r.referred_partner_id) || "Loja indicada",
        planName: subInfo?.planName || "Começar",
        subscriptionStatus: subInfo?.status || "free",
        referralStatus: r.status === "revoked" ? "revoked" : "active",
        fraudFlag: Boolean(r.fraud_flag),
        fraudReason: r.fraud_reason || null,
        revokedReason: r.revoked_reason || null,
        trialAppliedAt: r.trial_applied_at || null,
        createdAt: r.created_at,
      })
      referralsByReferrer.set(r.referrer_user_id, list)
    }

    const commissionsByReferrer = new Map<string, AdminReferralCommissionDetail[]>()
    for (const c of commissions as any[]) {
      if (!c.referrer_user_id) continue
      const fallbackAvailableAt = new Date(
        new Date(c.created_at).getTime() + REFERRAL_HOLDING_DAYS * 24 * 60 * 60 * 1000
      ).toISOString()
      const availableAt = c.available_at || fallbackAvailableAt
      const isMature = new Date(availableAt).getTime() <= nowMs
      const list = commissionsByReferrer.get(c.referrer_user_id) || []
      list.push({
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
        isMature,
        fraudFlag: Boolean(c.fraud_flag),
        fraudReason: c.fraud_reason || null,
        clawbackAt: c.clawback_at || null,
        clawbackReason: c.clawback_reason || null,
        paidAt: c.paid_at || null,
        payoutNote: c.payout_note || null,
        createdAt: c.created_at,
      })
      commissionsByReferrer.set(c.referrer_user_id, list)
    }

    const referrers: AdminReferrerSummary[] = referrerUserIds
      .map((uid) => {
        const prof = profileByUser.get(uid)
        const meta = userMetaMap.get(uid)
        const refList = referralsByReferrer.get(uid) || []
        const commList = commissionsByReferrer.get(uid) || []
        const rpcTotals = totalsByReferrer.get(uid)

        const pendingComms = commList.filter((c) => c.status === "pending")
        const availablePendingComms = pendingComms.filter((c) => c.isMature && !c.fraudFlag)
        const maturingPendingComms = pendingComms.filter((c) => !c.isMature || c.fraudFlag)

        const availablePendingAmount = rpcTotals
          ? Number(rpcTotals.available_pending_amount || 0)
          : Math.round(availablePendingComms.reduce((acc, c) => acc + c.commissionAmount, 0) * 100) / 100
        const maturingPendingAmount = rpcTotals
          ? Number(rpcTotals.maturing_pending_amount || 0)
          : Math.round(maturingPendingComms.reduce((acc, c) => acc + c.commissionAmount, 0) * 100) / 100
        const pendingAmount = rpcTotals
          ? Number(rpcTotals.total_pending_amount || 0)
          : Math.round((availablePendingAmount + maturingPendingAmount) * 100) / 100
        const paidAmount = rpcTotals
          ? Number(rpcTotals.paid_amount || 0)
          : Math.round(
              commList.filter((c) => c.status === "paid").reduce((acc, c) => acc + c.commissionAmount, 0) * 100
            ) / 100
        const clawbackAmount = rpcTotals
          ? Number(rpcTotals.clawback_amount || 0)
          : Math.round(
              commList
                .filter((c) => c.status === "paid" && Boolean(c.clawbackAt))
                .reduce((acc, c) => acc + c.commissionAmount, 0) * 100
            ) / 100
        const availablePendingCount = rpcTotals
          ? Number(rpcTotals.available_pending_count || 0)
          : availablePendingComms.length
        const flaggedCount =
          (rpcTotals
            ? Number(rpcTotals.flagged_count || 0)
            : commList.filter((c) => c.fraudFlag || Boolean(c.clawbackAt)).length) +
          refList.filter((r) => r.fraudFlag).length

        const activePaidReferrals = refList.filter(
          (r) => r.referralStatus === "active" && ["active", "trialing"].includes(r.subscriptionStatus)
        ).length

        return {
          userId: uid,
          fullName: meta?.fullName || "Usuário",
          email: meta?.email || "",
          referralCode: prof?.referral_code || "-",
          isActive: prof?.is_active !== false,
          pixKey: prof?.pix_key || null,
          pixKeyType: prof?.pix_key_type || null,
          commissionRate: Number(prof?.commission_rate ?? 0.2),
          totalReferrals: refList.length,
          activePaidReferrals,
          availablePendingAmount,
          maturingPendingAmount,
          pendingAmount,
          paidAmount,
          clawbackAmount,
          pendingCommissionsCount: rpcTotals
            ? Number(rpcTotals.available_pending_count || 0) + Number(rpcTotals.maturing_pending_count || 0)
            : pendingComms.length,
          availablePendingCount,
          meetsMinPayout: availablePendingAmount >= REFERRAL_MIN_PAYOUT_AMOUNT,
          flaggedCount,
          referrals: refList,
          commissions: commList,
        }
      })
      // Prioriza quem atingiu o mínimo de repasse (R$ 25), depois saldo disponível, depois pendente total
      .sort((a, b) => {
        if (Number(b.meetsMinPayout) !== Number(a.meetsMinPayout)) {
          return Number(b.meetsMinPayout) - Number(a.meetsMinPayout)
        }
        if (b.availablePendingAmount !== a.availablePendingAmount) {
          return b.availablePendingAmount - a.availablePendingAmount
        }
        if (b.pendingAmount !== a.pendingAmount) return b.pendingAmount - a.pendingAmount
        return b.totalReferrals - a.totalReferrals
      })

    const totalAvailablePendingAmount =
      Math.round(referrers.reduce((acc, r) => acc + r.availablePendingAmount, 0) * 100) / 100
    const totalMaturingPendingAmount =
      Math.round(referrers.reduce((acc, r) => acc + r.maturingPendingAmount, 0) * 100) / 100
    const totalPendingAmount =
      Math.round(referrers.reduce((acc, r) => acc + r.pendingAmount, 0) * 100) / 100
    const totalPaidAmount =
      Math.round(referrers.reduce((acc, r) => acc + r.paidAmount, 0) * 100) / 100
    const pendingCommissionsCount = referrers.reduce((acc, r) => acc + r.pendingCommissionsCount, 0)
    const flaggedCount = referrers.reduce((acc, r) => acc + r.flaggedCount, 0)

    return {
      success: true,
      data: {
        stats: {
          totalReferrers: referrers.filter((r) => r.totalReferrals > 0 || r.commissions.length > 0).length,
          totalReferrals: referrals.length,
          totalAvailablePendingAmount,
          totalMaturingPendingAmount,
          totalPendingAmount,
          totalPaidAmount,
          pendingCommissionsCount,
          flaggedCount,
          minPayoutAmount: REFERRAL_MIN_PAYOUT_AMOUNT,
          payoutDayOfMonth: REFERRAL_PAYOUT_DAY_OF_MONTH,
          nextPayoutDate: getNextReferralPayoutDate().toISOString(),
        },
        referrers,
      },
    }
  } catch (err: any) {
    console.error("[adminGetReferralsOverviewAction] Error:", err)
    return { success: false, error: err?.message || "Erro ao carregar indicações." }
  }
}

export async function adminMarkReferralCommissionsPaidAction(input: {
  referrerUserId?: string
  commissionIds?: string[]
  payoutNote?: string
  includeMaturing?: boolean
  stepUpToken: string
}): Promise<{ success: boolean; updatedCount?: number; error?: string }> {
  try {
    const adminUser = await requireAdmin("admin")
    const { requireStepUp } = await import("@/lib/admin/step-up-auth")
    await requireStepUp(adminUser.userId, input.stepUpToken)
    const admin = getAdminClient()

    const nowIso = new Date().toISOString()
    const cleanNote = input.payoutNote ? input.payoutNote.trim().slice(0, 300) : null

    let query = admin
      .from("referral_commissions")
      .update({
        status: "paid",
        paid_at: nowIso,
        paid_by_admin_id: adminUser?.userId || null,
        payout_note: cleanNote,
        updated_at: nowIso,
      })
      .eq("status", "pending")
      .eq("fraud_flag", false)

    if (input.commissionIds && input.commissionIds.length > 0) {
      query = query.in("id", input.commissionIds)
      if (!input.includeMaturing) {
        query = query.lte("available_at", nowIso)
      }
    } else if (input.referrerUserId) {
      query = query.eq("referrer_user_id", input.referrerUserId)
      if (!input.includeMaturing) {
        // Pagamento em lote só quita comissões já fora da carência de 15d e sem alerta de fraude
        query = query.lte("available_at", nowIso)
      }
    } else {
      return { success: false, error: "Informe o indicador ou as comissões a pagar." }
    }

    const { data, error } = await query.select("id")
    if (error) {
      return { success: false, error: error.message }
    }

    const updatedIds = (data || []).map((row: any) => row.id)

    await auditLog({
      action: "referral.commission_paid",
      actorUserId: adminUser.userId,
      targetUserId: input.referrerUserId || null,
      metadata: {
        updatedCount: updatedIds.length,
        commissionIds: updatedIds,
        payoutNote: cleanNote,
      },
    })

    revalidatePath("/ddt-admin/indicacoes")
    return { success: true, updatedCount: updatedIds.length }
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao marcar pagamento." }
  }
}

export async function adminCancelReferralCommissionAction(
  commissionId: string,
  note?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const adminUser = await requireAdmin("admin")
    const admin = getAdminClient()

    const reason = note ? note.trim().slice(0, 300) : "Cancelada manualmente pelo admin"

    const { error } = await admin
      .from("referral_commissions")
      .update({
        status: "cancelled",
        payout_note: reason,
        updated_at: new Date().toISOString(),
      })
      .eq("id", commissionId)
      .eq("status", "pending")

    if (error) {
      return { success: false, error: error.message }
    }

    await auditLog({
      action: "referral.commission_cancelled",
      actorUserId: adminUser.userId,
      metadata: { commissionId, reason },
    })

    revalidatePath("/ddt-admin/indicacoes")
    return { success: true }
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao cancelar comissão." }
  }
}

function escapeHtml(value: string | null | undefined): string {
  if (!value) return ""
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

export async function adminToggleReferrerActiveAction(
  referrerUserId: string,
  isActive: boolean,
  reason?: string,
  options?: {
    sendInAppNotification?: boolean
    sendEmail?: boolean
  }
): Promise<{
  success: boolean
  error?: string
  notificationSent?: boolean
  emailSent?: boolean
}> {
  try {
    const adminUser = await requireAdmin("admin")
    const admin = getAdminClient()

    const cleanReason = reason?.trim().slice(0, 500) || ""
    if (!isActive && !cleanReason) {
      return { success: false, error: "Informe o motivo da suspensão." }
    }

    const { error } = await admin
      .from("referral_profiles")
      .update({
        is_active: isActive,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", referrerUserId)

    if (error) {
      return { success: false, error: error.message }
    }

    const shouldSendInApp = options?.sendInAppNotification !== false
    const shouldSendEmail = Boolean(options?.sendEmail)
    let notificationSent = false
    let emailSent = false

    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://dudit.com.br").replace(/\/+$/, "")
    const referralSettingsUrl = `${baseUrl}/erp/configuracoes?tab=assinatura`

    const notifTitle = isActive
      ? "Sua participação no Indique e Ganhe foi reativada"
      : "Sua participação no Indique e Ganhe foi suspensa"

    const notifMessage = isActive
      ? cleanReason
        ? `Seu perfil no programa Indique e Ganhe foi reativado e voltou a gerar comissões. Observação: ${cleanReason}`
        : "Seu perfil no programa Indique e Ganhe foi reativado e você já voltou a gerar comissões normalmente."
      : `Seu perfil no programa Indique e Ganhe foi suspenso temporariamente para novas comissões. Motivo: ${cleanReason}`

    if (shouldSendInApp) {
      try {
        const { createNotification } = await import("@/lib/services/notification.service")
        const notifRes = await createNotification({
          userId: referrerUserId,
          type: "admin_announcement",
          title: notifTitle,
          message: notifMessage,
          entityType: "announcement",
          entityId: null,
          data: {
            url: "/erp/configuracoes?tab=assinatura",
            reason: cleanReason || null,
            referral_status: isActive ? "active" : "suspended",
          },
          idempotencyKey: `referral_status:${referrerUserId}:${isActive ? "active" : "suspended"}:${Date.now()}`,
          origin: "system",
        })
        notificationSent = Boolean(notifRes.notification)
      } catch (notifErr) {
        console.error("[adminToggleReferrerActiveAction] Failed to send in-app/PWA notification:", notifErr)
      }
    }

    if (shouldSendEmail) {
      try {
        const [{ data: authData }, { data: profileData }] = await Promise.all([
          admin.auth.admin.getUserById(referrerUserId),
          admin.from("user_profiles").select("full_name").eq("user_id", referrerUserId).maybeSingle(),
        ])

        const recipientEmail = authData?.user?.email?.trim()
        const recipientName =
          profileData?.full_name ||
          (authData?.user?.user_metadata?.full_name as string | undefined) ||
          (authData?.user?.user_metadata?.name as string | undefined) ||
          "Parceiro"

        if (recipientEmail) {
          const { SMTP2GOService } = await import("@/lib/services/smtp2go.service")
          const accentColor = isActive ? "#16A34A" : "#EA580C"
          const statusLabel = isActive ? "Reativado" : "Suspenso"
          const html = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #111827; line-height: 1.6;">
              <div style="padding: 24px; border: 1px solid #E5E7EB; border-radius: 16px; background: #FFFFFF;">
                <span style="display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; color: #FFFFFF; background: ${accentColor};">
                  Indique e Ganhe · ${statusLabel}
                </span>
                <h2 style="margin: 16px 0 8px; font-size: 20px; color: #111827;">${escapeHtml(notifTitle)}</h2>
                <p style="margin: 0 0 16px; font-size: 14px; color: #374151;">Olá, ${escapeHtml(recipientName)}.</p>
                <p style="margin: 0 0 16px; font-size: 14px; color: #374151;">
                  ${
                    isActive
                      ? "Sua participação no programa Indique e Ganhe da Dudit foi reativada e seu link já voltou a acumular comissões normalmente."
                      : "Sua participação no programa Indique e Ganhe da Dudit foi suspensa temporariamente para novas comissões."
                  }
                </p>
                ${
                  cleanReason
                    ? `<div style="margin: 16px 0; padding: 12px 14px; border-radius: 10px; background: #F9FAFB; border: 1px solid #E5E7EB;">
                        <p style="margin: 0 0 4px; font-size: 12px; font-weight: 700; color: #6B7280; text-transform: uppercase;">
                          ${isActive ? "Observação" : "Motivo informado"}
                        </p>
                        <p style="margin: 0; font-size: 14px; color: #111827; white-space: pre-line;">${escapeHtml(cleanReason)}</p>
                      </div>`
                    : ""
                }
                <p style="margin: 20px 0 0;">
                  <a href="${escapeHtml(referralSettingsUrl)}" style="display: inline-block; padding: 10px 18px; border-radius: 999px; background: #111827; color: #FFFFFF; text-decoration: none; font-size: 14px; font-weight: 600;">
                    Acessar Indique e Ganhe
                  </a>
                </p>
              </div>
              <p style="margin: 14px 0 0; font-size: 12px; color: #9CA3AF; text-align: center;">
                Em caso de dúvida, entre em contato com o suporte da Dudit.
              </p>
            </div>
          `
          const text = [
            `Olá, ${recipientName}.`,
            "",
            notifMessage,
            "",
            `Acesse seu painel: ${referralSettingsUrl}`,
          ].join("\n")

          const emailRes = await SMTP2GOService.sendEmail({
            to: [{ email: recipientEmail, name: recipientName }],
            subject: notifTitle,
            html,
            text,
            userId: adminUser.userId,
          })
          emailSent = emailRes.success
        }
      } catch (emailErr) {
        console.error("[adminToggleReferrerActiveAction] Failed to send SMTP2GO email:", emailErr)
      }
    }

    await auditLog({
      action: "referral.referrer_status_changed",
      actorUserId: adminUser.userId,
      targetUserId: referrerUserId,
      metadata: {
        isActive,
        reason: cleanReason || null,
        sendInAppNotification: shouldSendInApp,
        notificationSent,
        sendEmail: shouldSendEmail,
        emailSent,
      },
    })

    revalidatePath("/ddt-admin/indicacoes")
    return { success: true, notificationSent, emailSent }
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao alterar status do indicador." }
  }
}

export async function adminRevokeReferralLinkAction(
  referralId: string,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const adminUser = await requireAdmin("admin")
    const admin = getAdminClient()

    const nowIso = new Date().toISOString()
    const cleanReason = reason?.trim().slice(0, 300) || "Vínculo revogado pelo administrador"

    const { data: updated, error } = await admin
      .from("partner_referrals")
      .update({
        status: "revoked",
        revoked_at: nowIso,
        revoked_by_admin_id: adminUser.userId,
        revoked_reason: cleanReason,
      })
      .eq("id", referralId)
      .select("id, referrer_user_id, referred_partner_id")
      .maybeSingle()

    if (error) {
      return { success: false, error: error.message }
    }

    // Cancela também quaisquer comissões ainda pendentes ligadas a este vínculo revogado
    await admin
      .from("referral_commissions")
      .update({
        status: "cancelled",
        payout_note: `Vínculo revogado: ${cleanReason}`,
        updated_at: nowIso,
      })
      .eq("referral_id", referralId)
      .eq("status", "pending")

    await auditLog({
      action: "referral.link_revoked",
      actorUserId: adminUser.userId,
      targetUserId: updated?.referrer_user_id || null,
      partnerId: updated?.referred_partner_id || null,
      metadata: { referralId, reason: cleanReason },
    })

    revalidatePath("/ddt-admin/indicacoes")
    return { success: true }
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao revogar vínculo." }
  }
}
