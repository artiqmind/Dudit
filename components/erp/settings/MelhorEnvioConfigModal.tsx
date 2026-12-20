"use client"

import { useEffect, useState } from "react"
import { Button, Checkbox, DefaultModal, Input } from "@/components/reusable"
import { toast } from "@/hooks/use-notification"
import { formatCurrency } from "@/lib/utils"
import {
  disconnectMelhorEnvioAction,
  saveMelhorEnvioConfigAction,
  saveMelhorEnvioCredentialsAction,
  type MelhorEnvioStatus,
} from "@/app/actions/shipping/melhorenvio"
import {
  MELHOR_ENVIO_DEFAULT_SERVICES,
  MELHOR_ENVIO_SERVICE_LABELS,
  type MelhorEnvioEnvironment,
} from "@/lib/services/shipping/melhorenvio"

interface MelhorEnvioConfigModalProps {
  isOpen: boolean
  onClose: () => void
  status: MelhorEnvioStatus | null
  onUpdated: () => Promise<void> | void
}

const SERVICE_OPTIONS = Object.entries(MELHOR_ENVIO_SERVICE_LABELS).map(([id, label]) => ({
  id: Number(id),
  label,
}))

export function MelhorEnvioConfigModal({
  isOpen,
  onClose,
  status,
  onUpdated,
}: MelhorEnvioConfigModalProps) {
  const [environment, setEnvironment] = useState<MelhorEnvioEnvironment>("production")
  const [originCep, setOriginCep] = useState("")
  const [weight, setWeight] = useState("0.5")
  const [height, setHeight] = useState("10")
  const [width, setWidth] = useState("10")
  const [length, setLength] = useState("15")
  const [insuranceValue, setInsuranceValue] = useState("0")
  const [ownHand, setOwnHand] = useState(false)
  const [receipt, setReceipt] = useState(false)
  const [services, setServices] = useState<number[]>(MELHOR_ENVIO_DEFAULT_SERVICES)
  const [clientId, setClientId] = useState("")
  const [clientSecret, setClientSecret] = useState("")
  const [saving, setSaving] = useState(false)
  const [savingCreds, setSavingCreds] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  useEffect(() => {
    if (!status) return
    setEnvironment(status.environment || "production")
    setOriginCep(status.config?.originCep || "")
    setWeight(String(status.config?.weight ?? 0.5))
    setHeight(String(status.config?.height ?? 10))
    setWidth(String(status.config?.width ?? 10))
    setLength(String(status.config?.length ?? 15))
    setInsuranceValue(String(status.config?.insuranceValue ?? 0))
    setOwnHand(Boolean(status.config?.ownHand))
    setReceipt(Boolean(status.config?.receipt))
    setServices(
      status.config?.services && status.config.services.length > 0
        ? status.config.services
        : MELHOR_ENVIO_DEFAULT_SERVICES,
    )
  }, [status, isOpen])

  const toggleService = (serviceId: number) => {
    setServices((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId],
    )
  }

  const handleSaveCredentials = async () => {
    if (!clientId.trim() || !clientSecret.trim()) {
      toast.error("Informe o Client ID e o Client Secret do aplicativo Melhor Envio.")
      return
    }
    setSavingCreds(true)
    try {
      const res = await saveMelhorEnvioCredentialsAction({
        clientId: clientId.trim(),
        clientSecret: clientSecret.trim(),
        environment,
      })
      if (res.success) {
        toast.success("Credenciais salvas! Agora clique em Conectar com Melhor Envio.")
        setClientId("")
        setClientSecret("")
        await onUpdated()
      } else {
        toast.error(res.error || "Erro ao salvar credenciais.")
      }
    } finally {
      setSavingCreds(false)
    }
  }

  const handleStartOAuth = () => {
    window.location.href = `/api/integrations/melhor-envio/oauth/start?environment=${environment}`
  }

  const handleSaveConfig = async () => {
    if (services.length === 0) {
      toast.error("Selecione ao menos um serviço de entrega.")
      return
    }
    setSaving(true)
    try {
      const res = await saveMelhorEnvioConfigAction({
        originCep,
        weight: Number(weight),
        height: Number(height),
        width: Number(width),
        length: Number(length),
        insuranceValue: Number(insuranceValue),
        ownHand,
        receipt,
        services,
        environment,
      })
      if (res.success) {
        toast.success("Configurações do Melhor Envio salvas!")
        await onUpdated()
        onClose()
      } else {
        toast.error(res.error || "Erro ao salvar configurações.")
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDisconnect = async () => {
    setDisconnecting(true)
    try {
      const res = await disconnectMelhorEnvioAction()
      if (res.success) {
        toast.success("Melhor Envio desconectado.")
        await onUpdated()
        onClose()
      } else {
        toast.error(res.error || "Erro ao desconectar.")
      }
    } finally {
      setDisconnecting(false)
    }
  }

  const copyText = (text: string, label: string) => {
    if (!text) return
    navigator.clipboard.writeText(text).then(() => {
      toast.success(`${label} copiada!`)
    })
  }

  return (
    <DefaultModal
      isOpen={isOpen}
      onClose={onClose}
      title="Configurar Melhor Envio"
      maxWidth="lg"
    >
      <div className="space-y-5">
        <div className="rounded-xl border border-brand-border dark:border-dark-border p-4 bg-brand-background/50 dark:bg-dark-surface-alt/40 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <p className="text-sm font-semibold text-brand-dark dark:text-dark-heading">
                Conexão OAuth 2.0
              </p>
              <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                {status?.connected
                  ? `Conectado como ${status.accountEmail || status.accountName || "conta Melhor Envio"}${status.balance != null ? ` • Saldo: ${formatCurrency(status.balance)}` : ""}`
                  : "Conecte sua conta Melhor Envio para cotar fretes, gerar etiquetas e receber atualizações de rastreio em tempo real."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={environment}
                onChange={(e) => setEnvironment(e.target.value as MelhorEnvioEnvironment)}
                className="text-xs rounded-lg border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface px-2.5 py-1.5 text-brand-dark dark:text-dark-heading"
              >
                <option value="production">Produção</option>
                <option value="sandbox">Sandbox (Testes)</option>
              </select>
              {status?.hasAppCredentials && (
                <Button variant="default" size="sm" onClick={handleStartOAuth}>
                  {status?.connected ? "Reconectar" : "Conectar com Melhor Envio"}
                </Button>
              )}
            </div>
          </div>

          {!status?.hasAppCredentials && (
            <div className="pt-3 border-t border-brand-border dark:border-dark-border space-y-3">
              <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                Informe as credenciais do Aplicativo criado na Área Dev do Melhor Envio (ou configure{" "}
                <code className="text-[11px]">MELHOR_ENVIO_CLIENT_ID</code> e{" "}
                <code className="text-[11px]">MELHOR_ENVIO_CLIENT_SECRET</code> no servidor):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Client ID"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="Ex: 12345"
                />
                <Input
                  label="Client Secret"
                  type="password"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder="Cole o Client Secret"
                />
              </div>
              <div className="flex justify-end">
                <Button variant="outline" size="sm" onClick={handleSaveCredentials} isLoading={savingCreds}>
                  Salvar credenciais do App
                </Button>
              </div>
            </div>
          )}

          {(status?.redirectUri || status?.webhookUrl) && (
            <div className="pt-2 border-t border-brand-border dark:border-dark-border grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              {status.redirectUri && (
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-dark-surface px-2.5 py-1.5 rounded-lg border border-brand-border dark:border-dark-border">
                  <span className="truncate text-brand-inactive-text dark:text-dark-body" title={status.redirectUri}>
                    Callback: {status.redirectUri}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(status.redirectUri, "URL de Callback")}
                    className="text-brand-green font-medium shrink-0 hover:underline"
                  >
                    Copiar
                  </button>
                </div>
              )}
              {status.webhookUrl && (
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-dark-surface px-2.5 py-1.5 rounded-lg border border-brand-border dark:border-dark-border">
                  <span className="truncate text-brand-inactive-text dark:text-dark-body" title={status.webhookUrl}>
                    Webhook: {status.webhookUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(status.webhookUrl, "URL de Webhook")}
                    className="text-brand-green font-medium shrink-0 hover:underline"
                  >
                    Copiar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {status?.connected && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="CEP de origem"
                value={originCep}
                onChange={(e) => setOriginCep(e.target.value)}
                placeholder="00000-000"
              />
              <Input
                label="Valor segurado padrão (R$)"
                type="number"
                min="0"
                step="0.01"
                value={insuranceValue}
                onChange={(e) => setInsuranceValue(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Input label="Peso padrão (kg)" type="number" step="0.1" min="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} />
              <Input label="Altura (cm)" type="number" min="2" value={height} onChange={(e) => setHeight(e.target.value)} />
              <Input label="Largura (cm)" type="number" min="10" value={width} onChange={(e) => setWidth(e.target.value)} />
              <Input label="Comprimento (cm)" type="number" min="15" value={length} onChange={(e) => setLength(e.target.value)} />
            </div>

            <div className="flex flex-wrap gap-6">
              <Checkbox checked={ownHand} onChange={setOwnHand} label="Mão Própria" />
              <Checkbox checked={receipt} onChange={setReceipt} label="Aviso de Recebimento (AR)" />
            </div>

            <div>
              <p className="text-sm font-medium text-brand-dark dark:text-dark-heading mb-2">
                Transportadoras e serviços ativos
              </p>
              <p className="text-xs text-brand-inactive-text dark:text-dark-body mb-3">
                Se a SuperFrete também estiver conectada, o checkout compara automaticamente serviços iguais e exibe sempre o menor preço ao cliente.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {SERVICE_OPTIONS.map((svc) => (
                  <Checkbox
                    key={svc.id}
                    checked={services.includes(svc.id)}
                    onChange={() => toggleService(svc.id)}
                    label={svc.label}
                  />
                ))}
              </div>
            </div>
          </>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-brand-border dark:border-dark-border gap-3">
          {status?.connected ? (
            <Button variant="destructive" size="sm" onClick={handleDisconnect} isLoading={disconnecting}>
              Desconectar
            </Button>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose}>
              Fechar
            </Button>
            {status?.connected && (
              <Button variant="default" onClick={handleSaveConfig} isLoading={saving}>
                Salvar configurações
              </Button>
            )}
          </div>
        </div>
      </div>
    </DefaultModal>
  )
}
