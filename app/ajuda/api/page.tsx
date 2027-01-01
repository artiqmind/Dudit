import type { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "API Pública da Dudit (v1) — Documentação para Desenvolvedores e ERPs",
  description:
    "Integre qualquer ERP, PDV, hub ou automação com o marketplace da Dudit: estoque e preços em lote por SKU/EAN, catálogo de produtos, pedidos e webhooks assinados.",
}

const ENDPOINTS = [
  { method: "GET", path: "/api/v1/ping", scope: "Qualquer chave ativa", desc: "Testa a conexão e retorna o ID da loja e escopos." },
  { method: "POST", path: "/api/v1/inventory/batch", scope: "inventory:write", desc: "Atualiza estoque e/ou preços de até 500 itens por SKU, EAN/GTIN ou ID." },
  { method: "GET", path: "/api/v1/products", scope: "products:read", desc: "Lista produtos e variações (paginado, com filtro por sku, gtin e updated_since)." },
  { method: "POST", path: "/api/v1/products", scope: "products:write", desc: "Cria um novo produto (com variações opcionais) diretamente no catálogo." },
  { method: "GET", path: "/api/v1/products/:id", scope: "products:read", desc: "Consulta os detalhes de um produto específico." },
  { method: "PATCH", path: "/api/v1/products/:id", scope: "products:write", desc: "Atualiza nome, preço, estoque, SKU, EAN, fotos ou status de um produto." },
  { method: "GET", path: "/api/v1/orders", scope: "orders:read", desc: "Lista pedidos da loja com itens (incluindo SKU e GTIN)." },
  { method: "PATCH", path: "/api/v1/orders/:id/status", scope: "orders:write", desc: "Avança o status do pedido (aceitar, enviar com rastreio, entregar ou cancelar)." },
]

export default function PublicApiDocsPage() {
  return (
    <main className="min-h-screen bg-white dark:bg-dark-background text-brand-dark dark:text-dark-heading">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <header className="space-y-3 border-b border-brand-border dark:border-dark-border pb-8">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-green">
            <span>Dudit para Desenvolvedores</span>
            <span>•</span>
            <span>API REST v1</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            API Pública da Dudit
          </h1>
          <p className="text-sm sm:text-base text-brand-inactive-text dark:text-dark-body leading-relaxed">
            Conecte seu ERP, PDV de varejo, hub de integração ou automação própria direto ao marketplace da Dudit — sem precisar operar pelo painel manual.
          </p>
          <div className="flex flex-wrap gap-3 pt-2 text-xs font-medium">
            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-lg bg-brand-green text-white hover:opacity-90 transition"
            >
              Baixar OpenAPI 3.1 (JSON)
            </a>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-lg border border-brand-border dark:border-dark-border hover:bg-neutral-50 dark:hover:bg-dark-surface transition"
            >
              Ver llms.txt (para IAs)
            </a>
            <Link
              href="/erp/configuracoes"
              className="px-3.5 py-2 rounded-lg border border-brand-border dark:border-dark-border hover:bg-neutral-50 dark:hover:bg-dark-surface transition"
            >
              Gerar chave no painel
            </Link>
          </div>
        </header>

        {/* Auth & Base URL */}
        <section className="space-y-3">
          <h2 className="text-xl font-bold">1. Autenticação e Base URL</h2>
          <p className="text-sm text-brand-inactive-text dark:text-dark-body">
            Gere sua chave em <strong>Configurações → Integrações → API da Dudit &amp; Webhooks</strong>. Envie a chave em todas as requisições usando{" "}
            <code className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-dark-surface text-xs">Authorization: Bearer ddt_live_...</code> ou o header{" "}
            <code className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-dark-surface text-xs">X-API-Key</code>. Limite padrão: <strong>120 requisições/minuto por loja</strong>.
          </p>
          <pre className="text-xs font-mono bg-neutral-950 text-neutral-100 rounded-xl p-4 overflow-x-auto">
{`# Teste rápido de conexão
curl https://dudit.com.br/api/v1/ping \\
  -H "Authorization: Bearer ddt_live_SUA_CHAVE"

# Resposta esperada (200 OK):
# { "ok": true, "pong": true, "partner_id": "uuid-da-loja", "scopes": [...] }`}
          </pre>
        </section>

        {/* Endpoints Table */}
        <section className="space-y-3">
          <h2 className="text-xl font-bold">2. Endpoints Disponíveis</h2>
          <div className="overflow-x-auto border border-brand-border dark:border-dark-border rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 dark:bg-dark-surface border-b border-brand-border dark:border-dark-border">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Método</th>
                  <th className="py-2.5 px-3 font-semibold">Endpoint</th>
                  <th className="py-2.5 px-3 font-semibold">Escopo</th>
                  <th className="py-2.5 px-3 font-semibold">Descrição</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border dark:divide-dark-border">
                {ENDPOINTS.map((ep) => (
                  <tr key={`${ep.method}-${ep.path}`}>
                    <td className="py-2.5 px-3 font-mono font-bold text-brand-green">{ep.method}</td>
                    <td className="py-2.5 px-3 font-mono">{ep.path}</td>
                    <td className="py-2.5 px-3 font-mono text-brand-inactive-text dark:text-dark-body">{ep.scope}</td>
                    <td className="py-2.5 px-3 text-brand-inactive-text dark:text-dark-body">{ep.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Batch Inventory */}
        <section className="space-y-3">
          <h2 className="text-xl font-bold">3. Sincronizar Estoque e Preços em Lote</h2>
          <p className="text-sm text-brand-inactive-text dark:text-dark-body">
            Ideal para ERPs e PDVs manterem o saldo da loja física igual ao da Dudit. Envie até 500 itens por chamada identificando por <code className="text-xs">sku</code>, <code className="text-xs">ean</code>/<code className="text-xs">gtin</code>, <code className="text-xs">product_id</code> ou <code className="text-xs">variant_id</code>.
          </p>
          <pre className="text-xs font-mono bg-neutral-950 text-neutral-100 rounded-xl p-4 overflow-x-auto">
{`curl -X POST https://dudit.com.br/api/v1/inventory/batch \\
  -H "Authorization: Bearer ddt_live_SUA_CHAVE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "items": [
      { "sku": "CAM-PRETA-M", "stock_quantity": 12, "price": 89.90 },
      { "ean": "7891234567890", "stock_quantity": 5 }
    ]
  }'`}
          </pre>
        </section>

        {/* Create Product & Order Status */}
        <section className="space-y-3">
          <h2 className="text-xl font-bold">4. Criar Produto e Atualizar Status do Pedido</h2>
          <pre className="text-xs font-mono bg-neutral-950 text-neutral-100 rounded-xl p-4 overflow-x-auto">
{`# Criar produto via API
curl -X POST https://dudit.com.br/api/v1/products \\
  -H "Authorization: Bearer ddt_live_SUA_CHAVE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "Camiseta Básica Preta",
    "sku": "CAM-PRETA",
    "ean": "7891234567890",
    "price": 89.90,
    "stock_quantity": 20,
    "images": ["https://cdn.sualoja.com.br/camiseta.jpg"]
  }'

# Marcar pedido como enviado com código de rastreio
curl -X PATCH https://dudit.com.br/api/v1/orders/UUID_DO_PEDIDO/status \\
  -H "Authorization: Bearer ddt_live_SUA_CHAVE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "status": "sent",
    "carrier": "Correios",
    "tracking_code": "BR123456789BR"
  }'`}
          </pre>
        </section>

        {/* Webhooks */}
        <section className="space-y-3">
          <h2 className="text-xl font-bold">5. Webhooks em Tempo Real (HMAC-SHA256)</h2>
          <p className="text-sm text-brand-inactive-text dark:text-dark-body">
            Cadastre uma URL HTTPS no painel para receber eventos <code className="text-xs">order.created</code>, <code className="text-xs">order.status_updated</code> e <code className="text-xs">order.cancelled</code>. Valide a assinatura usando os headers <code className="text-xs">X-Dudit-Timestamp</code> e <code className="text-xs">X-Dudit-Signature</code>:
          </p>
          <pre className="text-xs font-mono bg-neutral-950 text-neutral-100 rounded-xl p-4 overflow-x-auto">
{`import crypto from "crypto"

function verifyDuditWebhook(rawBody, timestamp, signatureHeader, secret) {
  const expected = "sha256=" + crypto
    .createHmac("sha256", secret)
    .update(\`\${timestamp}.\${rawBody}\`)
    .digest("hex")
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signatureHeader))
}`}
          </pre>
        </section>
      </div>
    </main>
  )
}
