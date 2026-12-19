"use client"

import { useState } from "react"
import { DefaultModal, Button, FormDropdown, FormTextarea, Checkbox, InfoCard } from "@/components/reusable"
import { reportOrderToDuditAction } from "@/app/actions/marketplace/order-reports"
import { DUDIT_REPORT_LEGAL_NOTICE } from "@/lib/returns/policy"
import { useToast } from "@/components/ui/use-toast"
import { useCSRFToken } from "@/hooks/use-csrf-token"

export type BuyerOrderReportSummary = {
  id: string
  status: string
  reason_code?: string | null
  reason?: string | null
  created_at?: string | null
}

type Props = {
  open: boolean
  onClose: () => void
  orderId: string
  orderNumber?: string | null
  mpPaymentId?: string | null
  onReported?: (report: BuyerOrderReportSummary) => void
}

const ORDER_REASON_OPTIONS = [
  { value: "order_item_issue", label: "Produto diferente, com defeito ou faltando" },
  { value: "order_delivery_issue", label: "Problema na entrega ou retirada" },
  { value: "order_payment_issue", label: "Problema na cobrança ou reembolso" },
  { value: "order_service_issue", label: "Serviço não prestado ou insatisfatório" },
  { value: "order_return_issue", label: "Problema com troca ou devolução" },
  { value: "seller_abuse", label: "Abuso ou conduta inadequada do vendedor" },
  { value: "scam_or_fraud", label: "Golpe / fraude" },
  { value: "counterfeit", label: "Produto falsificado" },
  { value: "harassment_or_hate", label: "Assédio / discurso de ódio" },
  { value: "other", label: "Outro motivo" },
]

export function ReportOrderModal({
  open,
  onClose,
  orderId,
  orderNumber,
  mpPaymentId,
  onReported,
}: Props) {
  const { toast } = useToast()
  const [reasonCode, setReasonCode] = useState("order_item_issue")
  const [description, setDescription] = useState("")
  const [legalAck, setLegalAck] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const csrfToken = useCSRFToken()

  async function handleSubmit() {
    if (!legalAck) {
      toast({ title: "Confirme o aviso legal", variant: "destructive" })
      return
    }
    setSubmitting(true)
    try {
      const res = await reportOrderToDuditAction({
        orderId,
        reasonCode: reasonCode as (typeof ORDER_REASON_OPTIONS)[number]["value"] & any,
        description: description.trim() || null,
        legalAcknowledged: true,
        csrf_token: csrfToken || undefined,
      })

      if (res.success) {
        const createdReport = res.data?.report as BuyerOrderReportSummary | undefined
        const isAlreadyReported = Boolean(res.data && "alreadyReported" in res.data && res.data.alreadyReported)
        toast({
          title: isAlreadyReported
            ? "Este pedido já foi reportado à Dudit"
            : "Reporte enviado à Dudit",
        })
        if (createdReport) {
          onReported?.(createdReport)
        }
        setDescription("")
        setLegalAck(false)
        onClose()
      } else {
        toast({ title: res.error || "Erro ao reportar pedido", variant: "destructive" })
      }
    } catch (err) {
      console.error("[ReportOrderModal] Unexpected error:", err)
      toast({ title: "Erro ao enviar reporte", variant: "destructive" })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DefaultModal
      isOpen={open}
      onClose={onClose}
      title={orderNumber ? `Reportar Pedido #${orderNumber} à Dudit` : "Reportar Pedido à Dudit"}
      footer={
        <div className="flex w-full items-center gap-3 sm:justify-end">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={submitting}
            className="h-11 flex-1 sm:flex-none"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting || !legalAck}
            className="h-11 flex-1 sm:flex-none"
          >
            {submitting ? "Enviando..." : "Enviar reporte"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <InfoCard message={DUDIT_REPORT_LEGAL_NOTICE} color="orange" />

        <div className="border border-brand-border dark:border-dark-border rounded-xl p-3.5 bg-brand-gray/40 dark:bg-dark-border/30 space-y-2">
          <p className="text-xs font-semibold text-brand-dark dark:text-dark-heading">
            Resumo Oficial do Pedido
          </p>
          <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-relaxed">
            Baixe o resumo completo do pedido (com dados da loja, pagamento
            {mpPaymentId ? ` #${mpPaymentId}` : ""}, entrega e histórico) caso precise abrir reclamação no Mercado Pago, contestar no cartão, solicitar MED (em caso de golpe via Pix) ou protocolar no Consumidor.gov.br / Procon.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              window.open(
                `/print/resumo-pedido/${encodeURIComponent(orderId)}?mode=buyer`,
                "_blank",
                "noopener,noreferrer"
              )
            }
          >
            Abrir Resumo Oficial (PDF)
          </Button>
        </div>

        <FormDropdown
          label="Motivo do reporte"
          value={reasonCode}
          setValue={setReasonCode}
          options={ORDER_REASON_OPTIONS}
        />

        <FormTextarea
          name="description"
          label="Detalhes (opcional)"
          placeholder="Descreva o que aconteceu com este pedido..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          maxLength={2000}
          showCharacterCount
        />

        <Checkbox
          label="Li e confirmo que entendo que a Dudit não realiza mediação jurídica"
          checked={legalAck}
          onCheckedChange={(v) => setLegalAck(v === true)}
        />
      </div>
    </DefaultModal>
  )
}
