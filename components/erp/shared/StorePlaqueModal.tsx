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

const PLAQUE_TEMPLATES: PlaqueTemplateConfig[] = [
    {
        id: "placa-porta",
        title: "Placa para porta ou vitrine",
        description: "Formato quadrado, ideal para colar na porta, fachada ou vitrine da sua loja.",
        icon: StoreIcon,
        imageSrc: "/images/qr-materials/placa-porta.jpg",
        fallbackSrc: "/api/assets/qr-dino?mascot=placa-porta",
        fileSlug: "placa-porta",
        printOrientation: "portrait",
        width: 492,
        height: 492,
        qrBox: { x: 38, y: 268, w: 186, h: 186 },
        maskInset: 4,
        maskRadius: 12,
        qrInset: 14,
    },
    {
        id: "display-acrilico",
        title: "Display de acrílico (balcão)",
        description: "Formato vertical, ideal para plaquinhas de acrílico no balcão ou nas mesas.",
        icon: QRCodeIcon,
        imageSrc: "/images/qr-materials/display-acrilico.jpg",
        fallbackSrc: "/api/assets/qr-dino?mascot=display-acrilico",
        fileSlug: "display-acrilico",
        printOrientation: "portrait",
        width: 420,
        height: 561,
        qrBox: { x: 114, y: 270, w: 192, h: 191 },
        maskInset: 4,
        maskRadius: 12,
        qrInset: 14,
    },
    {
        id: "cartao-pedido",
        title: "Cartão para enviar com o pedido",
        description: "Formato horizontal de agradecimento, ideal para enviar junto com os pedidos e entregas.",
        icon: PackageIcon,
        imageSrc: "/images/qr-materials/cartao-pedido.jpg",
        fallbackSrc: "/api/assets/qr-dino?mascot=cartao-pedido",
        fileSlug: "cartao-pedido",
        printOrientation: "landscape",
        width: 599,
        height: 399,
        qrBox: { x: 377, y: 70, w: 170, h: 172 },
        maskInset: 4,
        maskRadius: 12,
        qrInset: 13,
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

            // Preserve full native resolution of high-res assets; only upscale if smaller than 1600px
            const nativeW = baseImg.naturalWidth || template.width
            const nativeH = baseImg.naturalHeight || template.height
            const minTarget = 1600
            const maxDim = Math.max(nativeW, nativeH)
            const upscale = maxDim < minTarget ? minTarget / maxDim : 1

            const W = Math.round(nativeW * upscale)
            const H = Math.round(nativeH * upscale)
            const scaleX = W / template.width
            const scaleY = H / template.height
            const scaleAvg = (scaleX + scaleY) / 2

            const innerBoxW = (template.qrBox.w - template.qrInset * 2) * scaleX
            const innerBoxH = (template.qrBox.h - template.qrInset * 2) * scaleY
            const qrSize = Math.floor(Math.min(innerBoxW, innerBoxH))

            const qrDataUrl = await QRCode.toDataURL(profileUrl, {
                width: Math.max(qrSize, 512),
                margin: 0,
                color: {
                    dark: "#0B241E",
                    light: "#FFFFFF",
                },
                errorCorrectionLevel: "M",
            })

            const qrImg = await loadImage(qrDataUrl)

            canvas.width = W
            canvas.height = H
            ctx.imageSmoothingEnabled = true
            ctx.imageSmoothingQuality = "high"
            ctx.clearRect(0, 0, W, H)

            // Draw base artwork at full native resolution
            ctx.drawImage(baseImg, 0, 0, W, H)

            // Cover the inner dashed border cleanly with white while preserving the dark outer frame
            const maskX = (template.qrBox.x + template.maskInset) * scaleX
            const maskY = (template.qrBox.y + template.maskInset) * scaleY
            const maskW = (template.qrBox.w - template.maskInset * 2) * scaleX
            const maskH = (template.qrBox.h - template.maskInset * 2) * scaleY
            const maskRadius = template.maskRadius * scaleAvg

            ctx.save()
            ctx.fillStyle = "#FFFFFF"
            roundRect(ctx, maskX, maskY, maskW, maskH, maskRadius)
            ctx.fill()
            ctx.restore()

            // Center QR code inside the placeholder box
            const centerX = (template.qrBox.x + template.qrBox.w / 2) * scaleX
            const centerY = (template.qrBox.y + template.qrBox.h / 2) * scaleY
            const qrX = Math.round(centerX - qrSize / 2)
            const qrY = Math.round(centerY - qrSize / 2)

            ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize)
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
