import { NextResponse, type NextRequest } from "next/server"

/**
 * GET /api/v1/openapi.json
 *
 * Public OpenAPI 3.1 specification for the Dudit Public API v1.
 */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin

  const spec = {
    openapi: "3.1.0",
    info: {
      title: "Dudit Public API",
      version: "1.1.0",
      description:
        "API pública da Dudit para conectar qualquer ERP, PDV, hub ou automação: teste de conexão (/ping), catálogo completo (listar, criar e editar produtos), atualização de estoque e preços em lote por SKU/EAN, leitura e atualização de status/rastreio de pedidos e webhooks assinados com HMAC-SHA256.",
    },
    servers: [{ url: `${origin}/api/v1` }],
    security: [{ BearerAuth: [] }, { ApiKeyHeader: [] }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Chave gerada em Configurações > Integrações > API da Dudit (formato ddt_live_...).",
        },
        ApiKeyHeader: {
          type: "apiKey",
          in: "header",
          name: "X-API-Key",
        },
      },
    },
    paths: {
      "/ping": {
        get: {
          summary: "Testar conexão e validar chave",
          description: "Verifica se a chave está ativa e retorna o partner_id e escopos concedidos.",
          responses: {
            "200": { description: "{ ok: true, pong: true, partner_id, scopes, server_time }" },
            "401": { description: "Chave ausente, inválida ou revogada." },
          },
        },
      },
      "/inventory/batch": {
        post: {
          summary: "Atualizar estoque e preços em lote",
          description:
            "Atualiza saldo de estoque e/ou preços de até 500 produtos ou variações por requisição usando sku, gtin/ean, product_id ou variant_id. Não altera nome, descrição ou fotos.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["items"],
                  properties: {
                    items: {
                      type: "array",
                      maxItems: 500,
                      items: {
                        type: "object",
                        properties: {
                          sku: { type: "string" },
                          gtin: { type: "string", description: "Código de barras EAN/GTIN" },
                          ean: { type: "string", description: "Alias para gtin" },
                          product_id: { type: "string", format: "uuid" },
                          variant_id: { type: "string", format: "uuid" },
                          stock_quantity: { type: "integer", minimum: 0 },
                          price: { type: "number", minimum: 0 },
                          promotional_price: { type: ["number", "null"], minimum: 0 },
                        },
                      },
                    },
                  },
                },
                example: {
                  items: [
                    { sku: "CAM-PRETA-M", stock_quantity: 12, price: 89.9 },
                    { ean: "7891234567890", stock_quantity: 5 },
                  ],
                },
              },
            },
          },
          responses: {
            "200": { description: "Resumo dos itens atualizados, inalterados, não encontrados e erros." },
            "400": { description: "Payload inválido ou acima de 500 itens." },
            "401": { description: "Chave ausente ou inválida." },
            "403": { description: "Escopo inventory:write ausente ou loja inativa." },
            "429": { description: "Limite de requisições excedido (120 req/min)." },
          },
        },
      },
      "/products": {
        get: {
          summary: "Listar produtos e variações",
          parameters: [
            { name: "page", in: "query", schema: { type: "integer", default: 1 } },
            { name: "limit", in: "query", schema: { type: "integer", default: 50, maximum: 200 } },
            { name: "sku", in: "query", schema: { type: "string" } },
            { name: "gtin", in: "query", schema: { type: "string" } },
            { name: "updated_since", in: "query", schema: { type: "string", format: "date-time" } },
          ],
          responses: {
            "200": { description: "Lista paginada de produtos com SKU, GTIN, preço, estoque e variações." },
          },
        },
        post: {
          summary: "Criar produto (escopo products:write)",
          description: "Cadastra um novo produto (com variações opcionais) diretamente via API.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["name", "price"],
                  properties: {
                    name: { type: "string", maxLength: 150 },
                    price: { type: "number", minimum: 0 },
                    promotional_price: { type: ["number", "null"], minimum: 0 },
                    cost_price: { type: ["number", "null"], minimum: 0 },
                    stock_quantity: { type: "integer", minimum: 0, default: 0 },
                    sku: { type: "string" },
                    gtin: { type: "string" },
                    ean: { type: "string" },
                    description: { type: "string" },
                    status: { type: "string", enum: ["ativo", "inativo", "rascunho"], default: "ativo" },
                    show_in_marketplace: { type: "boolean", default: true },
                    images: { type: "array", items: { type: "string", format: "uri" } },
                    variants: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          name: { type: "string" },
                          sku: { type: "string" },
                          price: { type: "number" },
                          stock_quantity: { type: "integer" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            "201": { description: "Produto criado com sucesso." },
          },
        },
      },
      "/products/{id}": {
        get: {
          summary: "Consultar produto por ID",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: { "200": { description: "Detalhes do produto e variações." } },
        },
        patch: {
          summary: "Atualizar produto por ID (escopo products:write)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: { "200": { description: "Produto atualizado." } },
        },
      },
      "/orders": {
        get: {
          summary: "Listar pedidos da loja",
          parameters: [
            { name: "page", in: "query", schema: { type: "integer", default: 1 } },
            { name: "limit", in: "query", schema: { type: "integer", default: 50, maximum: 100 } },
            { name: "status", in: "query", schema: { type: "string" } },
            { name: "since", in: "query", schema: { type: "string", format: "date-time" } },
          ],
          responses: {
            "200": { description: "Lista paginada de pedidos com itens (SKU e GTIN)." },
          },
        },
      },
      "/orders/{id}/status": {
        patch: {
          summary: "Atualizar status e rastreio do pedido (escopo orders:write)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["status"],
                  properties: {
                    status: {
                      type: "string",
                      enum: [
                        "not_sent",
                        "preparing",
                        "accepted",
                        "pickup_available",
                        "sent",
                        "shipped",
                        "delivered",
                        "delivery_failed",
                        "cancelled",
                      ],
                    },
                    tracking_code: { type: "string" },
                    tracking_url: { type: "string", format: "uri" },
                    carrier: { type: "string" },
                    note: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Status do pedido atualizado." } },
        },
      },
    },
    "x-webhooks": {
      events: ["order.created", "order.status_updated", "order.cancelled", "webhook.test"],
      headers: {
        "X-Dudit-Event": "Nome do evento disparado",
        "X-Dudit-Delivery": "UUID único da entrega",
        "X-Dudit-Timestamp": "Unix timestamp em segundos",
        "X-Dudit-Signature": "sha256=HMAC_SHA256(secret, `${timestamp}.${rawBody}`)",
      },
    },
  }

  return NextResponse.json(spec, {
    status: 200,
    headers: {
      "Cache-Control": "public, max-age=300",
    },
  })
}
