"use client"

import React, { useMemo, useState } from "react"
import { Badge, Button, FormSection } from "@/components/reusable"
import { MediaLightbox, type MediaLightboxItem } from "@/components/reusable/MediaLightbox"
import { formatCurrency, formatDateTime, formatDate } from "@/lib/utils"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { getPrimaryProductDisplayImage } from "@/lib/utils/product-display-images"
import { getReturnStatusMeta } from "@/components/erp/returns/ReturnListRow"
import { getDeliveryStatusMeta, getDeliveryStatusLabelForType, getFulfillmentModeLabel } from "@/lib/orders/status"
import {
    getReverseLogisticsMethodLabel,
    getReverseLogisticsStatusLabel,
    getReverseLogisticsCustomerDescription,
    getReturnReasonLabel,
    getReturnConditionLabel,
} from "@/lib/returns/types"
import { canReportReturnToDudit, getShippingPayerLabel } from "@/lib/returns/policy"

const PLACEHOLDER_IMAGE = "/images/Placeholder.png"

function getReasonLabel(reason?: string | null): string {
    return getReturnReasonLabel(reason)
}

function getConditionLabel(condition?: string | null, isService?: boolean): string {
    return getReturnConditionLabel(condition, isService)
}

function mapExchangeSubstatusToDeliveryStatus(substatus?: string | null): string {
    const sub = String(substatus || "").toLowerCase()
    if (sub === "entregue" || sub === "concluido" || sub === "completed") return "delivered"
    if (sub === "enviado" || sub === "sent") return "sent"
    if (sub === "separando" || sub === "reserved") return "preparing"
    return "not_sent"
}

const SummaryRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div className="flex justify-between items-center text-[14px] gap-4 py-2.5 border-b border-brand-border/30 dark:border-dark-border/30 last:border-0">
        <span className="text-brand-inactive-text dark:text-dark-body font-medium">{label}</span>
        <div className="text-right font-bold text-brand-dark dark:text-dark-heading">{value}</div>
    </div>
)

interface BuyerReturnRequestTabProps {
    order: any
    returnRequest: any
    onReportToDudit: () => void
}

export function BuyerReturnRequestTab({
    order,
    returnRequest,
    onReportToDudit,
}: BuyerReturnRequestTabProps) {
    const isCancellation = returnRequest.request_type === "cancellation"
    const rawResolutionType = returnRequest.approved_resolution || returnRequest.desired_resolution
    const resolutionType =
        isCancellation && (!rawResolutionType || rawResolutionType === "none")
            ? "refund"
            : (rawResolutionType || "refund")
    const resolutionLabel =
        resolutionType === "refund" ? "Reembolso" :
            resolutionType === "exchange" ? "Troca" :
                resolutionType === "store_credit" ? "Vale-compra" :
                    resolutionType === "rejected" ? "Recusada" : "Sem resolução"

    const statusMeta = getReturnStatusMeta(returnRequest.status)

    const orderItemsById = useMemo(() => {
        const map = new Map<string, any>()
        for (const oi of order?.order_items || []) {
            map.set(oi.id, oi)
        }
        return map
    }, [order?.order_items])

    const returnedItems = useMemo(() => {
        const list = Array.isArray(returnRequest.return_items) ? returnRequest.return_items : []
        return list.map((ri: any) => {
            const oi = orderItemsById.get(ri.order_item_id)
            const isService = Boolean(oi?.service_id || oi?.line_type === "service_booking")
            const img = oi
                ? (isService
                    ? (oi.services?.images?.[0] ? getR2ImageUrl(oi.services.images[0], "thumb") : PLACEHOLDER_IMAGE)
                    : getPrimaryProductDisplayImage({
                        images: oi.products?.images || null,
                        video_thumbnail: oi.products?.video_thumbnail || null,
                        fallback_variant_image: oi.product_variants?.variant_options?.image || null,
                    }))
                : PLACEHOLDER_IMAGE
            const quantity = Number(ri.quantity || 1)
            const orderedQuantity = Number(ri.ordered_quantity || oi?.quantity || quantity)
            const unitPrice = Number(ri.unit_price_snapshot ?? oi?.product_price ?? 0)
            const netVal = Number(ri.net_item_value_snapshot ?? 0)
            const lineTotal = netVal > 0 ? netVal : unitPrice * quantity

            return {
                id: ri.id || ri.order_item_id,
                productName: ri.product_name_snapshot || oi?.products?.name || oi?.services?.name || oi?.product_name || "Item",
                sku: ri.sku_snapshot || oi?.products?.sku || "",
                image: img,
                quantity,
                orderedQuantity,
                unitPrice: unitPrice > 0 ? unitPrice : (quantity > 0 ? lineTotal / quantity : 0),
                lineTotal,
                reason: ri.reason || returnRequest.reason,
                condition: ri.condition || "opened",
                isService,
            }
        })
    }, [returnRequest.return_items, returnRequest.reason, orderItemsById])

    const exchangeItems = useMemo(() => {
        const snap = Array.isArray(returnRequest.exchange_items_snapshot) ? returnRequest.exchange_items_snapshot : []
        return snap.map((ei: any, idx: number) => {
            const unitPrice = Number(ei.unit_price || ei.price || 0)
            const quantity = Number(ei.quantity || 1)
            return {
                key: `${ei.product_id || idx}-${ei.variant_id || idx}`,
                name: ei.product_name || ei.name || "Produto substituto",
                sku: ei.sku || "",
                image: ei.image ? getR2ImageUrl(ei.image, "thumb") : PLACEHOLDER_IMAGE,
                quantity,
                unitPrice,
                lineTotal: unitPrice * quantity,
            }
        })
    }, [returnRequest.exchange_items_snapshot])

    const hasServices = useMemo(
        () => returnedItems.some((i: any) => i.isService),
        [returnedItems]
    )
    const hasOnlyServices = useMemo(
        () => returnedItems.length > 0 && returnedItems.every((i: any) => i.isService),
        [returnedItems]
    )

    const creditAvailable = useMemo(
        () => returnedItems.reduce((sum: number, i: any) => sum + Number(i.lineTotal || 0), 0),
        [returnedItems]
    )
    const replacementTotal = useMemo(
        () => exchangeItems.reduce((sum: number, i: any) => sum + Number(i.lineTotal || 0), 0),
        [exchangeItems]
    )
    const exchangeDifference = Math.max(0, replacementTotal - creditAvailable)
    const exchangeSurplus = Math.max(0, creditAvailable - replacementTotal)

    const refundAmount = Number(returnRequest.refund_amount || 0)
    const storeCreditAmount = Number(returnRequest.store_credit_amount || 0)
    const orderPaidAmount = Number(order?.amount_paid || order?.paid_amount || order?.total_amount || 0)
    const totalResolution =
        resolutionType === "refund"
            ? (refundAmount > 0 ? refundAmount : (creditAvailable > 0 ? creditAvailable : (isCancellation ? orderPaidAmount : 0))) :
            resolutionType === "store_credit" ? (storeCreditAmount > 0 ? storeCreditAmount : creditAvailable) :
                creditAvailable

    const exchangeDeliveryType = order?.delivery_type || "delivery"
    const exchangeDeliveryStatus = mapExchangeSubstatusToDeliveryStatus(returnRequest.exchange_substatus)
    const exchangeDeliveryMeta = getDeliveryStatusMeta(exchangeDeliveryStatus)

    const reverseMethod = returnRequest.reverse_logistics_method || null
    const reverseStatus = returnRequest.reverse_logistics_status || null
    const reverseFreightPayer = returnRequest.return_freight_payer || null
    const reverseTracking = returnRequest.reverse_logistics_tracking_code || null
    const reverseNotes = returnRequest.reverse_logistics_notes || null
    const reverseDesc = getReverseLogisticsCustomerDescription(reverseMethod)
    const returnShipment = Array.isArray(order?.order_shipments)
        ? order.order_shipments.find((s: any) => s.kind === "return" && s.status !== "cancelled")
        : null

    const [lightboxOpen, setLightboxOpen] = useState(false)
    const [lightboxIndex, setLightboxIndex] = useState(0)

    const evidenceList = useMemo(() => {
        const rows = Array.isArray(returnRequest.return_evidence) ? returnRequest.return_evidence : []
        return rows
            .map((ev: any) => ({
                id: ev.id,
                url: ev.signed_url || ev.file_url || null,
                name: ev.file_name || "Evidência",
                type: ev.file_type || "",
            }))
            .filter((ev: any) => Boolean(ev.url))
    }, [returnRequest.return_evidence])

    const lightboxItems = useMemo<MediaLightboxItem[]>(() => {
        return evidenceList
            .filter((ev: any) => {
                const isPdf = String(ev.type || "").includes("pdf") || String(ev.name || "").toLowerCase().endsWith(".pdf")
                return !isPdf
            })
            .map((ev: any) => {
                const isVideo = String(ev.type || "").startsWith("video/") || /\.(mp4|webm|mov)$/i.test(String(ev.name || ""))
                return {
                    type: isVideo ? ("video" as const) : ("image" as const),
                    src: ev.url,
                    alt: ev.name,
                }
            })
    }, [evidenceList])

    const canReport = canReportReturnToDudit({
        status: returnRequest.status,
        slaStatus: returnRequest.sla_status,
        reportedToDuditAt: returnRequest.reported_to_dudit_at,
    })

    const duditExecutedRefunds = useMemo(() => {
        const list = Array.isArray(returnRequest.return_refunds) ? returnRequest.return_refunds : []
        return list.filter(
            (r: any) =>
                r?.initiated_by_role === "dudit_super_admin" &&
                (r?.status === "APPROVED" || r?.status === "PROCESSING")
        )
    }, [returnRequest.return_refunds])

    const summaryCard = (
        <div className="border border-brand-border dark:border-dark-border rounded-xl overflow-hidden bg-white dark:bg-dark-surface">
            <div className="text-md bg-brand-gray dark:bg-dark-border/50 px-6 py-4 border-b border-brand-border dark:border-dark-border font-bold text-brand-dark dark:text-dark-heading">
                Resumo da Solicitação
            </div>
            <div className="p-6">
                <div className="space-y-0.5">
                    <SummaryRow
                        label="Status da solicitação"
                        value={
                            <div className="flex flex-wrap justify-end items-center gap-1.5">
                                <Badge variant={statusMeta.variant}>
                                    {statusMeta.label}
                                </Badge>
                                {Boolean(returnRequest.reported_to_dudit_at) &&
                                    !["RESOLVED", "EXPIRED", "ESCALATED"].includes(returnRequest.status) && (
                                        <Badge variant="purple">
                                            Em mediação Dudit
                                        </Badge>
                                    )}
                            </div>
                        }
                    />
                    <SummaryRow
                        label="Data"
                        value={formatDateTime(returnRequest.created_at)}
                    />
                    <SummaryRow
                        label="Tipo de resolução"
                        value={resolutionLabel}
                    />

                    {resolutionType === "exchange" && (
                        <>
                            <SummaryRow
                                label="Entrega do pedido de troca"
                                value={getFulfillmentModeLabel(exchangeDeliveryType)}
                            />
                            <SummaryRow
                                label="Status do envio da troca"
                                value={
                                    <Badge variant={exchangeDeliveryMeta.variant}>
                                        {getDeliveryStatusLabelForType(exchangeDeliveryStatus, exchangeDeliveryType)}
                                    </Badge>
                                }
                            />
                            {exchangeItems.length > 0 && (
                                <SummaryRow
                                    label="Total dos substitutos"
                                    value={formatCurrency(replacementTotal)}
                                />
                            )}
                            <SummaryRow
                                label="Crédito disponível"
                                value={formatCurrency(creditAvailable)}
                            />
                            {exchangeItems.length > 0 && exchangeDifference > 0.009 && (
                                <SummaryRow
                                    label="Diferença a pagar"
                                    value={formatCurrency(exchangeDifference)}
                                />
                            )}
                            {exchangeItems.length > 0 && exchangeSurplus > 0.009 && (
                                <SummaryRow
                                    label="Saldo restante"
                                    value={formatCurrency(exchangeSurplus)}
                                />
                            )}
                        </>
                    )}

                    {resolutionType === "refund" && (
                        <>
                            <SummaryRow
                                label="Valor do reembolso"
                                value={formatCurrency(refundAmount > 0 ? refundAmount : creditAvailable)}
                            />
                            {returnRequest.refund_payment_method && (
                                <SummaryRow
                                    label="Método de reembolso"
                                    value={returnRequest.refund_payment_method}
                                />
                            )}
                        </>
                    )}

                    {resolutionType === "store_credit" && (
                        <SummaryRow
                            label="Valor do vale-compra"
                            value={formatCurrency(storeCreditAmount > 0 ? storeCreditAmount : creditAvailable)}
                        />
                    )}
                </div>

                <div className="pt-4 border-t border-brand-border dark:border-dark-border mt-3 flex justify-between items-center">
                    <span className="font-bold text-base text-brand-dark dark:text-dark-heading">
                        Total da Resolução
                    </span>
                    <span className="font-bold text-xl tracking-tight text-brand-dark dark:text-dark-heading">
                        {formatCurrency(totalResolution)}
                    </span>
                </div>

                {returnRequest.reported_to_dudit_at && (
                    <div className="mt-4 pt-3 border-t border-brand-border/40 dark:border-dark-border/40 space-y-2.5">
                        <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                            Reporte enviado à Dudit em {formatDate(returnRequest.reported_to_dudit_at)}.
                        </p>
                        {order?.id && (
                            <Button
                                type="button"
                                variant="outline"
                                className="w-full"
                                onClick={() => window.open(`/print/resumo-pedido/${encodeURIComponent(order.id)}?mode=buyer`, "_blank", "noopener,noreferrer")}
                            >
                                Abrir Resumo Oficial (PDF)
                            </Button>
                        )}
                    </div>
                )}

                {canReport && (
                    <div className="mt-4 pt-3 border-t border-brand-border/40 dark:border-dark-border/40 space-y-2">
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            onClick={onReportToDudit}
                        >
                            Reportar à Dudit
                        </Button>
                        {order?.id && (
                            <Button
                                type="button"
                                variant="outline"
                                className="w-full"
                                onClick={() => window.open(`/print/resumo-pedido/${encodeURIComponent(order.id)}?mode=buyer`, "_blank", "noopener,noreferrer")}
                            >
                                Abrir Resumo Oficial (PDF)
                            </Button>
                        )}
                    </div>
                )}
            </div>
        </div>
    )

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Column */}
            <div className="lg:col-span-8 space-y-8">
                {duditExecutedRefunds.length > 0 && (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/25 p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                                Reembolso realizado pela Equipe Dudit
                            </span>
                            <Badge variant="green">Ação da Dudit</Badge>
                        </div>
                        <p className="text-xs text-emerald-900/90 dark:text-emerald-200/90 leading-relaxed">
                            Após análise da solicitação, a equipe de mediação da Dudit executou o reembolso diretamente via Mercado Pago.
                        </p>
                        <div className="space-y-2 pt-1">
                            {duditExecutedRefunds.map((ref: any) => (
                                <div
                                    key={ref.id}
                                    className="rounded-lg bg-white/80 dark:bg-dark-surface/80 border border-emerald-200/70 dark:border-emerald-900/40 p-3 text-xs space-y-1"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-bold text-brand-dark dark:text-dark-heading text-sm">
                                            {formatCurrency(Number(ref.amount || 0))}{" "}
                                            <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">
                                                ({ref.refund_type === "full" ? "Integral" : "Parcial"})
                                            </span>
                                        </span>
                                        <Badge variant={ref.status === "APPROVED" ? "green" : "orange"}>
                                            {ref.status === "APPROVED"
                                                ? "Aprovado no Mercado Pago"
                                                : "Em processamento (Pix/Banco)"}
                                        </Badge>
                                    </div>
                                    {ref.admin_reason && (
                                        <p className="text-brand-dark dark:text-dark-heading whitespace-pre-wrap">
                                            <strong>Motivo:</strong> {ref.admin_reason}
                                        </p>
                                    )}
                                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-brand-inactive-text dark:text-dark-body">
                                        {ref.mp_refund_id && (
                                            <span>
                                                ID do reembolso MP: <strong className="font-mono">{ref.mp_refund_id}</strong>
                                            </span>
                                        )}
                                        {ref.created_at && <span>Data: {formatDateTime(ref.created_at)}</span>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Produtos/Itens para Devolução */}
                <FormSection title={hasServices ? "Itens para Devolução" : "Produtos para Devolução"}>
                    {returnedItems.length === 0 ? (
                        <p className="text-sm text-brand-inactive-text dark:text-dark-body">
                            Nenhum item listado nesta solicitação.
                        </p>
                    ) : (
                        <div className="flex flex-col gap-6">
                            {returnedItems.map((item: any) => (
                                <div key={item.id} className="flex items-start gap-4">
                                    <div className="w-16 h-16 overflow-hidden shrink-0 rounded-full border border-brand-border dark:border-dark-border bg-white">
                                        <img
                                            src={item.image || PLACEHOLDER_IMAGE}
                                            className="w-full h-full object-cover rounded-full"
                                            alt={item.productName}
                                            onError={(e: any) => { e.target.src = PLACEHOLDER_IMAGE }}
                                        />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex justify-between items-start mb-1 gap-3">
                                            <h4 className="font-bold text-[14px] md:text-[15px] text-brand-dark dark:text-dark-heading truncate">
                                                {item.productName}
                                            </h4>
                                            <span className="font-bold text-[14px] md:text-[15px] text-brand-dark dark:text-dark-heading shrink-0">
                                                {formatCurrency(item.lineTotal)}
                                            </span>
                                        </div>
                                        <div className="text-xs text-brand-inactive-text dark:text-dark-body uppercase mb-2">
                                            SKU: {item.sku || "Sem SKU"}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-brand-inactive-text dark:text-dark-body">
                                            <span>
                                                Qtd devolvida: <strong className="text-brand-dark dark:text-dark-heading">{item.quantity}</strong> de {item.orderedQuantity}
                                            </span>
                                            <span>•</span>
                                            <span>
                                                Preço unitário: <strong className="text-brand-dark dark:text-dark-heading">{formatCurrency(item.unitPrice)}</strong>
                                            </span>
                                            <span>•</span>
                                            <span>
                                                Motivo: <strong className="text-brand-dark dark:text-dark-heading">{getReasonLabel(item.reason)}</strong>
                                            </span>
                                            <span>•</span>
                                            <span>
                                                Condição: <strong className="text-brand-dark dark:text-dark-heading">{getConditionLabel(item.condition, item.isService)}</strong>
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </FormSection>

                {/* Produtos Substitutos */}
                {exchangeItems.length > 0 && (
                    <FormSection hasSeparator title="Produtos Substitutos">
                        <div className="flex flex-col gap-6">
                            {exchangeItems.map((item: any) => (
                                <div key={item.key} className="flex items-start gap-4">
                                    <div className="w-16 h-16 overflow-hidden shrink-0 rounded-full border border-brand-border dark:border-dark-border bg-white">
                                        <img
                                            src={item.image || PLACEHOLDER_IMAGE}
                                            className="w-full h-full object-cover rounded-full"
                                            alt={item.name}
                                            onError={(e: any) => { e.target.src = PLACEHOLDER_IMAGE }}
                                        />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex justify-between items-start mb-1 gap-3">
                                            <h4 className="font-bold text-[14px] md:text-[15px] text-brand-dark dark:text-dark-heading truncate">
                                                {item.name}
                                            </h4>
                                            <span className="font-bold text-[14px] md:text-[15px] text-brand-dark dark:text-dark-heading shrink-0">
                                                {formatCurrency(item.lineTotal)}
                                            </span>
                                        </div>
                                        <div className="text-xs text-brand-inactive-text dark:text-dark-body uppercase mb-2">
                                            SKU: {item.sku || "Sem SKU"}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-brand-inactive-text dark:text-dark-body">
                                            <span>
                                                Quantidade: <strong className="text-brand-dark dark:text-dark-heading">{item.quantity}</strong> un.
                                            </span>
                                            <span>•</span>
                                            <span>
                                                Preço unitário: <strong className="text-brand-dark dark:text-dark-heading">{formatCurrency(item.unitPrice)}</strong>
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </FormSection>
                )}

                {/* Logística Reversa */}
                {reverseMethod && !hasOnlyServices && (
                    <FormSection hasSeparator title="Logística Reversa">
                        <div className="space-y-1">
                            <SummaryRow
                                label="Como devolver o item"
                                value={getReverseLogisticsMethodLabel(reverseMethod)}
                            />
                            {reverseMethod !== "not_required" && (
                                <SummaryRow
                                    label="Status da devolução"
                                    value={getReverseLogisticsStatusLabel(reverseStatus)}
                                />
                            )}
                            {reverseFreightPayer && reverseMethod !== "not_required" && reverseMethod !== "in_person" && (
                                <SummaryRow
                                    label="Frete da devolução"
                                    value={getShippingPayerLabel(reverseFreightPayer)}
                                />
                            )}
                            {(returnShipment?.tracking_number || reverseTracking) && (
                                <SummaryRow
                                    label="Rastreio / referência"
                                    value={
                                        returnShipment?.tracking_url ? (
                                            <a
                                                href={returnShipment.tracking_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-brand-green underline"
                                            >
                                                {returnShipment.tracking_number || "Acompanhar"}
                                            </a>
                                        ) : (
                                            returnShipment?.tracking_number || reverseTracking
                                        )
                                    }
                                />
                            )}
                        </div>
                        {reverseDesc && (
                            <p className="mt-3 text-sm text-brand-inactive-text dark:text-dark-body">
                                {reverseDesc}
                            </p>
                        )}
                        {reverseNotes && (
                            <div className="mt-3 p-3.5 rounded-xl bg-brand-gray/40 dark:bg-dark-border/30 border border-brand-border/40 dark:border-dark-border/40 text-sm text-brand-dark dark:text-dark-heading whitespace-pre-wrap">
                                <span className="block text-xs font-semibold text-brand-inactive-text dark:text-dark-body mb-1">
                                    Instruções da loja
                                </span>
                                {reverseNotes}
                            </div>
                        )}
                    </FormSection>
                )}

                {/* Evidências */}
                {evidenceList.length > 0 && (
                    <FormSection hasSeparator title="Evidências">
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                            {evidenceList.map((ev: any, idx: number) => {
                                const isPdf = String(ev.type || "").includes("pdf") || String(ev.name || "").toLowerCase().endsWith(".pdf")
                                const isVideo = String(ev.type || "").startsWith("video/") || /\.(mp4|webm|mov)$/i.test(String(ev.name || ""))
                                if (isVideo) {
                                    return (
                                        <div
                                            key={ev.id || idx}
                                            className="relative aspect-square rounded-xl overflow-hidden border border-brand-border dark:border-dark-border bg-black flex items-center justify-center group"
                                        >
                                            <video
                                                src={ev.url}
                                                controls
                                                playsInline
                                                preload="metadata"
                                                className="w-full h-full object-cover"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const mediaIdx = lightboxItems.findIndex((i) => i.src === ev.url)
                                                    if (mediaIdx >= 0) {
                                                        setLightboxIndex(mediaIdx)
                                                        setLightboxOpen(true)
                                                    }
                                                }}
                                                className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/70 hover:bg-black/90 text-white text-[11px] font-medium"
                                            >
                                                Ampliar
                                            </button>
                                        </div>
                                    )
                                }
                                if (isPdf) {
                                    return (
                                        <a
                                            key={ev.id || idx}
                                            href={ev.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="group relative aspect-square rounded-xl overflow-hidden border border-brand-border dark:border-dark-border bg-brand-gray/30 flex items-center justify-center"
                                        >
                                            <span className="text-xs font-semibold text-brand-dark dark:text-dark-heading px-2 text-center truncate">
                                                {ev.name}
                                            </span>
                                        </a>
                                    )
                                }
                                return (
                                    <button
                                        key={ev.id || idx}
                                        type="button"
                                        onClick={() => {
                                            const mediaIdx = lightboxItems.findIndex((i) => i.src === ev.url)
                                            if (mediaIdx >= 0) {
                                                setLightboxIndex(mediaIdx)
                                                setLightboxOpen(true)
                                            }
                                        }}
                                        className="group relative aspect-square rounded-xl overflow-hidden border border-brand-border dark:border-dark-border bg-brand-gray/30 flex items-center justify-center cursor-pointer"
                                    >
                                        <img
                                            src={ev.url}
                                            alt={ev.name}
                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                        />
                                    </button>
                                )
                            })}
                        </div>
                    </FormSection>
                )}

                {/* Mensagem opcional / Observações */}
                {(returnRequest.customer_message || returnRequest.seller_notes) && (
                    <FormSection hasSeparator title="Mensagens e Observações">
                        <div className="space-y-4">
                            {returnRequest.customer_message && (
                                <div className="space-y-1.5">
                                    <p className="text-xs font-semibold text-brand-inactive-text dark:text-dark-body">
                                        Sua mensagem
                                    </p>
                                    <div className="p-3.5 rounded-xl bg-brand-gray/40 dark:bg-dark-border/30 border border-brand-border/40 dark:border-dark-border/40 text-sm text-brand-dark dark:text-dark-heading whitespace-pre-wrap">
                                        {returnRequest.customer_message}
                                    </div>
                                </div>
                            )}
                            {returnRequest.seller_notes && (
                                <div className="space-y-1.5">
                                    <p className="text-xs font-semibold text-brand-inactive-text dark:text-dark-body">
                                        Observações da loja
                                    </p>
                                    <div className="p-3.5 rounded-xl bg-brand-gray/40 dark:bg-dark-border/30 border border-brand-border/40 dark:border-dark-border/40 text-sm text-brand-dark dark:text-dark-heading whitespace-pre-wrap">
                                        {returnRequest.seller_notes}
                                    </div>
                                </div>
                            )}
                        </div>
                    </FormSection>
                )}

                {/* Mobile/Tablet Summary Card */}
                <div className="block lg:hidden">
                    {summaryCard}
                </div>
            </div>

            {/* Right Column (Desktop Summary Card matching Resumo dos Valores) */}
            <div className="hidden lg:block lg:col-span-4 pl-12 border-l border-brand-border dark:border-dark-border space-y-6">
                {summaryCard}
            </div>

            <MediaLightbox
                items={lightboxItems}
                activeIndex={lightboxIndex}
                isOpen={lightboxOpen}
                onClose={() => setLightboxOpen(false)}
                onChangeIndex={setLightboxIndex}
            />
        </div>
    )
}
