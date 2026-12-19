"use server"

import { createHash } from "crypto"
import { headers } from "next/headers"
import { z } from "zod"
import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import { getAdminClient } from "@/lib/supabase/admin"
import { requireUser } from "@/lib/auth/authorization"
import { userOwnsBuyerOrder } from "@/lib/orders/buyer-access"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { errorResponse, successResponse } from "@/lib/utils/action-helpers"
import { DUDIT_REPORT_LEGAL_NOTICE } from "@/lib/returns/policy"
import {
  requireCSRF,
  extractCSRFTokenFromObject,
} from "@/lib/security/csrf-action-wrapper"
import { captureError, addMonitoringBreadcrumb } from "@/lib/monitoring/sentry"
import { getTrustedClientIP } from "@/lib/security/client-ip"
import { sanitizeString } from "@/lib/security/input-sanitizer"
import { sendMarketplaceReport } from "@/lib/services/discord-marketplace-webhook.service"
import { getStoreUrl } from "@/lib/utils/url-generator"
import { REPORT_REASON_LABELS } from "@/lib/admin/report-reasons"

const ORDER_REPORT_REASONS = [
  "order_item_issue",
  "order_delivery_issue",
  "order_payment_issue",
  "order_service_issue",
  "order_return_issue",
  "seller_abuse",
  "scam_or_fraud",
  "counterfeit",
  "harassment_or_hate",
  "other",
] as const

const reportOrderSchema = z.object({
  orderId: z.string().uuid(),
  reasonCode: z.enum(ORDER_REPORT_REASONS),
  description: z.string().trim().max(2000).optional().nullable(),
  legalAcknowledged: z.literal(true),
  csrf_token: z.string().optional(),
})

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex")
}

async function getRequestHeadersSafe(): Promise<{ ip: string; ua: string }> {
  try {
    const h = await headers()
    const ip = getTrustedClientIP(h)
    const ua = h.get("user-agent") || "unknown"
    return { ip, ua }
  } catch {
    return { ip: "unknown", ua: "unknown" }
  }
}

export async function reportOrderToDuditAction(input: z.infer<typeof reportOrderSchema>) {
  try {
    addMonitoringBreadcrumb({
      domain: "orders",
      message: "order_report.started",
      metadata: { entityId: input?.orderId },
    })

    await requireRateLimit(RateLimitCategory.REPORT_CREATE)

    const csrfToken = extractCSRFTokenFromObject(input as Record<string, unknown>)
    const csrfValidation = await requireCSRF(csrfToken)
    if (!csrfValidation.valid) {
      return errorResponse(csrfValidation.error || "Token CSRF inválido")
    }

    const parsed = reportOrderSchema.safeParse(input)
    if (!parsed.success) {
      const legalIssue = parsed.error.issues.some((i) => i.path[0] === "legalAcknowledged")
      if (legalIssue) {
        return errorResponse(DUDIT_REPORT_LEGAL_NOTICE)
      }
      return errorResponse("Dados do reporte inválidos")
    }

    const user = await requireUser()
    const supabase = await getSupabaseServerClient()
    const admin = getAdminClient()

    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("id, order_number, situation, delivery_status, buyer_id, customer_id, partner_id, store_id")
      .eq("id", parsed.data.orderId)
      .maybeSingle()

    if (orderError || !order) {
      return errorResponse("Pedido não encontrado")
    }

    const isBuyer = await userOwnsBuyerOrder(order, user.id)
    if (!isBuyer) {
      return errorResponse("Apenas o comprador pode reportar este pedido")
    }

    if (order.partner_id) {
      const { data: ownerPartner } = await admin
        .from("partners")
        .select("user_id")
        .eq("id", order.partner_id)
        .maybeSingle()
      if (ownerPartner?.user_id === user.id) {
        return errorResponse("Você não pode denunciar o próprio negócio ou pedido")
      }
    }

    // Check existing report (idempotent UX)
    const { data: existingReport } = await admin
      .from("reports")
      .select("id, status, reason_code, reason, created_at")
      .eq("reporter_user_id", user.id)
      .eq("target_type", "order")
      .eq("target_id", order.id)
      .maybeSingle()

    if (existingReport) {
      return successResponse({
        report: existingReport,
        alreadyReported: true,
      })
    }

    const reasonLabel = REPORT_REASON_LABELS[parsed.data.reasonCode] || parsed.data.reasonCode
    const reasonStored = sanitizeString(reasonLabel, 200)
    const description = sanitizeString(parsed.data.description || undefined, 2000)

    const { ip, ua } = await getRequestHeadersSafe()
    const ipHash = sha256(ip)
    const uaHash = sha256(ua)
    const ipPrefix = ip.split(".").slice(0, 2).join(".") || ip.slice(0, 8)
    const fingerprint = sha256(
      [
        user.id,
        "order",
        order.id,
        parsed.data.reasonCode,
        (description || "").trim().toLowerCase().slice(0, 120),
        ipPrefix,
        ua.slice(0, 64),
      ].join("|")
    )

    const { data: inserted, error: insertError } = await supabase
      .from("reports")
      .insert({
        reporter_user_id: user.id,
        target_type: "order",
        target_id: order.id,
        reason: reasonStored,
        reason_code: parsed.data.reasonCode,
        description: description || null,
        reporter_ip_hash: ipHash,
        reporter_ua_hash: uaHash,
        fingerprint,
        metadata: {
          source: "web",
          order_number: order.order_number || null,
          order_situation: order.situation || null,
          order_delivery_status: order.delivery_status || null,
          legal_acknowledged_at: new Date().toISOString(),
        },
      })
      .select("id, status, reason_code, reason, created_at")
      .single()

    if (insertError) {
      if (insertError.code === "23505") {
        const { data: dup } = await admin
          .from("reports")
          .select("id, status, reason_code, reason, created_at")
          .eq("reporter_user_id", user.id)
          .eq("target_type", "order")
          .eq("target_id", order.id)
          .maybeSingle()
        return successResponse({ report: dup || null, alreadyReported: true })
      }
      if (insertError.code === "42501" || insertError.message?.includes("self_report_forbidden")) {
        return errorResponse("Você não pode denunciar o próprio negócio ou pedido")
      }
      console.error("[REPORT_ORDER] insert error:", insertError.message, insertError)
      return errorResponse("Não foi possível registrar o reporte")
    }

    // Discord webhook (fail-open, non-blocking)
    try {
      let storeName: string | undefined
      let partnerName: string | null = null
      let partnerUrl: string | null = null

      if (order.store_id) {
        const { data: st } = await admin
          .from("stores")
          .select("id, name, slug, short_id, addresses(city, state), partner_id")
          .eq("id", order.store_id)
          .maybeSingle()
        if (st) {
          storeName = st.name || undefined
          partnerName = st.name || null
          partnerUrl = getStoreUrl(st)
        }
      } else if (order.partner_id) {
        const { data: st } = await admin
          .from("stores")
          .select("id, name, slug, short_id, addresses(city, state), partner_id")
          .eq("partner_id", order.partner_id)
          .order("is_headquarters", { ascending: false })
          .limit(1)
          .maybeSingle()
        if (st) {
          storeName = st.name || undefined
          partnerName = st.name || null
          partnerUrl = getStoreUrl(st)
        }
      }

      sendMarketplaceReport({
        returnRequestId: order.id,
        reasonCode: parsed.data.reasonCode,
        reasonLabel,
        description,
        userId: user.id,
        userEmail: user.email,
        userName: user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0],
        partnerId: order.partner_id,
        partnerName,
        partnerUrl,
        storeName,
        orderNumber: order.order_number ? `#${order.order_number}` : order.id.slice(0, 8),
        createdAt: inserted?.created_at,
      }).catch((err) => console.warn("[REPORT_ORDER] Discord webhook failed (non-blocking):", err))
    } catch {
      // non-critical
    }

    return successResponse({
      report: inserted,
      created: true,
    })
  } catch (e: unknown) {
    captureError(e, {
      module: "orders",
      action: "report_order_to_dudit",
      entityId: typeof input?.orderId === "string" ? input.orderId : undefined,
      metadata: { reasonCode: typeof input?.reasonCode === "string" ? input.reasonCode : undefined },
    })
    console.error("[REPORT_ORDER] Unexpected error:", e)
    return errorResponse("Erro ao enviar reporte")
  }
}
