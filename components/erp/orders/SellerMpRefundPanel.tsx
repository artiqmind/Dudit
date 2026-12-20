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
  ListItem,
  ThreeDotsLoader,
} from "@/components/reusable"
import { HorizontalKPICard } from "@/components/erp/dashboard/cards/HorizontalKPICard"
import {
  CreditCardIcon,
  EyeIcon,
  HistoryIcon,
  MoneyIcon,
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
          ? "Consultando pagamentos..."
          : step === "configure"
            ? "Configurar reembolso"
            : step === "verify"
              ? "Confirmar reembolso"
              : "Reembolso concluído"
      }
      maxWidth="xl"
      footer={
        loadingPreflight ? (
          <Button variant="outline" onClick={closeModal} className="h-11 flex-1 sm:flex-none">
            Cancelar
          </Button>
        ) : preflightError || !preflight || !preflight.eligible || !preflight.smtp2goConfigured ? (
          <div className="flex w-full items-center gap-3 sm:justify-end">
            <Button variant="outline" onClick={closeModal} className="h-11 flex-1 sm:flex-none">
              Fechar
            </Button>
            {preflightError && (
              <Button
                onClick={() => void fetchLivePreflight()}
                leftIcon={<ReloadIcon size={16} />}
                className="h-11 flex-1 sm:flex-none"
              >
                Tentar novamente
              </Button>
            )}
          </div>
        ) : step === "configure" ? (
          <div className="flex w-full items-center gap-3 sm:justify-end">
            <Button
              variant="outline"
              onClick={closeModal}
              disabled={submitting}
              className="h-11 flex-1 sm:flex-none"
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleRequestOtp()}
              disabled={submitting || reason.trim().length < 10 || parsedSelection.total <= 0}
              isLoading={submitting}
              className="h-11 flex-1 sm:flex-none"
            >
              {submitting ? "Enviando código..." : "Enviar código para meu e-mail"}
            </Button>
          </div>
        ) : step === "verify" ? (
          <div className="flex w-full items-center gap-3 sm:justify-end">
            <Button
              variant="outline"
              onClick={() => {
                if (!submitting) {
                  setStep("configure")
                  setModalError(null)
                }
              }}
              disabled={submitting}
              className="h-11 flex-1 sm:flex-none"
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
              isLoading={submitting}
              className="h-11 flex-1 sm:flex-none"
            >
              {submitting ? "Processando reembolso..." : "Confirmar e executar reembolso"}
            </Button>
          </div>
        ) : (
          <Button onClick={closeModal} className="h-11 flex-1 sm:flex-none">
            Fechar
          </Button>
        )
      }
    >
      {loadingPreflight ? (
        <div className="flex min-h-[200px] flex-col items-center justify-center gap-3">
          <ThreeDotsLoader />
          <div className="text-center">
            <p className="text-sm font-medium text-brand-dark dark:text-dark-heading">
              Consultando saldos no Mercado Pago
            </p>
            <p className="mt-1 text-xs text-brand-inactive-text dark:text-dark-body">
              Buscando meios de pagamento e valores disponíveis ao vivo.
            </p>
          </div>
        </div>
      ) : preflightError || !preflight ? (
        <div className="space-y-4">
          <InfoCard
            color="red"
            title="Não foi possível carregar o reembolso"
            message={preflightError || "Não foi possível carregar os dados de pagamento do pedido."}
          />
        </div>
      ) : !preflight.smtp2goConfigured ? (
        <InfoCard
          color="red"
          title="Verificação por e-mail indisponível"
          message="O serviço de envio de e-mails de verificação (SMTP2GO) não está disponível neste ambiente no momento."
        />
      ) : !preflight.eligible ? (
        <div className="space-y-4">
          <InfoCard
            color="orange"
            title="Reembolso indisponível"
            message={
              preflight.ineligibleReason ||
              "Este pedido não possui saldo elegível para reembolso no momento."
            }
          />
        </div>
      ) : step === "configure" ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="blue" icon={null}>
              Etapa 1 de 2
            </Badge>
            <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">
              Pedido #{preflight.orderNumber} • {preflight.customerName}
            </span>
          </div>

          <InfoCard
            color="orange"
            title="Revise os valores antes de continuar"
            message={
              <>
                Deixe zerado o meio que não deve ser reembolsado. Valores em{" "}
                <strong className="font-semibold">Mercado Pago</strong> disparam estorno real e
                irreversível na API do MP; valores em{" "}
                <strong className="font-semibold">meios diretos/manuais</strong> são registrados no
                financeiro e no histórico do pedido.
              </>
            }
          />

          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-brand-dark dark:text-dark-heading">
                  Valores por meio de pagamento <span className="text-brand-red">*</span>
                </h4>
                <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                  Informe o valor exato que deseja reembolsar em cada meio.
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  onClick={fillAllMax}
                >
                  Reembolsar tudo
                </Button>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-8 px-2 text-xs text-brand-inactive-text dark:text-dark-body"
                  onClick={clearAllAmounts}
                >
                  Zerar
                </Button>
              </div>
            </div>

            <div className="max-h-[280px] space-y-3 overflow-y-auto pr-1">
              {eligibleLegs.map((leg) => {
                const isMp = leg.kind === "mercadopago"
                return (
                  <div
                    key={leg.legKey}
                    className="space-y-3 rounded-2xl border border-brand-border bg-white p-4 dark:border-dark-border dark:bg-dark-surface"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                            isMp
                              ? "bg-brand-blue-secondary text-brand-blue dark:bg-blue-950/30"
                              : "bg-brand-orange-secondary text-brand-orange dark:bg-orange-950/30"
                          }`}
                        >
                          {isMp ? <CreditCardIcon size={16} /> : <MoneyIcon size={16} />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-bold text-brand-dark dark:text-dark-heading">
                              {leg.label}
                            </p>
                            <Badge variant={isMp ? "blue" : "gray"} icon={null}>
                              {isMp ? "Mercado Pago" : "Manual"}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-brand-inactive-text dark:text-dark-body">
                            {isMp
                              ? `Estorno automático MP${leg.mpPaymentId ? ` • ID ${leg.mpPaymentId}` : ""}`
                              : "Registro manual/direto no ERP"}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="block text-[11px] text-brand-inactive-text dark:text-dark-body">
                          Disponível
                        </span>
                        <span className="block text-sm font-bold text-brand-dark dark:text-dark-heading">
                          {formatCurrency(leg.remainingRefundableAmount)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={legAmounts[leg.legKey] ?? ""}
                          onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                            setLegAmounts((prev) => ({ ...prev, [leg.legKey]: e.target.value }))
                          }
                          placeholder="0,00"
                          prefix={
                            <span className="text-xs font-semibold text-brand-inactive-text dark:text-dark-body">
                              R$
                            </span>
                          }
                          aria-label={`Valor para ${leg.label}`}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-[42px] shrink-0"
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
                )
              })}
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-brand-border bg-brand-gray p-4 dark:border-dark-border dark:bg-dark-border/30">
            {parsedSelection.totalMp > 0 && (
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-medium text-brand-inactive-text dark:text-dark-body">
                  Estorno automático (Mercado Pago)
                </span>
                <strong className="font-semibold text-brand-dark dark:text-dark-heading">
                  {formatCurrency(parsedSelection.totalMp)}
                </strong>
              </div>
            )}
            {parsedSelection.totalManual > 0 && (
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-medium text-brand-inactive-text dark:text-dark-body">
                  Registro manual/direto
                </span>
                <strong className="font-semibold text-brand-dark dark:text-dark-heading">
                  {formatCurrency(parsedSelection.totalManual)}
                </strong>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 border-t border-dashed border-brand-border pt-2.5 dark:border-dark-border">
              <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                Total a reembolsar
              </span>
              <span className="text-lg font-bold tracking-tight text-brand-dark dark:text-dark-heading">
                {formatCurrency(parsedSelection.total)}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <FormTextarea
              name="seller-refund-reason"
              label="Motivo do reembolso"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={1000}
              showCharacterCount
              placeholder="Informe o motivo do reembolso (será salvo no histórico do pedido e enviado no e-mail do cliente)."
            />
            <p className="text-[11px] text-brand-inactive-text dark:text-dark-body">
              Mínimo de 10 caracteres.
            </p>
          </div>

          {modalError && <InfoCard color="red" message={modalError} />}
        </div>
      ) : step === "verify" && otpChallenge ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="orange" icon={null}>
              Etapa 2 de 2
            </Badge>
            <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">
              Pedido #{preflight.orderNumber} • {preflight.customerName}
            </span>
          </div>

          <div className="space-y-3 rounded-2xl border border-brand-border bg-brand-gray p-4 dark:border-dark-border dark:bg-dark-border/30">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                Resumo do reembolso
              </h4>
              <Badge variant="red" icon={null}>
                Irreversível
              </Badge>
            </div>

            <div className="space-y-1.5">
              {otpChallenge.legs.map((l) => (
                <div key={l.legKey} className="flex items-center justify-between gap-3 text-xs">
                  <span className="truncate text-brand-dark dark:text-dark-heading">
                    {l.label}{" "}
                    <span className="text-brand-inactive-text dark:text-dark-body">
                      ({l.kind === "mercadopago" ? "Mercado Pago" : "Manual"})
                    </span>
                  </span>
                  <strong className="shrink-0 font-semibold text-brand-dark dark:text-dark-heading">
                    {formatCurrency(l.amount)}
                  </strong>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-dashed border-brand-border pt-3 dark:border-dark-border">
              <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                Total a reembolsar
              </span>
              <span className="text-lg font-bold tracking-tight text-brand-dark dark:text-dark-heading">
                {formatCurrency(otpChallenge.amount)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-brand-border pt-3 text-xs dark:border-dark-border">
              <span className="text-brand-inactive-text dark:text-dark-body">
                Código enviado para{" "}
                <strong className="font-semibold text-brand-dark dark:text-dark-heading">
                  {otpChallenge.maskedEmail}
                </strong>
              </span>
              <div className="flex items-center gap-2">
                <span
                  className={`font-semibold tabular-nums ${
                    remainingSeconds <= 60
                      ? "text-brand-red"
                      : "text-brand-dark dark:text-dark-heading"
                  }`}
                >
                  {remainingSeconds > 0 ? formattedCountdown : "Expirado"}
                </span>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto px-0 text-xs"
                  onClick={() => void handleRequestOtp()}
                  disabled={submitting}
                >
                  Reenviar
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <Input
              label="Código de verificação (6 dígitos)"
              required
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

            <Input
              label="Senha da sua conta Dudit"
              required
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                setPassword(e.target.value)
              }
              placeholder="Digite sua senha de acesso..."
              autoComplete="current-password"
              suffix={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="text-brand-inactive-text transition-colors hover:text-brand-dark dark:hover:text-dark-heading"
                >
                  <EyeIcon className="h-4 w-4" />
                </button>
              }
            />

            <Input
              label="Digite REEMBOLSAR para confirmar"
              required
              type="text"
              value={confirmationPhrase}
              onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                setConfirmationPhrase(e.target.value)
              }
              placeholder="REEMBOLSAR"
              autoComplete="off"
            />
          </div>

          <InfoCard
            color="orange"
            title="Ciência da operação"
            message={
              <>
                Estou ciente de que este reembolso de{" "}
                <strong className="font-semibold">
                  {formatCurrency(otpChallenge.amount)}
                </strong>{" "}
                {otpChallenge.hasMpLegs && otpChallenge.hasManualLegs
                  ? "estornará dinheiro real de forma irreversível na minha conta Mercado Pago (meios MP) e registrará o reembolso manual para devolução direta ao cliente (meios manuais),"
                  : otpChallenge.hasMpLegs
                    ? "movimenta dinheiro real na minha conta Mercado Pago e é irreversível,"
                    : "será registrado no financeiro e histórico do pedido e que o repasse do valor em meio manual/direto é de minha responsabilidade,"}{" "}
                ficará salvo no histórico do pedido e notificará o cliente por e-mail e Dudit/PWA.
              </>
            }
            bottomElement={
              <Checkbox
                checked={acknowledgeIrreversible}
                onChange={(checked) => setAcknowledgeIrreversible(Boolean(checked))}
                label="Confirmo que estou ciente e autorizo o reembolso"
              />
            }
          />

          {modalError && <InfoCard color="red" message={modalError} />}
        </div>
      ) : step === "done" && executionResult ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant={executionResult.hasPartialFailure ? "orange" : "green"} icon={null}>
              {executionResult.hasPartialFailure ? "Concluído com pendências" : "Concluído"}
            </Badge>
            <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">
              Pedido #{preflight.orderNumber} • {preflight.customerName}
            </span>
          </div>

          <InfoCard
            color={executionResult.hasPartialFailure ? "orange" : "green"}
            title={
              executionResult.hasPartialFailure
                ? "Reembolso parcialmente concluído"
                : "Reembolso concluído"
            }
            message={
              executionResult.hasPartialFailure
                ? `Total de ${formatCurrency(executionResult.totalAmount)} processado. Um ou mais meios não puderam ser concluídos — confira o detalhamento abaixo.`
                : `Total de ${formatCurrency(executionResult.totalAmount)} reembolsado com sucesso.`
            }
          />

          <div className="space-y-3 rounded-2xl border border-brand-border bg-brand-gray p-4 dark:border-dark-border dark:bg-dark-border/30">
            <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">
              Resultado por meio de pagamento
            </p>
            <div className="divide-y divide-brand-border dark:divide-dark-border">
              {executionResult.legResults.map((leg) => {
                const badge = getRefundStatusBadge(leg.status)
                return (
                  <div key={leg.legKey} className="space-y-1 py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading">
                        {leg.label} — {formatCurrency(leg.amount)}
                      </span>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>
                    {leg.mpRefundId && (
                      <span className="block font-mono text-[11px] text-brand-inactive-text dark:text-dark-body">
                        ID Reembolso MP: {leg.mpRefundId}
                      </span>
                    )}
                    {leg.error && (
                      <span className="block text-[11px] text-brand-red">
                        Erro: {leg.error}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-brand-border bg-brand-gray p-4 dark:border-dark-border dark:bg-dark-border/30">
            <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">
              Ações concluídas automaticamente
            </p>
            <ul className="list-disc space-y-1.5 pl-4 text-xs text-brand-inactive-text dark:text-dark-body">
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
      <HorizontalKPICard
        items={[
          {
            title: "Total pago no pedido",
            value: formatCurrency(preflight.orderTotalPaid),
            icon: MoneyIcon,
            iconBg: "bg-brand-green-light dark:bg-dark-border/50",
            iconColor: "text-brand-dark dark:text-dark-heading",
          },
          {
            title: "Já reembolsado",
            value: formatCurrency(preflight.orderTotalAlreadyRefunded),
            icon: HistoryIcon,
            iconBg: "bg-brand-blue-secondary dark:bg-blue-950/30",
            iconColor: "text-brand-blue",
          },
          {
            title: "Estornável via Mercado Pago",
            value: formatCurrency(preflight.totalMpRemaining),
            icon: CreditCardIcon,
            iconBg: "bg-brand-green-secondary dark:bg-emerald-950/30",
            iconColor: "text-brand-green",
          },
          {
            title: "Reembolsável manual",
            value: formatCurrency(preflight.totalManualRemaining),
            icon: MoneyIcon,
            iconBg: "bg-brand-orange-secondary dark:bg-orange-950/30",
            iconColor: "text-brand-orange",
          },
        ]}
      />

      <FormSection
        title="Meios de pagamento"
        titleRight={
          <Badge variant={preflight.eligible ? "green" : "red"}>
            {preflight.eligible ? "Elegível" : "Indisponível"}
          </Badge>
        }
        description={`Pedido #${preflight.orderNumber}${preflight.returnCode ? ` • ${preflight.returnCode}` : ""} • Cliente: ${preflight.customerName}`}
        headerRight={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadPreflight()}
              leftIcon={<ReloadIcon size={14} />}
              aria-label="Atualizar dados de reembolso"
            >
              <span className="hidden sm:inline">Atualizar</span>
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setModalOpen(true)}
              disabled={!preflight.eligible || !preflight.smtp2goConfigured}
              leftIcon={<ShieldIcon size={14} />}
            >
              Iniciar Reembolso
            </Button>
          </div>
        }
      >
        {!preflight.smtp2goConfigured && (
          <InfoCard
            color="red"
            message="O serviço de envio de e-mails de verificação (SMTP2GO) não está disponível neste ambiente no momento."
          />
        )}

        {!preflight.eligible && preflight.ineligibleReason && (
          <InfoCard color="orange" message={preflight.ineligibleReason} />
        )}

        {preflight.legs.length > 0 ? (
          <div className="space-y-3">
            {preflight.legs.map((leg) => {
              const isMp = leg.kind === "mercadopago"
              return (
                <ListItem
                  key={leg.legKey}
                  className="px-4 py-3.5 cursor-default hover:border-brand-border dark:hover:border-dark-border"
                  icon={
                    isMp ? (
                      <CreditCardIcon size={18} className="text-brand-blue dark:text-blue-400" />
                    ) : (
                      <MoneyIcon size={18} className="text-brand-orange dark:text-orange-400" />
                    )
                  }
                  iconContainerClassName={
                    isMp
                      ? "bg-brand-blue-secondary dark:bg-blue-950/30 border-transparent"
                      : "bg-brand-orange-secondary dark:bg-orange-950/30 border-transparent"
                  }
                  title={leg.label}
                  description={
                    <span className="block space-y-0.5">
                      <span className="block">
                        {isMp ? "Estorno automático via Mercado Pago" : "Registro manual / direto no ERP"}
                        {leg.mpPaymentId ? ` • ID MP ${leg.mpPaymentId}` : ""}
                      </span>
                      <span className="block">
                        Pago {formatCurrency(leg.paidAmount)} • Reembolsado{" "}
                        {formatCurrency(leg.alreadyRefundedAmount)}
                      </span>
                      {isMp && leg.daysRemaining !== null && (
                        <span
                          className={`block font-medium ${
                            leg.within180Days
                              ? "text-brand-green"
                              : "text-brand-red"
                          }`}
                        >
                          Janela MP de 180 dias:{" "}
                          {leg.within180Days
                            ? `${leg.daysRemaining} dia(s) restante(s)`
                            : "prazo expirado"}
                        </span>
                      )}
                      {!leg.eligible && leg.ineligibleReason && (
                        <span className="block font-medium text-brand-orange">
                          {leg.ineligibleReason}
                        </span>
                      )}
                    </span>
                  }
                  right={
                    <div className="flex flex-col items-end gap-1.5 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <Badge variant={isMp ? "blue" : "gray"} icon={null}>
                          {isMp ? "Mercado Pago" : "Manual"}
                        </Badge>
                        <Badge variant={leg.eligible ? "green" : "red"}>
                          {leg.eligible ? "Disponível" : "Indisponível"}
                        </Badge>
                      </div>
                      <div>
                        <span className="block text-sm font-bold text-brand-dark dark:text-dark-heading">
                          {formatCurrency(leg.remainingRefundableAmount)}
                        </span>
                        <span className="block text-[11px] text-brand-inactive-text dark:text-dark-body">
                          disponível para reembolso
                        </span>
                      </div>
                    </div>
                  }
                />
              )
            })}
          </div>
        ) : (
          <InfoCard
            color="gray"
            message="Nenhum meio de pagamento elegível foi identificado para este pedido."
          />
        )}

        <InfoCard
          color="gray"
          message={
            <>
              Pagamentos via <strong className="font-semibold">Mercado Pago</strong> são
              estornados automaticamente pela API em até 180 dias. Meios{" "}
              <strong className="font-semibold">diretos/manuais</strong> ficam registrados no
              financeiro e no histórico para repasse ao cliente. O pedido só é marcado como
              cancelado quando a soma dos reembolsos atinge 100% do valor pago — o cliente recebe
              e-mail e notificação Dudit/PWA.
            </>
          }
        />
      </FormSection>

      {preflight.existingRefunds.length > 0 && (
        <FormSection
          title="Reembolsos registrados"
          titleRight={
            <Badge variant="gray" icon={null}>
              {preflight.existingRefunds.length}
            </Badge>
          }
        >
          <div className="space-y-3">
            {preflight.existingRefunds.map((ref) => {
              const statusBadge = getRefundStatusBadge(ref.status)
              const isDudit = ref.initiated_by_role === "dudit_super_admin"
              return (
                <ListItem
                  key={ref.id}
                  className="px-4 py-3.5 cursor-default hover:border-brand-border dark:hover:border-dark-border"
                  icon={<HistoryIcon size={18} className="text-brand-dark dark:text-dark-heading" />}
                  iconContainerClassName="bg-brand-slate dark:bg-dark-border/50 border-transparent"
                  title={formatCurrency(ref.amount)}
                  titleClassName="text-base"
                  description={
                    <span className="block space-y-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                        <Badge variant={isDudit ? "green" : "gray"} icon={null}>
                          {isDudit ? "Executado pela Dudit" : "Vendedor / ERP"}
                        </Badge>
                        <span className="text-xs text-brand-inactive-text dark:text-dark-body">
                          {ref.payment_method || ref.payment_provider || "Mercado Pago"} •{" "}
                          {ref.refund_type === "full" ? "Integral" : "Parcial"}
                        </span>
                      </span>

                      {(ref.mp_payment_id || ref.mp_refund_id || ref.mp_refund_status) && (
                        <span className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-brand-inactive-text dark:text-dark-body">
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
                              Status MP:{" "}
                              <strong className="uppercase text-brand-dark dark:text-dark-heading">
                                {ref.mp_refund_status}
                              </strong>
                            </span>
                          )}
                        </span>
                      )}

                      {ref.admin_reason && (
                        <span className="block text-xs text-brand-dark dark:text-dark-heading">
                          <strong>Motivo:</strong> {ref.admin_reason}
                        </span>
                      )}

                      {ref.error_message && (
                        <span className="block text-xs text-brand-red">
                          Observação/Erro: {ref.error_message}
                        </span>
                      )}
                    </span>
                  }
                  right={
                    <span className="whitespace-nowrap text-xs text-brand-inactive-text dark:text-dark-body">
                      {formatDateTime(ref.created_at)}
                    </span>
                  }
                />
              )
            })}
          </div>
        </FormSection>
      )}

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
