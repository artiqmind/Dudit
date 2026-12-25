"use client"

import { useState, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import {
    Button,
    Checkbox,
    Spinner,
    IconPlaceholder,
    FormSection,
    ListItem,
    RadioButton,
    InfoCard,
} from "@/components/reusable"
import {
    ChevronLeftIcon,
    UploadIcon,
    CheckCircleIcon,
    DownloadIcon,
    AlertCircleIcon,
    ColumnsIcon,
} from "@/lib/icons"
import { useDropzone } from "react-dropzone"
import { useNotification } from "@/hooks/use-notification"
import { useStore } from "@/lib/store-context"
import {
    uploadPlanilhaAction,
    confirmImportAction,
    applyMappingAction,
    downloadImportTemplateAction,
    downloadFailedRowsAction,
    quickSyncStockPriceSpreadsheetAction,
} from "@/app/actions/erp/spreadsheet-import"
import type { ColumnMapping, FailedRow, ReviewRow } from "@/lib/erp/import/types"
import { parseNumber } from "@/lib/erp/import/validators"
import { formatCurrency } from "@/lib/utils"
import { FadeIn } from "@/components/animations/FadeIn"
import {
    SpreadsheetReviewTable,
    revalidateReviewRow,
    type ReviewColumnDef,
} from "@/components/erp/import/SpreadsheetReviewTable"
import {
    ColumnMappingModal,
    type FieldOption,
} from "@/components/erp/import/ColumnMappingModal"

interface ImportProductsPageProps {
    partnerId: string
}

const PRODUCT_REVIEW_COLUMNS: ReviewColumnDef[] = [
    {
        fieldKey: "name",
        label: "Produto",
        width: "260px",
        minWidth: "210px",
        required: true,
        placeholder: "Nome do produto",
    },
    {
        fieldKey: "sku",
        label: "SKU",
        width: "130px",
        minWidth: "110px",
        placeholder: "Código SKU",
    },
    {
        fieldKey: "price",
        label: "Preço",
        width: "155px",
        minWidth: "145px",
        required: true,
        inputType: "money",
        placeholder: "0,00",
        formatDisplay: (val) => {
            const num = parseNumber(val)
            return num !== null ? formatCurrency(num) : val
        },
    },
    {
        fieldKey: "stock_quantity",
        label: "Estoque",
        width: "100px",
        minWidth: "90px",
        inputType: "number",
        placeholder: "0",
    },
    {
        fieldKey: "category",
        label: "Categoria",
        width: "150px",
        minWidth: "120px",
        placeholder: "Categoria",
    },
    {
        fieldKey: "brand",
        label: "Marca",
        width: "130px",
        minWidth: "110px",
        placeholder: "Marca",
    },
]

export function ImportProductsPage({ partnerId }: ImportProductsPageProps) {
    const router = useRouter()
    const { success: notifySuccess, error: notifyError } = useNotification()
    const { selectedStore } = useStore()

    const [step, setStep] = useState<"upload" | "review">("upload")
    const [importMode, setImportMode] = useState<"full" | "quick_stock_price">("full")
    const [isMappingModalOpen, setIsMappingModalOpen] = useState(false)
    const [uploading, setUploading] = useState(false)
    const [applyingMapping, setApplyingMapping] = useState(false)
    const [importing, setImporting] = useState(false)
    const [downloadingTemplate, setDownloadingTemplate] = useState(false)
    const [downloadingFailedRows, setDownloadingFailedRows] = useState(false)

    // Session & review data
    const [sessionId, setSessionId] = useState<string | null>(null)
    const [detectedSource, setDetectedSource] = useState<string | null>(null)
    const [headers, setHeaders] = useState<string[]>([])
    const [totalRows, setTotalRows] = useState(0)
    const [fileName, setFileName] = useState("")
    const [mapping, setMapping] = useState<ColumnMapping[]>([])
    const [availableFields, setAvailableFields] = useState<FieldOption[]>([])
    const [reviewRows, setReviewRows] = useState<ReviewRow[]>([])
    const [missingRequiredFields, setMissingRequiredFields] = useState<string[]>([])
    const [defaultMarginPercent, setDefaultMarginPercent] = useState<number | null>(null)
    const [excludedRowIndexes, setExcludedRowIndexes] = useState<number[]>([])
    const [cellEdits, setCellEdits] = useState<Record<number, Record<string, string>>>({})

    // Options
    const [duplicateStrategy, setDuplicateStrategy] = useState<"update" | "skip">("update")
    const [autoCreateCategories, setAutoCreateCategories] = useState(true)
    const [autoCreateBrands, setAutoCreateBrands] = useState(true)
    const [autoCreateSuppliers, setAutoCreateSuppliers] = useState(true)

    // Completion stats
    const [importDone, setImportDone] = useState(false)
    const [importStats, setImportStats] = useState<{
        successRows: number
        createdRows: number
        updatedRows: number
        duplicateRows: number
        errorRows: number
        durationMs: number
        failedRows: FailedRow[]
    } | null>(null)

    // Scroll state
    const [isScrolled, setIsScrolled] = useState(false)
    const scrollContainerRef = useRef<HTMLDivElement>(null)

    const handleScroll = useCallback(() => {
        if (scrollContainerRef.current) {
            setIsScrolled(scrollContainerRef.current.scrollTop > 20)
        }
    }, [])

    const resetImport = useCallback(() => {
        setStep("upload")
        setImportDone(false)
        setImportStats(null)
        setReviewRows([])
        setMapping([])
        setExcludedRowIndexes([])
        setCellEdits({})
        setMissingRequiredFields([])
        setIsMappingModalOpen(false)
    }, [])

    const handleDownloadTemplate = useCallback(async () => {
        try {
            setDownloadingTemplate(true)
            const res = await downloadImportTemplateAction("products")
            if (!res.success || !res.base64) {
                notifyError(res.error || "Erro ao baixar planilha modelo.")
                return
            }
            const binary = atob(res.base64)
            const bytes = new Uint8Array(binary.length)
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
            const blob = new Blob([bytes], {
                type: res.mimeType || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            })
            const url = URL.createObjectURL(blob)
            const anchor = document.createElement("a")
            anchor.href = url
            anchor.download = res.filename || "modelo-importacao-produtos.xlsx"
            anchor.click()
            URL.revokeObjectURL(url)
            notifySuccess("Planilha modelo baixada com sucesso!")
        } catch {
            notifyError("Erro ao baixar planilha modelo.")
        } finally {
            setDownloadingTemplate(false)
        }
    }, [notifyError, notifySuccess])

    const handleDownloadFailedRows = useCallback(async () => {
        if (!importStats?.failedRows || importStats.failedRows.length === 0) return
        try {
            setDownloadingFailedRows(true)
            const res = await downloadFailedRowsAction("products", headers, importStats.failedRows)
            if (!res.success || !res.base64) {
                notifyError(res.error || "Erro ao baixar relatório de falhas.")
                return
            }
            const binary = atob(res.base64)
            const bytes = new Uint8Array(binary.length)
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
            const blob = new Blob([bytes], {
                type: res.mimeType || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            })
            const url = URL.createObjectURL(blob)
            const anchor = document.createElement("a")
            anchor.href = url
            anchor.download = res.filename || "falhas-importacao-produtos.xlsx"
            anchor.click()
            URL.revokeObjectURL(url)
        } catch {
            notifyError("Erro ao baixar relatório de falhas.")
        } finally {
            setDownloadingFailedRows(false)
        }
    }, [importStats, headers, notifyError])

    const onDrop = useCallback(
        async (acceptedFiles: File[]) => {
            const file = acceptedFiles[0]
            if (!file) return

            setUploading(true)
            const formData = new FormData()
            formData.append("file", file)
            formData.append("entityType", "products")
            formData.append("partnerId", partnerId)
            if (selectedStore?.id) {
                formData.append("storeId", selectedStore.id)
            }

            if (importMode === "quick_stock_price") {
                const quickRes = await quickSyncStockPriceSpreadsheetAction(formData)
                setUploading(false)

                if (!quickRes.success || !quickRes.result) {
                    notifyError(quickRes.error || "Erro ao atualizar estoque e preços.")
                    return
                }

                const qr = quickRes.result
                setFileName(file.name)
                setHeaders(qr.headers)
                setTotalRows(qr.totalRows)
                setImportStats({
                    successRows: qr.updatedRows + qr.unchangedRows,
                    createdRows: 0,
                    updatedRows: qr.updatedRows,
                    duplicateRows: qr.unchangedRows,
                    errorRows: qr.errorRows + qr.notFoundRows,
                    durationMs: qr.durationMs,
                    failedRows: qr.failedRows,
                })
                setImportDone(true)
                notifySuccess(`${qr.updatedRows} item(ns) atualizado(s) com sucesso!`)
                return
            }

            const result = await uploadPlanilhaAction(formData)

            if (!result.success || !result.sessionId) {
                notifyError(result.error || "Erro ao processar planilha.")
                setUploading(false)
                return
            }

            setSessionId(result.sessionId)
            setDetectedSource(result.detectedSource || null)
            setHeaders(Array.isArray(result.headers) ? result.headers : [])
            setTotalRows(typeof result.totalRows === "number" ? result.totalRows : 0)
            setFileName(result.fileName || file.name)
            setMapping(Array.isArray(result.suggestedMapping) ? result.suggestedMapping : [])
            setAvailableFields(Array.isArray(result.availableFields) ? result.availableFields : [])
            setReviewRows(result.reviewSummary?.rows || [])
            setMissingRequiredFields(result.reviewSummary?.missingRequiredFields || [])
            setDefaultMarginPercent(result.reviewSummary?.defaultMarginPercent ?? null)
            setExcludedRowIndexes([])
            setCellEdits({})
            setUploading(false)
            setStep("review")

            // Só abre o modal de ajuste de colunas se realmente faltou campo obrigatório ou houve ambiguidade
            if (result.reviewSummary?.needsColumnReview) {
                setIsMappingModalOpen(true)
            }
        },
        [partnerId, selectedStore, importMode, notifyError, notifySuccess],
    )

    const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
        onDrop,
        accept: {
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
            "application/vnd.ms-excel": [".xls"],
            "text/csv": [".csv"],
            "text/plain": [".csv"],
        },
        maxFiles: 1,
        maxSize: 10 * 1024 * 1024,
        noClick: true,
        disabled: uploading || importing,
    })

    const updateMapping = useCallback(
        (headerIndex: number, newField: string | null) => {
            setMapping((prev) =>
                prev.map((m) =>
                    m.headerIndex === headerIndex
                        ? {
                              ...m,
                              field: newField,
                              fieldLabel:
                                  availableFields.find((f) => f.name === newField)?.label ||
                                  newField ||
                                  undefined,
                              isCustom: false,
                              confidence: newField ? 1.0 : 0,
                          }
                        : m,
                ),
            )
        },
        [availableFields],
    )

    const handleApplyMapping = useCallback(async () => {
        if (!sessionId) return
        setApplyingMapping(true)
        const result = await applyMappingAction(sessionId, partnerId, mapping, cellEdits)
        if (!result.success) {
            notifyError(result.error || "Erro ao aplicar colunas.")
            setApplyingMapping(false)
            return
        }

        const excludedSet = new Set(excludedRowIndexes)
        const nextRows = (result.reviewSummary?.rows || []).filter(
            (r) => !excludedSet.has(r.rowIndex),
        )
        setReviewRows(nextRows)
        setMissingRequiredFields(result.reviewSummary?.missingRequiredFields || [])
        setDefaultMarginPercent(result.reviewSummary?.defaultMarginPercent ?? null)
        setApplyingMapping(false)
        setIsMappingModalOpen(false)
    }, [sessionId, partnerId, mapping, cellEdits, excludedRowIndexes, notifyError])

    const handleCellChange = useCallback(
        (rowIndex: number, fieldKey: string, value: string) => {
            setCellEdits((prev) => ({
                ...prev,
                [rowIndex]: {
                    ...(prev[rowIndex] || {}),
                    [fieldKey]: value,
                },
            }))

            setReviewRows((prev) =>
                prev.map((row) => {
                    if (row.rowIndex !== rowIndex) return row
                    const nextValues = { ...row.values }
                    if (value.trim()) nextValues[fieldKey] = value.trim()
                    else delete nextValues[fieldKey]
                    return revalidateReviewRow(
                        { ...row, values: nextValues },
                        "products",
                        defaultMarginPercent,
                    )
                }),
            )
        },
        [defaultMarginPercent],
    )

    const handleRemoveRows = useCallback((rowIds: string[]) => {
        const idSet = new Set(rowIds)
        setReviewRows((prev) => {
            const removedIndexes = prev
                .filter((r) => idSet.has(r.id))
                .flatMap((r) => (r.rowIndexes.length > 0 ? r.rowIndexes : [r.rowIndex]))
            setExcludedRowIndexes((curr) => Array.from(new Set([...curr, ...removedIndexes])))
            return prev.filter((r) => !idSet.has(r.id))
        })
    }, [])

    const reviewStats = useMemo(() => {
        let errorCount = 0
        let warningCount = 0
        let updateCount = 0
        let validCount = 0
        for (const r of reviewRows) {
            if (r.status === "error") errorCount++
            else if (r.status === "warning") warningCount++
            else if (r.status === "update") updateCount++
            else validCount++
        }
        const importableCount = reviewRows.length - errorCount
        return { errorCount, warningCount, updateCount, validCount, importableCount }
    }, [reviewRows])

    const handleImport = useCallback(async () => {
        if (!sessionId) return
        setImporting(true)

        const result = await confirmImportAction(sessionId, partnerId, mapping, {
            duplicateStrategy,
            autoCreateCategories,
            autoCreateBrands,
            autoCreateSuppliers,
            skipErrors: true,
            excludeRowIndexes: Array.from(new Set(excludedRowIndexes)),
            cellEdits,
        })

        if (!result.success && !result.result) {
            notifyError(result.error || "Erro ao importar dados.")
            setImporting(false)
            return
        }

        const res = result.result || {}
        setImportStats({
            successRows: res.successRows ?? 0,
            createdRows: res.createdRows ?? 0,
            updatedRows: res.updatedRows ?? 0,
            duplicateRows: res.duplicateRows ?? 0,
            errorRows: res.errorRows ?? 0,
            durationMs: res.durationMs ?? 0,
            failedRows: res.failedRows || [],
        })

        setImportDone(true)
        setImporting(false)
    }, [
        sessionId,
        partnerId,
        mapping,
        duplicateStrategy,
        autoCreateCategories,
        autoCreateBrands,
        autoCreateSuppliers,
        excludedRowIndexes,
        cellEdits,
        notifyError,
    ])

    if (importDone && importStats) {
        return (
            <div className="flex flex-col h-full bg-white dark:bg-dark-background transition-colors duration-300">
                <div className="mx-auto w-full pt-8 flex flex-col h-full overflow-y-auto px-4 max-w-[800px]">
                    <div className="flex-1 flex flex-col items-center justify-center text-center">
                        <IconPlaceholder
                            icon={CheckCircleIcon}
                            title="Importação Processada!"
                            subtitle={`Processamos ${totalRows} linhas da sua planilha em ${(importStats.durationMs / 1000).toFixed(1)}s.`}
                        />

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full mb-8">
                            <InfoCard title="Novos Criados" message={importStats.createdRows} color="green" />
                            <InfoCard title="Atualizados" message={importStats.updatedRows} color="blue" />
                            <InfoCard title="Ignorados" message={importStats.duplicateRows} color="orange" />
                            <InfoCard title="Com Erro" message={importStats.errorRows} color="red" />
                        </div>

                        {importStats.failedRows.length > 0 && (
                            <IconPlaceholder
                                icon={AlertCircleIcon}
                                title={`${importStats.failedRows.length} linhas não puderam ser importadas`}
                                subtitle="Baixe o relatório de falhas para ver os detalhes das linhas ignoradas."
                                itemButton={{
                                    text: downloadingFailedRows ? "Gerando..." : "Baixar Relatório de Falhas",
                                    action: handleDownloadFailedRows,
                                    variant: "outline",
                                }}
                            />
                        )}

                        <div className="flex gap-3">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    router.refresh()
                                    router.push("/erp/produtos")
                                }}
                            >
                                Voltar
                            </Button>
                            <Button onClick={resetImport}>Nova Importação</Button>
                        </div>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <FadeIn className="h-full">
            <div className="flex flex-col h-full bg-white dark:bg-dark-background overflow-hidden">
                <div
                    ref={scrollContainerRef}
                    onScroll={handleScroll}
                    className="flex-1 overflow-y-auto w-full relative pb-24 md:pb-8 scroll-smooth custom-scrollbar"
                >
                    {/* Sticky Header */}
                    <div className="sticky top-0 z-30 w-full max-w-[1300px] mx-auto bg-white dark:bg-dark-surface transition-all duration-500 ease-in-out">
                        <div className="max-w-[1300px] mx-auto relative px-4 md:px-6 md:pt-4">
                            <div
                                className={`absolute -left-12 top-7 h-full hidden xl:flex justify-center transition-all duration-500 ${isScrolled ? "scale-90" : "scale-100"}`}
                            >
                                <Button
                                    variant="filled"
                                    onClick={() =>
                                        step === "upload" ? router.push("/erp/produtos") : resetImport()
                                    }
                                    className="w-10 h-10 p-0 flex items-center justify-center"
                                >
                                    <ChevronLeftIcon className="w-5 h-5 text-brand-inactive-text dark:text-dark-body" />
                                </Button>
                            </div>

                            <div className="hidden md:flex items-start justify-between">
                                <div className="flex flex-col gap-1 overflow-hidden min-w-0">
                                    <h1
                                        className={`font-bold text-brand-dark dark:text-dark-heading transition-all duration-500 flex items-center gap-3 ${isScrolled ? "text-xl" : "text-xl md:text-3xl"}`}
                                    >
                                        {step === "upload" ? "Importar Produtos" : fileName}
                                    </h1>

                                    <div
                                        className={`hidden md:block text-brand-inactive-text dark:text-dark-body text-[15px] font-medium transition-all duration-500 ease-in-out overflow-hidden ${isScrolled ? "max-h-0 opacity-0" : "max-h-20 opacity-100"}`}
                                    >
                                        {step === "upload"
                                            ? "Faça upload de uma planilha .xlsx, .xls ou .csv com produtos."
                                            : reviewStats.errorCount > 0
                                              ? `${reviewStats.importableCount} produto(s) válidos e ${reviewStats.errorCount} com erro para revisar`
                                              : `${reviewRows.length} produto(s) prontos para importar`}
                                    </div>
                                </div>

                                <div className="hidden md:flex items-center gap-2.5 shrink-0 ml-3">
                                    {step === "review" && (
                                        <>
                                            <Button
                                                variant="outline"
                                                leftIcon={<ColumnsIcon size={16} />}
                                                onClick={() => setIsMappingModalOpen(true)}
                                                disabled={importing}
                                            >
                                                Ajustar colunas
                                            </Button>
                                            <Button
                                                variant="outline"
                                                leftIcon={<UploadIcon size={16} />}
                                                onClick={resetImport}
                                                disabled={importing}
                                            >
                                                Nova planilha
                                            </Button>
                                            <Button
                                                onClick={handleImport}
                                                disabled={importing || reviewStats.importableCount === 0}
                                            >
                                                {importing ? (
                                                    <>
                                                        <Spinner /> Importando...
                                                    </>
                                                ) : (
                                                    `Importar ${reviewStats.importableCount} produto(s)`
                                                )}
                                            </Button>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Content */}
                    <div className="max-w-[1300px] mx-auto w-full px-4 md:px-6 py-6 min-h-[400px]">
                        {step === "upload" && (
                            <div className="max-w-[800px] mx-auto w-full pt-8 flex flex-col gap-6">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setImportMode("full")}
                                        className={`text-left p-4 rounded-2xl border transition-all ${
                                            importMode === "full"
                                                ? "border-brand-green bg-brand-green/5 dark:bg-brand-green/10"
                                                : "border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface hover:border-brand-green/50"
                                        }`}
                                    >
                                        <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                                            Importar catálogo completo
                                        </p>
                                        <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-1">
                                            Cria novos produtos e atualiza cadastro completo com revisão linha a linha.
                                        </p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setImportMode("quick_stock_price")}
                                        className={`text-left p-4 rounded-2xl border transition-all ${
                                            importMode === "quick_stock_price"
                                                ? "border-brand-green bg-brand-green/5 dark:bg-brand-green/10"
                                                : "border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface hover:border-brand-green/50"
                                        }`}
                                    >
                                        <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                                            Atualização rápida de estoque e preço
                                        </p>
                                        <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-1">
                                            Basta enviar SKU ou EAN/GTIN + Estoque/Preço. Não altera nomes, fotos nem descrições.
                                        </p>
                                    </button>
                                </div>

                                <div
                                    {...getRootProps()}
                                    className={`cursor-pointer transition-opacity ${uploading ? "opacity-60 pointer-events-none" : ""}`}
                                    onClick={open}
                                >
                                    <input {...getInputProps()} />
                                    {uploading ? (
                                        <IconPlaceholder
                                            placeholderType="default"
                                            icon={Spinner}
                                            title="Lendo e Validando Planilha..."
                                            subtitle="Identificando colunas e validando cada produto automaticamente. Aguarde um instante."
                                        />
                                    ) : (
                                        <IconPlaceholder
                                            placeholderType="default"
                                            icon={UploadIcon}
                                            title={
                                                isDragActive
                                                    ? "Solte a planilha aqui..."
                                                    : "Importar Planilha de Produtos"
                                            }
                                            subtitle="Arraste o arquivo ou clique para selecionar. Suporta .xlsx, .xls ou .csv (até 10 MB e 2.000 linhas)."
                                            buttons={[
                                                { text: "Selecionar Planilha", type: "button", action: open },
                                                {
                                                    text: downloadingTemplate
                                                        ? "Baixando Modelo..."
                                                        : "Baixar Planilha Modelo (.xlsx)",
                                                    type: "button",
                                                    variant: "outline",
                                                    action: () => handleDownloadTemplate(),
                                                },
                                            ]}
                                        />
                                    )}
                                </div>

                                <div className="p-5 rounded-2xl bg-brand-gray/50 dark:bg-dark-surface border border-brand-border dark:border-dark-border">
                                    <h3 className="font-bold text-sm text-brand-dark dark:text-dark-heading mb-2 flex items-center gap-2">
                                        Dicas para uma importação perfeita:
                                    </h3>
                                    <ul className="text-xs text-brand-inactive-text dark:text-dark-body space-y-1.5 list-disc list-inside">
                                        <li>
                                            <strong>Compatível com os principais ERPs e lojas:</strong> Tiny ERP, Bling, Shopify, WooCommerce, Nuvemshop e planilha modelo Dudit.
                                        </li>
                                        <li>
                                            <strong>Validação linha a linha:</strong> Você verá exatamente quais produtos estão certos, quais já existem e poderá corrigir erros direto na tabela.
                                        </li>
                                        <li>
                                            <strong>Campos obrigatórios:</strong> Nome do Produto e Preço de Venda. O SKU é usado para evitar duplicidade ou atualizar produtos existentes.
                                        </li>
                                    </ul>
                                </div>
                            </div>
                        )}

                        {step === "review" && (
                            <div className="flex flex-col gap-6">
                                {reviewStats.errorCount > 0 && (
                                    <InfoCard
                                        title={`${reviewStats.errorCount} produto(s) precisam de atenção`}
                                        message="Clique nas células destacadas em vermelho para corrigir direto na tabela, ou importe apenas os produtos válidos (linhas com erro serão ignoradas)."
                                        color="red"
                                    />
                                )}

                                {detectedSource && (
                                    <InfoCard
                                        title={`Padrão reconhecido: ${detectedSource}`}
                                        message="As colunas foram vinculadas automaticamente. Se precisar ajustar algum campo, clique em Ajustar colunas."
                                        color="blue"
                                    />
                                )}

                                {totalRows > reviewRows.length && excludedRowIndexes.length === 0 && (
                                    <InfoCard
                                        title="Variações agrupadas automaticamente"
                                        message={`${totalRows} linhas da planilha foram consolidadas em ${reviewRows.length} produto(s).`}
                                        color="blue"
                                    />
                                )}

                                <FormSection title="Estratégia para produtos existentes (mesmo SKU)">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <ListItem
                                            title="Atualizar dados existentes"
                                            description="Atualiza preços, estoques e dados de produtos já cadastrados"
                                            onClick={() => setDuplicateStrategy("update")}
                                            className={`px-4 py-3 ${duplicateStrategy === "update" ? "border-brand-green dark:border-brand-green" : ""}`}
                                            right={
                                                <RadioButton
                                                    name="duplicateStrategy"
                                                    value="update"
                                                    checked={duplicateStrategy === "update"}
                                                    onChange={() => setDuplicateStrategy("update")}
                                                />
                                            }
                                        />
                                        <ListItem
                                            title="Ignorar existentes"
                                            description="Mantém os produtos existentes sem realizar qualquer alteração"
                                            onClick={() => setDuplicateStrategy("skip")}
                                            className={`px-4 py-3 ${duplicateStrategy === "skip" ? "border-brand-green dark:border-brand-green" : ""}`}
                                            right={
                                                <RadioButton
                                                    name="duplicateStrategy"
                                                    value="skip"
                                                    checked={duplicateStrategy === "skip"}
                                                    onChange={() => setDuplicateStrategy("skip")}
                                                />
                                            }
                                        />
                                    </div>

                                    <div className="pt-2 flex flex-wrap gap-4">
                                        <label className="flex items-center gap-2 cursor-pointer text-brand-dark dark:text-dark-heading text-xs font-medium">
                                            <Checkbox
                                                label="Cadastrar categorias novas automaticamente"
                                                checked={autoCreateCategories}
                                                onCheckedChange={(c) => setAutoCreateCategories(!!c)}
                                            />
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer text-brand-dark dark:text-dark-heading text-xs font-medium">
                                            <Checkbox
                                                label="Cadastrar marcas novas automaticamente"
                                                checked={autoCreateBrands}
                                                onCheckedChange={(c) => setAutoCreateBrands(!!c)}
                                            />
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer text-brand-dark dark:text-dark-heading text-xs font-medium">
                                            <Checkbox
                                                label="Cadastrar fornecedores novos automaticamente"
                                                checked={autoCreateSuppliers}
                                                onCheckedChange={(c) => setAutoCreateSuppliers(!!c)}
                                            />
                                        </label>
                                    </div>
                                </FormSection>

                                <SpreadsheetReviewTable
                                    entityType="products"
                                    rows={reviewRows}
                                    columns={PRODUCT_REVIEW_COLUMNS}
                                    itemName="produtos"
                                    singularItemName="produto"
                                    duplicateStrategy={duplicateStrategy}
                                    defaultMarginPercent={defaultMarginPercent}
                                    onCellChange={handleCellChange}
                                    onRemoveRows={handleRemoveRows}
                                />
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <ColumnMappingModal
                isOpen={isMappingModalOpen}
                onClose={() => setIsMappingModalOpen(false)}
                mapping={mapping}
                availableFields={availableFields}
                onMappingChange={updateMapping}
                onConfirm={handleApplyMapping}
                applying={applyingMapping}
                detectedSource={detectedSource}
                missingRequiredFields={missingRequiredFields}
                totalRows={totalRows}
            />

            {/* Mobile Bottom Action Bar */}
            {step === "upload" && (
                <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-dark-surface border-t border-brand-border dark:border-dark-border px-4 py-3 flex gap-3 shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
                    <Button
                        variant="outline"
                        className="flex-1 h-12"
                        onClick={handleDownloadTemplate}
                        disabled={downloadingTemplate}
                    >
                        <DownloadIcon className="w-[18px] h-[18px]" />{" "}
                        {downloadingTemplate ? "Baixando..." : "Baixar Modelo"}
                    </Button>
                    <Button onClick={open} className="flex-1 h-12">
                        <UploadIcon className="w-[18px] h-[18px]" /> Selecionar
                    </Button>
                </div>
            )}

            {step === "review" && (
                <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-dark-surface border-t border-brand-border dark:border-dark-border px-4 py-3 flex gap-3 shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
                    <Button
                        variant="outline"
                        className="h-12 px-3"
                        onClick={() => setIsMappingModalOpen(true)}
                        disabled={importing}
                    >
                        <ColumnsIcon size={18} />
                    </Button>
                    <Button
                        onClick={handleImport}
                        disabled={importing || reviewStats.importableCount === 0}
                        className="flex-1 h-12"
                    >
                        {importing ? (
                            <>
                                <Spinner /> Importando...
                            </>
                        ) : (
                            `Importar ${reviewStats.importableCount} prod.`
                        )}
                    </Button>
                </div>
            )}
        </FadeIn>
    )
}

export default ImportProductsPage
