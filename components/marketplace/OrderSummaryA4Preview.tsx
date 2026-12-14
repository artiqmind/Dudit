"use client"

import { formatCurrency } from "@/lib/utils"
import {
    QUOTE_PREVIEW_PRIMARY_COLOR,
    QUOTE_PREVIEW_SECONDARY_COLOR,
} from "@/lib/quotes/quote-preview-theme"
import type { SaleReceiptPartnerHeader } from "@/lib/sales/sale-receipt"
import {
    ReceiptA4Document,
    ReceiptStoreHeaderA4,
    ReceiptA4StoreData,
    ReceiptA4Footer,
} from "@/components/erp/orders/receipt/ReceiptComponents"

export type OrderSummaryItem = {
    id: string
    productName: string
    quantity: number
    unitPrice: number
    subtotal: number
}

export type OrderSummaryShipment = {
    id: string
    carrierLabel: string
    trackingNumber: string
    statusLabel: string
    deliveredAtLabel: string
}

export type OrderSummaryReturn = {
    id: string
    createdAtLabel: string
    reasonLabel: string
    statusLabel: string
    slaLabel: string
}

export type OrderSummaryMessage = {
    senderLabel: string
    createdAtLabel: string
    message: string
}

export type OrderSummaryChargeback = {
    chargebackId: string
    amount: number
    statusLabel: string
    deadlineLabel: string
}

export type OrderSummaryA4Data = {
    mode: "buyer" | "seller"
    orderNumber: string
    orderCreatedAtLabel: string
    generatedAtLabel: string
    integrityHash: string
    partnerName: string
    partnerAvatar?: string
    partnerHeader: SaleReceiptPartnerHeader
    customerName?: string
    totalAmount: number
    amountPaid: number
    deliveryFee: number
    paymentMethodLabel: string
    paymentProviderLabel: string
    mpPaymentId: string | null
    deliveryTypeLabel: string
    deliveryStatusLabel: string
    postingDeadlineLabel: string | null
    otpConfirmedLabel: string
    items: OrderSummaryItem[]
    shipments: OrderSummaryShipment[]
    returns: OrderSummaryReturn[]
    messages: OrderSummaryMessage[]
    chargebacks: OrderSummaryChargeback[]
}

type OrderSummaryA4PreviewProps = {
    data: OrderSummaryA4Data
    printMode?: boolean
}

export default function OrderSummaryA4Preview({
    data,
    printMode = false,
}: OrderSummaryA4PreviewProps) {
    const primaryColor = QUOTE_PREVIEW_PRIMARY_COLOR
    const secondaryColor = QUOTE_PREVIEW_SECONDARY_COLOR
    const title =
        data.mode === "seller"
            ? "Comprovante para Defesa"
            : "Resumo Oficial do Pedido"

    const itemsGrossTotal = data.items.reduce((acc, item) => acc + item.subtotal, 0)

    return (
        <ReceiptA4Document printMode={printMode} printClassName="sale-receipt-a4-print">
            <div
                className={`w-[210mm] min-w-[210mm] max-w-[210mm] min-h-[297mm] shrink-0 bg-white text-[#113833] relative font-sans flex flex-col ${
                    printMode ? "pdf-print-page" : "shadow-md rounded-sm"
                }`}
                style={{ width: "210mm", minWidth: "210mm", maxWidth: "210mm", minHeight: "297mm" }}
            >
                <ReceiptStoreHeaderA4
                    partnerName={data.partnerName}
                    partnerAvatar={data.partnerAvatar}
                    primaryColor={primaryColor}
                    secondaryColor={secondaryColor}
                    title={title}
                    subtitle={`Pedido #${data.orderNumber}`}
                    printMode={printMode}
                />

                <div className="flex-1 flex flex-col">
                    {/* Bloco superior de resumo do pedido */}
                    <div className="px-8 py-6">
                        <div className="grid grid-cols-3 gap-4 border-b border-gray-100 pb-6 w-full">
                            <div className="flex flex-col">
                                <span className="text-xs text-brand-inactive-text font-medium tracking-wide mb-0.5">
                                    Pedido
                                </span>
                                <span className="font-bold text-sm text-brand-dark">#{data.orderNumber}</span>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-xs text-brand-inactive-text font-medium tracking-wide mb-0.5">
                                    Data do Pedido
                                </span>
                                <span className="font-bold text-sm text-brand-dark">{data.orderCreatedAtLabel}</span>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-xs text-brand-inactive-text font-medium tracking-wide mb-0.5">
                                    Emitido em
                                </span>
                                <span className="font-bold text-sm text-brand-dark">{data.generatedAtLabel}</span>
                            </div>
                        </div>
                    </div>

                    {/* Dados da empresa e do cliente (componente padrão Dudit A4) */}
                    <ReceiptA4StoreData
                        partnerHeader={data.partnerHeader}
                        partnerName={data.partnerName}
                        customerName={data.customerName}
                    />

                    {/* Tabela de Itens do Pedido */}
                    <div className="px-8 pb-4">
                        <h3 className="font-bold text-sm text-[#113833] mb-3">Itens do pedido</h3>
                        <table className="w-full text-left border-separate border-spacing-0">
                            <thead>
                                <tr className="bg-brand-gray/40">
                                    <th className="py-2.5 pl-6 pr-4 text-[11px] font-bold text-gray-400 uppercase tracking-wider rounded-tl-xl border-b border-gray-100">
                                        Item
                                    </th>
                                    <th className="py-2.5 px-4 text-[11px] font-bold text-gray-400 uppercase tracking-wider text-center w-24 border-b border-gray-100">
                                        Qtd
                                    </th>
                                    <th className="py-2.5 px-4 text-[11px] font-bold text-gray-400 uppercase tracking-wider text-right w-28 border-b border-gray-100">
                                        Unitário
                                    </th>
                                    <th className="py-2.5 pl-4 pr-6 text-[11px] font-bold text-gray-400 uppercase tracking-wider text-right w-32 rounded-tr-xl border-b border-gray-100">
                                        Subtotal
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.items.length > 0 ? (
                                    data.items.map((item) => (
                                        <tr key={item.id} className="bg-white">
                                            <td className="py-2 pl-6 pr-4 border-b border-gray-50">
                                                <span className="font-bold text-[13px] text-black block truncate max-w-[280px]">
                                                    {item.productName}
                                                </span>
                                            </td>
                                            <td className="py-2 px-4 border-b border-gray-50 text-center">
                                                <span className="text-[13px] font-medium text-gray-600">{item.quantity}</span>
                                            </td>
                                            <td className="py-2 px-4 border-b border-gray-50 text-right">
                                                <span className="text-[13px] font-medium text-gray-600">
                                                    {formatCurrency(item.unitPrice)}
                                                </span>
                                            </td>
                                            <td className="py-2 pl-4 pr-6 border-b border-gray-50 text-right">
                                                <span className="text-[13px] font-bold text-black">
                                                    {formatCurrency(item.subtotal)}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={4} className="py-3 px-6 text-xs text-gray-500 border-b border-gray-50">
                                            Nenhum item listado neste pedido.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Resumo Financeiro e Pagamento */}
                    <div className="px-8 pb-6">
                        <div className="w-full bg-brand-gray/40 p-6 rounded-2xl text-black space-y-2.5">
                            <div className="flex justify-between items-center text-xs">
                                <span className="text-gray-500 font-medium">Itens do pedido</span>
                                <span className="font-bold">{formatCurrency(itemsGrossTotal)}</span>
                            </div>
                            {data.deliveryFee > 0.009 && (
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-gray-500 font-medium">Taxa de entrega</span>
                                    <span className="font-bold">{formatCurrency(data.deliveryFee)}</span>
                                </div>
                            )}

                            <div className="border-t border-gray-200 my-2" />

                            <div className="flex justify-between items-center">
                                <span className="font-bold text-sm">Valor pago</span>
                                <div
                                    className="text-white px-3 py-1.5 rounded text-sm font-bold shadow-sm"
                                    style={{ backgroundColor: primaryColor }}
                                >
                                    {formatCurrency(data.amountPaid)}
                                </div>
                            </div>

                            <div className="pt-3 border-t border-gray-200/80 space-y-1.5">
                                <p className="text-xs font-bold text-gray-700 uppercase tracking-wide">
                                    Pagamento
                                </p>
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-gray-600 font-medium">Meio de pagamento</span>
                                    <span className="font-bold text-brand-dark">{data.paymentMethodLabel}</span>
                                </div>
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-gray-600 font-medium">Processador</span>
                                    <span className="font-bold text-brand-dark">{data.paymentProviderLabel}</span>
                                </div>
                                {data.mpPaymentId && (
                                    <div className="flex justify-between items-center text-xs">
                                        <span className="text-gray-600 font-medium">ID do pagamento (Mercado Pago)</span>
                                        <span className="font-bold text-brand-dark font-mono">{data.mpPaymentId}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Entrega, Rastreamento e Confirmação Presencial */}
                    <div className="px-8 pb-6 break-inside-avoid">
                        <h3 className="font-bold text-sm text-[#113833] mb-3">
                            Entrega e confirmação de recebimento
                        </h3>
                        <div className="bg-brand-gray/40 p-5 rounded-2xl text-xs text-black space-y-2">
                            <div className="flex justify-between items-center gap-4">
                                <span className="text-gray-500 font-medium">Modalidade</span>
                                <span className="font-bold text-brand-dark">{data.deliveryTypeLabel}</span>
                            </div>
                            <div className="flex justify-between items-center gap-4">
                                <span className="text-gray-500 font-medium">Status da entrega</span>
                                <span className="font-bold text-brand-dark">{data.deliveryStatusLabel}</span>
                            </div>
                            {data.postingDeadlineLabel && (
                                <div className="flex justify-between items-center gap-4">
                                    <span className="text-gray-500 font-medium">Prazo de postagem</span>
                                    <span className="font-bold text-brand-dark">{data.postingDeadlineLabel}</span>
                                </div>
                            )}
                            <div className="flex justify-between items-center gap-4">
                                <span className="text-gray-500 font-medium">Confirmação presencial (código de 6 dígitos)</span>
                                <span className="font-bold text-brand-dark text-right">{data.otpConfirmedLabel}</span>
                            </div>

                            {data.shipments.length > 0 && (
                                <div className="pt-2.5 mt-2.5 border-t border-gray-200/80 space-y-1.5">
                                    <p className="text-[11px] font-bold text-gray-700 uppercase tracking-wide">
                                        Rastreamento
                                    </p>
                                    {data.shipments.map((s) => (
                                        <div key={s.id} className="flex justify-between items-center gap-4 text-xs">
                                            <span className="text-gray-600 font-medium">
                                                {s.carrierLabel} • Código <span className="font-mono font-bold text-brand-dark">{s.trackingNumber}</span>
                                            </span>
                                            <span className="font-bold text-brand-dark text-right">
                                                {s.statusLabel}
                                                {s.deliveredAtLabel !== "-" ? ` (${s.deliveredAtLabel})` : ""}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Ocorrências / Trocas e Devoluções */}
                    <div className="px-8 pb-6 break-inside-avoid">
                        <h3 className="font-bold text-sm text-[#113833] mb-3">
                            Solicitações de troca ou devolução (prazo de resposta: 2 dias úteis)
                        </h3>
                        <table className="w-full text-left border-separate border-spacing-0">
                            <thead>
                                <tr className="bg-brand-gray/40">
                                    <th className="py-2.5 pl-5 pr-3 text-[11px] font-bold text-gray-400 uppercase tracking-wider rounded-tl-xl border-b border-gray-100">
                                        Abertura
                                    </th>
                                    <th className="py-2.5 px-3 text-[11px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100">
                                        Motivo
                                    </th>
                                    <th className="py-2.5 px-3 text-[11px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100">
                                        Status
                                    </th>
                                    <th className="py-2.5 pl-3 pr-5 text-[11px] font-bold text-gray-400 uppercase tracking-wider rounded-tr-xl border-b border-gray-100">
                                        Prazo da loja
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.returns.length > 0 ? (
                                    data.returns.map((r) => (
                                        <tr key={r.id} className="bg-white">
                                            <td className="py-2 pl-5 pr-3 border-b border-gray-50 text-xs font-medium text-gray-600">
                                                {r.createdAtLabel}
                                            </td>
                                            <td className="py-2 px-3 border-b border-gray-50 text-xs font-bold text-black">
                                                {r.reasonLabel}
                                            </td>
                                            <td className="py-2 px-3 border-b border-gray-50 text-xs font-medium text-gray-700">
                                                {r.statusLabel}
                                            </td>
                                            <td className="py-2 pl-3 pr-5 border-b border-gray-50 text-xs font-medium text-gray-700">
                                                {r.slaLabel}
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={4} className="py-3 px-5 text-xs text-gray-500 border-b border-gray-50">
                                            Nenhuma solicitação de troca ou devolução registrada.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Histórico de mensagens da ocorrência */}
                    {data.messages.length > 0 && (
                        <div className="px-8 pb-6">
                            <h3 className="font-bold text-sm text-[#113833] mb-3">
                                Histórico de mensagens da solicitação
                            </h3>
                            <div className="space-y-2">
                                {data.messages.map((m, idx) => (
                                    <div
                                        key={idx}
                                        className="bg-brand-gray/30 border border-gray-100 rounded-xl px-4 py-2.5 text-xs break-inside-avoid"
                                    >
                                        <div className="flex justify-between items-center text-[11px] text-gray-500 mb-1">
                                            <span className="font-bold text-brand-dark">{m.senderLabel}</span>
                                            <span>{m.createdAtLabel}</span>
                                        </div>
                                        <p className="text-gray-700 whitespace-pre-line leading-relaxed">{m.message}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Contestações (somente modo vendedor) */}
                    {data.mode === "seller" && data.chargebacks.length > 0 && (
                        <div className="px-8 pb-6 break-inside-avoid">
                            <h3 className="font-bold text-sm text-[#113833] mb-3">
                                Contestações registradas (Chargebacks)
                            </h3>
                            <div className="bg-brand-gray/40 p-5 rounded-2xl text-xs text-black space-y-2">
                                {data.chargebacks.map((c) => (
                                    <div key={c.chargebackId} className="flex justify-between items-center gap-4">
                                        <span className="font-bold text-brand-dark">
                                            Contestação #{c.chargebackId} • {formatCurrency(c.amount)}
                                        </span>
                                        <span className="text-gray-600 text-right">
                                            {c.statusLabel}
                                            {c.deadlineLabel !== "-" ? ` • Prazo: ${c.deadlineLabel}` : ""}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Orientações práticas */}
                    <div className="px-8 pb-6 break-inside-avoid">
                        <div className="bg-brand-gray/40 p-5 rounded-2xl text-xs text-gray-700 leading-relaxed space-y-2">
                            <p className="font-bold text-sm text-[#113833]">
                                {data.mode === "seller"
                                    ? "Como usar este comprovante na defesa"
                                    : "Como usar este resumo para resolver ou contestar"}
                            </p>
                            {data.mode === "buyer" ? (
                                <ul className="list-disc pl-4 space-y-1.5">
                                    <li>
                                        <strong className="text-brand-dark">Pagamento via Mercado Pago:</strong> abra o app do Mercado Pago → <em>Atividade</em> → localize o pagamento{data.mpPaymentId ? ` #${data.mpPaymentId}` : ""} → <em>Preciso de ajuda / Abrir reclamação</em> e anexe este PDF.
                                    </li>
                                    <li>
                                        <strong className="text-brand-dark">Cartão de crédito:</strong> solicite a contestação (chargeback) por desacordo comercial no banco emissor anexando este documento.
                                    </li>
                                    <li>
                                        <strong className="text-brand-dark">Pix ou desacordo comercial:</strong> em caso de golpe/fraude via Pix, solicite o <strong>MED (Mecanismo Especial de Devolução)</strong> no seu banco em até 80 dias. Para desacordo comercial com loja ativa, utilize <strong>Consumidor.gov.br</strong>, <strong>Procon</strong> ou <strong>Juizado Especial Cível (JEC)</strong>.
                                    </li>
                                </ul>
                            ) : (
                                <p>
                                    Envie este documento em PDF junto à contestação no painel do Mercado Pago dentro do prazo limite informado. Ele reúne os registros técnicos do pedido na Dudit, dados de rastreamento e eventual confirmação presencial por código de 6 dígitos.
                                </p>
                            )}
                            <p className="text-[11px] text-gray-500 pt-2 border-t border-gray-200/80">
                                Código de verificação (SHA-256): <span className="font-mono font-bold text-brand-dark">{data.integrityHash}</span>
                            </p>
                        </div>
                    </div>
                </div>

                <ReceiptA4Footer
                    primaryColor={primaryColor}
                    printMode={printMode}
                    message={`Criado via Dudit - dudit.com.br  •  Verificação ${data.integrityHash}`}
                />
            </div>
        </ReceiptA4Document>
    )
}
