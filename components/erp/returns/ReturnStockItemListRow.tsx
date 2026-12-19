"use client"

import React from "react"
import { motion } from "framer-motion"
import { Badge, QuantitySelector } from "@/components/reusable"
import { CheckCircleIcon } from "@/lib/icons"

export interface ReturnStockItemRowData {
    id: string
    productName: string
    sku?: string
    image?: string
    quantity: number
    stockReturnPlannedQty?: number
    stockReturnReceivedQty?: number
}

export interface ReturnStockItemColumn {
    id: string
    label: string
    align?: "left" | "center" | "right"
    width?: string
}

export const RETURN_STOCK_ITEM_COLUMNS: ReturnStockItemColumn[] = [
    { id: "product", label: "Item", align: "left", width: "38%" },
    { id: "returned", label: "Devolvido", align: "center", width: "10%" },
    { id: "planned", label: "Planejado", align: "center", width: "15%" },
    { id: "received", label: "Recebido", align: "center", width: "11%" },
    { id: "pending", label: "Pendente", align: "center", width: "10%" },
    { id: "receipt", label: "Confirmar chegada", align: "right", width: "16%" },
]

interface ReturnStockItemListRowProps {
    item: ReturnStockItemRowData
    columns: ReturnStockItemColumn[]
    planValue: number
    receiptValue: number
    onPlanChange: (value: number) => void
    onReceiptChange: (value: number) => void
    disabledPlan?: boolean
    disabledReceipt?: boolean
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

const ReturnStockItemListRow = React.memo(({
    item,
    columns,
    planValue,
    receiptValue,
    onPlanChange,
    onReceiptChange,
    disabledPlan,
    disabledReceipt,
}: ReturnStockItemListRowProps) => {
    const plannedSaved = Math.max(0, Number(item.stockReturnPlannedQty ?? 0))
    const receivedSaved = Math.max(0, Number(item.stockReturnReceivedQty ?? 0))
    const pending = Math.max(0, plannedSaved - receivedSaved)
    const isPartial = receivedSaved > 0 && pending > 0
    const isComplete = plannedSaved > 0 && pending === 0

    const renderCell = (id: string) => {
        switch (id) {
            case "product":
                return (
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full overflow-hidden border border-brand-border dark:border-dark-border shrink-0 bg-brand-gray dark:bg-dark-border/30 flex items-center justify-center">
                            <img
                                src={item.image || "/images/Placeholder.png"}
                                alt={item.productName}
                                className="w-full h-full object-cover"
                                onError={(e: any) => {
                                    e.currentTarget.src = "/images/Placeholder.png"
                                }}
                            />
                        </div>
                        <div className="flex flex-col min-w-0">
                            <span className="font-bold text-[13px] text-brand-dark dark:text-dark-heading truncate">
                                {item.productName}
                            </span>
                            <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body truncate">
                                SKU: {item.sku || "Sem SKU"}
                            </span>
                            <div className="mt-1">
                                {isComplete ? (
                                    <Badge variant="green" icon={<CheckCircleIcon />}>Recebido</Badge>
                                ) : isPartial ? (
                                    <Badge variant="orange">Recebimento parcial</Badge>
                                ) : plannedSaved > 0 ? (
                                    <Badge variant="blue">Aguardando chegada</Badge>
                                ) : (
                                    <Badge variant="gray">Não planejado</Badge>
                                )}
                            </div>
                        </div>
                    </div>
                )
            case "returned":
                return (
                    <span className="text-[13px] font-medium text-brand-dark dark:text-dark-heading">
                        {item.quantity}
                    </span>
                )
            case "planned":
                return (
                    <div onClick={(e) => e.stopPropagation()}>
                        <QuantitySelector
                            value={planValue}
                            onChange={onPlanChange}
                            min={receivedSaved}
                            max={item.quantity}
                            size="sm"
                            disabled={disabledPlan}
                        />
                    </div>
                )
            case "received":
                return (
                    <span className="text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                        {receivedSaved}
                    </span>
                )
            case "pending":
                return (
                    <span className="text-[13px] font-bold text-amber-600 dark:text-amber-400">
                        {pending}
                    </span>
                )
            case "receipt":
                return (
                    <div onClick={(e) => e.stopPropagation()}>
                        <QuantitySelector
                            value={receiptValue}
                            onChange={onReceiptChange}
                            min={0}
                            max={pending}
                            size="sm"
                            disabled={disabledReceipt || pending <= 0}
                        />
                    </div>
                )
            default:
                return null
        }
    }

    return (
        <motion.tr
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="group hover:bg-brand-gray dark:hover:bg-dark-border/10 transition-colors bg-white dark:bg-dark-background"
        >
            {columns.map((col) => (
                <td key={col.id} className={`p-2 border-b border-brand-border dark:border-dark-border ${getAlignClass(col.align)}`}>
                    <div className={`flex items-center w-full min-w-0 ${getJustifyClass(col.align)}`}>{renderCell(col.id)}</div>
                </td>
            ))}
        </motion.tr>
    )
})

ReturnStockItemListRow.displayName = "ReturnStockItemListRow"

export default ReturnStockItemListRow
