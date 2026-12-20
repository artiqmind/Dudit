import { describe, it, expect, vi, afterEach } from "vitest"
import { createHmac } from "crypto"
import {
  buildMelhorEnvioAuthorizeUrl,
  buildMelhorEnvioTrackingUrl,
  createMelhorEnvioClient,
  verifyMelhorEnvioWebhookSignature,
  MelhorEnvioApiError,
} from "./melhorenvio"
import {
  buildCarrierOptionDedupeKey,
  deduplicateCarrierOptions,
  type CarrierFreightOption,
} from "./carrier-checkout"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("verifyMelhorEnvioWebhookSignature", () => {
  const secret = "test-client-secret-123"
  const payload = JSON.stringify({ event: "order.posted", data: { id: "abc-123", status: "posted" } })

  it("valida assinatura HMAC-SHA256 em hexadecimal", () => {
    const hexSig = createHmac("sha256", secret).update(payload, "utf8").digest("hex")
    expect(verifyMelhorEnvioWebhookSignature(payload, hexSig, secret)).toBe(true)
  })

  it("valida assinatura HMAC-SHA256 em base64", () => {
    const b64Sig = createHmac("sha256", secret).update(payload, "utf8").digest("base64")
    expect(verifyMelhorEnvioWebhookSignature(payload, b64Sig, secret)).toBe(true)
  })

  it("rejeita assinatura inválida, payload adulterado ou secret vazio", () => {
    const hexSig = createHmac("sha256", secret).update(payload, "utf8").digest("hex")
    expect(verifyMelhorEnvioWebhookSignature(`${payload} `, hexSig, secret)).toBe(false)
    expect(verifyMelhorEnvioWebhookSignature(payload, "invalid-sig", secret)).toBe(false)
    expect(verifyMelhorEnvioWebhookSignature(payload, hexSig, "")).toBe(false)
    expect(verifyMelhorEnvioWebhookSignature(payload, "", secret)).toBe(false)
  })
})

describe("buildMelhorEnvioAuthorizeUrl", () => {
  it("monta URL de autorização para produção e sandbox com escopos e state", () => {
    const prodUrl = new URL(
      buildMelhorEnvioAuthorizeUrl({
        clientId: "999",
        redirectUri: "https://dudit.com.br/api/integrations/melhor-envio/oauth/callback",
        state: "signed-state",
        environment: "production",
      }),
    )
    expect(prodUrl.origin).toBe("https://melhorenvio.com.br")
    expect(prodUrl.pathname).toBe("/oauth/authorize")
    expect(prodUrl.searchParams.get("client_id")).toBe("999")
    expect(prodUrl.searchParams.get("response_type")).toBe("code")
    expect(prodUrl.searchParams.get("state")).toBe("signed-state")
    expect(prodUrl.searchParams.get("scope")).toContain("shipping-calculate")
    expect(prodUrl.searchParams.get("scope")).toContain("shipping-checkout")

    const sandboxUrl = new URL(
      buildMelhorEnvioAuthorizeUrl({
        clientId: "123",
        redirectUri: "https://dudit.com.br/api/integrations/melhor-envio/oauth/callback",
        state: "sandbox-state",
        environment: "sandbox",
      }),
    )
    expect(sandboxUrl.origin).toBe("https://sandbox.melhorenvio.com.br")
  })
})

describe("buildMelhorEnvioTrackingUrl", () => {
  it("usa URL oficial dos Correios para PAC/SEDEX/Mini Envios e Melhor Rastreio para demais transportadoras", () => {
    expect(buildMelhorEnvioTrackingUrl("PAC", "AA123456785BR")).toBe(
      "https://rastreamento.correios.com.br/app/index.php?objeto=AA123456785BR",
    )
    expect(buildMelhorEnvioTrackingUrl(2, "SS123456785BR")).toBe(
      "https://rastreamento.correios.com.br/app/index.php?objeto=SS123456785BR",
    )
    expect(buildMelhorEnvioTrackingUrl("Jadlog .Package", "JD987654321")).toBe(
      "https://www.melhorrastreio.com.br/rastreio/JD987654321",
    )
    expect(buildMelhorEnvioTrackingUrl("PAC", "")).toBeNull()
  })
})

describe("createMelhorEnvioClient", () => {
  it("envia User-Agent e Bearer token obrigatórios e trata payloads de cotação e cancelamento", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            id: 1,
            name: "PAC",
            price: "21.50",
            delivery_time: 6,
            company: { id: 1, name: "Correios" },
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    )

    const client = createMelhorEnvioClient("tok_123", "loja@dudit.com.br", "sandbox")
    const quotes = await client.calculateFreight({
      fromPostalCode: "01001-000",
      toPostalCode: "20040-002",
      services: [1, 2],
      package: { height: 10, width: 10, length: 15, weight: 0.5 },
    })

    expect(quotes).toHaveLength(1)
    expect(quotes[0].name).toBe("PAC")
    const [calcUrl, calcInit] = fetchMock.mock.calls[0]
    expect(calcUrl).toBe("https://sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate")
    expect((calcInit?.headers as Record<string, string>)["Authorization"]).toBe("Bearer tok_123")
    expect((calcInit?.headers as Record<string, string>)["User-Agent"]).toBe("Dudit (loja@dudit.com.br)")
    expect(JSON.parse(String(calcInit?.body))).toMatchObject({
      from: { postal_code: "01001000" },
      to: { postal_code: "20040002" },
      services: "1,2",
    })

    // Testa cancelamento usando wrapper singular `order`
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ "lbl-1": { canceled: true } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    )

    await client.cancelOrder("lbl-1", "Desistência do cliente")
    const [cancelUrl, cancelInit] = fetchMock.mock.calls[1]
    expect(cancelUrl).toBe("https://sandbox.melhorenvio.com.br/api/v2/me/shipment/cancel")
    expect(JSON.parse(String(cancelInit?.body))).toEqual({
      order: {
        id: "lbl-1",
        reason_id: "2",
        description: "Desistência do cliente",
      },
    })
  })

  it("lança MelhorEnvioApiError formatando erros de validação da API", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: "The given data was invalid.",
          errors: { "to.postal_code": ["CEP inválido"] },
        }),
        { status: 422, headers: { "Content-Type": "application/json" } },
      ),
    )

    const client = createMelhorEnvioClient("tok_123", "loja@dudit.com.br", "production")
    await expect(
      client.calculateFreight({ fromPostalCode: "01001000", toPostalCode: "00000000" }),
    ).rejects.toThrow(MelhorEnvioApiError)
  })
})

describe("deduplicateCarrierOptions (multi-provider SuperFrete + Melhor Envio)", () => {
  it("deduplica serviços equivalentes mantendo a menor tarifa e desempata por prazo menor", () => {
    const options: CarrierFreightOption[] = [
      {
        serviceId: 1,
        serviceName: "PAC",
        price: 24.9,
        deliveryMinDays: 6,
        deliveryMaxDays: 8,
        companyName: "Correios",
        providerSlug: "superfrete",
      },
      {
        serviceId: 1,
        serviceName: "PAC",
        price: 21.4,
        deliveryMinDays: 6,
        deliveryMaxDays: 8,
        companyName: "Correios",
        providerSlug: "melhor_envio",
      },
      {
        serviceId: 2,
        serviceName: "SEDEX",
        price: 35.0,
        deliveryMinDays: 3,
        deliveryMaxDays: 4,
        companyName: "Correios",
        providerSlug: "melhor_envio",
      },
      {
        serviceId: 2,
        serviceName: "SEDEX",
        price: 35.0,
        deliveryMinDays: 1,
        deliveryMaxDays: 2,
        companyName: "Correios",
        providerSlug: "superfrete",
      },
      {
        serviceId: 16,
        serviceName: "Azul e-commerce",
        price: 29.5,
        deliveryMinDays: 3,
        deliveryMaxDays: 5,
        companyName: "Azul Cargo Express",
        providerSlug: "melhor_envio",
      },
    ]

    expect(buildCarrierOptionDedupeKey(options[0])).toBe("correios:pac")
    expect(buildCarrierOptionDedupeKey(options[1])).toBe("correios:pac")

    const deduped = deduplicateCarrierOptions(options)
    expect(deduped).toHaveLength(3)
    // Ordenado por preço crescente
    expect(deduped[0]).toMatchObject({ serviceName: "PAC", price: 21.4, providerSlug: "melhor_envio" })
    expect(deduped[1]).toMatchObject({ serviceName: "Azul e-commerce", price: 29.5, providerSlug: "melhor_envio" })
    // Empate de preço no SEDEX → vence o prazo mais rápido (SuperFrete 1-2 dias)
    expect(deduped[2]).toMatchObject({ serviceName: "SEDEX", price: 35.0, providerSlug: "superfrete" })
  })
})
