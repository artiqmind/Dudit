import { randomInt, randomBytes, createHmac } from "crypto"
import { getAdminClient } from "@/lib/supabase/admin"
import { encrypt, decrypt } from "@/lib/cryptoService"

export interface AppointmentOtpResult {
  requiresOtp: boolean
  code?: string
  expiresAt?: string
  status?: "pending" | "confirmed"
  confirmedAt?: string | null
}

export interface VerifyAppointmentOtpResponse {
  success: boolean
  alreadyConfirmed?: boolean
  error?: string
  remainingAttempts?: number
}

const MAX_ATTEMPTS = 5
const DEFAULT_EXPIRATION_AFTER_SCHEDULE_HOURS = 72

export async function doesAppointmentRequireOtp(
  appointmentId: string,
  adminClient?: any
): Promise<{ requiresOtp: boolean; appointment: any | null; reason: string }> {
  const admin = adminClient || getAdminClient()

  const { data: appointment } = await admin
    .from("appointments")
    .select("id, partner_id, store_id, customer_id, user_id, status, payment_status, payment_method, scheduled_date, start_time, order_id, source")
    .eq("id", appointmentId)
    .maybeSingle()

  if (!appointment) {
    return { requiresOtp: false, appointment: null, reason: "Agendamento não encontrado." }
  }

  const paymentStatus = String(appointment.payment_status || "").toLowerCase()
  const isPaidOnline = ["paid", "approved", "deposit_paid", "partially_paid"].includes(paymentStatus)
  const hasCustomerAccount = Boolean(appointment.user_id || appointment.customer_id)

  if (!isPaidOnline || !hasCustomerAccount) {
    return {
      requiresOtp: false,
      appointment,
      reason: "Agendamento sem pagamento online prévio não exige código de confirmação.",
    }
  }

  return {
    requiresOtp: true,
    appointment,
    reason: "Serviço agendado pago online exige código de confirmação de 6 dígitos na conclusão.",
  }
}

export async function getOrGenerateAppointmentOtp(
  appointmentId: string,
  adminClient?: any
): Promise<AppointmentOtpResult> {
  const admin = adminClient || getAdminClient()
  const req = await doesAppointmentRequireOtp(appointmentId, admin)

  if (!req.requiresOtp || !req.appointment) {
    return { requiresOtp: false }
  }

  const now = new Date()

  const { data: activeOtps } = await admin
    .from("appointment_confirmation_otps")
    .select("id, encrypted_code, expires_at, confirmed_at, invalidated_at")
    .eq("appointment_id", appointmentId)
    .is("invalidated_at", null)
    .order("created_at", { ascending: false })
    .limit(1)

  const active = activeOtps?.[0]
  if (active) {
    if (active.confirmed_at) {
      return {
        requiresOtp: true,
        status: "confirmed",
        confirmedAt: active.confirmed_at,
        expiresAt: active.expires_at,
      }
    }

    if (new Date(active.expires_at) > now) {
      try {
        const decryptedCode = await decrypt(active.encrypted_code, "delivery_otp")
        return {
          requiresOtp: true,
          code: decryptedCode,
          expiresAt: active.expires_at,
          status: "pending",
        }
      } catch (err) {
        console.error("[AppointmentOtp] Failed to decrypt existing OTP. Regenerating...", err)
      }
    } else {
      await admin
        .from("appointment_confirmation_otps")
        .update({ invalidated_at: now.toISOString(), invalidation_reason: "expired" })
        .eq("id", active.id)
    }
  }

  const code = String(randomInt(100000, 1000000))
  const salt = randomBytes(16).toString("hex")
  const codeHash = createHmac("sha256", salt).update(code).digest("hex")
  const encryptedCode = await encrypt(code, "delivery_otp")

  const baseTime = req.appointment.scheduled_date
    ? Math.max(now.getTime(), new Date(`${req.appointment.scheduled_date}T23:59:59Z`).getTime())
    : now.getTime()
  const expiresAt = new Date(
    baseTime + DEFAULT_EXPIRATION_AFTER_SCHEDULE_HOURS * 60 * 60 * 1000
  ).toISOString()

  const { error: insertError } = await admin.from("appointment_confirmation_otps").insert({
    appointment_id: appointmentId,
    partner_id: req.appointment.partner_id || null,
    code_hash: codeHash,
    salt,
    encrypted_code: encryptedCode,
    attempts: 0,
    max_attempts: MAX_ATTEMPTS,
    expires_at: expiresAt,
    metadata: {
      payment_status: req.appointment.payment_status,
      order_id: req.appointment.order_id || null,
    },
  })

  if (insertError) {
    const { data: fallback } = await admin
      .from("appointment_confirmation_otps")
      .select("encrypted_code, expires_at, confirmed_at")
      .eq("appointment_id", appointmentId)
      .is("invalidated_at", null)
      .maybeSingle()

    if (fallback?.confirmed_at) {
      return {
        requiresOtp: true,
        status: "confirmed",
        confirmedAt: fallback.confirmed_at,
        expiresAt: fallback.expires_at,
      }
    }
    if (fallback?.encrypted_code) {
      const decryptedCode = await decrypt(fallback.encrypted_code, "delivery_otp")
      return {
        requiresOtp: true,
        code: decryptedCode,
        expiresAt: fallback.expires_at,
        status: "pending",
      }
    }
    throw insertError
  }

  return {
    requiresOtp: true,
    code,
    expiresAt,
    status: "pending",
  }
}

export async function getCustomerAppointmentOtp(params: {
  appointmentId: string
  userId: string
}): Promise<{ success: boolean; data?: AppointmentOtpResult; error?: string }> {
  const admin = getAdminClient()

  const { data: appt } = await admin
    .from("appointments")
    .select("id, user_id, customer_id")
    .eq("id", params.appointmentId)
    .maybeSingle()

  if (!appt) {
    return { success: false, error: "Agendamento não encontrado." }
  }

  let isOwner = appt.user_id === params.userId
  if (!isOwner && appt.customer_id) {
    const { data: cust } = await admin
      .from("customers")
      .select("user_id, marketplace_user_id")
      .eq("id", appt.customer_id)
      .maybeSingle()
    if (cust && (cust.user_id === params.userId || cust.marketplace_user_id === params.userId)) {
      isOwner = true
    }
  }

  if (!isOwner) {
    return { success: false, error: "Você não tem permissão para visualizar este código." }
  }

  const data = await getOrGenerateAppointmentOtp(params.appointmentId, admin)
  return { success: true, data }
}

export async function verifyAppointmentOtp(params: {
  appointmentId: string
  code: string
  confirmedByUserId: string
  adminClient?: any
}): Promise<VerifyAppointmentOtpResponse> {
  const admin = params.adminClient || getAdminClient()
  const cleanCode = String(params.code || "").replace(/\D/g, "")

  if (cleanCode.length !== 6) {
    return { success: false, error: "Informe o código numérico de 6 dígitos." }
  }

  const { data: active } = await admin
    .from("appointment_confirmation_otps")
    .select("id, salt, confirmed_at")
    .eq("appointment_id", params.appointmentId)
    .is("invalidated_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!active) {
    return { success: false, error: "Código de confirmação do serviço não encontrado." }
  }

  if (active.confirmed_at) {
    return { success: true, alreadyConfirmed: true }
  }

  const candidateHash = createHmac("sha256", active.salt).update(cleanCode).digest("hex")

  const { data: rpcResult, error: rpcError } = await admin.rpc("verify_and_consume_appointment_otp", {
    p_appointment_id: params.appointmentId,
    p_code_hash: candidateHash,
    p_confirmed_by: params.confirmedByUserId,
    p_max_attempts: MAX_ATTEMPTS,
  })

  if (rpcError) {
    return { success: false, error: rpcError.message || "Erro ao validar código do serviço." }
  }

  if (!rpcResult?.success) {
    return {
      success: false,
      error: rpcResult?.message || "Código de confirmação incorreto.",
      remainingAttempts: rpcResult?.remaining_attempts,
    }
  }

  return {
    success: true,
    alreadyConfirmed: Boolean(rpcResult?.already_confirmed),
  }
}
