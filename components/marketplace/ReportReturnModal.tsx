"use client"

import { useState } from "react"
import { DefaultModal, Button, FormDropdown, FormTextarea, Checkbox, InfoCard } from "@/components/reusable"
import { reportReturnToDuditAction } from "@/app/actions/returns/reports"
import { DUDIT_REPORT_LEGAL_NOTICE } from "@/lib/returns/policy"
import { useToast } from "@/components/ui/use-toast"
import { useCSRFToken } from "@/hooks/use-csrf-token"

type Props = {
  open: boolean
  onClose: () => void
  returnRequestId: string
  orderId?: string | null
  mpPaymentId?: string | null
  onReported?: () => void
}

const REASON_OPTIONS = [
  { value: "return_sla_violation", label: "Prazo de resposta expirado" },
  { value: "return_denied_unfairly", label: "Recusa indevida" },
  { value: "seller_abuse", label: "Abuso do vendedor" },
  { value: "return_abuse", label: "Denúncia de abuso" },
  { value: "scam_or_fraud", label: "Golpe / fraude" },
  { value: "other", label: "Outro motivo" },
]

export function ReportReturnModal({ open, onClose, returnRequestId, orderId, mpPaymentId, onReported }: Props) {
  const { toast } = useToast()
  const [reasonCode, setReasonCode] = useState("return_sla_violation")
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
      const res = await reportReturnToDuditAction({
        returnRequestId,
        reasonCode: reasonCode as "return_sla_violation",
        description: description || null,
        legalAcknowledged: true,
        idempotencyKey: `report:${returnRequestId}`,
        csrf_token: csrfToken || undefined,
      })

      if (res.success) {
        toast({ title: "Reporte enviado à Dudit" })
        onReported?.()
        onClose()
      } else {
        toast({ title: res.error || "Erro ao reportar", variant: "destructive" })
      }
    } catch (err) {
      console.error("[ReportReturnModal] Unexpected error:", err)
      toast({ title: "Erro ao enviar reporte", variant: "destructive" })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DefaultModal isOpen={open} onClose={onClose} title="Reportar à Dudit">
      <div className="space-y-4">
        <InfoCard message={DUDIT_REPORT_LEGAL_NOTICE} color="orange" />

        {orderId && (
          <div className="border border-brand-border dark:border-dark-border rounded-xl p-3.5 bg-brand-gray/40 dark:bg-dark-border/30 space-y-2">
            <p className="text-xs font-semibold text-brand-dark dark:text-dark-heading">
              Dossiê Oficial e Contestação
            </p>
            <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-relaxed">
              Baixe o dossiê completo da transação (com dados da loja, pagamento{mpPaymentId ? ` #${mpPaymentId}` : ""}, mensagens e registro de SLA) para abrir reclamação no Mercado Pago, contestar no cartão, solicitar MED (em caso de golpe via Pix) ou protocolar no Consumidor.gov.br / Procon.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.open(`/api/dossie/${encodeURIComponent(orderId)}?mode=buyer`, "_blank", "noopener,noreferrer")}
            >
              Abrir Dossiê Oficial (PDF)
            </Button>
          </div>
        )}

        <FormDropdown
          label="Motivo"
          value={reasonCode}
          setValue={setReasonCode}
          options={REASON_OPTIONS}
        />

        <FormTextarea
          name="description"
          label="Detalhes (opcional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          maxLength={500}
          showCharacterCount
        />

        <Checkbox
          label="Li e confirmo que entendo que a Dudit não realiza mediação jurídica"
          checked={legalAck}
          onCheckedChange={(v) => setLegalAck(v === true)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={submitting || !legalAck}>
            {submitting ? "Enviando..." : "Enviar reporte"}
          </Button>
        </div>
      </div>
    </DefaultModal>
  )
}
