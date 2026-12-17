"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import DefaultModal from "@/components/reusable/DefaultModal"
import {
  Badge,
  Button,
  FormSection,
  FormTextarea,
  InfoCard,
  Input,
  ThreeDotsLoader,
} from "@/components/reusable"
import {
  AlertCircleIcon,
  CheckCircleIcon,
  EyeIcon,
  ReloadIcon,
  ShieldIcon,
} from "@/lib/icons"
import { formatCurrency, formatDateTime } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"
import {
  executeSuperAdminReturnMpRefundAction,
  getSuperAdminReturnMpRefundPreflightAction,
  requestSuperAdminReturnRefundOtpAction,
  type ExecuteSuperAdminMpRefundResult,
  type RequestSuperAdminRefundOtpResult,
  type SuperAdminMpRefundPreflight,
} from "@/app/actions/admin/return-mp-refund"

interface SuperAdminMpRefundPanelProps {
  returnRequestId: string
  onRefundCompleted?: () => void
}

type ModalStep = "configure" | "verify" | "done"

function formatPaymentMethodLabel(method?: string | null, type?: string | null): string {
  const m = String(method || "").toLowerCase()
  const t = String(type || "").toLowerCase()
  if (m === "pix" || t === "bank_transfer") return "Pix"
  if (m.includes("bol") || t === "ticket") return "Boleto"
  if (t === "credit_card") return `Cartão de crédito (${method || "MP"})`
  if (t === "debit_card") return `Cartão de débito (${method || "MP"})`
  if (m === "account_money") return "Saldo Mercado Pago"
  return method || type || "Mercado Pago"
}

function getRefundStatusBadge(status: string): { label: string; variant: "green" | "orange" | "red" | "gray" } {
  const s = String(status || "").toUpperCase()
  if (s === "APPROVED") return { label: "Aprovado", variant: "green" }
  if (s === "PROCESSING" || s === "PENDING") return { label: "Em processamento", variant: "orange" }
  if (s === "FAILED") return { label: "Falhou", variant: "red" }
  return { label: status || "Manual", variant: "gray" }
}

export function SuperAdminMpRefundPanel({
  returnRequestId,
  onRefundCompleted,
}: SuperAdminMpRefundPanelProps) {
  const { toast } = useToast()
  const [preflight, setPreflight] = useState<SuperAdminMpRefundPreflight | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [step, setStep] = useState<ModalStep>("configure")
  const [refundType, setRefundType] = useState<"full" | "partial">("full")
  const [partialAmountInput, setPartialAmountInput] = useState("")
  const [reason, setReason] = useState("")
  const [riskScoreInput, setRiskScoreInput] = useState("")
  const [otpChallenge, setOtpChallenge] = useState<RequestSuperAdminRefundOtpResult | null>(null)
  const [otpCode, setOtpCode] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [confirmationPhrase, setConfirmationPhrase] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)
  const [executionResult, setExecutionResult] = useState<ExecuteSuperAdminMpRefundResult | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState(0)

  const loadPreflight = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await getSuperAdminReturnMpRefundPreflightAction(returnRequestId)
      if (!res.success) {
        setLoadError(res.error)
        setPreflight(null)
      } else {
        setPreflight(res.data)
      }
    } catch (err: any) {
      setLoadError(err?.message || "Erro ao consultar Mercado Pago.")
      setPreflight(null)
    } finally {
      setLoading(false)
    }
  }, [returnRequestId])

  useEffect(() => {
    void loadPreflight()
  }, [loadPreflight])

  // Countdown timer for OTP expiration
  useEffect(() => {
    if (!otpChallenge?.expiresAt || step !== "verify") {
      setRemainingSeconds(0)
      return
    }
    const update = () => {
      const diff = Math.max(0, Math.floor((new Date(otpChallenge.expiresAt).getTime() - Date.now()) / 1000))
      setRemainingSeconds(diff)
    }
    update()
    const interval = setInterval(update, 1000)
    return () => clearInterval(interval)
  }, [otpChallenge?.expiresAt, step])

  const parsedPartialAmount = useMemo(() => {
    const cleaned = partialAmountInput.replace(/\./g, "").replace(",", ".").trim()
    const num = Number(cleaned)
    return Number.isFinite(num) ? num : 0
  }, [partialAmountInput])

  const effectiveAmount = useMemo(() => {
    if (!preflight) return 0
    return refundType === "full" ? preflight.remainingRefundableAmount : parsedPartialAmount
  }, [preflight, refundType, parsedPartialAmount])

  const openModal = () => {
    if (!preflight) return
    setStep("configure")
    setRefundType("full")
    setPartialAmountInput(
      preflight.suggestedReturnAmount > 0
        ? preflight.suggestedReturnAmount.toFixed(2).replace(".", ",")
        : "",
    )
    setReason("")
    setRiskScoreInput(
      typeof preflight.storeRiskScore === "number" ? String(preflight.storeRiskScore) : "",
    )
    setOtpChallenge(null)
    setOtpCode("")
    setPassword("")
    setShowPassword(false)
    setConfirmationPhrase("")
    setModalError(null)
    setExecutionResult(null)
    setModalOpen(true)
  }

  const closeModal = () => {
    if (submitting) return
    setModalOpen(false)
    setPassword("")
    setOtpCode("")
    setConfirmationPhrase("")
    setModalError(null)
  }

  const handleRequestOtp = async () => {
    if (!preflight) return
    setModalError(null)

    const trimmedReason = reason.trim()
    if (trimmedReason.length < 15) {
      setModalError("Informe uma justificativa clara com pelo menos 15 caracteres.")
      return
    }
    if (effectiveAmount <= 0) {
      setModalError("Informe um valor de reembolso válido maior que R$ 0,00.")
      return
    }
    if (effectiveAmount > preflight.remainingRefundableAmount + 0.009) {
      setModalError(
        `O valor não pode ultrapassar o saldo estornável no Mercado Pago (${formatCurrency(preflight.remainingRefundableAmount)}).`,
      )
      return
    }

    setSubmitting(true)
    try {
      const res = await requestSuperAdminReturnRefundOtpAction({
        returnRequestId,
        refundType,
        amount: effectiveAmount,
        reason: trimmedReason,
      })

      if (!res.success) {
        setModalError(res.error)
        return
      }

      setOtpChallenge(res.data)
      setOtpCode("")
      setPassword("")
      setConfirmationPhrase("")
      setStep("verify")
      toast({
        title: "Código enviado via Cloudflare Email",
        description: `Verifique a caixa de entrada de ${res.data.maskedEmail}.`,
      })
    } catch (err: any) {
      setModalError(err?.message || "Erro ao solicitar código de segurança.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleExecuteRefund = async () => {
    if (!otpChallenge) return
    setModalError(null)

    const cleanCode = otpCode.replace(/\D/g, "").trim()
    if (!/^\d{6}$/.test(cleanCode)) {
      setModalError("Digite o código numérico de 6 dígitos enviado para o seu e-mail.")
      return
    }
    if (!password.trim()) {
      setModalError("Informe sua senha de Super-Admin para confirmar.")
      return
    }
    if (confirmationPhrase.trim().toUpperCase() !== "REEMBOLSAR") {
      setModalError('Digite exatamente "REEMBOLSAR" no campo de confirmação.')
      return
    }

    const parsedRisk =
      riskScoreInput.trim() !== "" && Number.isFinite(Number(riskScoreInput))
        ? Math.max(0, Math.min(100, Math.round(Number(riskScoreInput))))
        : null

    setSubmitting(true)
    try {
      const res = await executeSuperAdminReturnMpRefundAction({
        challengeId: otpChallenge.challengeId,
        otpCode: cleanCode,
        password,
        confirmationPhrase: confirmationPhrase.trim(),
        riskScore:
          parsedRisk !== null && parsedRisk !== preflight?.storeRiskScore ? parsedRisk : null,
      })

      if (!res.success) {
        setModalError(res.error)
        return
      }

      setExecutionResult(res.data)
      setPassword("")
      setOtpCode("")
      setConfirmationPhrase("")
      setStep("done")
      toast({
        title: "Reembolso Mercado Pago executado",
        description: `Estorno de ${formatCurrency(res.data.amount)} confirmado (ID MP: ${res.data.mpRefundId || "N/A"}).`,
      })
      void loadPreflight()
      onRefundCompleted?.()
    } catch (err: any) {
      setModalError(err?.message || "Erro inesperado ao executar o reembolso.")
    } finally {
      setSubmitting(false)
    }
  }

  const formattedCountdown = `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(
    remainingSeconds % 60,
  ).padStart(2, "0")}`

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[260px]">
        <ThreeDotsLoader />
      </div>
    )
  }

  if (loadError || !preflight) {
    return (
      <div className="space-y-4">
        <InfoCard message={loadError || "Não foi possível carregar os dados do Mercado Pago."} color="red" />
        <Button variant="outline" onClick={() => void loadPreflight()} leftIcon={<ReloadIcon size={16} />}>
          Tentar novamente
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <FormSection
        title="Mediação Financeira — Reembolso Direto via Mercado Pago (Super-Admin)"
        description="Recurso exclusivo de Super-Admin para casos excepcionais em que há provas reais e o vendedor se recusa a resolver a solicitação. O estorno é executado pela API do Mercado Pago (até 180 dias) com autenticação reforçada (Código via Cloudflare Email + Senha)."
      >
        <div className="space-y-5">
          {/* Status & Action Header */}
          <div className="rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldIcon className="w-5 h-5 text-red-600 dark:text-red-400" />
                <div>
                  <h3 className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                    Status ao vivo no Mercado Pago
                  </h3>
                  <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                    Pedido #{preflight.orderNumber} • {preflight.returnCode} • Loja: {preflight.storeName}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Badge variant={preflight.eligible ? "green" : "red"}>
                  {preflight.eligible ? "Elegível para estorno" : "Indisponível"}
                </Badge>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void loadPreflight()}
                  leftIcon={<ReloadIcon size={14} />}
                >
                  Atualizar
                </Button>
              </div>
            </div>

            {/* Key live MP metrics */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-brand-border/50 dark:border-dark-border/50">
              <div className="rounded-lg bg-brand-gray/40 dark:bg-dark-border/30 p-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body">
                  ID Pagamento MP
                </span>
                <span className="mt-1 block text-sm font-mono font-bold text-brand-dark dark:text-dark-heading break-all">
                  {preflight.mpPaymentId || "Não vinculado"}
                </span>
              </div>

              <div className="rounded-lg bg-brand-gray/40 dark:bg-dark-border/30 p-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body">
                  Total Pago (MP)
                </span>
                <span className="mt-1 block text-sm font-bold text-brand-dark dark:text-dark-heading">
                  {formatCurrency(preflight.mpTransactionAmount)}
                </span>
              </div>

              <div className="rounded-lg bg-brand-gray/40 dark:bg-dark-border/30 p-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body">
                  Já Estornado (MP)
                </span>
                <span className="mt-1 block text-sm font-bold text-brand-dark dark:text-dark-heading">
                  {formatCurrency(preflight.mpAlreadyRefundedAmount)}
                </span>
              </div>

              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                  Saldo Estornável
                </span>
                <span className="mt-1 block text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(preflight.remainingRefundableAmount)}
                </span>
              </div>
            </div>

            {/* Extra MP details row */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-brand-inactive-text dark:text-dark-body">
              <span>
                Meio de pagamento:{" "}
                <strong className="text-brand-dark dark:text-dark-heading">
                  {formatPaymentMethodLabel(preflight.mpPaymentMethodId, preflight.mpPaymentTypeId)}
                </strong>
              </span>
              {preflight.mpStatus && (
                <span>
                  Status MP:{" "}
                  <strong className="text-brand-dark dark:text-dark-heading uppercase">
                    {preflight.mpStatus}
                  </strong>
                </span>
              )}
              {preflight.mpDateApproved && (
                <span>
                  Aprovado em:{" "}
                  <strong className="text-brand-dark dark:text-dark-heading">
                    {formatDateTime(preflight.mpDateApproved)}
                  </strong>
                </span>
              )}
              {preflight.daysRemaining !== null && (
                <span>
                  Janela de 180 dias:{" "}
                  <strong
                    className={
                      preflight.within180Days
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                    }
                  >
                    {preflight.within180Days
                      ? `${preflight.daysRemaining} dia(s) restante(s)`
                      : "Prazo expirado"}
                  </strong>
                </span>
              )}
            </div>

            {!preflight.cloudflareEmailConfigured && (
              <InfoCard
                color="red"
                message="Cloudflare Email Sending não está configurado neste ambiente (CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_EMAIL_API_TOKEN). Configure as variáveis para habilitar o envio do código de segurança."
              />
            )}

            {!preflight.eligible && preflight.ineligibleReason && (
              <InfoCard color="orange" message={preflight.ineligibleReason} />
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-brand-inactive-text dark:text-dark-body max-w-xl">
                Ao executar, o parceiro receberá e-mail detalhado + notificação Dudit/PWA, o cliente será notificado e a intervenção ficará visível para ambos no histórico da devolução.
              </p>

              <Button
                type="button"
                variant="destructive"
                onClick={openModal}
                disabled={!preflight.eligible || !preflight.cloudflareEmailConfigured}
                leftIcon={<ShieldIcon size={16} />}
              >
                Executar Reembolso no Mercado Pago
              </Button>
            </div>
          </div>

          {/* Existing refunds history */}
          {preflight.existingRefunds.length > 0 && (
            <div className="rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 space-y-3">
              <h4 className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                Registros de Reembolso desta Solicitação ({preflight.existingRefunds.length})
              </h4>
              <div className="divide-y divide-brand-border/40 dark:divide-dark-border/40">
                {preflight.existingRefunds.map((ref) => {
                  const statusBadge = getRefundStatusBadge(ref.status)
                  const isDudit = ref.initiated_by_role === "dudit_super_admin"
                  return (
                    <div key={ref.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                            {formatCurrency(ref.amount)}
                          </span>
                          <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                          <Badge variant={isDudit ? "green" : "gray"}>
                            {isDudit ? "Executado pela Dudit (Super-Admin)" : "Vendedor / ERP"}
                          </Badge>
                          <span className="text-xs text-brand-inactive-text dark:text-dark-body">
                            ({ref.refund_type === "full" ? "Integral" : "Parcial"})
                          </span>
                        </div>
                        <span className="text-xs text-brand-inactive-text dark:text-dark-body">
                          {formatDateTime(ref.created_at)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-brand-inactive-text dark:text-dark-body">
                        {ref.mp_refund_id && (
                          <span>
                            ID Reembolso MP: <strong className="font-mono text-brand-dark dark:text-dark-heading">{ref.mp_refund_id}</strong>
                          </span>
                        )}
                        {ref.mp_refund_status && (
                          <span>
                            Status MP: <strong className="uppercase">{ref.mp_refund_status}</strong>
                          </span>
                        )}
                      </div>

                      {ref.admin_reason && (
                        <p className="text-xs text-brand-dark dark:text-dark-heading bg-brand-gray/40 dark:bg-dark-border/30 rounded-lg px-3 py-2">
                          <strong>Motivo Dudit:</strong> {ref.admin_reason}
                        </p>
                      )}

                      {ref.error_message && (
                        <p className="text-xs text-red-600 dark:text-red-400">
                          Observação/Erro: {ref.error_message}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </FormSection>

      {/* Secure 3-Step Refund Modal */}
      <DefaultModal
        isOpen={modalOpen}
        onClose={closeModal}
        title={
          step === "configure"
            ? "Reembolso Mercado Pago — Etapa 1 de 2"
            : step === "verify"
              ? "Confirmação de Segurança — Etapa 2 de 2"
              : "Reembolso Executado com Sucesso"
        }
        maxWidth="md"
        footer={
          step === "configure" ? (
            <>
              <Button variant="outline" onClick={closeModal} disabled={submitting}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                onClick={() => void handleRequestOtp()}
                disabled={submitting || reason.trim().length < 15 || effectiveAmount <= 0}
              >
                {submitting ? "Enviando código..." : "Enviar código via Cloudflare Email"}
              </Button>
            </>
          ) : step === "verify" ? (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  if (!submitting) {
                    setStep("configure")
                    setModalError(null)
                  }
                }}
                disabled={submitting}
              >
                Voltar
              </Button>
              <Button
                variant="destructive"
                onClick={() => void handleExecuteRefund()}
                disabled={
                  submitting ||
                  remainingSeconds === 0 ||
                  otpCode.replace(/\D/g, "").length !== 6 ||
                  !password.trim() ||
                  confirmationPhrase.trim().toUpperCase() !== "REEMBOLSAR"
                }
              >
                {submitting ? "Estornando no Mercado Pago..." : "Confirmar e Estornar Agora"}
              </Button>
            </>
          ) : (
            <Button onClick={closeModal}>Fechar</Button>
          )
        }
      >
        {step === "configure" && (
          <div className="space-y-4">
            <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 p-3.5 text-xs text-red-900 dark:text-red-200 flex items-start gap-2.5">
              <AlertCircleIcon className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Operação financeira real e irreversível</p>
                <p className="mt-0.5">
                  O estorno será debitado diretamente do pagamento <strong>#{preflight.mpPaymentId}</strong> na conta Mercado Pago de <strong>{preflight.storeName}</strong>.
                </p>
              </div>
            </div>

            {/* Refund Type Selector */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-brand-dark dark:text-dark-heading">
                Tipo de Reembolso <span className="text-brand-red">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRefundType("full")}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    refundType === "full"
                      ? "border-brand-green bg-brand-green/5 dark:bg-brand-green/10"
                      : "border-brand-border dark:border-dark-border hover:bg-brand-gray/30"
                  }`}
                >
                  <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">Integral</p>
                  <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-0.5">
                    {formatCurrency(preflight.remainingRefundableAmount)}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setRefundType("partial")}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    refundType === "partial"
                      ? "border-brand-green bg-brand-green/5 dark:bg-brand-green/10"
                      : "border-brand-border dark:border-dark-border hover:bg-brand-gray/30"
                  }`}
                >
                  <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">Parcial</p>
                  <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-0.5">
                    Definir valor exato (até {formatCurrency(preflight.remainingRefundableAmount)})
                  </p>
                </button>
              </div>
            </div>

            {refundType === "partial" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-brand-dark dark:text-dark-heading">
                    Valor do Reembolso Parcial (R$) <span className="text-brand-red">*</span>
                  </label>
                  {preflight.suggestedReturnAmount > 0 &&
                    preflight.suggestedReturnAmount < preflight.remainingRefundableAmount && (
                      <button
                        type="button"
                        onClick={() =>
                          setPartialAmountInput(
                            preflight.suggestedReturnAmount.toFixed(2).replace(".", ","),
                          )
                        }
                        className="text-xs font-semibold text-brand-green hover:underline"
                      >
                        Usar valor dos itens ({formatCurrency(preflight.suggestedReturnAmount)})
                      </button>
                    )}
                </div>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={partialAmountInput}
                  onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                    setPartialAmountInput(e.target.value)
                  }
                  placeholder="Ex.: 49,90"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-brand-dark dark:text-dark-heading">
                Justificativa da Intervenção Dudit <span className="text-brand-red">*</span>
              </label>
              <FormTextarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                placeholder="Descreva claramente o motivo e as evidências comprovadas (este texto será enviado ao parceiro por e-mail/notificação e salvo no histórico visível para cliente e vendedor)."
              />
              <p className="text-[11px] text-brand-inactive-text dark:text-dark-body">
                Mínimo de 15 caracteres ({reason.trim().length}/1000).
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-brand-dark dark:text-dark-heading">
                Ajustar Risk Score da Loja (opcional, 0–100)
              </label>
              <Input
                type="number"
                min={0}
                max={100}
                value={riskScoreInput}
                onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                  setRiskScoreInput(e.target.value)
                }
                placeholder="Deixe igual para não alterar"
              />
            </div>

            {modalError && <InfoCard color="red" message={modalError} />}
          </div>
        )}

        {step === "verify" && otpChallenge && (
          <div className="space-y-4">
            <div className="rounded-xl border border-brand-border dark:border-dark-border bg-brand-gray/40 dark:bg-dark-border/30 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-brand-inactive-text dark:text-dark-body">Valor bloqueado neste código:</span>
                <strong className="text-red-600 dark:text-red-400 text-sm">
                  {formatCurrency(otpChallenge.amount)} ({otpChallenge.refundType === "full" ? "Integral" : "Parcial"})
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-brand-inactive-text dark:text-dark-body">Código enviado (Cloudflare Email) para:</span>
                <strong className="text-brand-dark dark:text-dark-heading">{otpChallenge.maskedEmail}</strong>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-brand-inactive-text dark:text-dark-body">Tempo restante do código:</span>
                <div className="flex items-center gap-2">
                  <strong className={remainingSeconds <= 60 ? "text-red-600" : "text-brand-dark dark:text-dark-heading"}>
                    {remainingSeconds > 0 ? formattedCountdown : "Expirado"}
                  </strong>
                  <button
                    type="button"
                    onClick={() => void handleRequestOtp()}
                    disabled={submitting}
                    className="text-brand-green font-semibold hover:underline"
                  >
                    Reenviar
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-brand-dark dark:text-dark-heading mb-1.5">
                Código de 6 dígitos (Cloudflare Email) <span className="text-brand-red">*</span>
              </label>
              <Input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpCode}
                onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                  setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="000000"
                autoComplete="one-time-code"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-brand-dark dark:text-dark-heading mb-1.5">
                Senha do Super-Admin <span className="text-brand-red">*</span>
              </label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                    setPassword(e.target.value)
                  }
                  placeholder="Digite sua senha de acesso..."
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-inactive-text hover:text-brand-dark dark:hover:text-dark-heading"
                >
                  <EyeIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-brand-dark dark:text-dark-heading mb-1.5">
                Digite <strong className="font-mono">REEMBOLSAR</strong> para confirmar <span className="text-brand-red">*</span>
              </label>
              <Input
                type="text"
                value={confirmationPhrase}
                onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                  setConfirmationPhrase(e.target.value)
                }
                placeholder="REEMBOLSAR"
                autoComplete="off"
              />
            </div>

            {modalError && <InfoCard color="red" message={modalError} />}
          </div>
        )}

        {step === "done" && executionResult && (
          <div className="space-y-4">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-4 flex items-start gap-3">
              <CheckCircleIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-sm text-emerald-900 dark:text-emerald-100 space-y-1">
                <p className="font-bold">
                  Estorno de {formatCurrency(executionResult.amount)} ({executionResult.refundType === "full" ? "Integral" : "Parcial"}) enviado ao Mercado Pago!
                </p>
                <p className="text-xs">
                  ID Reembolso MP: <strong className="font-mono">{executionResult.mpRefundId || "N/A"}</strong> • Status:{" "}
                  <strong className="uppercase">
                    {executionResult.mpStatus === "in_process" ? "Em processamento (Pix)" : "Aprovado"}
                  </strong>
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-brand-border dark:border-dark-border p-4 space-y-2 text-xs text-brand-dark dark:text-dark-heading">
              <p className="font-bold">Ações concluídas automaticamente:</p>
              <ul className="space-y-1.5 list-disc pl-4 text-brand-inactive-text dark:text-dark-body">
                <li>Histórico da troca/devolução atualizado com selo da Equipe Dudit (visível para cliente e vendedor).</li>
                <li>
                  E-mail detalhado ao parceiro:{" "}
                  <strong className="text-brand-dark dark:text-dark-heading">
                    {executionResult.partnerEmailSent ? "Enviado" : "Não enviado (verifique e-mail/SMTP2GO)"}
                  </strong>
                </li>
                <li>
                  Notificação Dudit/PWA ao time do parceiro:{" "}
                  <strong className="text-brand-dark dark:text-dark-heading">
                    {executionResult.partnerNotifiedCount} destinatário(s)
                  </strong>
                </li>
                <li>
                  Notificação Dudit/PWA ao cliente:{" "}
                  <strong className="text-brand-dark dark:text-dark-heading">
                    {executionResult.customerNotified ? "Enviada" : "Não disponível"}
                  </strong>
                </li>
                {executionResult.orderCancelled && (
                  <li>Pedido marcado como cancelado (reembolso integral do valor pago).</li>
                )}
              </ul>
            </div>
          </div>
        )}
      </DefaultModal>
    </div>
  )
}
