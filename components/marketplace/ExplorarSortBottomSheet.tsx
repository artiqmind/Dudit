"use client"

import DefaultModal from "@/components/reusable/DefaultModal"
import { Check } from "lucide-react"
import type { SortOption } from "./explorar-constants"

interface ExplorarSortBottomSheetProps {
    isOpen: boolean
    onClose: () => void
    sortBy: SortOption
    onSortChange: (val: SortOption) => void
    sortOptions: { value: SortOption; label: string }[]
}

export function ExplorarSortBottomSheet({
    isOpen,
    onClose,
    sortBy,
    onSortChange,
    sortOptions,
}: ExplorarSortBottomSheetProps) {
    return (
        <DefaultModal isOpen={isOpen} onClose={onClose} title="Ordenar" maxWidth="sm">
            <div className="space-y-2">
                {sortOptions.map((option) => (
                    <button
                        key={option.value}
                        onClick={() => {
                            onSortChange(option.value)
                            onClose()
                        }}
                        className={`flex w-full items-center justify-between text-left px-3 py-2 rounded-[8px] text-[15px] transition-colors flex items-center gap-3 ${sortBy === option.value
                            ? "bg-[#ecfdf5] dark:bg-brand-dark/10 text-brand-green font-semibold"
                            : "text-brand-inactive-text dark:text-dark-body hover:bg-brand-gray dark:hover:bg-dark-border/50"
                            }`}
                    >
                        <span>{option.label}</span>
                        {sortBy === option.value && (
                            <Check className="h-4 w-4" />
                        )}
                    </button>
                ))}
            </div>
        </DefaultModal>
    )
}
