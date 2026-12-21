"use server"

import { requirePartnerAccess, requireUser } from "@/lib/auth/authorization"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import {
  doesAppointmentRequireOtp,
  getCustomerAppointmentOtp,
  verifyAppointmentOtp,
  type AppointmentOtpResult,
} from "@/lib/services/appointment-otp.service"
import { getAdminClient } from "@/lib/supabase/admin"

export async function getCustomerAppointmentOtpAction(params: {
  appointmentId: string
}): Promise<{ success: boolean; data?: AppointmentOtpResult; error?: string }> {
  try {
    const user = await requireUser()
    await requireRateLimit(RateLimitCategory.DELIVERY_OTP_REQUEST)
    return await getCustomerAppointmentOtp({
      appointmentId: params.appointmentId,
      userId: user.id,
    })
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Não foi possível carregar o código de conclusão do serviço.",
    }
  }
}

export async function checkAppointmentOtpRequirementAction(params: {
  appointmentId: string
}): Promise<{
  success: boolean
  requiresOtp: boolean
  isConfirmed: boolean
  confirmedAt?: string | null
  error?: string
}> {
  try {
    const user = await requireUser()
    const admin = getAdminClient()

    const { data: apt } = await admin
      .from("appointments")
      .select("id, partner_id, customer_id, customers(user_id, marketplace_user_id)")
      .eq("id", params.appointmentId)
      .maybeSingle()

    if (!apt) {
      return { success: false, requiresOtp: false, isConfirmed: false, error: "Agendamento não encontrado." }
    }

    const cust = Array.isArray((apt as any).customers) ? (apt as any).customers[0] : (apt as any).customers
    const isCustomer = Boolean(cust && (cust.user_id === user.id || cust.marketplace_user_id === user.id))
    if (!isCustomer) {
      try {
        await requirePartnerAccess(apt.partner_id, user)
      } catch {
        return { success: false, requiresOtp: false, isConfirmed: false, error: "Sem permissão para consultar este agendamento." }
      }
    }

    const req = await doesAppointmentRequireOtp(params.appointmentId, admin)
    if (!req.requiresOtp) {
      return { success: true, requiresOtp: false, isConfirmed: false }
    }

    const { data: confirmed } = await admin
      .from("appointment_confirmation_otps")
      .select("confirmed_at")
      .eq("appointment_id", params.appointmentId)
      .not("confirmed_at", "is", null)
      .limit(1)
      .maybeSingle()

    return {
      success: true,
      requiresOtp: true,
      isConfirmed: Boolean(confirmed?.confirmed_at),
      confirmedAt: confirmed?.confirmed_at || null,
    }
  } catch (err: any) {
    return {
      success: false,
      requiresOtp: false,
      isConfirmed: false,
      error: err?.message || "Erro ao verificar código do serviço.",
    }
  }
}

export async function verifyAppointmentOtpAction(params: {
  appointmentId: string
  code: string
}): Promise<{ success: boolean; alreadyConfirmed?: boolean; error?: string; remainingAttempts?: number }> {
  try {
    const user = await requireUser()
    await requireRateLimit(RateLimitCategory.DELIVERY_OTP_REQUEST)
    const admin = getAdminClient()

    const { data: apt } = await admin
      .from("appointments")
      .select("id, partner_id")
      .eq("id", params.appointmentId)
      .maybeSingle()

    if (!apt) {
      return { success: false, error: "Agendamento não encontrado." }
    }

    try {
      await requirePartnerAccess(apt.partner_id, user)
    } catch {
      return { success: false, error: "Sem permissão para validar código deste agendamento." }
    }

    return await verifyAppointmentOtp({
      appointmentId: params.appointmentId,
      code: params.code,
      confirmedByUserId: user.id,
    })
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Erro ao validar código do serviço.",
    }
  }
}
