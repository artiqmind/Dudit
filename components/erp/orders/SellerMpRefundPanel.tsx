"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import DefaultModal from "@/components/reusable/DefaultModal"
import {
  Badge,
  Button,
  Checkbox,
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
  executeSellerOrderMpRefundAction,
  getSellerOrderMpRefundPreflightAction,
  requestSellerOrderRefundOtpAction,
  type ExecuteSellerOrderMpRefundResult,
  type RequestSellerOrderRefundOtpResult,
  type SellerOrderMpRefundPreflight,
} from "@/app/actions/erp/order-mp-refund"

interface SellerMpRefundPanelProps {
  partnerId: string
  orderId: string
  returnRequestId?: string | null
  onRefundCompleted?: (result?: ExecuteSellerOrderMpRefundResult) => void
}

export interface SellerMpRefundModalProps {
  isOpen: boolean
  onClose: (completed: boolean) => void
  partnerId: string
  orderId: string
  returnRequestId?: string | null
  /** Optional already-loaded preflight data to skip extra roundtrip */
  preflightData?: SellerOrderMpRefundPreflight | null
  /** Optional target refund total to prefill (distributed MP legs first, then manual) */
  initialTotalAmount?: number | null
  /** Optional initial reason text */
  initialReason?: string | null
  /** Prefer only Mercado Pago legs when distributing initialTotalAmount */
  preferMpOnly?: boolean
  onRefundCompleted?: (result: ExecuteSellerOrderMpRefundResult) => void
}

type ModalStep = "configure" | "verify" | "done"

function parseBRLInput(raw: string): number {
  const cleaned = String(raw || "")
    .replace(/\./g, "")
    .replace(",", ".")
    .replace(/[^\d.]/g, "")
    .trim()
  const num = Number(cleaned)
  if (!Number.isFinite(num) || num < 0) return 0
  return Math.round((num + Number.EPSILON) * 100) / 100
}

function formatInputAmount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return ""
  return value.toFixed(2).replace(".", ",")
}

function distributeInitialLegAmounts(
  legs: SellerOrderMpRefundPreflight["legs"],
  targetAmount?: number | null,
  preferMpOnly = false,
): Record<string, string> {
  const result: Record<string, string> = {}
  const eligible = legs.filter((l) => l.eligible && l.remainingRefundableAmount > 0.009)
  if (eligible.length === 0) return result

  if (typeof targetAmount !== "number" || !Number.isFinite(targetAmount) || targetAmount <= 0) {
    for (const leg of eligible) {
      result[leg.legKey] = formatInputAmount(leg.remainingRefundableAmount)
    }
    return result
  }

  let remaining = Math.round((targetAmount + Number.EPSILON) * 100) / 100
  const ordered = [
    ...eligible.filter((l) => l.kind === "mercadopago"),
    ...(preferMpOnly ? [] : eligible.filter((l) => l.kind === "manual")),
  ]

  for (const leg of ordered) {
    if (remaining <= 0.009) break
    const alloc = Math.min(remaining, leg.remainingRefundableAmount)
    if (alloc > 0.009) {
      result[leg.legKey] = formatInputAmount(alloc)
      remaining = Math.round((remaining - alloc + Number.EPSILON) * 100) / 100
    }
  }

  return result
}

function getRefundStatusBadge(status: string): {
  label: string
  variant: "green" | "orange" | "red" | "gray"
} {
  const s = String(status || "").toUpperCase()
  if (s === "APPROVED") return { label: "Aprovado MP", variant: "green" }
  if (s === "MANUAL") return { label: "Manual", variant: "gray" }
  if (s === "PROCESSING" || s === "PENDING" || s === "IN_PROCESS") {
    return { label: "Em processamento", variant: "orange" }
  }
  if (s === "FAILED") return { label: "Falhou", variant: "red" }
  return { label: status || "Registrado", variant: "gray" }
}

/**
 * Reusable 2-step + receipt refund modal (OTP via SMTP2GO + Password + Checkbox + REEMBOLSAR).
 * Can be opened either from SellerMpRefundPanel OR directly when approving a return in CreateReturnPage.
 */
export function SellerMpRefundModal({
  isOpen,
  onClose,
  partnerId,
  orderId,
  returnRequestId = null,
  preflightData = null,
  initialTotalAmount = null,
  initialReason = null,
  preferMpOnly = false,
  onRefundCompleted,
}: SellerMpRefundModalProps) {
  const { toast } = useToast()
  const [preflight, setPreflight] = useState<SellerOrderMpRefundPreflight | null>(preflightData)
  const [loadingPreflight, setLoadingPreflight] = useState(false)
  const [preflightError, setPreflightError] = useState<string | null>(null)

  const [step, setStep] = useState<ModalStep>("configure")
  const [legAmounts, setLegAmounts] = useState<Record<string, string>>({})
  const [reason, setReason] = useState("")
  const [otpChallenge, setOtpChallenge] = useState<RequestSellerOrderRefundOtpResult | null>(null)
  const [otpCode, setOtpCode] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [acknowledgeIrreversible, setAcknowledgeIrreversible] = useState(false)
  const [confirmationPhrase, setConfirmationPhrase] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)
  const [executionResult, setExecutionResult] = useState<ExecuteSellerOrderMpRefundResult | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState(0)

  const resetAndPrefill = useCallback(
    (data: SellerOrderMpRefundPreflight) => {
      setPreflight(data)
      setLegAmounts(distributeInitialLegAmounts(data.legs, initialTotalAmount, preferMpOnly))
      setReason(String(initialReason || "").trim())
      setStep("configure")
      setOtpChallenge(null)
      setOtpCode("")
      setPassword("")
      setShowPassword(false)
      setAcknowledgeIrreversible(false)
      setConfirmationPhrase("")
      setModalError(null)
      setExecutionResult(null)
    },
    [initialTotalAmount, initialReason, preferMpOnly],
  )

  const fetchLivePreflight = useCallback(async () => {
    if (!partnerId || !orderId) return
    setLoadingPreflight(true)
    setPreflightError(null)
    try {
      const res = await getSellerOrderMpRefundPreflightAction({
        partnerId,
        orderId,
        returnRequestId,
      })
      if (!res.success) {
        setPreflightError(res.error)
        setPreflight(null)
      } else {
        resetAndPrefill(res.data)
      }
    } catch (err: any) {
      setPreflightError(err?.message || "Erro ao consultar os pagamentos do pedido.")
      setPreflight(null)
    } finally {
      setLoadingPreflight(false)
    }
  }, [partnerId, orderId, returnRequestId, resetAndPrefill])

  // Initialize every time the modal opens
  useEffect(() => {
    if (!isOpen) return
    if (preflightData) {
      setPreflightError(null)
      resetAndPrefill(preflightData)
    } else {
      void fetchLivePreflight()
    }
  }, [isOpen, preflightData, resetAndPrefill, fetchLivePreflight])

  // Countdown timer for OTP expiration
  useEffect(() => {
    if (!otpChallenge?.expiresAt || step !== "verify") {
      setRemainingSeconds(0)
      return
    }
    const update = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(otpChallenge.expiresAt).getTime() - Date.now()) / 1000),
      )
      setRemainingSeconds(diff)
    }
    update()
    const interval = setInterval(update, 1000)
    return () => clearInterval(interval)
  }, [otpChallenge?.expiresAt, step])

  const eligibleLegs = useMemo(
    () => (preflight?.legs || []).filter((l) => l.eligible && l.remainingRefundableAmount > 0.009),
    [preflight],
  )

  const parsedSelection = useMemo(() => {
    let totalMp = 0
    let totalManual = 0
    const legsPayload: Array<{ legKey: string; amount: number }> = []

    for (const leg of eligibleLegs) {
      const val = parseBRLInput(legAmounts[leg.legKey] || "")
      if (val > 0) {
        legsPayload.push({ legKey: leg.legKey, amount: val })
        if (leg.kind === "mercadopago") totalMp += val
        else totalManual += val
      }
    }

    const total = Math.round((totalMp + totalManual + Number.EPSILON) * 100) / 100
    return {
      legsPayload,
      totalMp: Math.round((totalMp + Number.EPSILON) * 100) / 100,
      totalManual: Math.round((totalManual + Number.EPSILON) * 100) / 100,
      total,
    }
  }, [eligibleLegs, legAmounts])

  const fillAllMax = useCallback(() => {
    const next: Record<string, string> = {}
    for (const leg of eligibleLegs) {
      next[leg.legKey] = formatInputAmount(leg.remainingRefundableAmount)
    }
    setLegAmounts(next)
  }, [eligibleLegs])

  const clearAllAmounts = useCallback(() => {
    setLegAmounts({})
  }, [])

  const closeModal = () => {
    if (submitting) return
    const completed = Boolean(executionResult)
    setPassword("")
    setOtpCode("")
    setAcknowledgeIrreversible(false)
    setConfirmationPhrase("")
    setModalError(null)
    onClose(completed)
  }

  const handleRequestOtp = async () => {
    if (!preflight) return
    setModalError(null)

    const trimmedReason = reason.trim()
    if (trimmedReason.length < 10) {
      setModalError("Informe o motivo do reembolso com pelo menos 10 caracteres.")
      return
    }
    if (parsedSelection.legsPayload.length === 0 || parsedSelection.total <= 0) {
      setModalError("Informe um valor maior que R$ 0,00 em pelo menos um meio de pagamento.")
      return
    }

    for (const req of parsedSelection.legsPayload) {
      const leg = eligibleLegs.find((l) => l.legKey === req.legKey)
      if (leg && req.amount > leg.remainingRefundableAmount + 0.009) {
        setModalError(
          `O valor para "${leg.label}" não pode ultrapassar ${formatCurrency(leg.remainingRefundableAmount)}.`,
        )
        return
      }
    }

    setSubmitting(true)
    try {
      const res = await requestSellerOrderRefundOtpAction({
        partnerId,
        orderId,
        returnRequestId,
        legs: parsedSelection.legsPayload,
        reason: trimmedReason,
      })

      if (!res.success) {
        setModalError(res.error)
        return
      }

      setOtpChallenge(res.data)
      setOtpCode("")
      setPassword("")
      setAcknowledgeIrreversible(false)
      setConfirmationPhrase("")
      setStep("verify")
      toast({
        title: "Código de confirmação enviado",
        description: `Verifique o e-mail ${res.data.maskedEmail} (inclusive a pasta de spam).`,
      })
    } catch (err: any) {
      setModalError(err?.message || "Erro ao enviar código de segurança.")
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
      setModalError("Informe a senha da sua conta para confirmar.")
      return
    }
    if (!acknowledgeIrreversible) {
      setModalError("Marque a caixa de confirmação de ciência antes de continuar.")
      return
    }
    if (confirmationPhrase.trim().toUpperCase() !== "REEMBOLSAR") {
      setModalError('Digite exatamente "REEMBOLSAR" no campo de confirmação.')
      return
    }

    setSubmitting(true)
    try {
      const res = await executeSellerOrderMpRefundAction({
        partnerId,
        challengeId: otpChallenge.challengeId,
        otpCode: cleanCode,
        password,
        confirmationPhrase: confirmationPhrase.trim(),
        acknowledgeIrreversible: true,
      })

      if (!res.success) {
        setModalError(res.error)
        return
      }

      setExecutionResult(res.data)
      setPassword("")
      setOtpCode("")
      setAcknowledgeIrreversible(false)
      setConfirmationPhrase("")
      setStep("done")
      toast({
        title: res.data.hasPartialFailure
          ? "Reembolso parcialmente concluído"
          : "Reembolso executado com sucesso",
        description: `Total reembolsado: ${formatCurrency(res.data.totalAmount)}.`,
      })
      onRefundCompleted?.(res.data)
    } catch (err: any) {
      setModalError(err?.message || "Erro inesperado ao executar o reembolso.")
    } finally {
      setSubmitting(false)
    }
  }

  const formattedCountdown = `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(
    remainingSeconds % 60,
  ).padStart(2, "0")}`

  return (
    <DefaultModal
      isOpen={isOpen}
      onClose={closeModal}
      title={
        loadingPreflight
          ? "Consultando pagamentos no Mercado Pago..."
          : step === "configure"
            ? "Configurar Reembolso — Etapa 1 de 2"
            : step === "verify"
              ? "Confirmação de Segurança — Etapa 2 de 2"
              : "Reembolso Concluído"
      }
      maxWidth="md"
      footer={
        loadingPreflight ? (
          <Button variant="outline" onClick={closeModal}>
            Cancelar
          </Button>
        ) : preflightError || !preflight || !preflight.eligible || !preflight.smtp2goConfigured ? (
          <div className="flex w-full items-center gap-2 sm:justify-end">
            <Button variant="outline" onClick={closeModal}>
              Fechar
            </Button>
            {preflightError && (
              <Button onClick={() => void fetchLivePreflight()} leftIcon={<ReloadIcon size={16} />}>
                Tentar novamente
              </Button>
            )}
          </div>
        ) : step === "configure" ? (
          <>
            <Button variant="outline" onClick={closeModal} disabled={submitting}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleRequestOtp()}
              disabled={submitting || reason.trim().length < 10 || parsedSelection.total <= 0}
            >
              {submitting ? "Enviando código..." : "Enviar código para meu e-mail"}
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
                !acknowledgeIrreversible ||
                confirmationPhrase.trim().toUpperCase() !== "REEMBOLSAR"
              }
            >
              {submitting ? "Processando reembolso..." : "Confirmar e Executar Reembolso"}
            </Button>
          </>
        ) : (
          <Button onClick={closeModal}>Fechar</Button>
        )
      }
    >
      {loadingPreflight ? (
        <div className="flex flex-col items-center justify-center min-h-[180px] gap-3">
          <ThreeDotsLoader />
          <p className="text-xs text-brand-inactive-text dark:text-dark-body">
            Consultando saldos e meios de pagamento ao vivo no Mercado Pago...
          </p>
        </div>
      ) : preflightError || !preflight ? (
        <InfoCard
          color="red"
          message={preflightError || "Não foi possível carregar os dados de pagamento do pedido."}
        />
      ) : !preflight.smtp2goConfigured ? (
        <InfoCard
          color="red"
          message="O serviço de envio de e-mails de verificação (SMTP2GO) não está disponível neste ambiente no momento."
        />
      ) : !preflight.eligible ? (
        <div className="space-y-3">
          <InfoCard
            color="orange"
            message={
              preflight.ineligibleReason ||
              "Este pedido não possui saldo elegível para reembolso no momento."
            }
          />
        </div>
      ) : step === "configure" ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 p-3.5 text-xs text-red-900 dark:text-red-200 flex items-start gap-2.5">
            <AlertCircleIcon className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Digite o valor exato em cada meio que deseja reembolsar</p>
              <p className="mt-0.5">
                Deixe em branco ou zerado os meios que não devem ser reembolsados. Valores em{" "}
                <strong>Mercado Pago</strong> disparam estorno real e irreversível na API do MP;
                valores em meios <strong>Direto / Manual</strong> são registrados no financeiro e
                histórico (você realiza o repasse direto ao cliente).
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-brand-dark dark:text-dark-heading">
              Valores por Meio de Pagamento <span className="text-brand-red">*</span>
            </span>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={fillAllMax}
                className="font-semibold text-brand-green hover:underline"
              >
                Reembolsar tudo
              </button>
              <button
                type="button"
                onClick={clearAllAmounts}
                className="font-semibold text-brand-inactive-text hover:underline"
              >
                Zerar
              </button>
            </div>
          </div>

          <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
            {eligibleLegs.map((leg) => (
              <div
                key={leg.legKey}
                className="rounded-xl border border-brand-border dark:border-dark-border p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-brand-dark dark:text-dark-heading truncate">
                      {leg.label}
                    </p>
                    <p className="text-[11px] text-brand-inactive-text dark:text-dark-body">
                      {leg.kind === "mercadopago"
                        ? `Estorno automático MP • ID ${leg.mpPaymentId}`
                        : "Registro manual/direto no ERP"}
                    </p>
                  </div>
                  <Badge variant={leg.kind === "mercadopago" ? "blue" : "gray"}>
                    Até {formatCurrency(leg.remainingRefundableAmount)}
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <Input
                      type="text"
                      inputMode="decimal"
                      value={legAmounts[leg.legKey] ?? ""}
                      onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                        setLegAmounts((prev) => ({ ...prev, [leg.legKey]: e.target.value }))
                      }
                      placeholder="0,00"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setLegAmounts((prev) => ({
                        ...prev,
                        [leg.legKey]: formatInputAmount(leg.remainingRefundableAmount),
                      }))
                    }
                  >
                    Integral
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Live total summary */}
          <div className="rounded-xl bg-brand-gray/40 dark:bg-dark-border/30 p-3.5 space-y-1 text-xs">
            {parsedSelection.totalMp > 0 && (
              <div className="flex justify-between">
                <span className="text-brand-inactive-text dark:text-dark-body">
                  Estorno automático (Mercado Pago):
                </span>
                <strong className="text-brand-dark dark:text-dark-heading">
                  {formatCurrency(parsedSelection.totalMp)}
                </strong>
              </div>
            )}
            {parsedSelection.totalManual > 0 && (
              <div className="flex justify-between">
                <span className="text-brand-inactive-text dark:text-dark-body">
                  Registro manual / direto:
                </span>
                <strong className="text-brand-dark dark:text-dark-heading">
                  {formatCurrency(parsedSelection.totalManual)}
                </strong>
              </div>
            )}
            <div className="flex justify-between pt-1 border-t border-brand-border/50 dark:border-dark-border/50 text-sm">
              <span className="font-bold text-brand-dark dark:text-dark-heading">
                Total a reembolsar:
              </span>
              <strong className="text-red-600 dark:text-red-400">
                {formatCurrency(parsedSelection.total)}
              </strong>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-brand-dark dark:text-dark-heading">
              Motivo do Reembolso <span className="text-brand-red">*</span>
            </label>
            <FormTextarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="Informe o motivo do reembolso (será salvo no histórico do pedido e enviado no e-mail do cliente)."
            />
            <p className="text-[11px] text-brand-inactive-text dark:text-dark-body">
              Mínimo de 10 caracteres ({reason.trim().length}/1000).
            </p>
          </div>

          {modalError && <InfoCard color="red" message={modalError} />}
        </div>
      ) : step === "verify" && otpChallenge ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-brand-border dark:border-dark-border bg-brand-gray/40 dark:bg-dark-border/30 p-3.5 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-brand-inactive-text dark:text-dark-body">
                Total travado neste código:
              </span>
              <strong className="text-red-600 dark:text-red-400 text-sm">
                {formatCurrency(otpChallenge.amount)}
              </strong>
            </div>

            <div className="space-y-1 pt-1 border-t border-brand-border/40 dark:border-dark-border/40">
              {otpChallenge.legs.map((l) => (
                <div key={l.legKey} className="flex justify-between gap-2">
                  <span className="text-brand-dark dark:text-dark-heading truncate">
                    • {l.label} ({l.kind === "mercadopago" ? "MP" : "Manual"})
                  </span>
                  <strong className="text-brand-dark dark:text-dark-heading shrink-0">
                    {formatCurrency(l.amount)}
                  </strong>
                </div>
              ))}
            </div>

            <div className="flex justify-between pt-1 border-t border-brand-border/40 dark:border-dark-border/40">
              <span className="text-brand-inactive-text dark:text-dark-body">
                Código enviado por e-mail para:
              </span>
              <strong className="text-brand-dark dark:text-dark-heading">
                {otpChallenge.maskedEmail}
              </strong>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-brand-inactive-text dark:text-dark-body">
                Tempo restante do código:
              </span>
              <div className="flex items-center gap-2">
                <strong
                  className={
                    remainingSeconds <= 60
                      ? "text-red-600"
                      : "text-brand-dark dark:text-dark-heading"
                  }
                >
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
              Código de 6 dígitos enviado no seu e-mail <span className="text-brand-red">*</span>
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
              Senha da sua conta Dudit <span className="text-brand-red">*</span>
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
              Digite <strong className="font-mono">REEMBOLSAR</strong> para confirmar{" "}
              <span className="text-brand-red">*</span>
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

          <div className="flex items-start gap-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 p-3.5">
            <Checkbox
              checked={acknowledgeIrreversible}
              onChange={(checked: boolean) => setAcknowledgeIrreversible(Boolean(checked))}
            />
            <button
              type="button"
              onClick={() => setAcknowledgeIrreversible(!acknowledgeIrreversible)}
              className="text-left text-xs font-medium text-amber-900 dark:text-amber-200 leading-relaxed select-none"
            >
              Estou ciente de que este reembolso de{" "}
              <strong>{formatCurrency(otpChallenge.amount)}</strong>{" "}
              {otpChallenge.hasMpLegs && otpChallenge.hasManualLegs
                ? "estornará dinheiro real de forma irreversível na minha conta Mercado Pago (meios MP) e registrará o reembolso manual para devolução direta ao cliente (meios manuais),"
                : otpChallenge.hasMpLegs
                  ? "movimenta dinheiro real na minha conta Mercado Pago e é irreversível,"
                  : "será registrado no financeiro e histórico do pedido e que o repasse do valor em meio manual/direto é de minha responsabilidade,"}{" "}
              ficará salvo no histórico do pedido e notificará o cliente por e-mail e Dudit/PWA.
            </button>
          </div>

          {modalError && <InfoCard color="red" message={modalError} />}
        </div>
      ) : step === "done" && executionResult ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-4 flex items-start gap-3">
            <CheckCircleIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-sm text-emerald-900 dark:text-emerald-100 space-y-1">
              <p className="font-bold">
                Reembolso total de {formatCurrency(executionResult.totalAmount)} concluído!
              </p>
              {executionResult.hasPartialFailure && (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  Um ou mais meios não puderam ser processados — confira o detalhamento abaixo.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-brand-border dark:border-dark-border p-3.5 space-y-2 text-xs">
            <p className="font-bold text-brand-dark dark:text-dark-heading">
              Resultado por meio de pagamento:
            </p>
            {executionResult.legResults.map((leg) => {
              const badge = getRefundStatusBadge(leg.status)
              return (
                <div
                  key={leg.legKey}
                  className="flex flex-col gap-1 py-1.5 border-b last:border-b-0 border-brand-border/40 dark:border-dark-border/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-brand-dark dark:text-dark-heading">
                      {leg.label} — {formatCurrency(leg.amount)}
                    </span>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>
                  {leg.mpRefundId && (
                    <span className="text-[11px] font-mono text-brand-inactive-text dark:text-dark-body">
                      ID Reembolso MP: {leg.mpRefundId}
                    </span>
                  )}
                  {leg.error && (
                    <span className="text-[11px] text-red-600 dark:text-red-400">
                      Erro: {leg.error}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          <div className="rounded-xl border border-brand-border dark:border-dark-border p-4 space-y-2 text-xs text-brand-dark dark:text-dark-heading">
            <p className="font-bold">Ações concluídas automaticamente:</p>
            <ul className="space-y-1.5 list-disc pl-4 text-brand-inactive-text dark:text-dark-body">
              <li>Histórico do pedido atualizado (visível para você e para o cliente).</li>
              <li>
                E-mail de comprovante ao cliente:{" "}
                <strong className="text-brand-dark dark:text-dark-heading">
                  {executionResult.customerEmailSent
                    ? "Enviado"
                    : "Não enviado (cliente sem e-mail cadastrado)"}
                </strong>
              </li>
              <li>
                Notificação Dudit/PWA ao cliente:{" "}
                <strong className="text-brand-dark dark:text-dark-heading">
                  {executionResult.customerNotified
                    ? "Enviada"
                    : "Não enviada (pedido sem conta vinculada)"}
                </strong>
              </li>
              <li>
                Notificação à equipe da loja:{" "}
                <strong className="text-brand-dark dark:text-dark-heading">
                  {executionResult.partnerNotifiedCount} usuário(s) notificado(s)
                </strong>
              </li>
              {executionResult.orderCancelled && (
                <li>
                  Pedido marcado automaticamente como{" "}
                  <strong className="text-brand-dark dark:text-dark-heading">Cancelado</strong>{" "}
                  (100% do valor pago do pedido foi reembolsado).
                </li>
              )}
            </ul>
          </div>
        </div>
      ) : null}
    </DefaultModal>
  )
}

export function SellerMpRefundPanel({
  partnerId,
  orderId,
  returnRequestId = null,
  onRefundCompleted,
}: SellerMpRefundPanelProps) {
  const [preflight, setPreflight] = useState<SellerOrderMpRefundPreflight | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)

  const loadPreflight = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await getSellerOrderMpRefundPreflightAction({
        partnerId,
        orderId,
        returnRequestId,
      })
      if (!res.success) {
        setLoadError(res.error)
        setPreflight(null)
      } else {
        setPreflight(res.data)
      }
    } catch (err: any) {
      setLoadError(err?.message || "Erro ao consultar os pagamentos do pedido.")
      setPreflight(null)
    } finally {
      setLoading(false)
    }
  }, [partnerId, orderId, returnRequestId])

  useEffect(() => {
    void loadPreflight()
  }, [loadPreflight])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[220px]">
        <ThreeDotsLoader />
      </div>
    )
  }

  if (loadError || !preflight) {
    return (
      <div className="space-y-4">
        <InfoCard
          message={loadError || "Não foi possível carregar os dados de pagamento do pedido."}
          color="red"
        />
        <Button
          variant="outline"
          onClick={() => void loadPreflight()}
          leftIcon={<ReloadIcon size={16} />}
        >
          Tentar novamente
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <FormSection
        title="Reembolso do Pedido (Mercado Pago & Meios Diretos)"
        description="Defina valores integrais ou parciais por meio de pagamento utilizado no pedido. Pagamentos via Mercado Pago (Pix, cartão, boleto, saldo MP ou parcelado, em até 180 dias) são estornados automaticamente pela API; meios diretos/manuais (dinheiro, Pix direto, maquininha) ficam registrados no financeiro e histórico. Exige código por e-mail, senha e confirmação."
      >
        <div className="space-y-5">
          {/* Summary Header Card */}
          <div className="rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldIcon className="w-5 h-5 text-brand-green shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                    Resumo Financeiro para Reembolso
                  </h3>
                  <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                    Pedido #{preflight.orderNumber}
                    {preflight.returnCode ? ` • ${preflight.returnCode}` : ""} • Cliente:{" "}
                    {preflight.customerName}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Badge variant={preflight.eligible ? "green" : "red"}>
                  {preflight.eligible ? "Elegível para reembolso" : "Indisponível"}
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

            {/* Order-level metrics */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-brand-border/50 dark:border-dark-border/50">
              <div className="rounded-lg bg-brand-gray/40 dark:bg-dark-border/30 p-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body">
                  Total Pago no Pedido
                </span>
                <span className="mt-1 block text-sm font-bold text-brand-dark dark:text-dark-heading">
                  {formatCurrency(preflight.orderTotalPaid)}
                </span>
              </div>

              <div className="rounded-lg bg-brand-gray/40 dark:bg-dark-border/30 p-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body">
                  Já Reembolsado
                </span>
                <span className="mt-1 block text-sm font-bold text-brand-dark dark:text-dark-heading">
                  {formatCurrency(preflight.orderTotalAlreadyRefunded)}
                </span>
              </div>

              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                  Estornável (Mercado Pago)
                </span>
                <span className="mt-1 block text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(preflight.totalMpRemaining)}
                </span>
              </div>

              <div className="rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 p-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                  Reembolsável (Manual)
                </span>
                <span className="mt-1 block text-base font-extrabold text-blue-700 dark:text-blue-300">
                  {formatCurrency(preflight.totalManualRemaining)}
                </span>
              </div>
            </div>

            {/* Per-leg breakdown list */}
            {preflight.legs.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-brand-border/50 dark:border-dark-border/50">
                <p className="text-xs font-bold text-brand-dark dark:text-dark-heading">
                  Meios de Pagamento Identificados ({preflight.legs.length})
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {preflight.legs.map((leg) => (
                    <div
                      key={leg.legKey}
                      className="rounded-xl border border-brand-border dark:border-dark-border p-3.5 space-y-2 bg-brand-gray/20 dark:bg-dark-border/20"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-brand-dark dark:text-dark-heading truncate">
                            {leg.label}
                          </p>
                          {leg.mpPaymentId && (
                            <p className="text-[11px] font-mono text-brand-inactive-text dark:text-dark-body">
                              ID MP: {leg.mpPaymentId}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge variant={leg.kind === "mercadopago" ? "blue" : "gray"}>
                            {leg.kind === "mercadopago" ? "Automático MP" : "Direto / Manual"}
                          </Badge>
                          <Badge variant={leg.eligible ? "green" : "red"}>
                            {leg.eligible ? "Disponível" : "Indisponível"}
                          </Badge>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                        <div>
                          <span className="block text-[10px] uppercase text-brand-inactive-text dark:text-dark-body">
                            Pago
                          </span>
                          <strong className="text-brand-dark dark:text-dark-heading">
                            {formatCurrency(leg.paidAmount)}
                          </strong>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase text-brand-inactive-text dark:text-dark-body">
                            Reembolsado
                          </span>
                          <strong className="text-brand-dark dark:text-dark-heading">
                            {formatCurrency(leg.alreadyRefundedAmount)}
                          </strong>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase text-brand-inactive-text dark:text-dark-body">
                            Disponível
                          </span>
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(leg.remainingRefundableAmount)}
                          </strong>
                        </div>
                      </div>

                      {leg.kind === "mercadopago" && leg.daysRemaining !== null && (
                        <p className="text-[11px] text-brand-inactive-text dark:text-dark-body">
                          Janela MP 180 dias:{" "}
                          <strong
                            className={
                              leg.within180Days
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-red-600 dark:text-red-400"
                            }
                          >
                            {leg.within180Days
                              ? `${leg.daysRemaining} dia(s) restante(s)`
                              : "Prazo expirado"}
                          </strong>
                        </p>
                      )}

                      {!leg.eligible && leg.ineligibleReason && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">
                          {leg.ineligibleReason}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!preflight.smtp2goConfigured && (
              <InfoCard
                color="red"
                message="O serviço de envio de e-mails de verificação (SMTP2GO) não está disponível neste ambiente no momento."
              />
            )}

            {!preflight.eligible && preflight.ineligibleReason && (
              <InfoCard color="orange" message={preflight.ineligibleReason} />
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-brand-inactive-text dark:text-dark-body max-w-xl">
                O pedido só é marcado como cancelado automaticamente se a soma de todos os reembolsos atingir 100% do valor pago. O cliente recebe e-mail e notificação Dudit/PWA.
              </p>

              <Button
                type="button"
                variant="destructive"
                onClick={() => setModalOpen(true)}
                disabled={!preflight.eligible || !preflight.smtp2goConfigured}
                leftIcon={<ShieldIcon size={16} />}
              >
                Iniciar Reembolso
              </Button>
            </div>
          </div>

          {/* Existing refunds history */}
          {preflight.existingRefunds.length > 0 && (
            <div className="rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 space-y-3">
              <h4 className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                Reembolsos Registrados neste Pedido ({preflight.existingRefunds.length})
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
                            {isDudit ? "Executado pela Dudit" : "Vendedor / ERP"}
                          </Badge>
                          <span className="text-xs text-brand-inactive-text dark:text-dark-body">
                            ({ref.payment_method || ref.payment_provider || "Mercado Pago"} •{" "}
                            {ref.refund_type === "full" ? "Integral" : "Parcial"})
                          </span>
                        </div>
                        <span className="text-xs text-brand-inactive-text dark:text-dark-body">
                          {formatDateTime(ref.created_at)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-brand-inactive-text dark:text-dark-body">
                        {ref.mp_payment_id && (
                          <span>
                            ID Pagamento MP:{" "}
                            <strong className="font-mono text-brand-dark dark:text-dark-heading">
                              {ref.mp_payment_id}
                            </strong>
                          </span>
                        )}
                        {ref.mp_refund_id && (
                          <span>
                            ID Reembolso MP:{" "}
                            <strong className="font-mono text-brand-dark dark:text-dark-heading">
                              {ref.mp_refund_id}
                            </strong>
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
                          <strong>Motivo:</strong> {ref.admin_reason}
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

      <SellerMpRefundModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        partnerId={partnerId}
        orderId={orderId}
        returnRequestId={returnRequestId}
        preflightData={preflight}
        onRefundCompleted={(res) => {
          void loadPreflight()
          onRefundCompleted?.(res)
        }}
      />
    </div>
  )
}
