import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"
import type { InvoiceData, InvoiceItem } from "./types"

const RECEIPT_FOOTER = "Criado via Dudit - dudit.com.br"

type ReceiptCustomer = {
  user_id: string | null
  marketplace_user_id: string | null
  name: string | null
  email: string | null
  phone: string | null
}

type ReceiptOrder = {
  id: string
  order_number: string | null
  total_amount: number | null
  paid_amount: number | null
  situation: string | null
  delivery_status: string | null
  created_at: string | null
  mp_payment_id: string | null
  payment_method: string | null
  payment_provider: string | null
}

/**
 * Monta os dados de recibo/fatura de uma cobrança (execução) de assinatura
 * recorrente do marketplace. Usado tanto no modal de visualização quanto na
 * página de impressão/PDF. Retorna null quando a execução não pertence ao
 * usuário informado.
 */
export async function buildSubscriptionExecutionReceipt(
  executionId: string,
  userId: string,
): Promise<InvoiceData | null> {
  if (!executionId || !userId) return null

  const admin = getAdminClient()

  const { data: execution } = await admin
    .from("recurring_executions")
    .select(`
      id, subscription_id, scheduled_for, completed_at, status, order_id,
      orders:order_id(
        id, order_number, total_amount, paid_amount, situation, delivery_status,
        created_at, mp_payment_id, payment_method, payment_provider
      )
    `)
    .eq("id", executionId)
    .maybeSingle()

  if (!execution?.subscription_id) return null

  const { data: subscription } = await admin
    .from("recurring_subscriptions")
    .select(`
      id, partner_id, delivery_address, mp_preapproval_id,
      recurring_plans(name),
      stores(name),
      customers!inner(user_id, marketplace_user_id, name, email, phone)
    `)
    .eq("id", execution.subscription_id)
    .maybeSingle()

  const customer = (subscription as { customers?: ReceiptCustomer } | null)?.customers
  const ownerId = customer?.marketplace_user_id || customer?.user_id
  if (!subscription || !customer || ownerId !== userId) return null

  const order = (execution as { orders?: ReceiptOrder | null }).orders || null

  let items: InvoiceItem[] = []
  if (order?.id) {
    const { data: orderItems } = await admin
      .from("order_items")
      .select("product_name, quantity, product_price, subtotal")
      .eq("order_id", order.id)

    items = (orderItems || []).map((item: any) => {
      const quantity = Number(item.quantity || 1)
      const unitPrice = Number(item.product_price || 0)
      return {
        code: null,
        name: item.product_name || "Item",
        description: null,
        quantity,
        unit_price: unitPrice,
        total: Number(item.subtotal ?? unitPrice * quantity),
      }
    })
  }

  if (items.length === 0) {
    const planName = (subscription as any).recurring_plans?.name || "Assinatura"
    const amount = Number(order?.total_amount || 0)
    items = [
      {
        code: null,
        name: planName,
        description: "Cobrança de assinatura recorrente",
        quantity: 1,
        unit_price: amount,
        total: amount,
      },
    ]
  }

  const amount = Number(order?.total_amount || 0)
  const storeName = (subscription as any).stores?.name || "Loja Parceira"
  const planName = (subscription as any).recurring_plans?.name || "Assinatura"
  const isPaid = order?.situation === "paid"
  const isCancelled = order?.situation === "cancelled"
  const gateway = order?.mp_payment_id || subscription.mp_preapproval_id ? "mercado_pago" : "manual"
  const gatewayLabel = gateway === "mercado_pago" ? "Mercado Pago" : "Manual"

  const notesLines = [
    `Assinatura: ${planName}`,
    subscription.mp_preapproval_id
      ? `ID da assinatura no Mercado Pago: ${subscription.mp_preapproval_id}`
      : null,
    order?.mp_payment_id ? `ID do pagamento no Mercado Pago: ${order.mp_payment_id}` : null,
  ].filter(Boolean) as string[]

  return {
    invoice_number: String(order?.order_number || execution.id.slice(0, 8)),
    verification_hash: "",
    created_at: order?.created_at || execution.completed_at || execution.scheduled_for,
    status: isCancelled ? "cancelled" : "issued",

    partner: {
      name: storeName,
      document: "",
      address: "",
      email: null,
      phone: null,
      image_url: null,
    },

    customer: {
      name: customer.name || "Cliente",
      document: null,
      email: customer.email || null,
      phone: customer.phone || null,
      address: subscription.delivery_address || null,
    },

    purchase: {
      id: order?.id || String(execution.id),
      type: "subscription",
      description: `Assinatura ${planName}`,
      amount,
      discount_amount: 0,
      total_amount: amount,
      currency: "BRL",
    },

    items,

    payment: {
      method: "other",
      method_label: order?.payment_method || "Assinatura recorrente",
      gateway,
      gateway_label: gatewayLabel,
      status: isPaid ? "approved" : isCancelled ? "cancelled" : "pending",
      paid_at: isPaid ? execution.completed_at || order?.created_at || null : null,
      due_date: null,
      installments: null,
    },

    period: {
      start: execution.scheduled_for || null,
      end: execution.scheduled_for || null,
    },

    notes: notesLines.join("\n"),
    footer: RECEIPT_FOOTER,
  }
}
