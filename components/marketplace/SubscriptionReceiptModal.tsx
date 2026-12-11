"use client"

import { useCallback, useEffect, useState } from "react"
import Portal from "@/components/Portal"
import { Button } from "@/components/reusable"
import { XIcon, PrinterIcon, DownloadIcon } from "@/lib/icons"
import { downloadPdf } from "@/lib/pdf/download"
import { toast } from "@/hooks/use-notification"
import { useModalLayer } from "@/lib/modal-stack"
import { InvoicePreview } from "@/components/billing/InvoicePreview"
import type { InvoiceData } from "@/lib/billing/types"

export type SubscriptionReceiptModalProps = {
    isOpen: boolean
    onClose: () => void
    receipt: InvoiceData | null
    executionId: string
}

/**
 * Visualização/impressão do recibo de uma cobrança de assinatura recorrente.
 * O documento é o mesmo A4 emitido pela Dudit usado nas faturas do plano.
 */
export function SubscriptionReceiptModal({
    isOpen,
    onClose,
    receipt,
    executionId,
}: SubscriptionReceiptModalProps) {
    const zIndex = useModalLayer(isOpen)
    const [isVisible, setIsVisible] = useState(false)
    const [isAnimating, setIsAnimating] = useState(false)
    const [isDownloading, setIsDownloading] = useState(false)

    useEffect(() => {
        if (isOpen) {
            setIsVisible(true)
            const id = setTimeout(() => setIsAnimating(true), 50)
            return () => clearTimeout(id)
        }
        setIsAnimating(false)
        const id = setTimeout(() => setIsVisible(false), 200)
        return () => clearTimeout(id)
    }, [isOpen])

    const handlePrint = useCallback(() => {
        if (!executionId) return
        window.open(`/print/recibo-assinatura/${executionId}`, "_blank")
        onClose()
    }, [executionId, onClose])

    const handleDownloadPdf = useCallback(async () => {
        if (!executionId || isDownloading) return
        setIsDownloading(true)
        try {
            await downloadPdf(
                `/api/pdf/recibo-assinatura/${executionId}`,
                `recibo-${receipt?.invoice_number || executionId}.pdf`,
            )
            onClose()
        } catch (error: any) {
            console.error("[SubscriptionReceiptModal] Error downloading PDF:", error)
            toast.error("Erro ao gerar PDF", error?.message || "Não foi possível gerar o PDF. Tente novamente.")
        } finally {
            setIsDownloading(false)
        }
    }, [executionId, isDownloading, onClose, receipt])

    if (!isVisible) return null

    return (
        <Portal>
            <div className="fixed inset-0 z-[130] flex flex-col bg-black/60" style={{ zIndex }}>
                <div
                    className={`relative flex flex-col w-full h-full bg-white dark:bg-dark-background transition-opacity duration-200 ${isAnimating ? "opacity-100" : "opacity-0"
                        }`}
                >
                    <div className="shrink-0 flex items-center justify-between gap-3 px-4 md:px-6 py-4 border-b border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                        <h2 className="text-lg md:text-xl font-bold text-brand-dark dark:text-dark-heading truncate">
                            {receipt?.invoice_number ? `Recibo #${receipt.invoice_number}` : "Recibo da cobrança"}
                        </h2>
                        <div className="flex items-center gap-2 shrink-0">
                            <Button
                                variant="outline"
                                onClick={handlePrint}
                                leftIcon={<PrinterIcon size={16} />}
                                className="hidden sm:flex"
                            >
                                Imprimir
                            </Button>
                            <Button
                                variant="outline"
                                onClick={handleDownloadPdf}
                                disabled={isDownloading}
                                leftIcon={<DownloadIcon size={16} />}
                            >
                                {isDownloading ? "Gerando..." : "Salvar PDF"}
                            </Button>
                            <Button
                                variant="filled"
                                onClick={onClose}
                                className="w-10 h-10 p-0 flex items-center justify-center shrink-0"
                                aria-label="Fechar"
                            >
                                <XIcon className="w-5 h-5 text-brand-inactive-text dark:text-dark-body" />
                            </Button>
                        </div>
                    </div>

                    {!receipt ? (
                        <div className="flex-1 flex items-center justify-center text-brand-red font-bold">
                            Não foi possível carregar o recibo.
                        </div>
                    ) : (
                        <div className="flex-1 min-h-0 flex justify-center items-start overflow-hidden bg-brand-gray dark:bg-dark-border/20">
                            <div className="w-full h-full min-h-[400px]">
                                <InvoicePreview data={receipt} printMode={false} title="Recibo" />
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </Portal>
    )
}
