"use client"

import { Check } from "lucide-react"
import { cn } from "@/lib/utils"

export interface OptionButtonItem<T extends string = string> {
    value: T
    label: string
}

interface OptionButtonListProps<T extends string> {
    options: OptionButtonItem<T>[]
    value: T
    onChange: (value: T) => void
    className?: string
}

/**
 * Standard single-choice option list used inside filter/sort modals.
 * Renders plain buttons (instead of radio inputs) so every modal in the
 * marketplace follows the same visual language.
 */
export function OptionButtonList<T extends string>({
    options,
    value,
    onChange,
    className,
}: OptionButtonListProps<T>) {
    return (
        <div className={cn("space-y-2", className)}>
            {options.map((option) => {
                const isSelected = option.value === value
                return (
                    <button
                        key={option.value}
                        type="button"
                        onClick={() => onChange(option.value)}
                        aria-pressed={isSelected}
                        className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-[8px] px-3 py-2 text-left text-[15px] transition-colors",
                            isSelected
                                ? "bg-[#ecfdf5] dark:bg-brand-dark/10 text-brand-green font-semibold"
                                : "text-brand-inactive-text dark:text-dark-body hover:bg-brand-gray dark:hover:bg-dark-border/50",
                        )}
                    >
                        <span>{option.label}</span>
                        {isSelected && <Check className="h-4 w-4" />}
                    </button>
                )
            })}
        </div>
    )
}

export default OptionButtonList
