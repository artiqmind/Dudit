"use client"

import { useState, useMemo, useRef, useEffect, useCallback } from "react"
import { normalizeText } from "@/lib/search/accent-insensitive"
import {
  Badge,
  Button,
  Checkbox,
  Input,
  MoneyInput,
  Pagination,
  SelectionBanner,
  FloatingActionBar,
  AlertModal,
  IconPlaceholder,
  Tabs,
  TabsList,
  TabsTrigger,
  TabCountBadge,
  Tooltip,
} from "@/components/reusable"
import {
  SearchIcon,
  TrashIcon,
  EditIcon,
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
} from "@/lib/icons"
import type { EntityType, ReviewRow, ReviewCellIssue } from "@/lib/erp/import/types"
import { validateRow, parseNumber } from "@/lib/erp/import/validators"
import { cn } from "@/lib/utils"

export interface ReviewColumnDef {
  fieldKey: string
  label: string
  width: string
  minWidth?: string
  placeholder?: string
  required?: boolean
  align?: "left" | "center" | "right"
  inputType?: "text" | "number" | "email" | "money"
  formatDisplay?: (value: string, row: ReviewRow) => string
}

interface SpreadsheetReviewTableProps {
  entityType: EntityType
  rows: ReviewRow[]
  columns: ReviewColumnDef[]
  itemName: string
  singularItemName: string
  duplicateStrategy: "update" | "skip"
  defaultMarginPercent?: number | null
  onCellChange: (rowIndex: number, fieldKey: string, value: string) => void
  onRemoveRows: (rowIds: string[]) => void
}

type StatusFilter = "all" | "error" | "warning" | "update" | "valid"

const ITEMS_PER_PAGE = 25

/**
 * Revalida uma linha localmente em 0ms usando o mesmo validador do servidor.
 */
export function revalidateReviewRow(
  row: ReviewRow,
  entityType: EntityType,
  defaultMarginPercent?: number | null,
): ReviewRow {
  const { errors, warnings } = validateRow(row.values, row.rowNumber - 1, entityType, {
    defaultMarginPercent,
  })

  const issues: ReviewCellIssue[] = [
    ...errors.map((e) => ({
      fieldKey: e.fieldKey || e.field,
      fieldLabel: e.field,
      severity: "error" as const,
      message: e.message,
    })),
    ...warnings.map((w) => ({
      fieldKey: w.fieldKey || w.field,
      fieldLabel: w.field,
      severity: "warning" as const,
      message: w.message,
    })),
  ]

  const hasError = issues.some((i) => i.severity === "error")
  const hasWarning = issues.some((i) => i.severity === "warning")

  let status: ReviewRow["status"] = "valid"
  if (hasError) status = "error"
  else if (hasWarning) status = "warning"
  else if (row.isDuplicate) status = "update"

  return {
    ...row,
    status,
    issues,
  }
}

function EditableCell({
  row,
  col,
  issue,
  onSave,
}: {
  row: ReviewRow
  col: ReviewColumnDef
  issue?: ReviewCellIssue
  onSave: (value: string) => void
}) {
  const rawValue = row.values[col.fieldKey] ?? ""
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(rawValue)
  const [moneyDraft, setMoneyDraft] = useState<number>(() => parseNumber(rawValue) ?? 0)
  const cancelledRef = useRef(false)

  useEffect(() => {
    setDraft(rawValue)
    setMoneyDraft(parseNumber(rawValue) ?? 0)
  }, [rawValue])

  const commitText = useCallback(() => {
    if (cancelledRef.current) {
      cancelledRef.current = false
      return
    }
    setEditing(false)
    if (draft !== rawValue) {
      onSave(draft)
    }
  }, [draft, rawValue, onSave])

  const commitMoney = useCallback(() => {
    if (cancelledRef.current) {
      cancelledRef.current = false
      return
    }
    setEditing(false)
    const nextStr = moneyDraft > 0 ? moneyDraft.toFixed(2).replace(".", ",") : ""
    const prevNum = parseNumber(rawValue) ?? 0
    if (moneyDraft !== prevNum || (moneyDraft === 0 && rawValue !== "")) {
      onSave(nextStr)
    }
  }, [moneyDraft, rawValue, onSave])

  const cancel = useCallback(() => {
    cancelledRef.current = true
    setDraft(rawValue)
    setMoneyDraft(parseNumber(rawValue) ?? 0)
    setEditing(false)
  }, [rawValue])

  const isError = issue?.severity === "error"
  const isWarning = issue?.severity === "warning"

  if (editing) {
    if (col.inputType === "money") {
      return (
        <div className="flex flex-col gap-1">
          <MoneyInput
            autoFocus
            value={moneyDraft}
            onChange={(val) => setMoneyDraft(val)}
            onBlur={commitMoney}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                commitMoney()
              } else if (e.key === "Escape") {
                e.preventDefault()
                cancel()
              }
            }}
            placeholder={col.placeholder || "0,00"}
            error={isError}
            errorMessage={isError ? issue?.message : undefined}
          />
          {isWarning && issue && (
            <span className="text-[11px] font-medium leading-tight text-brand-orange">
              {issue.message}
            </span>
          )}
        </div>
      )
    }

    return (
      <div className="flex flex-col gap-1">
        <Input
          autoFocus
          type={col.inputType === "email" ? "email" : "text"}
          inputMode={col.inputType === "number" ? "numeric" : col.inputType === "email" ? "email" : "text"}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              commitText()
            } else if (e.key === "Escape") {
              e.preventDefault()
              cancel()
            }
          }}
          placeholder={col.placeholder || col.label}
          error={isError}
          errorMessage={isError ? issue?.message : undefined}
        />
        {isWarning && issue && (
          <span className="text-[11px] font-medium leading-tight text-brand-orange">
            {issue.message}
          </span>
        )}
      </div>
    )
  }

  const displayText = rawValue
    ? col.formatDisplay
      ? col.formatDisplay(rawValue, row)
      : rawValue
    : ""

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className={cn(
        "group w-full text-left rounded-lg px-2.5 py-1.5 transition-colors flex flex-col gap-0.5 cursor-text min-h-[34px] justify-center",
        isError
          ? "bg-brand-red-secondary/70 dark:bg-red-950/30 ring-1 ring-inset ring-brand-red/40 hover:ring-brand-red"
          : isWarning
            ? "bg-brand-orange-secondary/70 dark:bg-orange-950/20 ring-1 ring-inset ring-brand-orange/40 hover:ring-brand-orange"
            : "hover:bg-brand-gray/70 dark:hover:bg-dark-border/40",
      )}
      title={issue ? issue.message : "Clique para editar"}
    >
      <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
        <span
          className={cn(
            "text-[13px] truncate",
            col.fieldKey === "name" ? "font-semibold" : "font-normal",
            displayText
              ? "text-brand-dark dark:text-dark-heading"
              : isError
                ? "text-brand-red italic"
                : "text-brand-inactive-text/70 dark:text-dark-body/60",
          )}
        >
          {displayText || (isError ? "Obrigatório — clique p/ preencher" : "—")}
        </span>
        <EditIcon className="w-3 h-3 shrink-0 text-brand-inactive-text opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>

      {col.fieldKey === "name" && row.variantCount && row.variantCount > 0 && (
        <span className="text-[11px] text-brand-blue font-medium">
          {row.variantCount} variação(ões) agrupada(s)
        </span>
      )}

      {issue && (
        <span
          className={cn(
            "text-[11px] font-medium leading-tight truncate",
            isError ? "text-brand-red" : "text-brand-orange",
          )}
        >
          {issue.message}
        </span>
      )}
    </button>
  )
}

function RowStatusBadge({
  row,
  duplicateStrategy,
  visibleFieldKeys,
}: {
  row: ReviewRow
  duplicateStrategy: "update" | "skip"
  visibleFieldKeys: Set<string>
}) {
  const errorIssues = row.issues.filter((i) => i.severity === "error")
  const warningIssues = row.issues.filter((i) => i.severity === "warning")
  const hiddenIssues = row.issues.filter((i) => !visibleFieldKeys.has(i.fieldKey))

  if (row.status === "error") {
    return (
      <Tooltip
        text={
          <div className="flex flex-col gap-1">
            <span className="font-bold">Corrija antes de importar:</span>
            {errorIssues.map((iss, i) => (
              <span key={i}>• {iss.message}</span>
            ))}
          </div>
        }
      >
        <span className="inline-flex flex-col items-center gap-0.5 cursor-help">
          <Badge variant="red">
            {errorIssues.length > 1 ? `${errorIssues.length} erros` : "Erro"}
          </Badge>
          {hiddenIssues.some((i) => i.severity === "error") && (
            <span className="text-[10px] text-brand-red font-medium max-w-[110px] truncate">
              {hiddenIssues.find((i) => i.severity === "error")?.fieldLabel}
            </span>
          )}
        </span>
      </Tooltip>
    )
  }

  if (row.status === "warning") {
    return (
      <Tooltip
        text={
          <div className="flex flex-col gap-1">
            <span className="font-bold">Avisos (pode importar):</span>
            {warningIssues.map((iss, i) => (
              <span key={i}>• {iss.message}</span>
            ))}
          </div>
        }
      >
        <span className="inline-flex flex-col items-center gap-0.5 cursor-help">
          <Badge variant="orange">Aviso</Badge>
          {hiddenIssues.length > 0 && (
            <span className="text-[10px] text-brand-orange font-medium max-w-[110px] truncate">
              {hiddenIssues[0].fieldLabel}
            </span>
          )}
        </span>
      </Tooltip>
    )
  }

  if (row.status === "update") {
    return (
      <Tooltip
        text={
          duplicateStrategy === "update"
            ? `${row.duplicateField || "Registro"} "${row.duplicateValue || ""}" já existe — será atualizado.`
            : `${row.duplicateField || "Registro"} "${row.duplicateValue || ""}" já existe — será ignorado.`
        }
      >
        <span className="inline-flex cursor-help">
          <Badge variant={duplicateStrategy === "update" ? "blue" : "gray"}>
            {duplicateStrategy === "update" ? "Atualizar" : "Ignorar"}
          </Badge>
        </span>
      </Tooltip>
    )
  }

  return <Badge variant="green">Pronto</Badge>
}

export function SpreadsheetReviewTable({
  rows,
  columns,
  itemName,
  singularItemName,
  duplicateStrategy,
  onCellChange,
  onRemoveRows,
}: SpreadsheetReviewTableProps) {
  const [activeTab, setActiveTab] = useState<StatusFilter>("all")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selection, setSelection] = useState<Set<string>>(new Set())
  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false)

  const tableContainerRef = useRef<HTMLDivElement>(null)
  const [scrollState, setScrollState] = useState({ left: false, right: false })

  const visibleFieldKeys = useMemo(
    () => new Set(columns.map((c) => c.fieldKey)),
    [columns],
  )

  const counts = useMemo(() => {
    let valid = 0
    let update = 0
    let warning = 0
    let error = 0
    for (const r of rows) {
      if (r.status === "error") error++
      else if (r.status === "warning") warning++
      else if (r.status === "update") update++
      else valid++
    }
    return { all: rows.length, valid, update, warning, error }
  }, [rows])

  // If user is on "error" tab and fixes the last error, jump back to "all"
  useEffect(() => {
    if (activeTab === "error" && counts.error === 0) setActiveTab("all")
    else if (activeTab === "warning" && counts.warning === 0) setActiveTab("all")
    else if (activeTab === "update" && counts.update === 0) setActiveTab("all")
  }, [activeTab, counts])

  const filteredRows = useMemo(() => {
    let list = rows
    if (activeTab !== "all") {
      list = list.filter((r) => r.status === activeTab)
    }
    if (search.trim()) {
      const q = normalizeText(search).trim()
      list = list.filter((r) =>
        Object.values(r.values).some((v) => normalizeText(v).includes(q)),
      )
    }
    return list
  }, [rows, activeTab, search])

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / ITEMS_PER_PAGE))

  useEffect(() => {
    setPage(1)
  }, [activeTab, search])

  const paginated = useMemo(() => {
    const start = (page - 1) * ITEMS_PER_PAGE
    return filteredRows.slice(start, start + ITEMS_PER_PAGE)
  }, [filteredRows, page])

  const checkScroll = useCallback(() => {
    if (tableContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = tableContainerRef.current
      setScrollState({
        left: scrollLeft > 0,
        right: scrollLeft < scrollWidth - clientWidth - 1,
      })
    }
  }, [])

  useEffect(() => {
    checkScroll()
    window.addEventListener("resize", checkScroll)
    return () => window.removeEventListener("resize", checkScroll)
  }, [checkScroll, paginated])

  const toggleRow = useCallback((id: string) => {
    setSelection((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const allPageSelected =
    paginated.length > 0 && paginated.every((r) => selection.has(r.id))

  const handleConfirmRemove = useCallback(() => {
    onRemoveRows(Array.from(selection))
    setSelection(new Set())
    setIsRemoveModalOpen(false)
  }, [selection, onRemoveRows])

  return (
    <div className="flex flex-col gap-5">
      {/* Tabs de filtro por status (padrão Dudit) */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as StatusFilter)}>
        <TabsList>
          <TabsTrigger
            value="all"
            badge={<TabCountBadge count={counts.all} variant="gray" />}
          >
            Todos
          </TabsTrigger>
          <TabsTrigger
            value="valid"
            icon={CheckCircleIcon}
            badge={<TabCountBadge count={counts.valid} variant="green" />}
          >
            Prontos
          </TabsTrigger>
          {counts.update > 0 && (
            <TabsTrigger
              value="update"
              badge={<TabCountBadge count={counts.update} variant="blue" />}
            >
              {duplicateStrategy === "update" ? "Atualizações" : "Existentes"}
            </TabsTrigger>
          )}
          {counts.warning > 0 && (
            <TabsTrigger
              value="warning"
              icon={AlertTriangleIcon}
              badge={<TabCountBadge count={counts.warning} variant="orange" />}
            >
              Avisos
            </TabsTrigger>
          )}
          {counts.error > 0 && (
            <TabsTrigger
              value="error"
              icon={AlertCircleIcon}
              badge={<TabCountBadge count={counts.error} variant="red" />}
            >
              Com erro
            </TabsTrigger>
          )}
        </TabsList>
      </Tabs>

      {/* Barra de busca + dica de edição inline */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="w-full sm:w-80">
          <Input
            name="search"
            placeholder={`Buscar ${itemName}...`}
            prefix={<SearchIcon size={18} className="text-brand-inactive-text" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-[42px]"
            variant="full-rounded"
            label=""
          />
        </div>
        <div className="flex items-center gap-2 text-xs text-brand-inactive-text dark:text-dark-body">
          <EditIcon className="w-3.5 h-3.5 text-brand-green shrink-0" />
          <span>Clique em qualquer célula para corrigir direto na tabela</span>
        </div>
      </div>

      {/* Empty state */}
      {filteredRows.length === 0 ? (
        <div className="py-10 flex items-center justify-center">
          <IconPlaceholder
            placeholderType="image"
            imageSrc="/images/mascots/Ops.png"
            imageAlt={`Nenhum ${singularItemName} encontrado`}
            title={`Nenhum ${singularItemName} encontrado`}
            subtitle="Tente ajustar o filtro ou a busca."
          />
        </div>
      ) : (
        <div className="flex-1">
          <SelectionBanner
            selectedCount={selection.size}
            totalCount={filteredRows.length}
            onSelectAll={() => setSelection(new Set(filteredRows.map((r) => r.id)))}
            onClearSelection={() => setSelection(new Set())}
            itemName={itemName}
            singularItemName={singularItemName}
          />

          <FloatingActionBar
            selectedCount={selection.size}
            onClearSelection={() => setSelection(new Set())}
          >
            <Button
              variant="ghostred"
              onClick={() => setIsRemoveModalOpen(true)}
              leftIcon={<TrashIcon size={18} />}
              className="h-10 px-3"
            >
              Remover da importação
            </Button>
          </FloatingActionBar>

          <AlertModal
            isOpen={isRemoveModalOpen}
            onClose={() => setIsRemoveModalOpen(false)}
            onConfirm={handleConfirmRemove}
            title="Remover itens selecionados?"
            message={`${selection.size} ${selection.size === 1 ? singularItemName : itemName} serão removidos da lista de importação.`}
            variant="danger"
            confirmText="Remover"
          />

          {/* Mobile Card List */}
          <div className="md:hidden flex flex-col gap-3 pb-4">
            {paginated.map((row) => {
              const issueByField = new Map<string, ReviewCellIssue>()
              for (const iss of row.issues) {
                const existing = issueByField.get(iss.fieldKey)
                if (!existing || (existing.severity === "warning" && iss.severity === "error")) {
                  issueByField.set(iss.fieldKey, iss)
                }
              }

              return (
                <div
                  key={row.id}
                  className={cn(
                    "rounded-2xl border p-4 bg-white dark:bg-dark-surface flex flex-col gap-3",
                    row.status === "error"
                      ? "border-brand-red/50"
                      : row.status === "warning"
                        ? "border-brand-orange/50"
                        : "border-brand-border dark:border-dark-border",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Checkbox
                        checked={selection.has(row.id)}
                        onCheckedChange={() => toggleRow(row.id)}
                        className="bg-white dark:bg-dark-background"
                      />
                      <span className="text-xs font-bold text-brand-inactive-text dark:text-dark-body">
                        Linha {row.rowNumber}
                      </span>
                    </div>
                    <RowStatusBadge
                      row={row}
                      duplicateStrategy={duplicateStrategy}
                      visibleFieldKeys={visibleFieldKeys}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {columns.map((col) => (
                      <div key={col.fieldKey} className="flex flex-col gap-0.5">
                        <span className="text-[11px] font-medium text-brand-inactive-text dark:text-dark-body px-2.5">
                          {col.label}
                          {col.required ? " *" : ""}
                        </span>
                        <EditableCell
                          row={row}
                          col={col}
                          issue={issueByField.get(col.fieldKey)}
                          onSave={(val) => onCellChange(row.rowIndex, col.fieldKey, val)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop Table View (padrão Dudit) */}
          <div className="hidden md:block w-full overflow-hidden rounded-xl relative">
            <div
              className={`absolute top-0 left-0 h-full w-12 bg-gradient-to-r from-white dark:from-dark-background to-transparent z-10 pointer-events-none transition-opacity duration-300 ${scrollState.left ? "opacity-100" : "opacity-0"}`}
            />
            <div
              className={`absolute top-0 right-0 h-full w-12 bg-gradient-to-l from-white dark:from-dark-background to-transparent z-10 pointer-events-none transition-opacity duration-300 ${scrollState.right ? "opacity-100" : "opacity-0"}`}
            />

            <div
              className="overflow-x-auto pb-4 custom-scrollbar"
              ref={tableContainerRef}
              onScroll={checkScroll}
            >
              <table className="w-full text-left border-separate border-spacing-0 min-w-[960px]">
                <thead>
                  <tr className="bg-brand-gray dark:bg-dark-border/50">
                    <th className="py-3 pl-5 pr-2 w-12 bg-brand-gray dark:bg-dark-border/50 rounded-l-lg">
                      <Checkbox
                        checked={allPageSelected}
                        onCheckedChange={(checked) => {
                          setSelection((prev) => {
                            const next = new Set(prev)
                            if (checked) {
                              paginated.forEach((r) => next.add(r.id))
                            } else {
                              paginated.forEach((r) => next.delete(r.id))
                            }
                            return next
                          })
                        }}
                        className="bg-white dark:bg-dark-background"
                      />
                    </th>
                    <th className="py-3 px-2 w-14 text-[12px] font-medium text-gray-500 dark:text-dark-body bg-brand-gray dark:bg-dark-border/50">
                      Linha
                    </th>
                    <th className="py-3 px-2 w-[115px] text-center text-[13px] font-medium text-gray-500 dark:text-dark-body bg-brand-gray dark:bg-dark-border/50">
                      Status
                    </th>
                    {columns.map((col, idx) => (
                      <th
                        key={col.fieldKey}
                        className={cn(
                          "py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body bg-brand-gray dark:bg-dark-border/50",
                          col.align === "right"
                            ? "text-right"
                            : col.align === "center"
                              ? "text-center"
                              : "text-left",
                          idx === columns.length - 1 ? "rounded-r-lg" : "",
                        )}
                        style={{ width: col.width, minWidth: col.minWidth }}
                      >
                        {col.label}
                        {col.required && <span className="text-brand-red ml-0.5">*</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((row) => {
                    const issueByField = new Map<string, ReviewCellIssue>()
                    for (const iss of row.issues) {
                      const existing = issueByField.get(iss.fieldKey)
                      if (
                        !existing ||
                        (existing.severity === "warning" && iss.severity === "error")
                      ) {
                        issueByField.set(iss.fieldKey, iss)
                      }
                    }

                    return (
                      <tr
                        key={row.id}
                        className={cn(
                          "transition-colors border-b border-brand-border/60 dark:border-dark-border/60",
                          row.status === "error"
                            ? "bg-brand-red-secondary/20 dark:bg-red-950/10 hover:bg-brand-red-secondary/35 dark:hover:bg-red-950/20"
                            : row.status === "warning"
                              ? "bg-brand-orange-secondary/15 dark:bg-orange-950/10 hover:bg-brand-orange-secondary/30 dark:hover:bg-orange-950/20"
                              : "hover:bg-brand-gray/30 dark:hover:bg-dark-border/10",
                        )}
                      >
                        <td className="py-2.5 pl-5 pr-2 w-12 align-middle border-b border-brand-border/60 dark:border-dark-border/60">
                          <Checkbox
                            checked={selection.has(row.id)}
                            onCheckedChange={() => toggleRow(row.id)}
                            className="bg-white dark:bg-dark-background"
                          />
                        </td>
                        <td className="py-2.5 px-2 w-14 align-middle text-[12px] font-medium text-brand-inactive-text dark:text-dark-body border-b border-brand-border/60 dark:border-dark-border/60">
                          #{row.rowNumber}
                        </td>
                        <td className="py-2.5 px-2 w-[115px] text-center align-middle border-b border-brand-border/60 dark:border-dark-border/60">
                          <RowStatusBadge
                            row={row}
                            duplicateStrategy={duplicateStrategy}
                            visibleFieldKeys={visibleFieldKeys}
                          />
                        </td>
                        {columns.map((col) => (
                          <td
                            key={col.fieldKey}
                            className="py-2 px-1.5 align-middle border-b border-brand-border/60 dark:border-dark-border/60"
                            style={{ width: col.width, minWidth: col.minWidth }}
                          >
                            <EditableCell
                              row={row}
                              col={col}
                              issue={issueByField.get(col.fieldKey)}
                              onSave={(val) =>
                                onCellChange(row.rowIndex, col.fieldKey, val)
                              }
                            />
                          </td>
                        ))}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex justify-center py-4">
              <Pagination
                currentPage={page}
                totalPages={totalPages}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
