"use client"

import DefaultModal from "@/components/reusable/DefaultModal"
import { OptionButtonList } from "@/components/reusable/OptionButtonList"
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
                <OptionButtonList
                    options={sortOptions}
                    value={sortBy}
                    onChange={(value) => {
                        onSortChange(value)
                        onClose()
                    }}
                />
            </div>
        </DefaultModal>
    )
}
