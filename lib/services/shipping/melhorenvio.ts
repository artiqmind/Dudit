import { createHmac, timingSafeEqual } from "crypto"

export type MelhorEnvioEnvironment = "sandbox" | "production"

/**
 * Feature flag global para habilitar/ocultar a integração do Melhor Envio.
 * Mantém todo o código pronto e seguro; para reativar, defina
 * NEXT_PUBLIC_ENABLE_MELHOR_ENVIO=true nas variáveis de ambiente.
 */
export function isMelhorEnvioEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_MELHOR_ENVIO === "true"
}

const MELHOR_ENVIO_ENV_URLS: Record<MelhorEnvioEnvironment, string> = {
  sandbox: "https://sandbox.melhorenvio.com.br",
  production: "https://melhorenvio.com.br",
}

export function melhorEnvioBaseUrl(environment?: MelhorEnvioEnvironment): string {
  if (process.env.MELHOR_ENVIO_BASE_URL) {
    return process.env.MELHOR_ENVIO_BASE_URL.replace(/\/+$/, "")
  }
  if (environment === "sandbox" || environment === "production") {
    return MELHOR_ENVIO_ENV_URLS[environment]
  }
  return MELHOR_ENVIO_ENV_URLS[process.env.NODE_ENV === "production" ? "production" : "sandbox"]
}

export const MELHOR_ENVIO_USER_AGENT = (email?: string) => {
  const contact = email?.trim() || process.env.MELHOR_ENVIO_CONTACT_EMAIL?.trim() || "suporte@dudit.com.br"
  return `Dudit (${contact})`
}

export const MELHOR_ENVIO_OAUTH_SCOPES = [
  "cart-read",
  "cart-write",
  "orders-read",
  "shipping-calculate",
  "shipping-cancel",
  "shipping-checkout",
  "shipping-companies",
  "shipping-generate",
  "shipping-preview",
  "shipping-print",
  "shipping-share",
  "shipping-tracking",
  "transactions-read",
  "users-read",
].join(" ")

export type MelhorEnvioServiceId = number

export const MELHOR_ENVIO_SERVICE_LABELS: Record<number, string> = {
  1: "PAC",
  2: "SEDEX",
  3: "Jadlog .Package",
  4: "Jadlog .Com",
  15: "Azul Amanhã",
  16: "Azul e-commerce",
  17: "Mini Envios",
  22: "Buslog Rodoviário",
  27: "Loggi Express",
  28: "Loggi Coleta",
  31: "Loggi Ponto",
  32: "J&T Express",
}

export const MELHOR_ENVIO_DEFAULT_SERVICES: number[] = [1, 2, 3, 4, 17, 27, 31]

export function buildMelhorEnvioTrackingUrl(
  serviceNameOrId: string | number | null | undefined,
  tracking: string | null | undefined,
): string | null {
  const code = String(tracking ?? "").trim()
  if (!code) return null

  const normalized = String(serviceNameOrId ?? "").toLowerCase()
  if (
    normalized === "1" ||
    normalized === "2" ||
    normalized === "17" ||
    /\bpac\b/.test(normalized) ||
    /\bsedex\b/.test(normalized) ||
    normalized.includes("mini envios") ||
    normalized.includes("correios")
  ) {
    return `https://rastreamento.correios.com.br/app/index.php?objeto=${encodeURIComponent(code)}`
  }

  return `https://www.melhorrastreio.com.br/rastreio/${encodeURIComponent(code)}`
}

export interface MelhorEnvioTokenResponse {
  token_type: string
  expires_in: number
  access_token: string
  refresh_token: string
}

export interface MelhorEnvioUserInfo {
  id: string
  firstname?: string
  lastname?: string
  name: string
  email: string
  document?: string
  balance?: number
}

export interface MelhorEnvioQuote {
  id: number
  name: string
  price?: string | number | null
  custom_price?: string | number | null
  discount?: string | number | null
  currency?: string
  delivery_time?: number | null
  delivery_range?: {
    min?: number | null
    max?: number | null
  } | null
  custom_delivery_time?: number | null
  custom_delivery_range?: {
    min?: number | null
    max?: number | null
  } | null
  company?: {
    id?: number
    name?: string
    picture?: string
  } | null
  error?: string | null
}

export interface MelhorEnvioQuoteParams {
  fromPostalCode: string
  toPostalCode: string
  services?: number[]
  package?: {
    height: number
    width: number
    length: number
    weight: number
  }
  volumes?: Array<{
    height: number
    width: number
    length: number
    weight: number
  }>
  options?: {
    insurance_value?: number
    receipt?: boolean
    own_hand?: boolean
  }
}

export interface MelhorEnvioCartAddress {
  name: string
  phone?: string
  email?: string
  document?: string
  company_document?: string
  state_register?: string
  address: string
  complement?: string
  number?: string
  district: string
  city: string
  state_abbreviation: string
  postal_code: string
  note?: string
}

export interface MelhorEnvioCartParams {
  service: number
  agency?: number | null
  from: MelhorEnvioCartAddress
  to: MelhorEnvioCartAddress
  products: Array<{
    name: string
    quantity: number
    unitary_value: number
  }>
  volumes: Array<{
    height: number
    width: number
    length: number
    weight: number
  }>
  options?: {
    insurance_value?: number
    receipt?: boolean
    own_hand?: boolean
    reverse?: boolean
    non_commercial?: boolean
    invoice?: {
      key: string
    }
    platform?: string
    tags?: Array<{ tag: string; url?: string }>
  }
}

export interface MelhorEnvioCartOrder {
  id: string
  protocol?: string
  service?: number
  price: number
  status: string
  tracking?: string | null
}

export interface MelhorEnvioCheckoutResult {
  success: boolean
  purchase?: {
    id?: string
    status?: string
    total?: number
    orders?: Array<{
      id: string
      status?: string
      tracking?: string | null
      service_id?: number
    }>
  }
  orders?: Array<{
    id: string
    status?: string
    tracking?: string | null
  }>
}

export interface MelhorEnvioOrderInfo {
  id: string
  protocol?: string
  status: string
  price?: number | string
  discount?: number | string
  service_id?: number
  service?: {
    id?: number
    name?: string
    company?: {
      id?: number
      name?: string
    }
  }
  tracking?: string | null
  self_tracking?: string | null
  created_at?: string | null
  paid_at?: string | null
  generated_at?: string | null
  posted_at?: string | null
  delivered_at?: string | null
  canceled_at?: string | null
  expired_at?: string | null
}

export interface MelhorEnvioTrackingEntry {
  id?: string
  protocol?: string
  status?: string
  tracking?: string | null
  tracker?: string | null
  melhorenvio_tracking?: string | null
  url?: string | null
  created_at?: string | null
  paid_at?: string | null
  generated_at?: string | null
  posted_at?: string | null
  delivered_at?: string | null
  canceled_at?: string | null
  expired_at?: string | null
}

export class MelhorEnvioApiError extends Error {
  status: number
  detail: unknown

  constructor(message: string, status: number, detail?: unknown) {
    super(message)
    this.name = "MelhorEnvioApiError"
    this.status = status
    this.detail = detail
  }
}

function extractMelhorEnvioErrorMessage(data: any, fallback: string): string {
  if (!data) return fallback
  if (typeof data === "string" && data.trim()) return data.trim()
  if (typeof data.error === "string" && data.error.trim()) return data.error.trim()
  if (typeof data.message === "string" && data.message.trim()) {
    if (data.errors && typeof data.errors === "object") {
      const firstErrors = Object.entries(data.errors)
        .slice(0, 3)
        .map(([field, msgs]) => {
          const text = Array.isArray(msgs) ? msgs.join(", ") : String(msgs)
          return `${field}: ${text}`
        })
        .join("; ")
      if (firstErrors) return `${data.message} (${firstErrors})`
    }
    return data.message.trim()
  }
  if (data.errors && typeof data.errors === "object") {
    const firstErrors = Object.entries(data.errors)
      .slice(0, 3)
      .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(", ") : String(msgs)}`)
      .join("; ")
    if (firstErrors) return firstErrors
  }
  return fallback
}

export function buildMelhorEnvioAuthorizeUrl(params: {
  clientId: string
  redirectUri: string
  state: string
  environment?: MelhorEnvioEnvironment
  scopes?: string
}): string {
  const base = melhorEnvioBaseUrl(params.environment)
  const url = new URL(`${base}/oauth/authorize`)
  url.searchParams.set("client_id", params.clientId)
  url.searchParams.set("redirect_uri", params.redirectUri)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("state", params.state)
  url.searchParams.set("scope", params.scopes || MELHOR_ENVIO_OAUTH_SCOPES)
  return url.toString()
}

export async function exchangeMelhorEnvioAuthCode(params: {
  clientId: string
  clientSecret: string
  redirectUri: string
  code: string
  environment?: MelhorEnvioEnvironment
}): Promise<MelhorEnvioTokenResponse> {
  const base = melhorEnvioBaseUrl(params.environment)
  const res = await fetch(`${base}/oauth/token`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": MELHOR_ENVIO_USER_AGENT(),
    },
    body: JSON.stringify({
      grant_type: "authorization_code",
      client_id: params.clientId,
      client_secret: params.clientSecret,
      redirect_uri: params.redirectUri,
      code: params.code,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.access_token) {
    throw new MelhorEnvioApiError(
      extractMelhorEnvioErrorMessage(data, `Falha ao trocar código OAuth do Melhor Envio (HTTP ${res.status}).`),
      res.status,
      data,
    )
  }

  return data as MelhorEnvioTokenResponse
}

export async function refreshMelhorEnvioAccessToken(params: {
  clientId: string
  clientSecret: string
  refreshToken: string
  environment?: MelhorEnvioEnvironment
}): Promise<MelhorEnvioTokenResponse> {
  const base = melhorEnvioBaseUrl(params.environment)
  const res = await fetch(`${base}/oauth/token`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": MELHOR_ENVIO_USER_AGENT(),
    },
    body: JSON.stringify({
      grant_type: "refresh_token",
      client_id: params.clientId,
      client_secret: params.clientSecret,
      refresh_token: params.refreshToken,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  })

  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.access_token) {
    throw new MelhorEnvioApiError(
      extractMelhorEnvioErrorMessage(data, `Falha ao renovar token OAuth do Melhor Envio (HTTP ${res.status}).`),
      res.status,
      data,
    )
  }

  return data as MelhorEnvioTokenResponse
}

/**
 * Valida a assinatura HMAC-SHA256 do header `X-ME-Signature` enviado pelo Melhor Envio.
 * Suporta comparação constant-time tanto em base64 quanto em hexadecimal.
 */
export function verifyMelhorEnvioWebhookSignature(
  rawBody: string,
  signature: string,
  secret: string,
): boolean {
  const cleanSig = String(signature || "").trim()
  const cleanSecret = String(secret || "").trim()
  if (!cleanSig || !cleanSecret) return false

  const hmacHex = createHmac("sha256", cleanSecret).update(rawBody, "utf8").digest("hex")
  const hmacBase64 = createHmac("sha256", cleanSecret).update(rawBody, "utf8").digest("base64")

  const sigBuf = Buffer.from(cleanSig, "utf8")
  for (const expected of [hmacBase64, hmacHex]) {
    const expBuf = Buffer.from(expected, "utf8")
    if (sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf)) {
      return true
    }
  }
  return false
}

export function createMelhorEnvioClient(
  accessToken: string,
  contactEmail?: string,
  environment?: MelhorEnvioEnvironment,
) {
  const base = melhorEnvioBaseUrl(environment)
  const userAgent = MELHOR_ENVIO_USER_AGENT(contactEmail)

  async function request<T>(
    method: "GET" | "POST" | "DELETE",
    path: string,
    body?: unknown,
    timeoutMs = 15_000,
  ): Promise<T> {
    const url = `${base}/api/v2${path}`
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      "User-Agent": userAgent,
    }
    if (body !== undefined) {
      headers["Content-Type"] = "application/json"
    }

    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    })

    const text = await res.text()
    let data: any = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        data = text
      }
    }

    if (!res.ok) {
      throw new MelhorEnvioApiError(
        extractMelhorEnvioErrorMessage(data, `Melhor Envio retornou HTTP ${res.status}`),
        res.status,
        data,
      )
    }

    return data as T
  }

  return {
    async getBalance(timeoutMs?: number): Promise<{ balance: number }> {
      const data = await request<any>("GET", "/me/balance", undefined, timeoutMs)
      return { balance: Number(data?.balance ?? 0) }
    },

    async getUserInfo(timeoutMs?: number): Promise<MelhorEnvioUserInfo> {
      const [me, balanceRes] = await Promise.all([
        request<any>("GET", "/me", undefined, timeoutMs),
        request<any>("GET", "/me/balance", undefined, timeoutMs).catch(() => ({ balance: undefined })),
      ])

      const fullName = [me?.firstname, me?.lastname].filter(Boolean).join(" ").trim() || me?.name || ""
      return {
        id: String(me?.id || ""),
        firstname: me?.firstname,
        lastname: me?.lastname,
        name: fullName,
        email: String(me?.email || ""),
        document: me?.document ? String(me.document) : undefined,
        balance: balanceRes?.balance != null ? Number(balanceRes.balance) : undefined,
      }
    },

    async calculateFreight(params: MelhorEnvioQuoteParams, timeoutMs = 12_000): Promise<MelhorEnvioQuote[]> {
      const payload: Record<string, unknown> = {
        from: { postal_code: params.fromPostalCode.replace(/\D/g, "") },
        to: { postal_code: params.toPostalCode.replace(/\D/g, "") },
      }

      if (params.volumes && params.volumes.length > 0) {
        payload.volumes = params.volumes
      } else if (params.package) {
        payload.package = params.package
      }

      if (params.options) {
        payload.options = {
          receipt: Boolean(params.options.receipt),
          own_hand: Boolean(params.options.own_hand),
          ...(Number(params.options.insurance_value || 0) > 0
            ? { insurance_value: Number(params.options.insurance_value) }
            : {}),
        }
      }

      if (params.services && params.services.length > 0) {
        payload.services = params.services.join(",")
      }

      const data = await request<MelhorEnvioQuote[] | MelhorEnvioQuote>(
        "POST",
        "/me/shipment/calculate",
        payload,
        timeoutMs,
      )
      return Array.isArray(data) ? data : data ? [data] : []
    },

    async addToCart(params: MelhorEnvioCartParams, timeoutMs = 15_000): Promise<MelhorEnvioCartOrder> {
      const data = await request<any>("POST", "/me/cart", params, timeoutMs)
      return {
        id: String(data?.id || ""),
        protocol: data?.protocol ? String(data.protocol) : undefined,
        service: data?.service != null ? Number(data.service) : params.service,
        price: Number(data?.custom_price ?? data?.price ?? 0),
        status: String(data?.status || "pending"),
        tracking: data?.tracking ? String(data.tracking) : null,
      }
    },

    async checkoutOrders(orderIds: string[], timeoutMs = 20_000): Promise<MelhorEnvioCheckoutResult> {
      const data = await request<any>("POST", "/me/shipment/checkout", { orders: orderIds }, timeoutMs)
      const purchaseOrders = Array.isArray(data?.purchase?.orders) ? data.purchase.orders : []
      const rootOrders = Array.isArray(data?.orders) ? data.orders : []
      const orders = purchaseOrders.length > 0 ? purchaseOrders : rootOrders
      const paid =
        data?.purchase?.status === "paid" ||
        data?.purchase?.status === "released" ||
        orders.length > 0

      return {
        success: Boolean(paid),
        purchase: data?.purchase,
        orders,
      }
    },

    async generateLabels(orderIds: string[], timeoutMs = 15_000): Promise<Record<string, any>> {
      return request<Record<string, any>>("POST", "/me/shipment/generate", { orders: orderIds }, timeoutMs)
    },

    async getLabelPrintUrl(
      orderIds: string[],
      mode: "public" | "private" = "public",
      timeoutMs = 15_000,
    ): Promise<{ url: string }> {
      const data = await request<any>(
        "POST",
        "/me/shipment/print",
        { mode, orders: orderIds },
        timeoutMs,
      )
      if (!data?.url) {
        throw new MelhorEnvioApiError("URL de impressão não retornada pelo Melhor Envio.", 502, data)
      }
      return { url: String(data.url) }
    },

    async cancelOrder(orderId: string, description: string, timeoutMs = 15_000): Promise<Record<string, any>> {
      return request<Record<string, any>>(
        "POST",
        "/me/shipment/cancel",
        {
          order: {
            id: orderId,
            reason_id: "2",
            description: description || "Cancelamento solicitado pela loja",
          },
        },
        timeoutMs,
      )
    },

    async getOrderInfo(orderId: string, timeoutMs = 15_000): Promise<MelhorEnvioOrderInfo> {
      return request<MelhorEnvioOrderInfo>("GET", `/me/orders/${encodeURIComponent(orderId)}`, undefined, timeoutMs)
    },

    async trackOrders(
      orderIds: string[],
      timeoutMs = 15_000,
    ): Promise<Record<string, MelhorEnvioTrackingEntry>> {
      return request<Record<string, MelhorEnvioTrackingEntry>>(
        "POST",
        "/me/shipment/tracking",
        { orders: orderIds },
        timeoutMs,
      )
    },
  }
}

export type MelhorEnvioClient = ReturnType<typeof createMelhorEnvioClient>
