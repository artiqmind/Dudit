import { sendPushToUser } from "@/lib/services/fcm.service"
import { createNotification, getPartnerTeamUserIds } from "@/lib/services/notification.service"
import { OWNERSHIP_ROLES } from "@/lib/notifications/audience"
import { SMTP2GOService } from "@/lib/services/smtp2go.service"
import { getAdminClient } from "@/lib/supabase/admin"
import {
    escapeHtml,
    infoCardHtml,
    infoTableHtml,
    renderDuditEmailLayout,
} from "@/lib/services/email-templates/dudit-email-layout"

type BillingNotificationType =
    | "billing.payment_received"
    | "billing.payment_failed"
    | "billing.payment_reminder"
    | "billing.invoice_available"
    | "billing.subscription_cancelled"
    | "billing.subscription_renewed"
    | "billing.subscription_activated"
    | "billing.refund_requested"
    | "billing.refund_approved"
    | "billing.refund_rejected"

const notificationLabels: Record<BillingNotificationType, string> = {
    "billing.payment_received": "Pagamento recebido",
    "billing.payment_failed": "Falha no pagamento",
    "billing.payment_reminder": "Pagamento pendente",
    "billing.invoice_available": "Fatura disponível",
    "billing.subscription_cancelled": "Assinatura cancelada",
    "billing.subscription_renewed": "Assinatura renovada",
    "billing.subscription_activated": "Assinatura ativada",
    "billing.refund_requested": "Solicitação de reembolso enviada",
    "billing.refund_approved": "Reembolso aprovado",
    "billing.refund_rejected": "Solicitação de reembolso recusada",
}

/** Where the notification should take the user (subscription management). */
const SUBSCRIPTION_SETTINGS_HREF = "/erp/configuracoes?tab=assinatura"

function billingHref(type: BillingNotificationType): string {
    if (type.startsWith("billing.refund")) return "/erp/configuracoes"
    return SUBSCRIPTION_SETTINGS_HREF
}

function billingIdempotencyKey(
    type: BillingNotificationType,
    userId: string,
    partnerId: string,
    metadata: Record<string, any>,
): string {
    const subject =
        metadata.subscription_id ||
        metadata.purchaseId ||
        metadata.refundRequestId ||
        partnerId
    const cycle = metadata.cycle_key || metadata.cycle || ""
    const bucket = metadata.idempotency_bucket || ""
    return `billing:${type}:${subject}:${userId}:${cycle}:${bucket}`
}

function mapBillingTypeToNotificationType(type: BillingNotificationType): "order_refunded" | "subscription_renewed" | "subscription_created" | "admin_announcement" {
    switch (type) {
        case "billing.refund_approved":
        case "billing.refund_rejected":
        case "billing.refund_requested":
            return "order_refunded"
        case "billing.subscription_renewed":
            return "subscription_renewed"
        case "billing.subscription_activated":
        case "billing.subscription_cancelled":
            return "subscription_created"
        default:
            return "admin_announcement"
    }
}

async function sendBillingEmail(
    userId: string,
    subject: string,
    htmlBody: string,
): Promise<void> {
    try {
        const admin = getAdminClient()
        const { data: profile } = await admin
            .from("profiles")
            .select("email")
            .eq("id", userId)
            .maybeSingle()

        if (!profile?.email) return

        await SMTP2GOService.sendEmail({
            to: [{ email: profile.email }],
            subject,
            html: htmlBody,
        })
    } catch (err) {
        console.error("[Billing Email] Error sending email:", err)
    }
}

function buildRenewalEmailHtml(
    planName: string,
    amount: number,
    nextBillingDate: string,
): string {
    const formattedAmount = amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
    const formattedDate = new Date(nextBillingDate).toLocaleDateString("pt-BR")

    const contentHtml = `
      <p style="text-align: left; margin-top: 0;">
        Sua assinatura do plano <strong>${escapeHtml(planName)}</strong> foi renovada com sucesso.
      </p>

      ${infoCardHtml({
          color: "green",
          title: "Assinatura renovada",
          message: "Tudo certo com a renovação do seu plano na Dudit!",
      })}

      ${infoTableHtml([
          { label: "Valor", value: `<strong>${escapeHtml(formattedAmount)}</strong>` },
          { label: "Próximo vencimento", value: `<strong>${escapeHtml(formattedDate)}</strong>` },
      ], { title: "Detalhes da renovação" })}

      <p style="text-align: left; font-size: 14px; color: #6B7280; margin-bottom: 0;">
        Caso tenha alguma dúvida, entre em contato conosco.
      </p>
      <p style="margin-top: 35px;">Bora crescer juntos,<br /><strong>Equipe Dudit</strong></p>`

    return renderDuditEmailLayout({
        title: "Dudit - Assinatura Renovada",
        heading: "Assinatura Renovada",
        mascot: "Assinaturas.png",
        mascotAlt: "Dudit",
        contentHtml,
        footerHtml: `<p style="margin: 0 0 8px;">Caso não tenha sido você, desconsidere este e-mail.</p>
          <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>`,
    })
}

function buildPaymentFailedEmailHtml(
    planName: string,
    gracePeriodDays: number,
): string {
    const contentHtml = `
      <p style="text-align: left; margin-top: 0;">
        O pagamento da sua assinatura do plano <strong>${escapeHtml(planName)}</strong> não foi processado.
      </p>

      ${infoCardHtml({
          color: "yellow",
          title: "Regularize seu pagamento",
          message: `Você tem <strong>${Number(gracePeriodDays)} dias</strong> para regularizar o pagamento antes da suspensão dos recursos do plano.`,
      })}

      <p style="text-align: left;">
        Acesse a Dudit para atualizar seu método de pagamento ou entre em contato com o suporte.
      </p>
      <p style="text-align: left; font-size: 14px; color: #6B7280; margin-bottom: 0;">
        Caso tenha alguma dúvida, entre em contato conosco.
      </p>
      <p style="margin-top: 35px;">Conte com a gente,<br /><strong>Equipe Dudit</strong></p>`

    return renderDuditEmailLayout({
        title: "Dudit - Falha no Pagamento da Assinatura",
        heading: "Falha no Pagamento",
        mascot: "Ops.png",
        mascotAlt: "Dudit",
        contentHtml,
        footerHtml: `<p style="margin: 0 0 8px;">Caso não tenha sido você, desconsidere este e-mail.</p>
          <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>`,
    })
}

function buildSubscriptionCancelledEmailHtml(params: {
    planName: string
    isEscalar: boolean
    cancellationReason?: string | null
    nextPlanName?: string | null
    nextPlanSlug?: string | null
}): string {
    const { planName, isEscalar, cancellationReason, nextPlanName, nextPlanSlug } = params
    const isDowngrade = cancellationReason === "downgrade"
    const isPaymentFailure = cancellationReason === "payment_failure"
    const isExpired = cancellationReason === "expired"
    const targetPlanLabel = nextPlanName || "Começar"

    const introText = isDowngrade
        ? `Sua assinatura foi alterada do plano <strong>${escapeHtml(planName)}</strong> para o plano <strong>${escapeHtml(targetPlanLabel)}</strong>.`
        : isPaymentFailure
            ? `A assinatura do plano <strong>${escapeHtml(planName)}</strong> foi cancelada por falta de pagamento e sua conta retornou ao plano <strong>Começar</strong>.`
            : isExpired
                ? `A assinatura do plano <strong>${escapeHtml(planName)}</strong> expirou e foi encerrada. Sua conta retornou ao plano <strong>Começar</strong>.`
                : `Sua assinatura do plano <strong>${escapeHtml(planName)}</strong> foi cancelada e sua conta retornou ao plano <strong>Começar</strong>.`

    const escalarDeactivationHtml = isEscalar
        ? `
      ${infoCardHtml({
          color: "yellow",
          title: "Aplicativos e Venda Online e Entregas desativados",
          message:
              nextPlanSlug === "crescer"
                  ? "Os aplicativos aceleradores de vendas (Lembrete de Sacola, Order Bump, Lembrete de Retorno e Aniversário com Cupom) e o Frete Nacional (SuperFrete) que eram inclusos no plano Escalar foram desativados automaticamente."
                  : "Todos os aplicativos aceleradores de vendas (Lembrete de Sacola, Order Bump, Lembrete de Retorno e Aniversário com Cupom) e os recursos de Venda Online e Entregas (checkout online, delivery local e Frete Nacional) inclusos no plano Escalar foram desativados automaticamente.",
      })}

      <p style="text-align: left;">
        Se quiser reativar tudo de uma vez, você pode assinar o plano <strong>Escalar</strong> novamente a qualquer momento, ou contratar os aplicativos e o pacote de Venda Online individualmente em <strong>Configurações &gt; Integrações e Aplicativos</strong>.
      </p>`
        : `
      ${infoCardHtml({
          color: "yellow",
          title: "Recursos ajustados",
          message: `Os recursos da sua loja foram ajustados para os limites do plano ${escapeHtml(targetPlanLabel)}.`,
      })}`

    const contentHtml = `
      <p style="text-align: left; margin-top: 0;">
        ${introText}
      </p>

      ${escalarDeactivationHtml}

      <p style="text-align: left; font-size: 14px; color: #6B7280; margin-bottom: 0;">
        Caso tenha alguma dúvida, entre em contato com o nosso suporte.
      </p>
      <p style="margin-top: 35px;">Conte com a gente,<br /><strong>Equipe Dudit</strong></p>`

    return renderDuditEmailLayout({
        title: isDowngrade
            ? `Dudit - Plano ${planName} encerrado`
            : `Dudit - Assinatura do plano ${planName} cancelada`,
        heading: isDowngrade ? "Plano Escalar Encerrado" : "Assinatura Cancelada",
        mascot: "Ops.png",
        mascotAlt: "Dudit",
        contentHtml,
        footerHtml: `<p style="margin: 0 0 8px;">Caso não tenha sido você, entre em contato com o suporte.</p>
          <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>`,
    })
}

export async function sendBillingNotification(
    type: BillingNotificationType,
    userId: string,
    partnerId: string,
    metadata: Record<string, any>,
): Promise<void> {
    try {
        const title = notificationLabels[type] || "Notificação de Assinatura"
        const message = metadata.message || ""
        const href = billingHref(type)
        const notifType = mapBillingTypeToNotificationType(type)
        const idempotencyKey = billingIdempotencyKey(type, userId, partnerId, metadata)

        // 1. Notificação In-App na Dudit
        const { notification } = await createNotification({
            userId,
            type: notifType,
            title,
            message,
            entityType: "subscription",
            entityId: metadata.purchaseId || metadata.refundRequestId || null,
            data: {
                ...metadata,
                billing_type: type,
                partner_id: partnerId,
                audience: "seller",
                href,
            },
            idempotencyKey,
            origin: "system",
        })

        // 2. Notificação Push direta (FCM)
        try {
            await sendPushToUser({
                userId,
                notificationId: notification?.id || idempotencyKey,
                title,
                body: message,
                href,
                type: notifType,
                entityType: "subscription",
                entityId: metadata.purchaseId || metadata.refundRequestId || null,
            })
        } catch (pushErr) {
            console.error("[Billing Push Notification] Error sending push to user:", userId, pushErr)
        }

        // 3. Email (apenas para planos pagos; subscription_activated nunca envia email)
        if (metadata.plan_price > 0 || metadata.plan_slug === "escalar") {
            try {
                if (type === "billing.subscription_renewed") {
                    await sendBillingEmail(
                        userId,
                        "Dudit - Assinatura Renovada",
                        buildRenewalEmailHtml(
                            metadata.plan_name || "Pago",
                            Number(metadata.plan_price || 0),
                            metadata.next_billing_date || new Date().toISOString(),
                        ),
                    )
                } else if (type === "billing.payment_failed" || type === "billing.payment_reminder") {
                    await sendBillingEmail(
                        userId,
                        type === "billing.payment_reminder"
                            ? "Dudit - Pagamento da Assinatura Pendente"
                            : "Dudit - Falha no Pagamento da Assinatura",
                        buildPaymentFailedEmailHtml(
                            metadata.plan_name || "Pago",
                            3,
                        ),
                    )
                } else if (type === "billing.subscription_cancelled") {
                    const planName = metadata.plan_name || "Escalar"
                    const isEscalar = String(metadata.plan_slug || "").toLowerCase() === "escalar"
                    const isDowngrade = metadata.cancellation_reason === "downgrade"
                    await sendBillingEmail(
                        userId,
                        isDowngrade
                            ? `Dudit - Plano ${planName} encerrado e recursos desativados`
                            : isEscalar
                                ? "Dudit - Plano Escalar cancelado e aplicativos desativados"
                                : `Dudit - Assinatura do plano ${planName} cancelada`,
                        buildSubscriptionCancelledEmailHtml({
                            planName,
                            isEscalar,
                            cancellationReason: metadata.cancellation_reason || null,
                            nextPlanName: metadata.next_plan_name || null,
                            nextPlanSlug: metadata.next_plan_slug || null,
                        }),
                    )
                }
            } catch (emailErr) {
                console.error("[Billing Email] Error:", emailErr)
            }
        }
    } catch (error) {
        console.error("[Billing Notification] Error:", error)
    }
}

export async function notifyPartnerTeam(
    type: BillingNotificationType,
    partnerId: string,
    metadata: Record<string, any>,
): Promise<void> {
    try {
        const userIds = await getPartnerTeamUserIds(partnerId, OWNERSHIP_ROLES)
        if (!userIds || userIds.length === 0) return

        const title = notificationLabels[type] || "Notificação de Reembolso"
        const message = metadata.message || ""
        const href = billingHref(type)
        const notifType = mapBillingTypeToNotificationType(type)

        await Promise.all(
            userIds.map(async (userId) => {
                const idempotencyKey = billingIdempotencyKey(type, userId, partnerId, metadata)

                // 1. Notificação In-App na Dudit
                const { notification } = await createNotification({
                    userId,
                    type: notifType,
                    title,
                    message,
                    entityType: "subscription",
                    entityId: metadata.purchaseId || metadata.refundRequestId || null,
                    data: {
                        ...metadata,
                        billing_type: type,
                        partner_id: partnerId,
                        audience: "seller",
                        href,
                    },
                    idempotencyKey,
                    origin: "system",
                })

                // 2. Notificação Push direta (FCM)
                try {
                    await sendPushToUser({
                        userId,
                        notificationId: notification?.id || idempotencyKey,
                        title,
                        body: message,
                        href,
                        type: notifType,
                        entityType: "subscription",
                        entityId: metadata.purchaseId || metadata.refundRequestId || null,
                    })
                } catch (pushErr) {
                    console.error("[Billing Push Notification Team] Error sending push to user:", userId, pushErr)
                }
            })
        )
    } catch (error) {
        console.error("[Billing Notification Team] Error:", error)
    }
}
