import "server-only"

import { headers } from "next/headers"
import { createHash } from "node:crypto"
import { getAdminClient } from "@/lib/supabase/admin"
import {
  computePendingLegalConsents,
  type LegalDocumentRow,
  type UserConsentRow,
} from "@/lib/legal/pending"
import type { LegalConsentOrigin } from "@/lib/legal/constants"
import { getTrustedClientIP } from "@/lib/security/client-ip"

/**
 * Garante que o usuário tenha aceite para todas as versões vigentes.
 * Uso estritamente interno em callbacks de servidor (OAuth/signup) —
 * NÃO deve ser exposto como Server Action pública.
 */
export async function ensureLegalConsents(
  userId: string,
  origin: LegalConsentOrigin = "oauth"
): Promise<{ success: boolean }> {
  const admin = getAdminClient()
  const now = new Date().toISOString()

  const { data: documents } = (await admin
    .from("legal_documents")
    .select("id, tipo, versao, conteudo_hash, url, publicado_em, vigente_em")
    .lte("vigente_em", now)
    .order("vigente_em", { ascending: false })) as {
    data: LegalDocumentRow[] | null
    error: unknown
  }

  if (!documents || documents.length === 0) return { success: true }

  if (documents.some((document) => !document.conteudo_hash)) {
    console.error("[LEGAL-CONSENT] Documento vigente sem hash publicado.")
    return { success: false }
  }

  const { data: partner } = await admin
    .from("partners")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle()

  const applicableDocs = partner ? documents : documents.filter((d) => d.tipo !== "dpa")

  const { data: consents } = (await admin
    .from("user_legal_consents")
    .select("tipo, documento_id, versao, aceito_em")
    .eq("user_id", userId)
    .order("aceito_em", { ascending: false })) as {
    data: UserConsentRow[] | null
    error: unknown
  }

  const pending = computePendingLegalConsents(applicableDocs, consents ?? [])
  if (pending.length === 0) return { success: true }

  const docByKey = new Map((documents ?? []).map((d) => [`${d.tipo}:${d.versao}`, d]))

  const headerList = await headers()
  const ip = getTrustedClientIP(headerList)
  const userAgent = headerList.get("user-agent") || null

  const rows = pending.map((p) => {
    const doc = docByKey.get(`${p.tipo}:${p.versao}`)
    return {
      user_id: userId,
      user_id_hash: createHash("sha256").update(userId).digest("hex"),
      documento_id: doc?.id ?? null,
      tipo: p.tipo,
      versao: p.versao,
      conteudo_hash: doc?.conteudo_hash ?? null,
      origem: origin,
      ip_address: ip,
      user_agent: userAgent ? userAgent.slice(0, 500) : null,
    }
  })

  const { error } = await admin.from("user_legal_consents").insert(rows)

  if (error) {
    console.error("[LEGAL-CONSENT] Falha ao garantir consentimentos:", error)
    return { success: false }
  }

  return { success: true }
}
