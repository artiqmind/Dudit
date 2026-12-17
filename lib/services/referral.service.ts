import "server-only"

import crypto from "crypto"
import { getAdminClient } from "@/lib/supabase/admin"
import { encryptCPF, decryptCpfIfEncrypted } from "@/lib/crypto"

export const REFERRAL_COOKIE_NAME = "dudit_ref"
export const DEFAULT_COMMISSION_RATE = 0.2
export const REFERRAL_TRIAL_DAYS = 15
export const REFERRAL_HOLDING_DAYS = 15
export const REFERRAL_FALLBACK_MAX_ACCOUNT_AGE_DAYS = 7
export const REFERRAL_MIN_PAYOUT_AMOUNT = 25
export const REFERRAL_PAYOUT_DAY_OF_MONTH = 10

/**
 * Calcula a próxima data prevista de repasse (dia 10 do mês, ajustando
 * sábado/domingo para a segunda-feira seguinte).
 */
export function getNextReferralPayoutDate(from: Date = new Date()): Date {
  const year = from.getUTCFullYear()
  const month = from.getUTCMonth()
  const day = from.getUTCDate()

  const candidateMonth = day <= REFERRAL_PAYOUT_DAY_OF_MONTH ? month : month + 1
  const payout = new Date(Date.UTC(year, candidateMonth, REFERRAL_PAYOUT_DAY_OF_MONTH, 12, 0, 0))

  // Ajusta fim de semana para próximo dia útil (segunda-feira)
  const weekday = payout.getUTCDay()
  if (weekday === 6) {
    payout.setUTCDate(payout.getUTCDate() + 2)
  } else if (weekday === 0) {
    payout.setUTCDate(payout.getUTCDate() + 1)
  }

  // Se hoje já passou da data ajustada (ex.: hoje é dia 10 após o corte), avança para o mês seguinte
  if (payout.getTime() < from.getTime() && day > REFERRAL_PAYOUT_DAY_OF_MONTH) {
    const next = new Date(Date.UTC(year, month + 1, REFERRAL_PAYOUT_DAY_OF_MONTH, 12, 0, 0))
    const nextWeekday = next.getUTCDay()
    if (nextWeekday === 6) next.setUTCDate(next.getUTCDate() + 2)
    else if (nextWeekday === 0) next.setUTCDate(next.getUTCDate() + 1)
    return next
  }

  return payout
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

export type ReferralPixKeyType = "cpf" | "cnpj" | "email" | "phone" | "random"

export interface ReferralProfile {
  user_id: string
  referral_code: string
  pix_key: string | null
  pix_key_type: ReferralPixKeyType | null
  commission_rate: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export function normalizeReferralCode(raw?: string | null): string | null {
  if (!raw) return null
  const cleaned = String(raw).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "")
  if (cleaned.length < 4 || cleaned.length > 24) return null
  return cleaned
}

function generateRandomCode(): string {
  const bytes = crypto.randomBytes(6)
  let suffix = ""
  for (let i = 0; i < 6; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length]
  }
  return `DUDIT-${suffix}`
}

function formatCpfDigits(digits: string): string {
  const clean = digits.replace(/\D/g, "")
  if (clean.length !== 11) return digits
  return `${clean.slice(0, 3)}.${clean.slice(3, 6)}.${clean.slice(6, 9)}-${clean.slice(9)}`
}

export function isValidCpf(raw: string): boolean {
  const digits = raw.replace(/\D/g, "")
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false

  let sum = 0
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i)
  }
  let check = (sum * 10) % 11
  if (check === 10) check = 0
  if (check !== Number(digits[9])) return false

  sum = 0
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i)
  }
  check = (sum * 10) % 11
  if (check === 10) check = 0
  return check === Number(digits[10])
}

export function isValidCnpj(raw: string): boolean {
  const digits = raw.replace(/\D/g, "")
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false

  const calcDigit = (base: string, weights: number[]) => {
    let sum = 0
    for (let i = 0; i < weights.length; i++) {
      sum += Number(base[i]) * weights[i]
    }
    const remainder = sum % 11
    return remainder < 2 ? 0 : 11 - remainder
  }

  const d1 = calcDigit(digits, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  if (d1 !== Number(digits[12])) return false
  const d2 = calcDigit(digits, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return d2 === Number(digits[13])
}

export function validateReferralPixKey(
  rawKey: string | null,
  pixKeyType: ReferralPixKeyType | null
): { valid: boolean; normalized: string | null; error?: string } {
  const trimmed = rawKey ? rawKey.trim() : ""
  if (!trimmed) {
    return { valid: true, normalized: null }
  }

  if (!pixKeyType || !["cpf", "cnpj", "email", "phone", "random"].includes(pixKeyType)) {
    return { valid: false, normalized: null, error: "Tipo de chave Pix inválido." }
  }

  if (trimmed.length > 140) {
    return { valid: false, normalized: null, error: "Chave Pix muito longa." }
  }

  switch (pixKeyType) {
    case "cpf": {
      const digits = trimmed.replace(/\D/g, "")
      if (!isValidCpf(digits)) {
        return { valid: false, normalized: null, error: "CPF inválido para chave Pix." }
      }
      return { valid: true, normalized: digits }
    }
    case "cnpj": {
      const digits = trimmed.replace(/\D/g, "")
      if (!isValidCnpj(digits)) {
        return { valid: false, normalized: null, error: "CNPJ inválido para chave Pix." }
      }
      return { valid: true, normalized: digits }
    }
    case "email": {
      const lower = trimmed.toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(lower)) {
        return { valid: false, normalized: null, error: "E-mail inválido para chave Pix." }
      }
      return { valid: true, normalized: lower }
    }
    case "phone": {
      const digits = trimmed.replace(/\D/g, "")
      if (digits.length < 10 || digits.length > 13) {
        return { valid: false, normalized: null, error: "Telefone inválido para chave Pix." }
      }
      return { valid: true, normalized: digits }
    }
    case "random": {
      const lower = trimmed.toLowerCase()
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(lower)) {
        return {
          valid: false,
          normalized: null,
          error: "Chave aleatória inválida (formato UUID esperado).",
        }
      }
      return { valid: true, normalized: lower }
    }
  }
}

/**
 * Normaliza e-mails para detecção anti-fraude (remove +alias e pontos do Gmail).
 */
export function normalizeEmailForAntiFraud(email?: string | null): string | null {
  if (!email) return null
  const trimmed = String(email).trim().toLowerCase()
  const atIdx = trimmed.indexOf("@")
  if (atIdx <= 0) return null

  let local = trimmed.slice(0, atIdx)
  let domain = trimmed.slice(atIdx + 1)
  if (!domain) return null

  if (domain === "googlemail.com") {
    domain = "gmail.com"
  }

  const plusIdx = local.indexOf("+")
  if (plusIdx > 0) {
    local = local.slice(0, plusIdx)
  }

  if (domain === "gmail.com") {
    local = local.replace(/\./g, "")
  }

  return `${local}@${domain}`
}

async function collectUserIdentitySignals(
  userId: string,
  extraPartnerId?: string
): Promise<{ emails: Set<string>; documents: Set<string> }> {
  const admin = getAdminClient()
  const emails = new Set<string>()
  const documents = new Set<string>()

  const [profileRes, refProfileRes, partnersRes] = await Promise.all([
    admin.from("profiles").select("email").eq("id", userId).maybeSingle(),
    admin.from("referral_profiles").select("pix_key, pix_key_type").eq("user_id", userId).maybeSingle(),
    admin.from("partners").select("id").eq("user_id", userId),
  ])

  const normEmail = normalizeEmailForAntiFraud(profileRes.data?.email)
  if (normEmail) emails.add(normEmail)

  if (refProfileRes.data?.pix_key) {
    const keyType = refProfileRes.data.pix_key_type
    if (keyType === "cpf" || keyType === "cnpj") {
      const decrypted = await decryptReferralPixKey(refProfileRes.data.pix_key, keyType)
      const digits = decrypted ? decrypted.replace(/\D/g, "") : ""
      if (digits.length === 11 || digits.length === 14) {
        documents.add(digits)
      }
    } else if (keyType === "email") {
      const pixEmail = normalizeEmailForAntiFraud(refProfileRes.data.pix_key)
      if (pixEmail) emails.add(pixEmail)
    }
  }

  const partnerIds = Array.from(
    new Set([
      ...((partnersRes.data || []).map((p: any) => p.id)),
      ...(extraPartnerId ? [extraPartnerId] : []),
    ].filter(Boolean))
  )

  if (partnerIds.length > 0) {
    const { data: stores } = await admin
      .from("stores")
      .select("cnpj, cpf")
      .in("partner_id", partnerIds)

    for (const store of (stores || []) as any[]) {
      if (store.cnpj) {
        const cnpjDigits = String(store.cnpj).replace(/\D/g, "")
        if (cnpjDigits.length === 14) documents.add(cnpjDigits)
      }
      if (store.cpf) {
        try {
          const decryptedCpf = await decryptCpfIfEncrypted(store.cpf)
          const cpfDigits = decryptedCpf ? decryptedCpf.replace(/\D/g, "") : ""
          if (cpfDigits.length === 11) documents.add(cpfDigits)
        } catch {
          // ignore decrypt failure
        }
      }
    }
  }

  return { emails, documents }
}

function findIdentityOverlap(
  a: { emails: Set<string>; documents: Set<string> },
  b: { emails: Set<string>; documents: Set<string> }
): string | null {
  for (const doc of a.documents) {
    if (b.documents.has(doc)) {
      return doc.length === 14
        ? "Mesmo CNPJ detectado entre indicador e indicado"
        : "Mesmo CPF detectado entre indicador e indicado"
    }
  }
  for (const email of a.emails) {
    if (b.emails.has(email)) {
      return "Mesmo e-mail (normalizado) detectado entre indicador e indicado"
    }
  }
  return null
}

export async function decryptReferralPixKey(
  pixKey: string | null | undefined,
  pixKeyType: string | null | undefined
): Promise<string | null> {
  if (!pixKey) return null
  const isEncrypted = /^v\d+:/.test(pixKey)
  if (pixKeyType === "cpf" || isEncrypted) {
    try {
      const decrypted = await decryptCpfIfEncrypted(pixKey)
      if (!decrypted) return null
      return pixKeyType === "cpf" ? formatCpfDigits(decrypted) : decrypted
    } catch (err) {
      console.error("[ReferralService] Failed to decrypt CPF pix_key:", err)
      return null
    }
  }
  return pixKey
}

/**
 * Retorna (ou cria) o perfil de indicação de um usuário.
 */
export async function getOrCreateReferralProfile(userId: string): Promise<ReferralProfile | null> {
  const admin = getAdminClient()

  const { data: existing } = await admin
    .from("referral_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle()

  if (existing) {
    const decryptedPixKey = await decryptReferralPixKey(existing.pix_key, existing.pix_key_type)
    return {
      ...existing,
      pix_key: decryptedPixKey,
      commission_rate: Number(existing.commission_rate ?? DEFAULT_COMMISSION_RATE),
    } as ReferralProfile
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateRandomCode()
    const { data: created, error } = await admin
      .from("referral_profiles")
      .insert({
        user_id: userId,
        referral_code: code,
        commission_rate: DEFAULT_COMMISSION_RATE,
        is_active: true,
      })
      .select("*")
      .single()

    if (!error && created) {
      return {
        ...created,
        commission_rate: Number(created.commission_rate ?? DEFAULT_COMMISSION_RATE),
      } as ReferralProfile
    }

    // Se concorreu na criação para o mesmo user_id, busca o que ganhou
    const { data: raced } = await admin
      .from("referral_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle()

    if (raced) {
      return {
        ...raced,
        commission_rate: Number(raced.commission_rate ?? DEFAULT_COMMISSION_RATE),
      } as ReferralProfile
    }
  }

  return null
}

/**
 * Atualiza a chave Pix cadastrada pelo indicador para recebimento manual.
 */
export async function updateReferralPixKey(
  userId: string,
  pixKey: string | null,
  pixKeyType: ReferralPixKeyType | null
): Promise<{ success: boolean; error?: string }> {
  const validation = validateReferralPixKey(pixKey, pixKeyType)
  if (!validation.valid) {
    return { success: false, error: validation.error || "Chave Pix inválida." }
  }

  const profile = await getOrCreateReferralProfile(userId)
  if (!profile) {
    return { success: false, error: "Não foi possível carregar seu perfil de indicação." }
  }

  let storedPixKey: string | null = validation.normalized

  if (storedPixKey && pixKeyType === "cpf") {
    try {
      storedPixKey = await encryptCPF(storedPixKey)
    } catch (err) {
      console.error("[ReferralService] Failed to encrypt CPF pix_key:", err)
      return { success: false, error: "Erro ao criptografar CPF." }
    }
  }

  const admin = getAdminClient()
  const { error } = await admin
    .from("referral_profiles")
    .update({
      pix_key: storedPixKey,
      pix_key_type: storedPixKey ? pixKeyType : null,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)

  if (error) {
    return { success: false, error: error.message }
  }
  return { success: true }
}

/**
 * Vincula um novo parceiro ao indicador dono do código informado.
 * Inclui travas anti-fraude: auto-indicação, indicação circular, mesmo usuário já indicado,
 * sobreposição de CPF/CNPJ/e-mail e janela máxima de 7 dias para fallback.
 * Nunca lança erro fatal - falha silenciosa se código inválido ou bloqueado.
 */
export async function attachReferralToNewPartner(input: {
  referredPartnerId: string
  referredUserId: string
  referralCode?: string | null
  isFallback?: boolean
}): Promise<boolean> {
  const normalized = normalizeReferralCode(input.referralCode)
  if (!normalized) return false

  try {
    const admin = getAdminClient()

    const { data: referrer } = await admin
      .from("referral_profiles")
      .select("user_id, referral_code, is_active")
      .eq("referral_code", normalized)
      .eq("is_active", true)
      .maybeSingle()

    if (!referrer || !referrer.user_id) return false
    if (referrer.user_id === input.referredUserId) return false

    // Fallback (usuário que já criou conta grátis antes de assinar): aceita somente contas com até 7 dias
    if (input.isFallback) {
      const { data: partnerRow } = await admin
        .from("partners")
        .select("created_at")
        .eq("id", input.referredPartnerId)
        .maybeSingle()

      if (!partnerRow?.created_at) return false
      const ageMs = Date.now() - new Date(partnerRow.created_at).getTime()
      const maxAgeMs = REFERRAL_FALLBACK_MAX_ACCOUNT_AGE_DAYS * 24 * 60 * 60 * 1000
      if (!Number.isFinite(ageMs) || ageMs > maxAgeMs) {
        return false
      }
    }

    // Impede indicação circular (A -> B quando já existe B -> A)
    const { count: circularCount } = await admin
      .from("partner_referrals")
      .select("id", { count: "exact", head: true })
      .eq("referrer_user_id", input.referredUserId)
      .eq("referred_user_id", referrer.user_id)

    if ((circularCount || 0) > 0) return false

    // Impede o mesmo usuário de ser indicado várias vezes criando múltiplos parceiros
    const { count: alreadyReferredUserCount } = await admin
      .from("partner_referrals")
      .select("id", { count: "exact", head: true })
      .eq("referred_user_id", input.referredUserId)

    if ((alreadyReferredUserCount || 0) > 0) return false

    // Impede vínculo retroativo se o parceiro ou usuário já teve assinatura paga antes
    const { data: userPartners } = await admin
      .from("partners")
      .select("id")
      .eq("user_id", input.referredUserId)

    const allReferredPartnerIds = Array.from(
      new Set([input.referredPartnerId, ...((userPartners || []).map((p: any) => p.id))])
    )

    const { count: priorPaidCount } = await admin
      .from("billing_purchases")
      .select("id", { count: "exact", head: true })
      .in("partner_id", allReferredPartnerIds)
      .eq("purchase_type", "subscription")
      .eq("status", "completed")

    if ((priorPaidCount || 0) > 0) return false

    // Anti-fraude de identidade: bloqueia se CPF/CNPJ ou e-mail normalizado bater entre indicador e indicado
    const [referrerSignals, referredSignals] = await Promise.all([
      collectUserIdentitySignals(referrer.user_id),
      collectUserIdentitySignals(input.referredUserId, input.referredPartnerId),
    ])

    const overlapReason = findIdentityOverlap(referrerSignals, referredSignals)
    if (overlapReason) {
      console.warn("[ReferralService] Blocked suspected self-referral:", {
        referrerUserId: referrer.user_id,
        referredUserId: input.referredUserId,
        reason: overlapReason,
      })
      return false
    }

    const { error } = await admin.from("partner_referrals").insert({
      referrer_user_id: referrer.user_id,
      referred_partner_id: input.referredPartnerId,
      referred_user_id: input.referredUserId,
      referral_code: referrer.referral_code,
      status: "active",
    })

    if (error) {
      // Unique constraint (já vinculado) é esperado em retries
      return false
    }
    return true
  } catch (err) {
    console.warn("[ReferralService] attachReferralToNewPartner failed:", err)
    return false
  }
}

/**
 * Verifica se o parceiro tem direito aos 15 dias grátis de indicação
 * na sua primeira assinatura paga.
 */
export async function getEligibleReferralTrialDays(partnerId: string): Promise<number> {
  try {
    const admin = getAdminClient()

    const { data: referral } = await admin
      .from("partner_referrals")
      .select("id, referred_user_id, status, fraud_flag, trial_applied_at")
      .eq("referred_partner_id", partnerId)
      .maybeSingle()

    if (!referral || referral.trial_applied_at) return 0
    if (referral.status && referral.status !== "active") return 0
    if (referral.fraud_flag) return 0

    // Garante que o mesmo usuário não recebeu trial em outro parceiro
    if (referral.referred_user_id) {
      const { count: usedTrialCount } = await admin
        .from("partner_referrals")
        .select("id", { count: "exact", head: true })
        .eq("referred_user_id", referral.referred_user_id)
        .not("trial_applied_at", "is", null)

      if ((usedTrialCount || 0) > 0) return 0
    }

    // Garante que o parceiro nunca teve uma compra de assinatura concluída antes
    const { count: paidCount } = await admin
      .from("billing_purchases")
      .select("id", { count: "exact", head: true })
      .eq("partner_id", partnerId)
      .eq("purchase_type", "subscription")
      .eq("status", "completed")

    if ((paidCount || 0) > 0) return 0

    return REFERRAL_TRIAL_DAYS
  } catch (err) {
    console.warn("[ReferralService] getEligibleReferralTrialDays failed:", err)
    return 0
  }
}

export async function markReferralTrialApplied(partnerId: string): Promise<void> {
  try {
    const admin = getAdminClient()
    await admin
      .from("partner_referrals")
      .update({ trial_applied_at: new Date().toISOString() })
      .eq("referred_partner_id", partnerId)
      .eq("status", "active")
      .is("trial_applied_at", null)
  } catch (err) {
    console.warn("[ReferralService] markReferralTrialApplied failed:", err)
  }
}

/**
 * Gera (ou cancela/sinaliza clawback em caso de estorno) a comissão recorrente de 20%
 * para uma cobrança de assinatura registrada em billing_purchases.
 * - Ignora contexto dev_test
 * - Aplica carência de 15 dias (available_at)
 * - Cruza CPF/CNPJ/e-mail e dados do pagador MP; se houver suspeita, marca fraud_flag=true
 * Totalmente idempotente via UNIQUE(billing_purchase_id).
 */
export async function syncReferralCommissionForPurchase(input: {
  billingPurchaseId: string
  partnerId: string
  subscriptionId: string | null
  planSlug?: string | null
  planName?: string | null
  cycleKey?: string | null
  amount: number
  purchaseStatus: string
  context?: string
  payerEmail?: string | null
  payerIdentification?: string | null
}): Promise<void> {
  try {
    if (input.context === "dev_test") {
      return
    }

    const admin = getAdminClient()
    const nowIso = new Date().toISOString()

    // Estorno ou cancelamento: cancela comissão pendente e marca alerta de clawback se já foi paga
    if (input.purchaseStatus === "refunded" || input.purchaseStatus === "cancelled") {
      await Promise.all([
        admin
          .from("referral_commissions")
          .update({
            status: "cancelled",
            payout_note: "Cancelada automaticamente por estorno/cancelamento da cobrança",
            updated_at: nowIso,
          })
          .eq("billing_purchase_id", input.billingPurchaseId)
          .eq("status", "pending"),
        admin
          .from("referral_commissions")
          .update({
            clawback_at: nowIso,
            clawback_reason: "Cobrança estornada/cancelada após repasse manual",
            updated_at: nowIso,
          })
          .eq("billing_purchase_id", input.billingPurchaseId)
          .eq("status", "paid")
          .is("clawback_at", null),
      ])
      return
    }

    if (input.purchaseStatus !== "completed" || !Number.isFinite(input.amount) || input.amount <= 0) {
      return
    }

    const { data: referral } = await admin
      .from("partner_referrals")
      .select("id, referrer_user_id, referred_user_id, status, fraud_flag, fraud_reason")
      .eq("referred_partner_id", input.partnerId)
      .maybeSingle()

    if (!referral) return
    if (referral.status && referral.status !== "active") return
    if (!referral.referrer_user_id) return

    const { data: profile } = await admin
      .from("referral_profiles")
      .select("commission_rate, is_active")
      .eq("user_id", referral.referrer_user_id)
      .maybeSingle()

    if (profile && profile.is_active === false) return

    const rate = Number(profile?.commission_rate ?? DEFAULT_COMMISSION_RATE)
    if (!Number.isFinite(rate) || rate <= 0) return

    const grossAmount = Math.round(input.amount * 100) / 100
    const commissionAmount = Math.round(grossAmount * rate * 100) / 100
    if (commissionAmount <= 0) return

    // Verificação anti-fraude em tempo de cobrança (pega CPF/CNPJ preenchido pós-cadastro ou pagador MP igual ao indicador)
    let fraudFlag = Boolean(referral.fraud_flag)
    let fraudReason: string | null = referral.fraud_reason || null

    if (!fraudFlag) {
      try {
        const [referrerSignals, referredSignals] = await Promise.all([
          collectUserIdentitySignals(referral.referrer_user_id),
          collectUserIdentitySignals(referral.referred_user_id, input.partnerId),
        ])

        const payerNormEmail = normalizeEmailForAntiFraud(input.payerEmail)
        if (payerNormEmail) referredSignals.emails.add(payerNormEmail)

        if (input.payerIdentification) {
          const payerDoc = String(input.payerIdentification).replace(/\D/g, "")
          if (payerDoc.length === 11 || payerDoc.length === 14) {
            referredSignals.documents.add(payerDoc)
          }
        }

        const overlap = findIdentityOverlap(referrerSignals, referredSignals)
        if (overlap) {
          fraudFlag = true
          fraudReason = overlap
        }
      } catch (checkErr) {
        console.warn("[ReferralService] Runtime fraud check skipped:", checkErr)
      }
    }

    const availableAt = new Date(Date.now() + REFERRAL_HOLDING_DAYS * 24 * 60 * 60 * 1000).toISOString()

    const { error } = await admin.from("referral_commissions").insert({
      referral_id: referral.id,
      referrer_user_id: referral.referrer_user_id,
      referred_partner_id: input.partnerId,
      billing_purchase_id: input.billingPurchaseId,
      subscription_id: input.subscriptionId,
      plan_slug: input.planSlug || null,
      plan_name: input.planName || null,
      cycle_key: input.cycleKey || null,
      gross_amount: grossAmount,
      commission_rate: rate,
      commission_amount: commissionAmount,
      status: "pending",
      available_at: availableAt,
      fraud_flag: fraudFlag,
      fraud_reason: fraudReason,
    })

    if (error && !String(error.code || "").includes("23505")) {
      console.error("[ReferralService] Failed to insert commission:", error.message)
    }
  } catch (err) {
    console.error("[ReferralService] syncReferralCommissionForPurchase exception:", err)
  }
}
