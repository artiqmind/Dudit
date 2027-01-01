"use client"

import React, { useState, useCallback, useEffect } from "react"
import {
  Button,
  Badge,
  DefaultModal,
  Input,
  Tooltip,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Spinner,
  Checkbox,
} from "@/components/reusable"
import { CopyIcon, CheckCircleIcon } from "@/lib/icons"
import { toast } from "sonner"
import {
  getPublicApiOverviewAction,
  createPartnerApiKeyAction,
  revokePartnerApiKeyAction,
  savePartnerWebhookAction,
  deletePartnerWebhookAction,
  testPartnerWebhookAction,
} from "@/app/actions/erp/integrations/public-api"
import {
  PUBLIC_API_SCOPES,
  PUBLIC_API_WEBHOOK_EVENTS,
  type PartnerApiKeyView,
  type PartnerWebhookView,
  type PublicApiScope,
  type PublicApiWebhookEvent,
} from "@/lib/services/public-api/types"

const SCOPE_LABELS: Record<PublicApiScope, string> = {
  "inventory:write": "Atualizar estoque e preços",
  "products:read": "Consultar produtos",
  "products:write": "Criar e editar produtos",
  "orders:read": "Consultar pedidos",
  "orders:write": "Atualizar status de pedidos",
}

const EVENT_LABELS: Record<PublicApiWebhookEvent, string> = {
  "order.created": "Novo pedido criado",
  "order.status_updated": "Status do pedido alterado",
  "order.cancelled": "Pedido cancelado",
}

export function PublicApiIntegrationCard() {
  const [modalOpen, setModalOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<"keys" | "webhooks" | "docs">("keys")

  const [loading, setLoading] = useState(false)
  const [keys, setKeys] = useState<PartnerApiKeyView[]>([])
  const [webhooks, setWebhooks] = useState<PartnerWebhookView[]>([])

  // Create key form
  const [newKeyName, setNewKeyName] = useState("")
  const [newKeyScopes, setNewKeyScopes] = useState<PublicApiScope[]>([...PUBLIC_API_SCOPES])
  const [creatingKey, setCreatingKey] = useState(false)
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null)
  const [revokingId, setRevokingId] = useState<string | null>(null)

  // Create webhook form
  const [webhookUrl, setWebhookUrl] = useState("")
  const [webhookEvents, setWebhookEvents] = useState<PublicApiWebhookEvent[]>([
    ...PUBLIC_API_WEBHOOK_EVENTS,
  ])
  const [savingWebhook, setSavingWebhook] = useState(false)
  const [createdWebhookSecret, setCreatedWebhookSecret] = useState<string | null>(null)
  const [testingWebhookId, setTestingWebhookId] = useState<string | null>(null)
  const [deletingWebhookId, setDeletingWebhookId] = useState<string | null>(null)

  const activeKeysCount = keys.filter((k) => k.is_active).length

  const loadOverview = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getPublicApiOverviewAction()
      if (res.success && res.data) {
        setKeys(res.data.keys)
        setWebhooks(res.data.webhooks)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  const copyText = useCallback(async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${label} copiado!`)
    } catch {
      toast.error("Não foi possível copiar para a área de transferência.")
    }
  }, [])

  const handleCreateKey = async () => {
    if (!newKeyName.trim()) {
      toast.error("Dê um nome para identificar esta chave (ex: ERP da Loja).")
      return
    }
    setCreatingKey(true)
    try {
      const res = await createPartnerApiKeyAction({
        name: newKeyName.trim(),
        scopes: newKeyScopes,
      })
      if (!res.success || !res.data) {
        toast.error(res.error || "Erro ao criar chave de API.")
        return
      }
      setKeys((prev) => [res.data!.key, ...prev])
      setCreatedRawKey(res.data.rawKey)
      setNewKeyName("")
      toast.success("Chave criada! Copie agora, pois ela não será exibida novamente.")
    } finally {
      setCreatingKey(false)
    }
  }

  const handleRevokeKey = async (keyId: string) => {
    setRevokingId(keyId)
    try {
      const res = await revokePartnerApiKeyAction(keyId)
      if (!res.success) {
        toast.error(res.error || "Erro ao revogar chave.")
        return
      }
      setKeys((prev) =>
        prev.map((k) =>
          k.id === keyId ? { ...k, is_active: false, revoked_at: new Date().toISOString() } : k
        )
      )
      toast.success("Chave revogada com sucesso.")
    } finally {
      setRevokingId(null)
    }
  }

  const handleCreateWebhook = async () => {
    if (!webhookUrl.trim()) {
      toast.error("Informe a URL HTTPS que receberá os eventos.")
      return
    }
    setSavingWebhook(true)
    try {
      const res = await savePartnerWebhookAction({
        url: webhookUrl.trim(),
        events: webhookEvents,
        isActive: true,
      })
      if (!res.success || !res.data) {
        toast.error(res.error || "Erro ao salvar webhook.")
        return
      }
      setWebhooks((prev) => [res.data!.webhook, ...prev])
      setWebhookUrl("")
      if (res.data.rawSecret) {
        setCreatedWebhookSecret(res.data.rawSecret)
      }
      toast.success("Webhook cadastrado com sucesso!")
    } finally {
      setSavingWebhook(false)
    }
  }

  const handleTestWebhook = async (webhookId: string) => {
    setTestingWebhookId(webhookId)
    try {
      const res = await testPartnerWebhookAction(webhookId)
      if (res.success) {
        toast.success(`Teste entregue com sucesso (HTTP ${res.statusCode ?? 200}).`)
      } else {
        toast.error(res.error || `Falha no teste (HTTP ${res.statusCode ?? "erro"}).`)
      }
      await loadOverview()
    } finally {
      setTestingWebhookId(null)
    }
  }

  const handleDeleteWebhook = async (webhookId: string) => {
    setDeletingWebhookId(webhookId)
    try {
      const res = await deletePartnerWebhookAction(webhookId)
      if (!res.success) {
        toast.error(res.error || "Erro ao remover webhook.")
        return
      }
      setWebhooks((prev) => prev.filter((w) => w.id !== webhookId))
      toast.success("Webhook removido.")
    } finally {
      setDeletingWebhookId(null)
    }
  }

  const baseUrl =
    typeof window !== "undefined" ? `${window.location.origin}/api/v1` : "https://dudit.com.br/api/v1"

  const curlExample = `curl -X POST "${baseUrl}/inventory/batch" \\
  -H "Authorization: Bearer SUA_CHAVE_AQUI" \\
  -H "Content-Type: application/json" \\
  -d '{
    "items": [
      { "sku": "CAM-PRETA-M", "stock_quantity": 12, "price": 89.90 },
      { "ean": "7891234567890", "stock_quantity": 5 }
    ]
  }'`

  return (
    <>
      {/* Dudit Public API Card */}
      <div className="border border-brand-border dark:border-dark-border rounded-2xl p-5 bg-white dark:bg-dark-surface flex flex-col justify-between transition-all">
        <div>
          <div className="flex gap-4 items-start">
            <div className="w-12 h-12 rounded-md bg-brand-green/10 text-brand-green flex items-center justify-center font-bold text-sm shrink-0">
              API
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-brand-dark dark:text-dark-heading text-[17px] leading-tight block">
                  API da Dudit & Webhooks
                </span>
                {activeKeysCount > 0 ? (
                  <Tooltip text={`${activeKeysCount} chave(s) ativa(s)`}>
                    <Badge variant="green" />
                  </Tooltip>
                ) : (
                  <Tooltip text="Nenhuma chave criada">
                    <Badge variant="gray" />
                  </Tooltip>
                )}
              </div>
              <a
                href="/api/v1/openapi.json"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-brand-green hover:underline w-max mt-1 font-medium block"
              >
                OpenAPI 3.1 (v1)
              </a>
            </div>
          </div>

          <p className="text-sm text-brand-inactive-text dark:text-dark-body mt-4 leading-relaxed font-normal">
            Integre qualquer ERP, PDV de varejo ou script próprio para sincronizar estoque e preços em lote por SKU/EAN e receber pedidos via webhook.
          </p>
          {activeKeysCount > 0 && (
            <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-2">
              {activeKeysCount} chave(s) ativa(s) • {webhooks.filter((w) => w.is_active).length} webhook(s) ativo(s)
            </p>
          )}
        </div>

        <div className="mt-4">
          <hr className="my-4 border-brand-border dark:border-dark-border" />
          <div className="flex items-center justify-between gap-3">
            <Button
              variant="link"
              onClick={() => {
                setActiveTab("docs")
                setModalOpen(true)
              }}
            >
              Ver documentação
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveTab("keys")
                setModalOpen(true)
                void loadOverview()
              }}
            >
              Gerenciar API
            </Button>
          </div>
        </div>
      </div>

      <DefaultModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setCreatedRawKey(null)
          setCreatedWebhookSecret(null)
        }}
        title="API da Dudit & Webhooks (v1)"
      >
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "keys" | "webhooks" | "docs")}>
          <TabsList className="mb-4">
            <TabsTrigger value="keys">Chaves de API ({activeKeysCount})</TabsTrigger>
            <TabsTrigger value="webhooks">Webhooks ({webhooks.length})</TabsTrigger>
            <TabsTrigger value="docs">Documentação rápida</TabsTrigger>
          </TabsList>

          {/* TAB 1: API KEYS */}
          <TabsContent value="keys" className="space-y-4">
            {createdRawKey && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Copie sua chave agora
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Por segurança, esta chave completa não será exibida novamente.
                </p>
                <div className="flex items-center gap-2 bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-lg px-3 py-2">
                  <code className="text-xs font-mono break-all flex-1 select-all">{createdRawKey}</code>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyText(createdRawKey, "Chave de API")}
                  >
                    <CopyIcon className="w-3.5 h-3.5 mr-1" />
                    Copiar
                  </Button>
                </div>
              </div>
            )}

            <div className="border border-brand-border dark:border-dark-border rounded-xl p-4 space-y-3">
              <p className="text-sm font-semibold text-brand-dark dark:text-dark-heading">
                Nova chave de integração
              </p>
              <Input
                label="Nome da chave"
                placeholder="Ex: ERP da Loja, Conector PDV, Agência"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
              />
              <div className="space-y-2">
                <p className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">
                  Permissões
                </p>
                <div className="flex flex-wrap gap-3">
                  {PUBLIC_API_SCOPES.map((scope) => {
                    const checked = newKeyScopes.includes(scope)
                    return (
                      <label key={scope} className="flex items-center gap-2 text-xs cursor-pointer">
                        <Checkbox
                          checked={checked}
                          onChange={() =>
                            setNewKeyScopes((prev) =>
                              prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
                            )
                          }
                        />
                        <span>{SCOPE_LABELS[scope]}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
              <div className="flex justify-end">
                <Button onClick={handleCreateKey} disabled={creatingKey}>
                  {creatingKey ? <Spinner size={16} /> : "Gerar chave"}
                </Button>
              </div>
            </div>

            {loading && keys.length === 0 ? (
              <div className="py-8 flex justify-center">
                <Spinner size={20} />
              </div>
            ) : keys.length === 0 ? (
              <p className="text-sm text-brand-inactive-text dark:text-dark-body text-center py-6">
                Nenhuma chave criada ainda.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {keys.map((k) => (
                  <div
                    key={k.id}
                    className="flex items-center justify-between gap-3 border border-brand-border dark:border-dark-border rounded-xl px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-brand-dark dark:text-dark-heading truncate">
                          {k.name}
                        </span>
                        <Badge variant={k.is_active ? "green" : "gray"} />
                      </div>
                      <p className="text-xs font-mono text-brand-inactive-text dark:text-dark-body">
                        {k.key_prefix}••••••••
                      </p>
                      <p className="text-[11px] text-brand-inactive-text dark:text-dark-body">
                        {k.last_used_at
                          ? `Último uso: ${new Date(k.last_used_at).toLocaleString("pt-BR")}`
                          : "Nunca utilizada"}
                      </p>
                    </div>
                    {k.is_active && (
                      <Button
                        variant="link"
                        onClick={() => handleRevokeKey(k.id)}
                        disabled={revokingId === k.id}
                      >
                        {revokingId === k.id ? "Revogando..." : "Revogar"}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* TAB 2: WEBHOOKS */}
          <TabsContent value="webhooks" className="space-y-4">
            {createdWebhookSecret && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Segredo de assinatura (HMAC-SHA256)
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Use este segredo para validar o header <code>X-Dudit-Signature</code>. Ele não será exibido novamente.
                </p>
                <div className="flex items-center gap-2 bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-lg px-3 py-2">
                  <code className="text-xs font-mono break-all flex-1 select-all">
                    {createdWebhookSecret}
                  </code>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyText(createdWebhookSecret, "Segredo do webhook")}
                  >
                    <CopyIcon className="w-3.5 h-3.5 mr-1" />
                    Copiar
                  </Button>
                </div>
              </div>
            )}

            <div className="border border-brand-border dark:border-dark-border rounded-xl p-4 space-y-3">
              <p className="text-sm font-semibold text-brand-dark dark:text-dark-heading">
                Adicionar endpoint de webhook
              </p>
              <Input
                label="URL de destino (HTTPS)"
                placeholder="https://seu-erp.com.br/webhooks/dudit"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
              />
              <div className="flex flex-wrap gap-3">
                {PUBLIC_API_WEBHOOK_EVENTS.map((ev) => {
                  const checked = webhookEvents.includes(ev)
                  return (
                    <label key={ev} className="flex items-center gap-2 text-xs cursor-pointer">
                      <Checkbox
                        checked={checked}
                        onChange={() =>
                          setWebhookEvents((prev) =>
                            prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev]
                          )
                        }
                      />
                      <span>{EVENT_LABELS[ev]}</span>
                    </label>
                  )
                })}
              </div>
              <div className="flex justify-end">
                <Button onClick={handleCreateWebhook} disabled={savingWebhook}>
                  {savingWebhook ? <Spinner size={16} /> : "Salvar webhook"}
                </Button>
              </div>
            </div>

            {webhooks.length === 0 ? (
              <p className="text-sm text-brand-inactive-text dark:text-dark-body text-center py-6">
                Nenhum webhook configurado.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {webhooks.map((wh) => (
                  <div
                    key={wh.id}
                    className="border border-brand-border dark:border-dark-border rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-brand-dark dark:text-dark-heading truncate">
                        {wh.url}
                      </p>
                      <p className="text-[11px] text-brand-inactive-text dark:text-dark-body mt-0.5">
                        Eventos: {wh.events.join(", ")}
                      </p>
                      {wh.last_triggered_at && (
                        <p className="text-[11px] text-brand-inactive-text dark:text-dark-body">
                          Último envio: {new Date(wh.last_triggered_at).toLocaleString("pt-BR")} •{" "}
                          {wh.last_status_code ? `HTTP ${wh.last_status_code}` : wh.last_error || "erro"}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleTestWebhook(wh.id)}
                        disabled={testingWebhookId === wh.id}
                      >
                        {testingWebhookId === wh.id ? "..." : "Testar"}
                      </Button>
                      <Button
                        variant="link"
                        onClick={() => handleDeleteWebhook(wh.id)}
                        disabled={deletingWebhookId === wh.id}
                      >
                        Remover
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* TAB 3: QUICK DOCS */}
          <TabsContent value="docs" className="space-y-4">
            <div className="space-y-2 text-xs text-brand-inactive-text dark:text-dark-body">
              <p>
                <strong className="text-brand-dark dark:text-dark-heading">Base URL:</strong>{" "}
                <code className="font-mono">{baseUrl}</code>
              </p>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <code>GET /ping</code> — Testa a conexão e valida sua chave de API.
                </li>
                <li>
                  <code>POST /inventory/batch</code> — Atualiza estoque e/ou preços de até 500 itens por SKU, EAN/GTIN ou ID.
                </li>
                <li>
                  <code>GET / POST /products</code> e <code>PATCH /products/:id</code> — Lista, cria ou edita produtos do catálogo.
                </li>
                <li>
                  <code>GET /orders</code> e <code>PATCH /orders/:id/status</code> — Lista pedidos e atualiza status/rastreio.
                </li>
              </ul>
            </div>

            <div className="relative">
              <pre className="text-[11px] font-mono bg-neutral-950 text-neutral-100 rounded-xl p-3.5 overflow-x-auto">
                {curlExample}
              </pre>
              <div className="mt-2 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-4">
                  <a
                    href="/ajuda/api"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-brand-green hover:underline font-medium flex items-center gap-1"
                  >
                    <CheckCircleIcon className="w-3.5 h-3.5" />
                    Documentação completa
                  </a>
                  <a
                    href="/api/v1/openapi.json"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-brand-inactive-text hover:underline font-medium"
                  >
                    OpenAPI 3.1 (JSON)
                  </a>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => copyText(curlExample, "Exemplo cURL")}
                >
                  <CopyIcon className="w-3.5 h-3.5 mr-1" />
                  Copiar cURL
                </Button>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </DefaultModal>
    </>
  )
}
