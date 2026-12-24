"use client"

import { useMemo } from "react"
import { DefaultModal, Button, Badge, Combobox, InfoCard, Spinner } from "@/components/reusable"
import type { ColumnMapping } from "@/lib/erp/import/types"

export interface FieldOption {
  name: string
  label: string
  required?: boolean
  type?: string
  example?: string
}

interface ColumnMappingModalProps {
  isOpen: boolean
  onClose: () => void
  mapping: ColumnMapping[]
  availableFields: FieldOption[]
  onMappingChange: (headerIndex: number, newField: string | null) => void
  onConfirm: () => void
  applying?: boolean
  detectedSource?: string | null
  missingRequiredFields?: string[]
  totalRows: number
}

function getConfidenceBadge(col: ColumnMapping): {
  variant: "green" | "blue" | "orange" | "red" | "gray"
  label: string
} {
  const val = Number(col.confidence.toFixed(2))
  if (val >= 0.9) return { variant: "green", label: "Exato" }
  if (val >= 0.8) return { variant: "blue", label: "Alto" }
  if (val >= 0.6) return { variant: "orange", label: "Médio" }
  if (col.field) return { variant: "red", label: "Baixo" }
  return { variant: "gray", label: "Ignorado" }
}

export function ColumnMappingModal({
  isOpen,
  onClose,
  mapping,
  availableFields,
  onMappingChange,
  onConfirm,
  applying = false,
  detectedSource,
  missingRequiredFields = [],
  totalRows,
}: ColumnMappingModalProps) {
  const mappedFieldCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const m of mapping) {
      if (m.field) counts.set(m.field, (counts.get(m.field) || 0) + 1)
    }
    return counts
  }, [mapping])

  const hasDuplicateMapping = useMemo(
    () => Array.from(mappedFieldCounts.values()).some((c) => c > 1),
    [mappedFieldCounts],
  )

  const mappedCount = useMemo(
    () => mapping.filter((m) => Boolean(m.field)).length,
    [mapping],
  )

  const comboboxOptions = useMemo(
    () => [
      { value: "", label: "- Não importar -" },
      ...availableFields.map((f) => ({
        value: f.name,
        label: `${f.label}${f.required ? " *" : ""}`,
      })),
    ],
    [availableFields],
  )

  return (
    <DefaultModal
      isOpen={isOpen}
      onClose={onClose}
      title="Ajustar colunas da planilha"
      maxWidth="4xl"
      footer={
        <div className="flex items-center justify-between gap-3 w-full">
          <span className="text-xs text-brand-inactive-text dark:text-dark-body hidden sm:inline">
            {totalRows} linha(s) · {mappedCount} de {mapping.length} coluna(s) vinculadas
          </span>
          <div className="flex items-center gap-2.5 ml-auto">
            <Button variant="outline" onClick={onClose} disabled={applying}>
              Cancelar
            </Button>
            <Button
              onClick={onConfirm}
              disabled={applying || mappedCount === 0 || hasDuplicateMapping}
            >
              {applying ? (
                <>
                  <Spinner /> Aplicando...
                </>
              ) : (
                `Aplicar colunas (${mappedCount})`
              )}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {missingRequiredFields.length > 0 && (
          <InfoCard
            title="Campos obrigatórios pendentes"
            message={`Vincule as colunas obrigatórias para continuar: ${missingRequiredFields.join(", ")}.`}
            color="orange"
          />
        )}

        {detectedSource && (
          <InfoCard
            title={`Padrão detectado: ${detectedSource}`}
            message="As colunas foram reconhecidas automaticamente. Altere apenas se quiser ajustar algum campo."
            color="blue"
          />
        )}

        {hasDuplicateMapping && (
          <InfoCard
            message="Existem campos do sistema vinculados a mais de uma coluna. Desmarque os duplicados para continuar."
            color="red"
          />
        )}

        {/* Desktop Table */}
        <div className="hidden md:block overflow-hidden rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
          <table className="w-full text-left border-separate border-spacing-0">
            <thead>
              <tr className="bg-brand-gray dark:bg-dark-border/50">
                <th className="py-3 px-4 text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                  Coluna da Planilha
                </th>
                <th className="py-3 px-4 text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                  Campo na Dudit
                </th>
                <th className="py-3 px-4 text-[13px] font-bold text-brand-dark dark:text-dark-heading w-[110px]">
                  Confiança
                </th>
              </tr>
            </thead>
            <tbody>
              {mapping.map((col) => {
                const badge = getConfidenceBadge(col)
                const isDuplicate = col.field
                  ? (mappedFieldCounts.get(col.field) || 0) > 1
                  : false

                return (
                  <tr
                    key={col.headerIndex}
                    className="hover:bg-brand-gray/30 dark:hover:bg-dark-border/10 transition-colors border-t border-brand-border dark:border-dark-border"
                  >
                    <td className="py-3 px-4 align-middle border-t border-brand-border/60 dark:border-dark-border/60">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-brand-gray dark:bg-dark-border shrink-0 flex items-center justify-center border border-brand-border dark:border-dark-border">
                          <span className="text-[11px] font-bold text-brand-dark dark:text-dark-heading">
                            {col.headerIndex + 1}
                          </span>
                        </div>
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                            {col.header}
                          </span>
                          {col.sampleValues && col.sampleValues.length > 0 && (
                            <span
                              className="text-[11px] text-brand-inactive-text dark:text-dark-body truncate max-w-[240px]"
                              title={col.sampleValues.join(", ")}
                            >
                              Ex: {col.sampleValues.slice(0, 2).join(", ")}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 align-middle border-t border-brand-border/60 dark:border-dark-border/60">
                      <div className="flex flex-col gap-1 w-full max-w-xs">
                        <Combobox
                          value={col.field || ""}
                          onChange={(newVal) =>
                            onMappingChange(col.headerIndex, newVal || null)
                          }
                          options={comboboxOptions}
                          placeholder="- Não importar -"
                          searchPlaceholder="Buscar campo..."
                        />
                        {isDuplicate && (
                          <span className="text-[11px] text-brand-red font-medium">
                            Campo duplicado! Selecione apenas uma vez.
                          </span>
                        )}
                        {col.typeMismatchWarning && (
                          <span className="text-[11px] text-brand-orange font-medium">
                            {col.typeMismatchWarning}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-middle border-t border-brand-border/60 dark:border-dark-border/60">
                      {col.field ? (
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      ) : (
                        <span className="text-[11px] text-brand-inactive-text dark:text-dark-body italic">
                          Ignorado
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile List */}
        <div className="md:hidden rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface divide-y divide-brand-border dark:divide-dark-border">
          {mapping.map((col) => {
            const isDuplicate = col.field
              ? (mappedFieldCounts.get(col.field) || 0) > 1
              : false
            return (
              <div key={col.headerIndex} className="p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-brand-gray dark:bg-dark-border flex items-center justify-center text-[11px] font-bold shrink-0">
                      {col.headerIndex + 1}
                    </div>
                    <span className="font-bold text-brand-dark dark:text-dark-heading text-[13px] truncate">
                      {col.header}
                    </span>
                  </div>
                </div>
                {col.sampleValues && col.sampleValues.length > 0 && (
                  <div className="text-[11px] text-brand-inactive-text dark:text-dark-body truncate">
                    Ex: {col.sampleValues.slice(0, 2).join(", ")}
                  </div>
                )}
                <Combobox
                  value={col.field || ""}
                  onChange={(newVal) =>
                    onMappingChange(col.headerIndex, newVal || null)
                  }
                  options={comboboxOptions}
                  placeholder="- Não importar -"
                  searchPlaceholder="Buscar campo..."
                />
                {isDuplicate && (
                  <span className="text-[11px] text-brand-red font-medium">
                    Campo duplicado! Selecione apenas uma vez.
                  </span>
                )}
                {col.typeMismatchWarning && (
                  <span className="text-[11px] text-brand-orange font-medium">
                    {col.typeMismatchWarning}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </DefaultModal>
  )
}
