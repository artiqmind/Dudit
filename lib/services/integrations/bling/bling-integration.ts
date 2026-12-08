import "server-only"

import { createAdminClient } from "@/lib/supabase/server"
import { encrypt, decrypt } from "@/lib/cryptoService"
import {
  createBlingClient,
  refreshBlingAccessToken,
  type BlingClient,
  type BlingProductDetail,
  type BlingOrderPayload,
  type BlingOrderParcela,
  type BlingPaymentMethod,
} from "./bling-client"
import { resolveOrderBuyerFiscal } from "@/lib/orders/buyer-fiscal"
import { captureError, addMonitoringBreadcrumb } from "@/lib/monitoring/sentry"
import { logAuditEvent } from "@/lib/services/timeline.service"
import type { PartnerIntegrationRow } from "@/lib/services/integrations/types"
import { isStoreCreditMethod } from "@/lib/payments/payment-method"
import { parseDeliveryAddressString } from "@/lib/utils/format-address"

export const BLING_PROVIDER = "bling"

export interface BlingIntegrationConfig {
  sync_stock?: boolean
  auto_export_orders?: boolean
  default_deposit_id?: number | null
  webhook_secret?: string | null
}

export interface BlingIntegrationMetadata {
  last_sync_at?: string | null
  synced_count?: number
  last_export_at?: string | null
  last_error?: string | null
  token_expires_at?: string | null
}

// In-process lock por parceiro para evitar dupla rotação simultânea do refresh_token de uso único do Bling
const activeRefreshPromises = new Map<string, Promise<string>>()

/**
 * Busca o registro de conexão do Bling ERP para um parceiro
 */
export async function findBlingIntegration(
  supabase: any,
  partnerId: string
): Promise<PartnerIntegrationRow | null> {
  const { data, error } = await supabase
    .from("partner_integrations")
    .select("*")
    .eq("partner_id", partnerId)
    .eq("provider_slug", BLING_PROVIDER)
    .maybeSingle()

  if (error || !data) return null
  return data as PartnerIntegrationRow
}

/**
 * Resolve Client ID e Client Secret (prioriza app oficial em env BLING_CLIENT_ID / BLING_CLIENT_SECRET;
 * fallback para credenciais privadas salvas no banco apenas quando as envs globais não estão definidas)
 */
export function resolveBlingOAuthAppCredentials(integration?: PartnerIntegrationRow | null): {
  clientId: string | null
  clientSecret: string | null
  source: "env" | "custom" | "none"
} {
  const envClientId = process.env.BLING_CLIENT_ID?.trim() || null
  const envClientSecret = process.env.BLING_CLIENT_SECRET?.trim() || null
  if (envClientId && envClientSecret) {
    return {
      clientId: envClientId,
      clientSecret: envClientSecret,
      source: "env",
    }
  }

  const creds = (integration?.credentials as Record<string, any>) || {}
  let customClientId: string | null = null
  let customClientSecret: string | null = null

  if (creds.client_id_encrypted) {
    try {
      customClientId = decrypt(creds.client_id_encrypted, BLING_PROVIDER).trim() || null
    } catch { }
  }
  if (creds.client_secret_encrypted) {
    try {
      customClientSecret = decrypt(creds.client_secret_encrypted, BLING_PROVIDER).trim() || null
    } catch { }
  }

  const clientId = envClientId || customClientId || null
  const clientSecret = envClientSecret || customClientSecret || null
  return {
    clientId,
    clientSecret,
    source: clientId && clientSecret ? (customClientId || customClientSecret ? "custom" : "env") : "none",
  }
}

/**
 * Obtém um BlingClient válido, renovando automaticamente o access_token via refresh_token se próximo do vencimento
 */
export async function getValidBlingClient(partnerId: string): Promise<BlingClient> {
  const supabase = createAdminClient()
  const integration = await findBlingIntegration(supabase, partnerId)

  if (!integration || integration.status !== "connected" || !integration.access_token_encrypted) {
    throw new Error("Integração com Bling ERP não conectada.")
  }

  const creds = (integration.credentials as Record<string, any>) || {}
  const meta = (integration.metadata as BlingIntegrationMetadata) || {}
  const expiresAtIso = creds.token_expires_at || meta.token_expires_at || null
  const expiresAtMs = expiresAtIso ? new Date(expiresAtIso).getTime() : 0
  const isExpiredOrNearExpiry = expiresAtMs > 0 && Date.now() >= expiresAtMs - 5 * 60 * 1000

  if (!isExpiredOrNearExpiry) {
    const accessToken = decrypt(integration.access_token_encrypted, BLING_PROVIDER)
    return createBlingClient(accessToken)
  }

  // Renova o token com lock por partnerId para não invalidar o refresh_token de uso único em paralelo
  let refreshPromise = activeRefreshPromises.get(partnerId)
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const { clientId, clientSecret } = resolveBlingOAuthAppCredentials(integration)
      if (!clientId || !clientSecret) {
        throw new Error("Credenciais OAuth (Client ID / Client Secret) do Bling não configuradas.")
      }
      if (!creds.refresh_token_encrypted) {
        throw new Error("Refresh token do Bling ausente. Reconecte sua conta do Bling.")
      }

      const currentRefreshToken = decrypt(creds.refresh_token_encrypted, BLING_PROVIDER)
      const tokenData = await refreshBlingAccessToken({
        clientId,
        clientSecret,
        refreshToken: currentRefreshToken,
      })

      const newExpiresAt = new Date(Date.now() + Number(tokenData.expires_in || 21600) * 1000).toISOString()
      const newAccessEncrypted = encrypt(tokenData.access_token, BLING_PROVIDER)
      const newRefreshEncrypted = encrypt(tokenData.refresh_token, BLING_PROVIDER)

      await supabase
        .from("partner_integrations")
        .update({
          access_token_encrypted: newAccessEncrypted,
          credentials: {
            ...creds,
            refresh_token_encrypted: newRefreshEncrypted,
            token_expires_at: newExpiresAt,
          },
          metadata: {
            ...meta,
            token_expires_at: newExpiresAt,
            last_error: null,
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", integration.id)

      return tokenData.access_token
    })().finally(() => {
      activeRefreshPromises.delete(partnerId)
    })

    activeRefreshPromises.set(partnerId, refreshPromise)
  }

  const freshToken = await refreshPromise
  return createBlingClient(freshToken)
}

function formatBlingDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function addDays(baseDate: Date, days: number): Date {
  const result = new Date(baseDate.getTime())
  result.setDate(result.getDate() + days)
  return result
}

function normalizeMethodText(raw: string): string {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

/**
 * Faz o de-para entre o meio de pagamento da Dudit e as formas cadastradas no Bling (GET /formas-pagamentos)
 */
export function matchBlingPaymentMethodId(
  methodLabel: string,
  paymentMethods: BlingPaymentMethod[],
  isStoreCredit = false
): number | undefined {
  if (!Array.isArray(paymentMethods) || paymentMethods.length === 0) return undefined
  const active = paymentMethods.filter((m) => m?.id && m.situacao !== 0)
  if (active.length === 0) return undefined

  const norm = normalizeMethodText(methodLabel)
  const findByDesc = (preds: string[]) =>
    active.find((m) => {
      const d = normalizeMethodText(m.descricao)
      return preds.some((p) => d.includes(p))
    })?.id
  const findByType = (types: number[]) =>
    active.find((m) => m.tipoPagamento !== undefined && types.includes(Number(m.tipoPagamento)))?.id

  if (isStoreCredit || norm.includes("credito de loja") || norm.includes("carteira") || norm.includes("vale")) {
    return findByDesc(["vale", "credito loja", "credito de loja", "crediario"]) ?? findByType([5])
  }
  if (norm.includes("pix")) {
    return findByDesc(["pix"]) ?? findByType([17])
  }
  if (norm.includes("dinheiro") || norm.includes("cash") || norm.includes("especie")) {
    return findByDesc(["dinheiro"]) ?? findByType([1])
  }
  if (norm.includes("boleto")) {
    return findByDesc(["boleto"]) ?? findByType([15])
  }
  if (norm.includes("debito") || norm.includes("debit")) {
    return findByDesc(["debito"]) ?? findByType([4])
  }
  if (norm.includes("credito") || norm.includes("credit") || norm.includes("cartao")) {
    return (
      active.find((m) => {
        const d = normalizeMethodText(m.descricao)
        return (d.includes("credito") || d.includes("cartao")) && !d.includes("loja") && !d.includes("debito")
      })?.id ?? findByType([3])
    )
  }
  if (norm.includes("cheque")) {
    return findByDesc(["cheque"]) ?? findByType([2])
  }
  if (norm.includes("deposito") || norm.includes("transfer") || norm.includes("ted") || norm.includes("doc")) {
    return findByDesc(["deposito", "transfer"]) ?? findByType([16, 18])
  }
  if (norm.includes("crediario") || norm.includes("fiado") || norm.includes("a prazo")) {
    return findByDesc(["crediario", "credito loja"]) ?? findByType([5])
  }

  // Fallback: match direto por substring da descrição
  if (norm) {
    const direct = active.find((m) => normalizeMethodText(m.descricao) === norm)
    if (direct?.id) return direct.id
  }

  return undefined
}

/**
 * Constrói a grade de parcelas para o Bling ERP v3 (cartão parcelado, múltiplos meios,
 * crédito de loja e saldo pendente a receber), vinculando formaPagamento.id quando encontrado
 */
export function buildBlingOrderParcelas(
  order: {
    total_amount?: number | null
    paid_amount?: number | null
    payment_method?: string | null
    payment_breakdown?: any[] | null
    store_credit_amount?: number | null
    created_at?: string | null
  },
  paymentMethods: BlingPaymentMethod[] = []
): BlingOrderParcela[] {
  const totalAmount = Math.max(0, Number(order.total_amount || 0))
  const storeCredit = Math.max(0, Number(order.store_credit_amount || 0))
  const baseDate = order.created_at ? new Date(order.created_at) : new Date()
  const rawBreakdown = Array.isArray(order.payment_breakdown) ? [...order.payment_breakdown] : []

  interface Leg {
    method: string
    amount: number
    installments: number
    isStoreCredit: boolean
  }

  const legs: Leg[] = []
  for (const item of rawBreakdown) {
    if (!item) continue
    const amt = Math.max(0, Number(item.amount ?? item.amountReceived ?? 0))
    if (amt <= 0.009) continue
    const mpMethodId = String(item.mpPaymentMethodId || "").trim().toLowerCase()
    const mpTypeId = String(item.paymentTypeId || "").trim().toLowerCase()
    let method = String(item.method || order.payment_method || "Outros")
    if (mpMethodId === "pix") {
      method = "Pix"
    } else if (mpTypeId === "debit_card") {
      method = "Cartão de Débito"
    } else if (mpTypeId === "ticket" || mpMethodId === "bolbradesco" || mpMethodId === "pec") {
      method = "Boleto"
    } else if (mpTypeId === "account_money" || mpMethodId === "account_money") {
      method = "Saldo Mercado Pago"
    } else if (mpTypeId === "digital_currency" || mpMethodId === "mercado_credito") {
      method = "Mercado Crédito"
    } else if (mpTypeId === "credit_card" && method.toLowerCase().includes("mercado pago")) {
      method = "Cartão de Crédito"
    }
    const installments = Math.max(1, Number(item.installmentNumber || item.installments || 1))
    legs.push({
      method,
      amount: amt,
      installments,
      isStoreCredit: isStoreCreditMethod(method),
    })
  }

  if (storeCredit > 0.009 && !legs.some((l) => l.isStoreCredit)) {
    legs.push({
      method: "Crédito de Loja",
      amount: storeCredit,
      installments: 1,
      isStoreCredit: true,
    })
  }

  if (legs.length === 0 && totalAmount > 0) {
    legs.push({
      method: order.payment_method || "Mercado Pago",
      amount: totalAmount,
      installments: 1,
      isStoreCredit: false,
    })
  }

  const parcelas: BlingOrderParcela[] = []
  let allocated = 0

  for (const leg of legs) {
    const n = Math.max(1, leg.installments)
    const baseVal = Math.floor((leg.amount / n) * 100) / 100
    const remainder = Number((leg.amount - baseVal * n).toFixed(2))

    for (let k = 0; k < n; k++) {
      const val = Number((k === 0 ? baseVal + remainder : baseVal).toFixed(2))
      if (val <= 0.009) continue

      const days = n > 1 ? (k + 1) * 30 : 0
      const obs = leg.isStoreCredit
        ? "Crédito de Loja / Carteira"
        : n > 1
          ? `Parcela ${k + 1}/${n} - ${leg.method}`
          : leg.method

      const matchedFormaId = matchBlingPaymentMethodId(leg.method, paymentMethods, leg.isStoreCredit)
      parcelas.push({
        dataVencimento: formatBlingDate(addDays(baseDate, days)),
        valor: val,
        observacoes: obs,
        ...(matchedFormaId ? { formaPagamento: { id: matchedFormaId } } : {}),
      })
      allocated = Number((allocated + val).toFixed(2))
    }
  }

  const unallocated = Number((totalAmount - allocated).toFixed(2))
  if (unallocated > 0.009) {
    parcelas.push({
      dataVencimento: formatBlingDate(addDays(baseDate, 30)),
      valor: unallocated,
      observacoes: "Saldo a Receber",
    })
  }

  return parcelas
}

/**
 * Sincroniza produtos, variações e estoque (físico + reservado) do Bling ERP v3 para a Dudit
 */
function formatBlingDateTimeBrasilia(isoDate: string, subtractMinutes = 5): string | null {
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return null
  const adjusted = new Date(parsed.getTime() - subtractMinutes * 60 * 1000)
  // Bling API v3 interpreta dataAlteracaoInicial no fuso de Brasília (UTC-3)
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(adjusted)
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00"
  const hour = get("hour") === "24" ? "00" : get("hour")
  return `${get("year")}-${get("month")}-${get("day")} ${hour}:${get("minute")}:${get("second")}`
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return []
  const results = new Array<R>(items.length)
  let nextIndex = 0
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const idx = nextIndex++
      if (idx >= items.length) break
      results[idx] = await worker(items[idx], idx)
    }
  })
  await Promise.all(workers)
  return results
}

export async function syncBlingProductsToDudit(params: {
  partnerId: string
  storeId?: string | null
  startPage?: number
  maxPages?: number
  fullSync?: boolean
  skipCacheRevalidation?: boolean
}): Promise<{
  success: boolean
  totalProcessed: number
  totalCreated: number
  totalUpdated: number
  errors: string[]
  hasMorePages: boolean
  nextPage: number
  mode: "incremental" | "full"
}> {
  const { partnerId, storeId } = params
  const startPage = Math.max(1, params.startPage || 1)
  const maxPages = Math.max(1, params.maxPages || 5)
  const endPage = startPage + maxPages - 1
  const supabase = createAdminClient()
  const [client, integration] = await Promise.all([
    getValidBlingClient(partnerId),
    findBlingIntegration(supabase, partnerId),
  ])

  let totalProcessed = 0
  let totalCreated = 0
  let totalUpdated = 0
  const errors: string[] = []
  const syncedProductIds = new Set<string>()
  let hasMorePages = false
  let lastFetchedPage = startPage

  let effectiveStoreId = storeId
  if (!effectiveStoreId) {
    const { data: storeRow } = await supabase
      .from("stores")
      .select("id")
      .eq("partner_id", partnerId)
      .order("is_headquarters", { ascending: false })
      .limit(1)
      .maybeSingle()
    effectiveStoreId = storeRow?.id || null
  }

  // Modo incremental: se já houve sync anterior e não foi solicitado fullSync, busca apenas alterados
  const lastSyncAt = (integration?.metadata as BlingIntegrationMetadata | null)?.last_sync_at || null
  const incrementalSince =
    !params.fullSync && lastSyncAt ? formatBlingDateTimeBrasilia(lastSyncAt, 5) : null
  const syncMode: "incremental" | "full" = incrementalSince ? "incremental" : "full"

  addMonitoringBreadcrumb({
    domain: "stock",
    message: "bling.sync_products.started",
    metadata: { partnerId, storeId: effectiveStoreId, startPage, maxPages, mode: syncMode },
  })

  try {
    // Pré-carrega catálogo existente do parceiro em memória (elimina milhares de SELECTs N+1)
    type ExistingProductRow = {
      id: string
      external_id: string | null
      external_provider: string | null
      sku: string | null
      price: number | null
      stock_reserved: number | null
      description: string | null
      images: string[] | null
      deleted_at: string | null
    }
    type ExistingVariantRow = {
      id: string
      product_id: string
      sku: string | null
      variant_name: string | null
    }

    const byExternalId = new Map<string, ExistingProductRow>()
    const bySku = new Map<string, ExistingProductRow>()
    const activeByExternalId = new Map<string, ExistingProductRow[]>()
    const activeBySku = new Map<string, ExistingProductRow[]>()
    const existingProductIds: string[] = []

    const { data: existingProductsData } = await supabase
      .from("products")
      .select("id, external_id, external_provider, sku, price, stock_reserved, description, images, deleted_at")
      .eq("partner_id", partnerId)

    for (const row of (existingProductsData || []) as ExistingProductRow[]) {
      existingProductIds.push(row.id)
      if (row.external_provider === BLING_PROVIDER && row.external_id) {
        byExternalId.set(String(row.external_id), row)
      }
      if (row.sku) {
        if (!bySku.has(row.sku)) bySku.set(row.sku, row)
      }
      if (!row.deleted_at) {
        if (row.external_id) {
          const k = String(row.external_id)
          const arr = activeByExternalId.get(k) || []
          arr.push(row)
          activeByExternalId.set(k, arr)
        }
        if (row.sku) {
          const arr = activeBySku.get(row.sku) || []
          arr.push(row)
          activeBySku.set(row.sku, arr)
        }
      }
    }

    // Pré-carrega variações existentes agrupadas por product_id
    const variantsByProductId = new Map<
      string,
      { bySku: Map<string, ExistingVariantRow>; byName: Map<string, ExistingVariantRow> }
    >()
    const VARIANT_LOAD_CHUNK = 200
    for (let i = 0; i < existingProductIds.length; i += VARIANT_LOAD_CHUNK) {
      const chunkIds = existingProductIds.slice(i, i + VARIANT_LOAD_CHUNK)
      const { data: varRows } = await supabase
        .from("product_variants")
        .select("id, product_id, sku, variant_name")
        .in("product_id", chunkIds)
      for (const vRow of (varRows || []) as ExistingVariantRow[]) {
        let bucket = variantsByProductId.get(vRow.product_id)
        if (!bucket) {
          bucket = { bySku: new Map(), byName: new Map() }
          variantsByProductId.set(vRow.product_id, bucket)
        }
        if (vRow.sku) bucket.bySku.set(vRow.sku, vRow)
        if (vRow.variant_name) bucket.byName.set(vRow.variant_name, vRow)
      }
    }

    let currentPage = startPage

    while (currentPage <= endPage) {
      lastFetchedPage = currentPage
      const items = await client.listProducts({
        pagina: currentPage,
        limite: 100,
        ...(incrementalSince ? { dataAlteracaoInicial: incrementalSince } : {}),
      })
      if (items.length === 0) {
        hasMorePages = false
        break
      }

      // Filtra variações filhas soltas (idProdutoPai > 0) — elas são importadas dentro do produto pai
      const rootItems = items.filter((it) => !it.idProdutoPai || Number(it.idProdutoPai) === 0)

      // Busca saldos em lote para produtos simples + detalhes em pipeline concorrente (3 workers)
      const simpleIds = rootItems.filter((it) => it.formato !== "V").map((it) => it.id)
      const stockMap = new Map<number, { physical: number; reserved: number }>()

      const [balancesResult, detailResults] = await Promise.all([
        simpleIds.length > 0
          ? client.getProductStocks(simpleIds).catch(() => [])
          : Promise.resolve([]),
        runWithConcurrency(rootItems, 3, async (summary) => {
          if (!summary?.id) return null
          try {
            const detail = await client.getProduct(summary.id)
            return { summary, detail, error: null as string | null }
          } catch (itemErr: any) {
            return {
              summary,
              detail: null as BlingProductDetail | null,
              error: `Falha no produto Bling ID ${summary.id}: ${itemErr?.message}`,
            }
          }
        }),
      ])

      for (const b of balancesResult) {
        const physical = Math.max(0, Number(b.saldoFisicoTotal || 0))
        const virtual = Math.max(0, Number(b.saldoVirtualTotal ?? physical))
        const reserved = Math.max(0, physical - virtual)
        stockMap.set(Number(b.produto.id), { physical, reserved })
      }

      // Filtra detalhes válidos e agrupa TODOS os IDs de variações da página para 1 único lote de estoques
      const validDetails: BlingProductDetail[] = []
      const allVarIds: number[] = []
      for (const res of detailResults) {
        if (!res) continue
        totalProcessed++
        if (res.error || !res.detail) {
          if (res.error) errors.push(res.error)
          continue
        }
        if (res.detail.idProdutoPai && Number(res.detail.idProdutoPai) > 0) continue
        validDetails.push(res.detail)
        if (Array.isArray(res.detail.variacoes) && res.detail.variacoes.length > 0) {
          for (const v of res.detail.variacoes) {
            if (v?.id) allVarIds.push(v.id)
          }
        }
      }

      const varStockMap = new Map<number, { physical: number; reserved: number }>()
      if (allVarIds.length > 0) {
        try {
          const varBalances = await client.getProductStocks(allVarIds)
          for (const b of varBalances) {
            const physical = Math.max(0, Number(b.saldoFisicoTotal || 0))
            const virtual = Math.max(0, Number(b.saldoVirtualTotal ?? physical))
            varStockMap.set(Number(b.produto.id), {
              physical,
              reserved: Math.max(0, physical - virtual),
            })
          }
        } catch { }
      }

      const now = new Date().toISOString()

      // Prepara lotes de escrita no Supabase para a página inteira
      type PreparedProduct = {
        detail: BlingProductDetail
        externalId: string
        sku: string
        name: string
        price: number
        hasVariations: boolean
        existingProduct: ExistingProductRow | null
        insertPayload?: Record<string, any>
        updatePayload?: Record<string, any>
        targetProductId: string | null
      }

      const toInsert: PreparedProduct[] = []
      const toUpdate: PreparedProduct[] = []

      for (const detail of validDetails) {
        const externalId = String(detail.id)
        const sku = detail.codigo?.trim() || `BLING-${externalId}`
        const name = detail.nome?.trim() || "Produto sem nome"
        const price = Number(detail.preco || 0)
        const costPrice = Number(detail.precoCusto || 0)
        const unit = detail.unidade?.trim() || "UN"
        const minStock = Number(detail.estoque?.minimo || 0)
        const gtin = detail.gtin?.trim() || null
        const description = detail.descricaoComplementar?.trim() || detail.descricaoCurta?.trim() || null
        const isActive = detail.situacao !== "I"

        const hasVariations = Array.isArray(detail.variacoes) && detail.variacoes.length > 0
        let stock = 0
        let stockReserved = 0
        if (hasVariations && detail.variacoes) {
          for (const v of detail.variacoes) {
            const vBal = varStockMap.get(Number(v.id))
            stock += vBal ? vBal.physical : 0
            stockReserved += vBal ? vBal.reserved : 0
          }
        } else {
          const stockInfo = stockMap.get(Number(detail.id))
          stock = stockInfo ? stockInfo.physical : Math.max(0, Number(detail.estoque?.saldoVirtualTotal || 0))
          stockReserved = stockInfo ? stockInfo.reserved : 0
        }

        // Extrai imagens
        const images: string[] = []
        if (detail.imagemURL) images.push(detail.imagemURL)
        if (Array.isArray(detail.midia?.imagens?.externas)) {
          for (const img of detail.midia!.imagens!.externas!) {
            if (img?.link && !images.includes(img.link)) images.push(img.link)
          }
        }
        if (Array.isArray(detail.midia?.imagens?.internas)) {
          for (const img of detail.midia!.imagens!.internas!) {
            if (img?.link && !images.includes(img.link)) images.push(img.link)
          }
        }

        const existingProduct = byExternalId.get(externalId) || (sku ? bySku.get(sku) : undefined) || null

        if (existingProduct) {
          const hasExistingPrice = Number(existingProduct.price || 0) > 0
          const hasExistingDescription = Boolean(String(existingProduct.description || "").trim())
          const hasExistingImages = Array.isArray(existingProduct.images) && existingProduct.images.length > 0
          toUpdate.push({
            detail,
            externalId,
            sku,
            name,
            price,
            hasVariations,
            existingProduct,
            targetProductId: existingProduct.id,
            updatePayload: {
              name,
              price: !hasExistingPrice ? price : undefined,
              cost_price: costPrice,
              sku,
              gtin,
              unit,
              min_stock: minStock,
              stock_quantity: stock,
              stock_reserved: stockReserved,
              // Preserva customizações de vitrine feitas pelo lojista na Dudit (só preenche se estiver vazio)
              description: !hasExistingDescription && description ? description : undefined,
              images: !hasExistingImages && images.length > 0 ? images : undefined,
              status: isActive ? "ativo" : "inativo",
              deleted_at: null,
              deleted_by: null,
              deleted_reason: null,
              external_id: externalId,
              external_provider: BLING_PROVIDER,
              last_external_sync_at: now,
              updated_at: now,
            },
          })
        } else {
          toInsert.push({
            detail,
            externalId,
            sku,
            name,
            price,
            hasVariations,
            existingProduct: null,
            targetProductId: null,
            insertPayload: {
              partner_id: partnerId,
              store_id: effectiveStoreId,
              name,
              price,
              cost_price: costPrice,
              sku,
              gtin,
              unit,
              min_stock: minStock,
              stock_quantity: stock,
              stock_reserved: stockReserved,
              description: description || "",
              images,
              status: isActive ? "ativo" : "inativo",
              product_type: "Físico",
              condition: "Novo",
              show_price_in_store: true,
              show_in_marketplace: true,
              external_id: externalId,
              external_provider: BLING_PROVIDER,
              last_external_sync_at: now,
              created_at: now,
              updated_at: now,
            },
          })
        }
      }

      // 1. Executa INSERTs em lote (chunks de 50) com fallback item-a-item apenas em caso de erro no lote
      const INSERT_CHUNK = 50
      for (let i = 0; i < toInsert.length; i += INSERT_CHUNK) {
        const chunk = toInsert.slice(i, i + INSERT_CHUNK)
        const { data: insertedRows, error: batchInsertErr } = await supabase
          .from("products")
          .insert(chunk.map((c) => c.insertPayload!))
          .select("id, external_id, sku")

        if (!batchInsertErr && Array.isArray(insertedRows)) {
          const idByExt = new Map<string, string>()
          for (const r of insertedRows) {
            if (r.external_id) idByExt.set(String(r.external_id), r.id)
          }
          for (const item of chunk) {
            const newId = idByExt.get(item.externalId) || null
            if (newId) {
              item.targetProductId = newId
              totalCreated++
              syncedProductIds.add(newId)
              const syntheticRow: ExistingProductRow = {
                id: newId,
                external_id: item.externalId,
                external_provider: BLING_PROVIDER,
                sku: item.sku,
                price: item.price,
                stock_reserved: 0,
                description: item.insertPayload?.description || "",
                images: item.insertPayload?.images || [],
                deleted_at: null,
              }
              byExternalId.set(item.externalId, syntheticRow)
              if (item.sku) bySku.set(item.sku, syntheticRow)
            }
          }
        } else {
          // Fallback paralelo individual para não perder o lote inteiro se 1 produto falhar constraint
          await runWithConcurrency(chunk, 10, async (item) => {
            const { data: created, error: insertErr } = await supabase
              .from("products")
              .insert(item.insertPayload!)
              .select("id")
              .single()
            if (insertErr) {
              errors.push(`Erro ao criar ${item.name} (${item.sku}): ${insertErr.message}`)
            } else if (created?.id) {
              item.targetProductId = created.id
              totalCreated++
              syncedProductIds.add(created.id)
            }
          })
        }
      }

      // 2. Executa UPDATEs existentes em paralelo controlado (15 simultâneos)
      await runWithConcurrency(toUpdate, 15, async (item) => {
        const { error: updateErr } = await supabase
          .from("products")
          .update(item.updatePayload!)
          .eq("id", item.targetProductId!)

        if (updateErr) {
          errors.push(`Erro ao atualizar ${item.name} (${item.sku}): ${updateErr.message}`)
          item.targetProductId = null
        } else {
          totalUpdated++
          if (item.targetProductId) syncedProductIds.add(item.targetProductId)
        }
      })

      const savedProducts = [...toInsert, ...toUpdate].filter((p) => Boolean(p.targetProductId))

      // 3. Monta lotes de dados fiscais, logísticos, variações e limpeza de duplicados avulsos
      const fiscalBatch: Array<Record<string, any>> = []
      const logisticsBatch: Array<Record<string, any>> = []
      const variantsToInsert: Array<Record<string, any>> = []
      const variantsToUpdate: Array<{ id: string; payload: Record<string, any> }> = []
      const strayIdsToArchive = new Set<string>()

      for (const item of savedProducts) {
        const targetProductId = item.targetProductId!
        const detail = item.detail

        if (detail.tributacao?.ncm) {
          fiscalBatch.push({
            product_id: targetProductId,
            store_id: effectiveStoreId,
            ncm: String(detail.tributacao.ncm).trim(),
            origin: Number(detail.tributacao.origem || 0),
            updated_at: now,
          })
        }

        if (detail.pesoBruto || detail.pesoLiquido) {
          logisticsBatch.push({
            product_id: targetProductId,
            weight_gross: Number(detail.pesoBruto || 0),
            weight_net: Number(detail.pesoLiquido || 0),
            updated_at: now,
          })
        }

        if (item.hasVariations && detail.variacoes) {
          let varBucket = variantsByProductId.get(targetProductId)
          if (!varBucket) {
            varBucket = { bySku: new Map(), byName: new Map() }
            variantsByProductId.set(targetProductId, varBucket)
          }

          for (const v of detail.variacoes) {
            const vSku = v.codigo ? String(v.codigo).trim() : `BLING-${v.id}`
            const rawVarName = v.variacao?.nome || v.nome || vSku
            // Ex no Bling: "Cor:Branca;Tamanho:M" -> "Branca / M"
            const pairs = rawVarName.split(";").map((part) => part.split(":").map((s) => s.trim()))
            const gradeTypes = pairs.filter((p) => p.length === 2).map((p) => p[0])
            const gradeVals = pairs.filter((p) => p.length === 2).map((p) => p[1])
            const gradeType = gradeTypes.length > 0 ? gradeTypes.join(" / ") : "Opção"
            const gradeName = gradeVals.length > 0 ? gradeVals.join(" / ") : rawVarName
            const gradeOptions: Record<string, string> = {}
            pairs.forEach((p) => {
              if (p.length === 2 && p[0] && p[1]) gradeOptions[p[0]] = p[1]
            })

            const vBal = varStockMap.get(Number(v.id))
            const vStock = vBal ? vBal.physical : 0
            const vReserved = vBal ? vBal.reserved : 0
            const vPrice = Number(v.preco || item.price)
            const variantFinalPrice = vPrice > 0 ? vPrice : item.price

            // Só marca para arquivar se realmente existir produto avulso duplicado no catálogo em memória
            const strayByExt = activeByExternalId.get(String(v.id)) || []
            for (const s of strayByExt) {
              if (s.id !== targetProductId) strayIdsToArchive.add(s.id)
            }
            const strayBySku = activeBySku.get(vSku) || []
            for (const s of strayBySku) {
              if (s.id !== targetProductId) strayIdsToArchive.add(s.id)
            }

            const existingVar = varBucket.bySku.get(vSku) || varBucket.byName.get(gradeName) || null
            if (existingVar) {
              variantsToUpdate.push({
                id: existingVar.id,
                payload: {
                  variant_name: gradeName,
                  variant_type: gradeType,
                  variant_value: gradeName,
                  sku: vSku,
                  price_adjustment: variantFinalPrice,
                  stock_quantity: vStock,
                  stock_reserved: vReserved,
                  variant_options: gradeOptions,
                  is_active: v.situacao !== "I",
                  updated_at: now,
                },
              })
            } else {
              variantsToInsert.push({
                product_id: targetProductId,
                variant_name: gradeName,
                variant_type: gradeType,
                variant_value: gradeName,
                sku: vSku,
                price_adjustment: variantFinalPrice,
                stock_quantity: vStock,
                stock_reserved: vReserved,
                variant_options: gradeOptions,
                is_active: v.situacao !== "I",
                created_at: now,
                updated_at: now,
              })
            }
          }
        }
      }

      // 4. Dispara todos os lotes auxiliares em paralelo (fiscal, logística, stray archive, variações)
      await Promise.all([
        fiscalBatch.length > 0
          ? supabase
              .from("product_fiscal_profiles")
              .upsert(fiscalBatch, { onConflict: "product_id" })
              .then(() => undefined, () => undefined)
          : Promise.resolve(),
        logisticsBatch.length > 0
          ? supabase
              .from("product_logistics")
              .upsert(logisticsBatch, { onConflict: "product_id" })
              .then(() => undefined, () => undefined)
          : Promise.resolve(),
        strayIdsToArchive.size > 0
          ? supabase
              .from("products")
              .update({ deleted_at: now, status: "inativo" })
              .eq("partner_id", partnerId)
              .in("id", Array.from(strayIdsToArchive))
              .then(() => undefined, () => undefined)
          : Promise.resolve(),
        (async () => {
          for (let i = 0; i < variantsToInsert.length; i += 100) {
            await supabase.from("product_variants").insert(variantsToInsert.slice(i, i + 100))
          }
        })(),
        runWithConcurrency(variantsToUpdate, 20, async (vu) => {
          await supabase.from("product_variants").update(vu.payload).eq("id", vu.id)
        }),
      ])

      if (items.length < 100) {
        hasMorePages = false
        break
      }
      hasMorePages = true
      currentPage++
    }

    // Atualiza last_sync_at apenas quando concluir a última página (ou quando não houver mais páginas)
    if (integration && !hasMorePages) {
      await supabase
        .from("partner_integrations")
        .update({
          metadata: {
            ...(integration.metadata || {}),
            last_sync_at: new Date().toISOString(),
            synced_count: totalCreated + totalUpdated,
            last_error: errors.length > 0 ? errors[0] : null,
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", integration.id)
    }

    // Revalida cache em lote (1 única vez por parceiro/marketplace em vez de N vezes)
    if (syncedProductIds.size > 0 && !params.skipCacheRevalidation) {
      try {
        const { invalidateProductsBatchCache } = await import("@/lib/cache/invalidation")
        const { revalidateProducts, revalidateMarketplace } = await import("@/lib/utils/revalidation")
        await invalidateProductsBatchCache(Array.from(syncedProductIds), partnerId)
        await revalidateProducts(partnerId)
        await revalidateMarketplace()
      } catch (cacheErr) {
        console.warn("[BLING] Aviso ao revalidar cache do marketplace após sync:", cacheErr)
      }
    }

    return {
      success: errors.length === 0 || totalCreated + totalUpdated > 0,
      totalProcessed,
      totalCreated,
      totalUpdated,
      errors,
      hasMorePages,
      nextPage: lastFetchedPage + 1,
      mode: syncMode,
    }
  } catch (err: any) {
    captureError(err, {
      module: "integrations",
      action: "syncBlingProductsToDudit",
      partnerId,
      metadata: { provider: BLING_PROVIDER },
    })
    return {
      success: false,
      totalProcessed,
      totalCreated,
      totalUpdated,
      errors: [err?.message || "Erro desconhecido ao sincronizar com Bling ERP"],
      hasMorePages: false,
      nextPage: startPage,
      mode: syncMode,
    }
  }
}

/**
 * Exporta um pedido da Dudit para o Bling ERP v3
 */
export async function exportDuditOrderToBling(orderId: string): Promise<{
  success: boolean
  blingOrderId?: number
  blingOrderNumber?: string | number
  error?: string
}> {
  const supabase = createAdminClient()

  const { data: order, error: orderErr } = await supabase
    .from("orders")
    .select(`
      id,
      order_number,
      total_amount,
      paid_amount,
      situation,
      delivery_status,
      inventory_deducted,
      delivery_fee,
      additional_costs,
      payment_method_extra_amount,
      delivery_type,
      delivery_breakdown,
      delivery_address,
      payment_method,
      payment_provider,
      payment_breakdown,
      store_credit_amount,
      discount_amount,
      discount_value,
      discount_type,
      manual_discount_amount,
      campaign_discount_amount,
      payment_method_discount_amount,
      exchange_return_request_id,
      created_at,
      partner_id,
      customer_id,
      buyer_id,
      customer_name,
      notes,
      external_order_id,
      external_order_number,
      external_provider,
      external_sync_status,
      order_items (
        id,
        product_id,
        variant_id,
        product_name,
        product_price,
        original_price,
        discount_amount,
        quantity,
        subtotal,
        products (
          id,
          name,
          sku,
          external_id,
          external_provider
        ),
        product_variants (
          id,
          sku,
          variant_name
        )
      ),
      order_shipments (
        id,
        status,
        kind,
        carrier,
        service_name,
        tracking_number,
        tracking_url
      )
    `)
    .eq("id", orderId)
    .single()

  if (orderErr || !order) {
    return { success: false, error: "Pedido não encontrado" }
  }

  if (
    order.external_sync_status === "synced" &&
    order.external_order_id &&
    order.external_provider === BLING_PROVIDER
  ) {
    return {
      success: true,
      blingOrderId: Number(order.external_order_id),
      blingOrderNumber: order.external_order_number,
    }
  }

  try {
    const { data: priorBlingLog } = await supabase
      .from("audit_logs")
      .select("metadata")
      .eq("entity_type", "order")
      .eq("entity_id", orderId)
      .eq("action_type", "bling_order_exported")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
    const priorMeta = (priorBlingLog as any)?.metadata
    if (priorMeta?.blingOrderId) {
      return {
        success: true,
        blingOrderId: Number(priorMeta.blingOrderId),
        blingOrderNumber: priorMeta.blingOrderNumber,
      }
    }
  } catch { }

  const integration = await findBlingIntegration(supabase, order.partner_id)
  if (!integration || integration.status !== "connected") {
    return { success: false, error: "Bling ERP não conectado para esta loja." }
  }

  const config = (integration.config as BlingIntegrationConfig) || {}
  if (config.auto_export_orders === false) {
    return { success: false, error: "Exportação automática desativada nas configurações." }
  }

  try {
    const client = await getValidBlingClient(order.partner_id)

    const buyerFiscal = await resolveOrderBuyerFiscal(supabase, {
      partner_id: order.partner_id,
      customer_id: order.customer_id,
      buyer_id: order.buyer_id,
      customer_name: order.customer_name,
    })

    const customerName = buyerFiscal.name || order.customer_name || "Cliente Dudit"
    let customerDocument = buyerFiscal.document?.replace(/\D/g, "") || undefined

    const targetCustomerId = buyerFiscal.customerId || order.customer_id
    let customerPhone: string | undefined
    let customerEmail: string | undefined
    let addressData: any = null
    let linkedUserId: string | null = order.buyer_id || null

    if (targetCustomerId) {
      const [{ data: custRow }, { data: addrRow }] = await Promise.all([
        supabase
          .from("customers")
          .select("email, phone, phone_fixed, cpf, cnpj, user_id, marketplace_user_id")
          .eq("id", targetCustomerId)
          .maybeSingle(),
        supabase
          .from("addresses")
          .select("street, number, complement, neighborhood, city, state, zip_code")
          .eq("customer_id", targetCustomerId)
          .order("is_default", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])
      customerPhone = custRow?.phone || custRow?.phone_fixed || undefined
      customerEmail = custRow?.email || undefined
      addressData = addrRow || null
      linkedUserId = custRow?.user_id || custRow?.marketplace_user_id || linkedUserId

      if (!customerDocument) {
        if (custRow?.cnpj) {
          const cleanCnpj = String(custRow.cnpj).replace(/\D/g, "")
          if (cleanCnpj) customerDocument = cleanCnpj
        }
        if (!customerDocument && custRow?.cpf) {
          try {
            const { decryptCpfIfEncrypted } = await import("@/lib/crypto")
            const decrypted = await decryptCpfIfEncrypted(custRow.cpf)
            const cleanCpf = String(decrypted || "").replace(/\D/g, "")
            if (cleanCpf) customerDocument = cleanCpf
          } catch { }
        }
      }
    }

    // Fallback para compradores do Marketplace (endereço salvo por user_id)
    if (!addressData && linkedUserId) {
      const { data: userAddr } = await supabase
        .from("addresses")
        .select("street, number, complement, neighborhood, city, state, zip_code")
        .eq("user_id", linkedUserId)
        .order("is_default", { ascending: false })
        .limit(1)
        .maybeSingle()
      if (userAddr) {
        addressData = userAddr
      }
    }

    const isPj = buyerFiscal.personType === "pj" || (customerDocument && customerDocument.length === 14)

    const rawDeliveryAddress = String(order.delivery_address || "").trim()
    const parsedDelivery = parseDeliveryAddressString(rawDeliveryAddress)
    const breakdown = (order.delivery_breakdown as Record<string, any> | null) || null

    // Endereço de ENTREGA do pedido: prioriza sempre order.delivery_address (pode ser diferente do endereço do cadastro do cliente)
    const deliveryStreet = parsedDelivery?.street || addressData?.street || (rawDeliveryAddress || undefined)
    const deliveryNumber = parsedDelivery?.number || (!parsedDelivery?.street ? addressData?.number : undefined) || "S/N"
    const deliveryComplement = parsedDelivery?.complement || (!parsedDelivery?.street ? addressData?.complement : undefined) || ""
    const deliveryNeighborhood = parsedDelivery?.neighborhood || (!parsedDelivery?.street ? addressData?.neighborhood : undefined) || ""
    const deliveryCity = parsedDelivery?.city || addressData?.city || ""
    const deliveryUf = parsedDelivery?.state || addressData?.state || ""
    const deliveryCep = (
      parsedDelivery?.zipCode ||
      breakdown?.toPostalCode ||
      addressData?.zip_code ||
      ""
    ).replace(/\D/g, "")

    // Endereço cadastral do contato: usa o endereço padrão do cliente, ou o de entrega se o cliente não tiver cadastro
    const contactStreet = addressData?.street || deliveryStreet
    const contactNumber = addressData?.number || deliveryNumber
    const contactComplement = addressData?.complement || deliveryComplement
    const contactNeighborhood = addressData?.neighborhood || deliveryNeighborhood
    const contactCity = addressData?.city || deliveryCity
    const contactUf = addressData?.state || deliveryUf
    const contactCep = (addressData?.zip_code || deliveryCep || "").replace(/\D/g, "")

    const contactId = await client.findOrCreateContact({
      nome: customerName,
      numeroDocumento: customerDocument,
      tipo: isPj ? "J" : "F",
      email: customerEmail,
      telefone: customerPhone,
      endereco: contactStreet
        ? {
          endereco: contactStreet,
          numero: contactNumber || undefined,
          complemento: contactComplement || undefined,
          bairro: contactNeighborhood || undefined,
          cep: contactCep || undefined,
          municipio: contactCity || undefined,
          uf: contactUf || undefined,
        }
        : undefined,
    })

    const deliveryFee = Number(order.delivery_fee || 0)
    const isPickup = String(order.delivery_type || "").toLowerCase() === "pickup"
    const activeShipment = Array.isArray(order.order_shipments)
      ? order.order_shipments.find((s: any) => s.kind !== "return")
      : null
    const isCarrier = Boolean(
      activeShipment?.carrier ||
      breakdown?.source === "superfrete" ||
      breakdown?.companyName ||
      breakdown?.carrier
    )

    const carrierName = isPickup
      ? "Retirada na Loja"
      : !isCarrier
        ? "Entrega Própria (Delivery)"
        : breakdown?.companyName || activeShipment?.carrier || breakdown?.carrier || undefined
    const serviceName = isPickup
      ? undefined
      : !isCarrier
        ? "Delivery / Motoboy"
        : activeShipment?.service_name || breakdown?.serviceName || breakdown?.service_name || undefined

    // Modalidade oficial SEFAZ/Bling:
    // 9 = Sem ocorrência de transporte (Retirada), 3 = Transporte Próprio por conta do Remetente (Delivery/Motoboy), 0 = CIF Transportadora
    const blingFretePorConta = isPickup ? 9 : !isCarrier ? 3 : deliveryFee > 0 ? 0 : 9

    const items = (order.order_items || []).map((it: any) => {
      const prod = it.products
      const variant = it.product_variants
      const codigo = variant?.sku || prod?.sku || undefined
      let descricao = it.product_name
      if (variant?.variant_name && !descricao.includes(variant.variant_name)) {
        descricao = `${descricao} - ${variant.variant_name}`
      }
      const blingProdId =
        !variant && prod?.external_provider === BLING_PROVIDER && prod?.external_id
          ? Number(prod.external_id)
          : undefined

      const qty = Math.max(1, Number(it.quantity || 1))
      const netUnitPrice = Number(it.product_price || 0)
      const origPrice = Number(it.original_price || 0)
      const itemDiscAmt = Math.max(0, Number(it.discount_amount || 0))
      const inferredOrig = origPrice > netUnitPrice
        ? origPrice
        : itemDiscAmt > 0
          ? netUnitPrice + itemDiscAmt / qty
          : 0
      const itemDiscountPct =
        inferredOrig > netUnitPrice && inferredOrig > 0
          ? Number(Math.min(100, ((inferredOrig - netUnitPrice) / inferredOrig) * 100).toFixed(2))
          : 0

      return {
        codigo,
        unidade: "UN",
        quantidade: qty,
        valor: netUnitPrice,
        ...(itemDiscountPct > 0 ? { desconto: itemDiscountPct } : {}),
        descricao,
        ...(blingProdId ? { produto: { id: blingProdId } } : {}),
      }
    })

    const itemsTotal = items.reduce((sum: number, it: any) => sum + it.quantidade * it.valor, 0)
    const orderTotal = Number(order.total_amount || 0)
    const explicitDiscount = Math.max(
      0,
      Number(order.discount_amount || 0) +
      Number(order.manual_discount_amount || 0) +
      Number((order as any).campaign_discount_amount || 0) +
      Number(order.payment_method_discount_amount || 0)
    )
    const explicitExtra = Math.max(
      0,
      Number((order as any).additional_costs || 0) +
      Number((order as any).payment_method_extra_amount || 0)
    )
    const impliedDiscount = Math.max(0, Number((itemsTotal + deliveryFee + explicitExtra - orderTotal).toFixed(2)))
    const totalDiscount = explicitDiscount > 0.009 ? explicitDiscount : impliedDiscount
    const impliedExtra = Math.max(0, Number((orderTotal + totalDiscount - itemsTotal - deliveryFee).toFixed(2)))
    const totalOutrasDespesas = Math.max(explicitExtra, impliedExtra)

    // Busca formas de pagamento cadastradas no Bling para vincular formaPagamento.id (Pix, Dinheiro, Boleto, Cartão, etc.)
    const blingPaymentMethods = await client.listPaymentMethods()
    const parcelas = buildBlingOrderParcelas(order, blingPaymentMethods)
    const baseDate = order.created_at ? new Date(order.created_at) : new Date()
    const deliveryStatus = String((order as any).delivery_status || "").toLowerCase()
    const isAlreadyDispatched =
      deliveryStatus === "delivered" ||
      deliveryStatus === "sent" ||
      Boolean((order as any).inventory_deducted)

    // Prazo de entrega (em dias) -> dataPrevista no Bling (o Bling calcula "Prazo de entrega" automaticamente a partir de dataPrevista)
    const rawDeliveryDays =
      breakdown?.deliveryMaxDays ??
      breakdown?.delivery_max_days ??
      breakdown?.deliveryMinDays ??
      breakdown?.delivery_min_days ??
      breakdown?.deliveryDays ??
      breakdown?.delivery_days ??
      breakdown?.deliveryTime ??
      breakdown?.delivery_time ??
      breakdown?.deadline ??
      breakdown?.prazo ??
      breakdown?.estimatedDays ??
      null
    const parsedDeliveryDays = rawDeliveryDays !== null && rawDeliveryDays !== undefined ? Number(rawDeliveryDays) : NaN
    const dataPrevista = Number.isFinite(parsedDeliveryDays) && parsedDeliveryDays >= 0
      ? formatBlingDate(addDays(baseDate, Math.ceil(parsedDeliveryDays)))
      : formatBlingDate(baseDate)
    const dataSaida = isAlreadyDispatched ? formatBlingDate(new Date()) : undefined

    const exchangeNote = order.exchange_return_request_id
      ? ` [Troca ref. Devolução #${order.exchange_return_request_id}]`
      : ""

    const payload: BlingOrderPayload = {
      numeroLoja: order.order_number || String(order.id),
      data: formatBlingDate(baseDate),
      ...(dataSaida ? { dataSaida } : {}),
      dataPrevista,
      contato: { id: contactId },
      itens: items,
      ...(totalDiscount > 0.009 ? { desconto: { valor: Number(totalDiscount.toFixed(2)), unidade: "REAL" } } : {}),
      ...(totalOutrasDespesas > 0.009 ? { outrasDespesas: Number(totalOutrasDespesas.toFixed(2)) } : {}),
      ...(parcelas.length > 0 ? { parcelas } : {}),
      transporte: {
        fretePorConta: blingFretePorConta,
        frete: deliveryFee > 0 ? deliveryFee : 0,
        ...(carrierName ? { contato: { nome: carrierName } } : {}),
        ...(!isPickup && deliveryStreet
          ? {
            etiqueta: {
              nome: customerName,
              endereco: deliveryStreet,
              numero: deliveryNumber,
              complemento: deliveryComplement,
              bairro: deliveryNeighborhood,
              municipio: deliveryCity,
              uf: deliveryUf,
              cep: deliveryCep,
            },
          }
          : {}),
        ...(serviceName || activeShipment?.tracking_number
          ? {
            volumes: [
              {
                ...(serviceName ? { servico: serviceName } : {}),
                ...(activeShipment?.tracking_number ? { codigoRastreamento: activeShipment.tracking_number } : {}),
              },
            ],
          }
          : {}),
      },
      observacoes: `Pedido Dudit #${order.order_number || order.id}. ${order.notes || ""}${exchangeNote}`.trim(),
    }

    // Captura snapshot do estoque físico atual na Dudit ANTES de criar o pedido no Bling.
    // Evita race condition onde um webhook `stock.updated` / `virtual_stock.updated` do Bling
    // (disparado pela própria criação/alteração de status do pedido) sobrescreva temporariamente
    // `products.stock_quantity` com o saldo pré-baixa antes de enviarmos o balanço físico.
    const preOrderStockSnapshots = new Map<string, number>()
    if (isAlreadyDispatched) {
      for (const it of (order.order_items || []) as any[]) {
        if (!it.product_id) continue
        const key = it.variant_id ? `variant:${it.variant_id}` : `product:${it.product_id}`
        if (preOrderStockSnapshots.has(key)) continue
        try {
          if (it.variant_id) {
            const { data: vRow } = await supabase
              .from("product_variants")
              .select("stock_quantity")
              .eq("id", it.variant_id)
              .maybeSingle()
            if (vRow) preOrderStockSnapshots.set(key, Math.max(0, Number(vRow.stock_quantity || 0)))
          } else {
            const { data: pRow } = await supabase
              .from("products")
              .select("stock_quantity")
              .eq("id", it.product_id)
              .maybeSingle()
            if (pRow) preOrderStockSnapshots.set(key, Math.max(0, Number(pRow.stock_quantity || 0)))
          }
        } catch { }
      }
    }

    const blingRes = await client.createOrder(payload)

    // Atualiza a situação do pedido no Bling se já estiver pago, enviado ou entregue/retirado
    // (o Bling cria sempre como "Em aberto" por padrão no POST /pedidos/vendas)
    const orderSituation = String((order as any).situation || "").toLowerCase()
    const isDeliveredOrDeducted = isAlreadyDispatched

    const initialBlingSit: "entregue" | "enviado" | "aprovado" | null =
      deliveryStatus === "delivered"
        ? "entregue"
        : deliveryStatus === "sent" || Boolean((order as any).inventory_deducted)
          ? "enviado"
          : orderSituation === "paid"
            ? "aprovado"
            : null

    if (initialBlingSit && blingRes.id) {
      try {
        const targetStatusId = await resolveBlingStatusId(client, initialBlingSit)
        await client.updateOrderStatus(blingRes.id, targetStatusId)
      } catch (statusErr: any) {
        console.warn(`[BLING] Aviso ao atualizar situação inicial (${initialBlingSit}) do pedido ${blingRes.id}:`, statusErr?.message)
      }
    }

    if (isDeliveredOrDeducted && blingRes.id) {
      const syncedKeys = new Set<string>()
      for (const it of (order.order_items || []) as any[]) {
        if (!it.product_id) continue
        const key = it.variant_id ? `variant:${it.variant_id}` : `product:${it.product_id}`
        if (syncedKeys.has(key)) continue
        syncedKeys.add(key)
        try {
          let newStock = preOrderStockSnapshots.get(key)
          if (newStock === undefined) {
            if (it.variant_id) {
              const { data: vRow } = await supabase
                .from("product_variants")
                .select("stock_quantity")
                .eq("id", it.variant_id)
                .maybeSingle()
              newStock = Number(vRow?.stock_quantity || 0)
            } else {
              const { data: pRow } = await supabase
                .from("products")
                .select("stock_quantity")
                .eq("id", it.product_id)
                .maybeSingle()
              newStock = Number(pRow?.stock_quantity || 0)
            }
          }
          await syncDuditStockToBling({
            partnerId: order.partner_id,
            productId: it.product_id,
            variantId: it.variant_id || undefined,
            newStock,
            reason: `Baixa venda Dudit #${order.order_number || order.id}`,
          })
        } catch (stockErr: any) {
          console.warn(`[BLING] Aviso ao baixar estoque físico do item ${it.product_id} no Bling:`, stockErr?.message)
        }
      }
    }

    await supabase
      .from("orders")
      .update({
        external_order_id: String(blingRes.id),
        external_order_number: blingRes.numero ? String(blingRes.numero) : String(blingRes.id),
        external_provider: BLING_PROVIDER,
        external_sync_status: "synced",
        external_sync_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId)

    await logAuditEvent({
      partnerId: order.partner_id,
      actorUserId: null,
      entityType: "order",
      entityId: orderId,
      actionType: "bling_order_exported",
      changeLines: [`Pedido exportado para o Bling ERP (Nº ${blingRes.numero || blingRes.id})`],
      source: "system",
      metadata: {
        blingOrderId: blingRes.id,
        blingOrderNumber: blingRes.numero,
      },
    })

    return {
      success: true,
      blingOrderId: blingRes.id,
      blingOrderNumber: blingRes.numero,
    }
  } catch (err: any) {
    captureError(err, {
      module: "integrations",
      action: "exportDuditOrderToBling",
      entityId: orderId,
      metadata: { provider: BLING_PROVIDER },
    })

    await supabase
      .from("orders")
      .update({
        external_provider: BLING_PROVIDER,
        external_sync_status: "error",
        external_sync_error: err?.message || "Erro ao exportar para o Bling",
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId)

    return { success: false, error: err?.message || "Erro ao exportar para o Bling ERP" }
  }
}

async function resolveBlingStatusId(
  client: BlingClient,
  situacao: "aberto" | "aprovado" | "cancelado" | "enviado" | "entregue"
): Promise<number> {
  const statuses = await client.listOrderStatuses()

  const matchKeywords: Record<string, string[]> = {
    cancelado: ["cancelado"],
    aprovado: ["em andamento", "aprovado", "atendido"],
    aberto: ["em aberto"],
    enviado: ["atendido", "enviado"],
    entregue: ["atendido", "entregue", "finalizado"],
  }

  const keywords = matchKeywords[situacao] || [situacao]
  for (const kw of keywords) {
    const matched = statuses.find((s) => String(s.nome || "").toLowerCase().includes(kw))
    if (matched?.id) return matched.id
  }

  // IDs padrão do Bling v3 (6 = Em aberto, 9 = Atendido, 12 = Cancelado, 15 = Em andamento)
  const fallbackIds: Record<string, number> = {
    aberto: 6,
    aprovado: 15,
    enviado: 9,
    entregue: 9,
    cancelado: 12,
  }
  return fallbackIds[situacao] || 9
}

/**
 * Atualiza a situação de um pedido no Bling ERP (ex: cancelado, atendido, em andamento)
 */
export async function updateBlingOrderStatus(params: {
  orderId: string
  situacao: "aberto" | "aprovado" | "cancelado" | "enviado" | "entregue"
  externalOrderId?: string | number | null
}): Promise<{ success: boolean; error?: string }> {
  const { orderId, situacao } = params
  const supabase = createAdminClient()

  const { data: order } = await supabase
    .from("orders")
    .select("id, partner_id, external_order_id, external_provider")
    .eq("id", orderId)
    .maybeSingle()

  if (!order) {
    return { success: true }
  }

  let blingOrderId: string | null = params.externalOrderId
    ? String(params.externalOrderId)
    : order.external_provider === BLING_PROVIDER && order.external_order_id
      ? String(order.external_order_id)
      : null

  if (!blingOrderId) {
    try {
      const { data: logRow } = await supabase
        .from("audit_logs")
        .select("metadata")
        .eq("entity_type", "order")
        .eq("entity_id", orderId)
        .eq("action_type", "bling_order_exported")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
      const metaId = (logRow as any)?.metadata?.blingOrderId
      if (metaId) blingOrderId = String(metaId)
    } catch { }
  }

  if (!blingOrderId) {
    return { success: true }
  }

  try {
    const client = await getValidBlingClient(order.partner_id)
    const targetStatusId = await resolveBlingStatusId(client, situacao)

    await client.updateOrderStatus(blingOrderId, targetStatusId)

    await logAuditEvent({
      partnerId: order.partner_id,
      actorUserId: null,
      entityType: "order",
      entityId: orderId,
      actionType: "bling_order_status_updated",
      changeLines: [`Situação no Bling ERP atualizada para: ${situacao}`],
      source: "system",
      metadata: { blingOrderId, situacao, targetStatusId },
    })

    return { success: true }
  } catch (err: any) {
    captureError(err, {
      module: "integrations",
      action: "updateBlingOrderStatus",
      entityId: orderId,
      metadata: { provider: BLING_PROVIDER, situacao },
    })
    return { success: false, error: err?.message || "Erro ao atualizar situação no Bling" }
  }
}

/**
 * Envia atualização de estoque (balanço) de um produto ou variante da Dudit para o Bling ERP
 */
export async function syncDuditStockToBling(params: {
  partnerId: string
  productId?: string
  variantId?: string
  sku?: string
  newStock: number
  reason?: string
}): Promise<{ success: boolean; error?: string }> {
  const { partnerId, productId, variantId, sku, newStock, reason } = params
  const supabase = createAdminClient()

  const integration = await findBlingIntegration(supabase, partnerId)
  if (!integration || integration.status !== "connected") {
    return { success: false, error: "Bling ERP não conectado." }
  }

  const config = (integration.config as BlingIntegrationConfig) || {}
  if (config.sync_stock === false) {
    return { success: false, error: "Sincronização de estoque desativada." }
  }

  try {
    const client = await getValidBlingClient(partnerId)
    let targetBlingId: number | null = null

    // 1. Resolve ID do produto/variação no Bling
    // IMPORTANTE: quando variantId é informado, nunca fazer fallback para o produto pai,
    // pois isso sobrescreveria o estoque do produto pai no Bling com o saldo de uma única variação.
    if (variantId) {
      const { data: vRow } = await supabase
        .from("product_variants")
        .select("sku")
        .eq("id", variantId)
        .maybeSingle()

      const variantSku = vRow?.sku?.trim() || sku?.trim() || null
      if (variantSku) {
        const list = await client.listProducts({ codigo: variantSku, limite: 5 })
        const found = list.find(
          (p) => String(p.codigo || "").trim().toLowerCase() === variantSku.toLowerCase()
        )
        if (found?.id) targetBlingId = found.id
      }

      if (!targetBlingId) {
        return { success: false, error: "Variação não encontrada no Bling ERP." }
      }
    } else {
      if (productId) {
        const { data: pRow } = await supabase
          .from("products")
          .select("external_id, external_provider, sku")
          .eq("id", productId)
          .maybeSingle()

        if (pRow?.external_provider === BLING_PROVIDER && pRow?.external_id) {
          targetBlingId = Number(pRow.external_id)
        } else if (pRow?.sku) {
          const list = await client.listProducts({ codigo: pRow.sku, limite: 5 })
          const found = list.find(
            (p) => String(p.codigo || "").trim().toLowerCase() === pRow.sku.trim().toLowerCase()
          )
          if (found?.id) targetBlingId = found.id
        }
      }

      if (!targetBlingId && sku) {
        const list = await client.listProducts({ codigo: sku, limite: 5 })
        const found = list.find(
          (p) => String(p.codigo || "").trim().toLowerCase() === sku.trim().toLowerCase()
        )
        if (found?.id) targetBlingId = found.id
      }
    }

    if (!targetBlingId) {
      return { success: false, error: "Produto/variação não encontrado no Bling ERP." }
    }

    // 2. Resolve depósito padrão (tenta /depositos; se 403 por falta de escopo Depósitos, faz fallback via /estoques/saldos)
    let depositId = config.default_deposit_id || null
    if (!depositId) {
      try {
        const deposits = await client.listDeposits()
        const def = deposits.find((d) => d.padrao) || deposits[0]
        if (def?.id) depositId = def.id
      } catch {
        // Fallback: /estoques/saldos retorna os IDs dos depósitos vinculados ao produto sem exigir o escopo separado de Depósitos
        try {
          const balances = await client.getProductStocks([targetBlingId])
          const firstDep = balances?.[0]?.depositos?.[0]
          if (firstDep?.id) depositId = firstDep.id
        } catch { }
      }

      if (depositId) {
        await supabase
          .from("partner_integrations")
          .update({ config: { ...config, default_deposit_id: depositId } })
          .eq("id", integration.id)
      }
    }

    if (!depositId) {
      return { success: false, error: "Nenhum depósito encontrado na conta do Bling." }
    }

    await client.updateProductStock({
      produtoId: targetBlingId,
      depositoId: depositId,
      quantidade: newStock,
      operacao: "B",
      observacoes: reason || "Ajuste de estoque via Dudit",
    })

    return { success: true }
  } catch (err: any) {
    console.warn(`[BLING] Erro ao sincronizar estoque para parceiro ${partnerId}:`, err?.message)
    return { success: false, error: err?.message || "Erro ao atualizar estoque no Bling" }
  }
}

/**
 * Processa eventos de webhook enviados pelo Bling ERP v3 (estoque e NF-e)
 */
export async function processBlingWebhook(
  partnerId: string,
  rawPayload: any
): Promise<{ success: boolean; event: string; affectedCount: number; details?: any }> {
  const supabase = createAdminClient()
  const payload = typeof rawPayload === "string" ? JSON.parse(rawPayload) : rawPayload
  const event = String(payload?.event || "").toLowerCase()
  const data = payload?.data || payload
  let affectedCount = 0

  // ─── 1. Atualização de Estoque em Tempo Real ───
  const isStockPayload =
    event.startsWith("stock.") ||
    event.startsWith("virtual_stock.") ||
    data?.saldoFisicoTotal !== undefined ||
    data?.saldoVirtualTotal !== undefined ||
    data?.deposito?.saldoFisico !== undefined

  if (isStockPayload) {
    // Respeita a preferência sync_stock da integração (quando explicitamente desativada)
    try {
      const integration = await findBlingIntegration(supabase, partnerId)
      if ((integration?.config as BlingIntegrationConfig | undefined)?.sync_stock === false) {
        return { success: true, event: event || "stock.updated", affectedCount: 0, details: "sync_stock_disabled" }
      }
    } catch { }

    const prodId = data?.produto?.id ? String(data.produto.id) : null
    const physical = Math.max(0, Number(data?.saldoFisicoTotal ?? data?.deposito?.saldoFisico ?? data?.saldoFisico ?? 0))
    const virtual = Math.max(0, Number(data?.saldoVirtualTotal ?? data?.deposito?.saldoVirtual ?? data?.saldoVirtual ?? physical))
    const reserved = Math.max(0, physical - virtual)

    // Tenta resolver SKU no Bling se necessário
    let sku: string | null = data?.produto?.codigo ? String(data.produto.codigo).trim() : null
    if (!sku && prodId) {
      try {
        const client = await getValidBlingClient(partnerId)
        const prodDetail = await client.getProduct(prodId)
        sku = prodDetail?.codigo?.trim() || null
      } catch { }
    }

    const skuNorm = sku ? sku.toLowerCase() : null
    const escapedSku = sku ? sku.replace(/[\\%_]/g, "\\$&") : null

    let matchedVariant = false
    if (escapedSku && skuNorm) {
      const { data: rawMatchedVariants } = await supabase
        .from("product_variants")
        .select("id, product_id, sku, products!inner(partner_id)")
        .ilike("sku", escapedSku)
        .eq("products.partner_id", partnerId)

      const matchedVariants = (rawMatchedVariants || []).filter(
        (v: any) => !v?.sku || String(v.sku).trim().toLowerCase() === skuNorm
      )

      if (matchedVariants.length > 0) {
        matchedVariant = true
        for (const variant of matchedVariants) {
          await supabase
            .from("product_variants")
            .update({
              stock_quantity: physical,
              stock_reserved: reserved,
              updated_at: new Date().toISOString(),
            })
            .eq("id", variant.id)

          const { data: allVars } = await supabase
            .from("product_variants")
            .select("stock_quantity, stock_reserved")
            .eq("product_id", variant.product_id)

          const totalParentStock = (allVars || []).reduce((acc: number, v: any) => acc + Math.max(0, Number(v.stock_quantity || 0)), 0)
          const totalParentReserved = (allVars || []).reduce((acc: number, v: any) => acc + Math.max(0, Number(v.stock_reserved || 0)), 0)

          await supabase
            .from("products")
            .update({
              stock_quantity: totalParentStock,
              stock_reserved: totalParentReserved,
              last_external_sync_at: new Date().toISOString(),
            })
            .eq("id", variant.product_id)

          try {
            const { invalidateProductCache } = await import("@/lib/cache/invalidation")
            await invalidateProductCache(variant.product_id, partnerId, "update", { silent: true })
          } catch { }

          affectedCount++
        }
      }
    }

    if (!matchedVariant && (prodId || sku)) {
      const matchedMap = new Map<string, { id: string }>()

      if (prodId) {
        const { data: byExt } = await supabase
          .from("products")
          .select("id, external_provider")
          .eq("partner_id", partnerId)
          .is("deleted_at", null)
          .eq("external_id", prodId)

        for (const p of byExt || []) {
          if (!p.external_provider || p.external_provider === BLING_PROVIDER) {
            matchedMap.set(p.id, { id: p.id })
          }
        }
      }

      if (escapedSku && skuNorm) {
        const { data: bySku } = await supabase
          .from("products")
          .select("id, sku")
          .eq("partner_id", partnerId)
          .is("deleted_at", null)
          .ilike("sku", escapedSku)

        for (const p of bySku || []) {
          if (!p?.sku || String(p.sku).trim().toLowerCase() === skuNorm) {
            matchedMap.set(p.id, { id: p.id })
          }
        }
      }

      for (const prod of matchedMap.values()) {
        await supabase
          .from("products")
          .update({
            stock_quantity: physical,
            stock_reserved: reserved,
            last_external_sync_at: new Date().toISOString(),
          })
          .eq("id", prod.id)

        try {
          const { invalidateProductCache } = await import("@/lib/cache/invalidation")
          await invalidateProductCache(prod.id, partnerId, "update", { silent: true })
        } catch { }

        affectedCount++
      }
    }

    return { success: true, event: event || "stock.updated", affectedCount }
  }

  // ─── 2. Nota Fiscal Eletrônica (NF-e) Autorizada ───
  if (event.startsWith("invoice.") || event.includes("nfe")) {
    const nfeId = data?.id
    if (nfeId) {
      try {
        const client = await getValidBlingClient(partnerId)
        const nfe = await client.getNfe(nfeId)
        const orderRef = nfe?.numeroPedidoLoja ? String(nfe.numeroPedidoLoja).trim() : null
        const danfeUrl = nfe?.linkPDF || nfe?.linkDanfe || null

        if (orderRef) {
          const { data: orderRow } = await supabase
            .from("orders")
            .select("id, order_number")
            .eq("partner_id", partnerId)
            .or(`order_number.eq.${orderRef},external_order_id.eq.${orderRef}`)
            .maybeSingle()

          if (orderRow?.id) {
            const nfeNumber = nfe?.numero ? String(nfe.numero).trim() : String(nfeId)
            const nfeSeries = nfe?.serie ? String(nfe.serie).trim() : "1"
            const nfeAccessKey = nfe?.chaveAcesso ? String(nfe.chaveAcesso).replace(/\D/g, "") : null

            await supabase
              .from("orders")
              .update({
                nfe_number: nfeNumber,
                nfe_series: nfeSeries,
                nfe_access_key: nfeAccessKey,
                nfe_issued_at: nfe?.dataEmissao || new Date().toISOString(),
                fiscal_document_type: "nfe",
                updated_at: new Date().toISOString(),
              })
              .eq("id", orderRow.id)

            if (danfeUrl) {
              const danfeFileName = `DANFE-NF-${nfeNumber}.pdf`
              const { data: existingDanfe } = await supabase
                .from("order_attachments")
                .select("id")
                .eq("order_id", orderRow.id)
                .or(`file_name.eq.${danfeFileName},file_key.eq.${danfeUrl}`)
                .maybeSingle()

              if (!existingDanfe) {
                let finalDanfeKey = danfeUrl
                let danfeSize: number | null = null

                try {
                  const res = await fetch(danfeUrl, { signal: AbortSignal.timeout(15000) })
                  if (res.ok) {
                    const buffer = Buffer.from(await res.arrayBuffer())
                    danfeSize = buffer.length
                    const r2Key = `orders/attachments/${orderRow.id}/${danfeFileName}`
                    const { uploadBufferToR2 } = await import("@/lib/r2/server")
                    await uploadBufferToR2({
                      buffer,
                      key: r2Key,
                      contentType: "application/pdf",
                    })
                    finalDanfeKey = r2Key
                  }
                } catch (fetchErr) {
                  console.warn("[bling-integration] Falha ao salvar DANFE no R2 (dudit-private), usando URL externa:", fetchErr)
                }

                await supabase.from("order_attachments").insert({
                  order_id: orderRow.id,
                  file_name: danfeFileName,
                  file_key: finalDanfeKey,
                  file_type: "application/pdf",
                  file_size: danfeSize,
                })
              }
            }

            await logAuditEvent({
              partnerId,
              actorUserId: null,
              entityType: "order",
              entityId: orderRow.id,
              actionType: "bling_nfe_received",
              changeLines: [`NF-e Nº ${nfeNumber} autorizada no Bling ERP e anexada ao pedido.`],
              source: "system",
              metadata: { nfeId, danfeUrl, chaveAcesso: nfeAccessKey },
            })
            affectedCount++
          }
        }
      } catch (nfeErr: any) {
        console.warn("[BLING] Erro ao processar NF-e via webhook:", nfeErr?.message)
      }
    }
    return { success: true, event: event || "invoice.updated", affectedCount }
  }

  return { success: true, event: event || "ignored", affectedCount: 0 }
}
