"use client"

import React from "react"
import { motion } from "framer-motion"
import { Badge } from "@/components/reusable"
import { formatCurrency, formatDateTime } from "@/lib/utils"
import type { SellerOrderRefundSummary } from "@/app/actions/erp/order-mp-refund"

export const SELLER_REFUND_COLUMNS = [
    { id: "refund", label: "Reembolso", align: "left" as const },
    { id: "method", label: "Meio de pagamento", align: "left" as const },
    { id: "status", label: "Status", align: "center" as const },
    { id: "date", label: "Data", align: "right" as const },
]

export function getSellerRefundPaymentLabel(method?: string | null): string {
    const raw = String(method || "").trim()
    if (!raw) return "Mercado Pago"

    const labels: Record<string, string> = {
        pix: "Pix",
        credit_card: "Cartão de crédito",
        credit: "Cartão de crédito",
        debit_card: "Cartão de débito",
        debit: "Cartão de débito",
        boleto: "Boleto",
        bolbradesco: "Boleto",
        bank_transfer: "Transferência bancária",
        account_money: "Saldo Mercado Pago",
        mercadopago: "Mercado Pago",
        cash: "Dinheiro",
        manual: "Manual",
        store_credit: "Crédito do cliente",
        exchange: "Crédito de troca",
    }

    return labels[raw.toLowerCase()] || raw
}

export function getSellerRefundStatusMeta(status: string): {
    label: string
    variant: "green" | "orange" | "red" | "gray"
} {
    const s = String(status || "").toUpperCase()
    if (s === "APPROVED" || s === "SUCCEEDED" || s === "COMPLETED") {
        return { label: "Aprovado", variant: "green" }
    }
    if (s === "MANUAL" || s === "REGISTERED") return { label: "Manual", variant: "gray" }
    if (s === "PROCESSING" || s === "PENDING" || s === "IN_PROCESS" || s === "IN_PROGRESS") {
        return { label: "Em processamento", variant: "orange" }
    }
    if (s === "FAILED" || s === "REJECTED" || s === "CANCELLED" || s === "CANCELED") {
        return { label: "Falhou", variant: "red" }
    }
    return { label: "Registrado", variant: "gray" }
}

function getAlignClass(align?: string) {
    if (align === "center") return "text-center"
    if (align === "right") return "text-right"
    return "text-left"
}

const getJustifyClass = (align?: string) => {
    if (align === "center") return "justify-center"
    if (align === "right") return "justify-end"
    return "justify-start"
}

interface SellerRefundListRowProps {
    refund: SellerOrderRefundSummary
}

const SellerRefundListRow = React.memo(({ refund }: SellerRefundListRowProps) => {
    const statusMeta = getSellerRefundStatusMeta(refund.status)
    const isDudit = refund.initiated_by_role === "dudit_super_admin"
    const isFull = refund.refund_type === "full"

    const renderCell = (id: string) => {
        switch (id) {
            case "refund":
                return (
                    <div className="flex min-w-0 flex-col">
                        <span className="text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                            {formatCurrency(refund.amount)}
                        </span>
                        <span className="text-[11px] font-medium text-brand-inactive-text dark:text-dark-body truncate">
                            {isFull ? "Integral" : "Parcial"} • {isDudit ? "Executado pela Dudit" : "Vendedor / ERP"}
                        </span>
                    </div>
                )
            case "method":
                return (
                    <div className="flex min-w-0 flex-col">
                        <span className="text-[13px] font-medium text-brand-dark dark:text-dark-heading truncate">
                            {getSellerRefundPaymentLabel(refund.payment_method)}
                        </span>
                        {refund.payment_provider && (
                            <span className="text-[11px] font-medium text-brand-inactive-text dark:text-dark-body truncate">
                                {refund.payment_provider}
                            </span>
                        )}
                    </div>
                )
            case "status":
                return (
                    <div className="flex flex-col items-center gap-1">
                        <Badge variant={statusMeta.variant} className="w-fit">
                            {statusMeta.label}
                        </Badge>
                        {refund.admin_reason && (
                            <span className="max-w-[180px] truncate text-[11px] text-brand-inactive-text dark:text-dark-body" title={refund.admin_reason}>
                                {refund.admin_reason}
                            </span>
                        )}
                        {refund.error_message && (
                            <span className="max-w-[180px] truncate text-[11px] text-brand-red" title={refund.error_message}>
                                {refund.error_message}
                            </span>
                        )}
                    </div>
                )
            case "date":
                return (
                    <span className="text-[13px] font-medium text-brand-inactive-text dark:text-dark-body">
                        {formatDateTime(refund.created_at)}
                    </span>
                )
            default:
                return null
        }
    }

    return (
        <motion.tr
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="bg-white transition-colors hover:bg-brand-gray dark:bg-dark-background dark:hover:bg-dark-border/10"
        >
            {SELLER_REFUND_COLUMNS.map((col, index) => (
                <td
                    key={col.id}
                    className={`border-b border-brand-border p-2 dark:border-dark-border ${getAlignClass(col.align)} ${index === 0 ? "pl-4" : ""} ${index === SELLER_REFUND_COLUMNS.length - 1 ? "pr-4" : ""}`}
                >
                    <div className={`flex w-full min-w-0 items-center ${getJustifyClass(col.align)}`}>
                        {renderCell(col.id)}
                    </div>
                </td>
            ))}
        </motion.tr>
    )
})

SellerRefundListRow.displayName = "SellerRefundListRow"

export default SellerRefundListRow
