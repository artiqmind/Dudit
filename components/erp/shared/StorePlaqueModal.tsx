"use client"

import React, { useState, useEffect, useRef, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
// @ts-ignore
import QRCode from "qrcode"
import Portal from "@/components/Portal"
import {
    XIcon,
    DownloadIcon,
    PrinterIcon,
    StoreIcon,
    QRCodeIcon,
    PackageIcon,
} from "@/lib/icons"
import {
    Button,
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
    ListItem,
    RadioButton,
} from "@/components/reusable"
import { useMediaQuery } from "@/components/erp/hooks"
import { useModalLayer } from "@/lib/modal-stack"
import { useToast } from "@/hooks/use-toast"
import {
    appendQrSourceToUrl,
    QR_BOOST_COOLDOWN_DAYS,
    QR_BOOST_DURATION_DAYS,
    QR_BOOST_UNIQUE_BUYERS_TARGET,
} from "@/lib/growth/qr-growth"

export type PlaqueTemplateId = "placa-porta" | "display-acrilico" | "cartao-pedido"

interface PlaqueTemplateConfig {
    id: PlaqueTemplateId
    title: string
    description: string
    icon: React.ComponentType<any>
    imageSrc: string
    fallbackSrc: string
    fileSlug: string
    printOrientation: "portrait" | "landscape"
    /** Source image dimensions */
    width: number
    height: number
    /** Inner white area of the QR placeholder box in source coordinates */
    qrBox: {
        x: number
        y: number
        w: number
        h: number
    }
    /** White mask inset from qrBox to cleanly cover the dashed placeholder without touching the dark outer border */
    maskInset: number
    maskRadius: number
    /** QR code inset from qrBox for a clean quiet zone */
    qrInset: number
}

/**
 * Bump this whenever the artwork files in /public/images/qr-materials change,
 * so browsers / the PWA service worker don't serve a stale low-res copy.
 */
const ASSET_VERSION = "2"

const PLAQUE_TEMPLATES: PlaqueTemplateConfig[] = [
    {
        id: "placa-porta",
        title: "Placa para porta ou vitrine",
        description: "Formato quadrado, ideal para colar na porta, fachada ou vitrine da sua loja.",
        icon: StoreIcon,
        imageSrc: `/images/qr-materials/placa-porta.jpg?v=${ASSET_VERSION}`,
        fallbackSrc: `/api/assets/qr-dino?mascot=placa-porta&v=${ASSET_VERSION}`,
        fileSlug: "placa-porta",
        printOrientation: "portrait",
        width: 2048,
        height: 2048,
        qrBox: { x: 158, y: 1116, w: 774, h: 774 },
        maskInset: 16,
        maskRadius: 48,
        qrInset: 58,
    },
    {
        id: "display-acrilico",
        title: "Display de acrílico (balcão)",
        description: "Formato vertical, ideal para plaquinhas de acrílico no balcão ou nas mesas.",
        icon: QRCodeIcon,
        imageSrc: `/images/qr-materials/display-acrilico.jpg?v=${ASSET_VERSION}`,
        fallbackSrc: `/api/assets/qr-dino?mascot=display-acrilico&v=${ASSET_VERSION}`,
        fileSlug: "display-acrilico",
        printOrientation: "portrait",
        width: 1752,
        height: 2336,
        qrBox: { x: 478, y: 1125, w: 796, h: 797 },
        maskInset: 16,
        maskRadius: 48,
        qrInset: 58,
    },
    {
        id: "cartao-pedido",
        title: "Cartão para enviar com o pedido",
        description: "Formato horizontal de agradecimento, ideal para enviar junto com os pedidos e entregas.",
        icon: PackageIcon,
        imageSrc: `/images/qr-materials/cartao-pedido.jpg?v=${ASSET_VERSION}`,
        fallbackSrc: `/api/assets/qr-dino?mascot=cartao-pedido&v=${ASSET_VERSION}`,
        fileSlug: "cartao-pedido",
        printOrientation: "landscape",
        width: 2496,
        height: 1664,
        qrBox: { x: 1565, y: 290, w: 717, h: 718 },
        maskInset: 16,
        maskRadius: 48,
        qrInset: 54,
    },
]

function roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
) {
    ctx.beginPath()
    ctx.moveTo(x + radius, y)
    ctx.lineTo(x + width - radius, y)
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius)
    ctx.lineTo(x + width, y + height - radius)
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
    ctx.lineTo(x + radius, y + height)
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius)
    ctx.lineTo(x, y + radius)
    ctx.quadraticCurveTo(x, y, x + radius, y)
    ctx.closePath()
}

/**
 * Draws the QR code module-by-module as vector rectangles at the exact target size,
 * so it's always perfectly sharp (no bitmap resampling / blurry edges).
 */
function drawCrispQRCode(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    size: number,
    color: string
) {
    const qr = QRCode.create(text, { errorCorrectionLevel: "M" })
    const count: number = qr.modules.size
    const data: ArrayLike<number | boolean> = qr.modules.data
    // Snap module size to whole pixels so every module edge lands on a pixel boundary
    const moduleSize = Math.max(1, Math.floor(size / count))
    const drawn = moduleSize * count
    const offsetX = Math.round(x + (size - drawn) / 2)
    const offsetY = Math.round(y + (size - drawn) / 2)

    ctx.save()
    ctx.fillStyle = color
    for (let row = 0; row < count; row++) {
        for (let col = 0; col < count; col++) {
            if (data[row * count + col]) {
                ctx.fillRect(offsetX + col * moduleSize, offsetY + row * moduleSize, moduleSize, moduleSize)
            }
        }
    }
    ctx.restore()
}

const loadImage = (src: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
        const img = new Image()
        img.crossOrigin = "anonymous"
        img.onload = () => resolve(img)
        img.onerror = (e) => reject(e)
        img.src = src
    })
}

export interface StorePlaqueModalProps {
    isOpen: boolean
    onClose: () => void
    profileUrl: string
    storeName: string
    storePhone?: string
    storeInstagram?: string
}

export function StorePlaqueModal({
    isOpen,
    onClose,
    profileUrl,
    storeName,
}: StorePlaqueModalProps) {
    const isMobile = useMediaQuery("(max-width: 1023px)")
    const zIndex = useModalLayer(isOpen)
    const { toast } = useToast()

    const canvasRef = useRef<HTMLCanvasElement>(null)
    const [activeTab, setActiveTab] = useState("Opções")
    const [selectedTemplateId, setSelectedTemplateId] = useState<PlaqueTemplateId>("placa-porta")
    const [isRendering, setIsRendering] = useState(false)
    const [isDownloading, setIsDownloading] = useState(false)

    const selectedTemplate =
        PLAQUE_TEMPLATES.find((t) => t.id === selectedTemplateId) || PLAQUE_TEMPLATES[0]

    useEffect(() => {
        if (isOpen) {
            setActiveTab("Opções")
        }
    }, [isOpen])

    const renderCanvas = useCallback(async () => {
        const canvas = canvasRef.current
        if (!canvas) return

        const ctx = canvas.getContext("2d")
        if (!ctx) return

        setIsRendering(true)

        try {
            const template = selectedTemplate

            let baseImg: HTMLImageElement
            try {
                baseImg = await loadImage(template.imageSrc)
            } catch {
                baseImg = await loadImage(template.fallbackSrc)
            }

            // Always render at the template's native (high-res) size - never downscale the artwork
            // (template coordinates are measured on the high-res originals)
            const W = template.width
            const H = template.height
            const scaleAvg = 1

            const innerBoxW = template.qrBox.w - template.qrInset * 2
            const innerBoxH = template.qrBox.h - template.qrInset * 2
            const qrSize = Math.floor(Math.min(innerBoxW, innerBoxH))

            canvas.width = W
            canvas.height = H
            ctx.imageSmoothingEnabled = true
            ctx.imageSmoothingQuality = "high"
            ctx.clearRect(0, 0, W, H)

            // Draw base artwork at full native resolution
            ctx.drawImage(baseImg, 0, 0, W, H)

            // Cover the inner dashed border cleanly with white while preserving the dark outer frame
            const maskX = template.qrBox.x + template.maskInset
            const maskY = template.qrBox.y + template.maskInset
            const maskW = template.qrBox.w - template.maskInset * 2
            const maskH = template.qrBox.h - template.maskInset * 2
            const maskRadius = template.maskRadius * scaleAvg

            ctx.save()
            ctx.fillStyle = "#FFFFFF"
            roundRect(ctx, maskX, maskY, maskW, maskH, maskRadius)
            ctx.fill()
            ctx.restore()

            // Center QR code inside the placeholder box
            const centerX = template.qrBox.x + template.qrBox.w / 2
            const centerY = template.qrBox.y + template.qrBox.h / 2
            const qrX = Math.round(centerX - qrSize / 2)
            const qrY = Math.round(centerY - qrSize / 2)

            const trackedQrUrl = appendQrSourceToUrl(profileUrl, template.id)
            drawCrispQRCode(ctx, trackedQrUrl, qrX, qrY, qrSize, "#0B241E")
        } catch (err) {
            console.error("Erro na renderização do canvas:", err)
        } finally {
            setIsRendering(false)
        }
    }, [profileUrl, selectedTemplate])

    useEffect(() => {
        if (isOpen) {
            const timer = setTimeout(() => {
                renderCanvas()
            }, 60)
            return () => clearTimeout(timer)
        }
    }, [isOpen, renderCanvas])

    const handleDownload = useCallback(() => {
        const canvas = canvasRef.current
        if (!canvas || isDownloading || isRendering) return

        setIsDownloading(true)
        try {
            canvas.toBlob(
                (blob) => {
                    if (blob) {
                        const url = URL.createObjectURL(blob)
                        const link = document.createElement("a")
                        const cleanName = (storeName || "loja")
                            .replace(/[\s/\\?%*:|"<>]+/g, "-")
                            .toLowerCase()
                        link.download = `${selectedTemplate.fileSlug}-${cleanName}.png`
                        link.href = url
                        document.body.appendChild(link)
                        link.click()
                        document.body.removeChild(link)
                        setTimeout(() => URL.revokeObjectURL(url), 2000)
                        toast({
                            title: "Material baixado!",
                            description: "Imagem em alta resolução salva com sucesso.",
                        })
                    }
                    setIsDownloading(false)
                },
                "image/png",
                1.0
            )
        } catch (err) {
            console.error("Erro ao baixar:", err)
            toast({ title: "Erro ao gerar arquivo", variant: "destructive" })
            setIsDownloading(false)
        }
    }, [isDownloading, isRendering, selectedTemplate.fileSlug, storeName, toast])

    const handlePrint = useCallback(() => {
        const canvas = canvasRef.current
        if (!canvas || isRendering) return

        if (isMobile) {
            handleDownload()
            return
        }

        const dataUrl = canvas.toDataURL("image/png")
        const printWindow = window.open("", "_blank")
        if (!printWindow) {
            toast({
                title: "Bloqueador de pop-ups ativo",
                description: "Permita pop-ups para abrir a tela de impressão.",
                variant: "destructive",
            })
            return
        }

        const orientation = selectedTemplate.printOrientation

        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
                <head>
                    <title>Imprimir ${selectedTemplate.title} - ${storeName || "Dudit"}</title>
                    <style>
                        @page { size: A4 ${orientation}; margin: 10mm; }
                        * { box-sizing: border-box; }
                        body {
                            margin: 0;
                            padding: 0;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            min-height: 100vh;
                            background: #ffffff;
                        }
                        .print-container {
                            display: flex;
                            flex-direction: column;
                            align-items: center;
                            justify-content: center;
                            width: 100%;
                            height: 100%;
                        }
                        img {
                            max-width: 90vw;
                            max-height: 85vh;
                            object-fit: contain;
                            display: block;
                        }
                        @media print {
                            body { min-height: auto; }
                            img { max-width: 100%; max-height: 90vh; page-break-inside: avoid; }
                        }
                    </style>
                </head>
                <body>
                    <div class="print-container">
                        <img src="${dataUrl}" alt="${selectedTemplate.title} - ${storeName}" onload="window.print(); window.close();" />
                    </div>
                </body>
            </html>
        `)
        printWindow.document.close()
    }, [handleDownload, isMobile, isRendering, selectedTemplate.printOrientation, selectedTemplate.title, storeName, toast])

    return (
        <Portal>
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        className="fixed inset-0 z-[130] flex flex-col bg-black/60"
                        style={{ zIndex }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                    >
                        <div className="relative flex flex-col w-full h-full bg-white dark:bg-dark-background">
                            {/* Header */}
                            <div className="shrink-0 flex items-center justify-between px-4 md:px-6 py-4 border-b border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                                <h2 className="text-lg md:text-xl font-bold text-brand-dark dark:text-dark-heading">
                                    Materiais com QR Code
                                </h2>
                                <Button
                                    variant="filled"
                                    onClick={onClose}
                                    className="w-10 h-10 p-0 flex items-center justify-center shrink-0"
                                >
                                    <XIcon className="w-5 h-5 text-brand-inactive-text dark:text-dark-body" />
                                </Button>
                            </div>

                            <Tabs
                                value={activeTab}
                                onValueChange={setActiveTab}
                                className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0"
                            >
                                {isMobile && (
                                    <div className="shrink-0 px-4 pt-3 border-b border-brand-border dark:border-dark-border lg:hidden">
                                        <TabsList className="bg-transparent p-0 gap-4 w-full justify-start border-b-0">
                                            <TabsTrigger value="Opções">Opções</TabsTrigger>
                                            <TabsTrigger value="Visualização">Visualização</TabsTrigger>
                                        </TabsList>
                                    </div>
                                )}

                                {/* Left - options */}
                                <div
                                    className={`w-full lg:w-1/2 flex flex-col border-r border-brand-border dark:border-dark-border overflow-hidden ${
                                        activeTab === "Visualização" ? "hidden lg:flex" : "flex flex-1 lg:flex-none"
                                    }`}
                                >
                                    <div className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-6 space-y-6">
                                        <div>
                                            <p className="text-sm font-bold text-brand-dark dark:text-dark-heading mb-3">
                                                Modelo do material
                                            </p>
                                            <div className="space-y-3">
                                                {PLAQUE_TEMPLATES.map((template) => (
                                                    <ListItem
                                                        key={template.id}
                                                        icon={template.icon}
                                                        title={template.title}
                                                        description={template.description}
                                                        onClick={() => setSelectedTemplateId(template.id)}
                                                        className="px-4 py-3 gap-4"
                                                        right={
                                                            <RadioButton
                                                                name="plaqueTemplate"
                                                                value={template.id}
                                                                checked={selectedTemplateId === template.id}
                                                                onChange={() => setSelectedTemplateId(template.id)}
                                                            />
                                                        }
                                                    />
                                                ))}
                                            </div>
                                        </div>

                                        <div className="rounded-xl border border-brand-primary/25 bg-brand-primary/5 dark:bg-brand-primary/10 p-4 space-y-2">
                                            <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                                                Ganhe destaque grátis na sua cidade com o QR Code
                                            </p>
                                            <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-relaxed">
                                                Cada material gera um QR Code rastreado automaticamente. Quando{" "}
                                                <strong className="text-brand-dark dark:text-dark-heading">
                                                    {QR_BOOST_UNIQUE_BUYERS_TARGET} clientes diferentes
                                                </strong>{" "}
                                                comprarem pela sua vitrine vindo do QR Code dentro de 30 dias, sua loja ganha{" "}
                                                <strong className="text-brand-dark dark:text-dark-heading">
                                                    {QR_BOOST_DURATION_DAYS} dias de destaque automático
                                                </strong>{" "}
                                                nas buscas da sua cidade.
                                            </p>
                                            <ul className="text-[11px] text-brand-inactive-text dark:text-dark-body space-y-1 list-disc pl-4">
                                                <li>
                                                    <strong className="text-brand-dark dark:text-dark-heading">Regra anti-fraude:</strong>{" "}
                                                    apenas pedidos com pagamento online confirmado via Mercado Pago contam (pedidos marcados como pagos manualmente no sistema não entram).
                                                </li>
                                                <li>
                                                    Cada cliente diferente conta uma única vez e membros da equipe da loja não participam.
                                                </li>
                                                <li>
                                                    O destaque pode ser renovado a cada {QR_BOOST_COOLDOWN_DAYS} dias — você recebe aviso direto no app da Dudit quando desbloquear.
                                                </li>
                                            </ul>
                                        </div>

                                        <div className="hidden lg:flex gap-3 pt-2">
                                            <Button
                                                className="flex-1 h-12"
                                                onClick={handlePrint}
                                                disabled={isRendering}
                                                leftIcon={<PrinterIcon size={18} />}
                                            >
                                                Imprimir
                                            </Button>
                                            <Button
                                                variant="outline"
                                                className="flex-1 h-12"
                                                onClick={handleDownload}
                                                disabled={isDownloading || isRendering}
                                                leftIcon={<DownloadIcon size={18} />}
                                            >
                                                {isDownloading ? "Gerando imagem..." : "Baixar imagem"}
                                            </Button>
                                        </div>
                                    </div>

                                    {/* Mobile footer actions */}
                                    <div className="lg:hidden shrink-0 p-4 border-t border-brand-border dark:border-dark-border flex gap-3">
                                        <Button
                                            className="flex-1 h-12"
                                            onClick={handlePrint}
                                            disabled={isRendering}
                                            leftIcon={<PrinterIcon size={18} />}
                                        >
                                            Imprimir
                                        </Button>
                                        <Button
                                            variant="outline"
                                            className="flex-1 h-12"
                                            onClick={handleDownload}
                                            disabled={isDownloading || isRendering}
                                            leftIcon={<DownloadIcon size={18} />}
                                        >
                                            {isDownloading ? "Gerando..." : "Baixar"}
                                        </Button>
                                    </div>
                                </div>

                                {/* Right - preview */}
                                <div
                                    className={`w-full lg:w-1/2 bg-brand-gray dark:bg-dark-border/20 flex flex-col min-h-0 overflow-hidden ${
                                        activeTab === "Visualização" ? "flex flex-1" : "hidden lg:flex"
                                    }`}
                                >
                                    <TabsContent
                                        value="Visualização"
                                        className="m-0 p-0 h-full flex flex-col flex-1 min-h-0 focus-visible:outline-none"
                                        forceMount
                                    >
                                        <div className="flex-1 overflow-auto custom-scrollbar p-4 md:p-8 flex justify-center items-center">
                                            <div className="relative flex items-center justify-center max-w-full max-h-full">
                                                <canvas
                                                    ref={canvasRef}
                                                    className="max-w-full max-h-[calc(100vh-180px)] lg:max-h-[calc(100vh-140px)] w-auto h-auto rounded-2xl shadow-lg border border-brand-border/60 dark:border-dark-border bg-white object-contain"
                                                />
                                                {isRendering && (
                                                    <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-white/70 dark:bg-dark-surface/70 backdrop-blur-[2px]">
                                                        <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading animate-pulse">
                                                            Gerando QR Code...
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </TabsContent>
                                </div>
                            </Tabs>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </Portal>
    )
}
