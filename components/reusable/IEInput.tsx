"use client"

import { cn } from "@/lib/utils"
import React, { forwardRef, useId } from "react"

interface IEInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  label?: string
  placeholder?: string
  value?: string
  onChange?: (value: string, isExempt: boolean) => void
  isExempt?: boolean
  onExemptChange?: (isExempt: boolean) => void
  disabled?: boolean
  error?: boolean
  errorMessage?: string
  required?: boolean
  className?: string
  name?: string
  id?: string
}

export const IEInput = forwardRef<HTMLInputElement, IEInputProps>(
  (
    {
      label,
      placeholder = "Número da IE",
      value = "",
      onChange,
      isExempt = false,
      onExemptChange,
      disabled = false,
      error = false,
      errorMessage,
      required = false,
      className,
      name = "inscricaoEstadual",
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = useId()
    const inputId = id || name || generatedId
    const checkboxId = `${inputId}-isento`
    const isLocked = disabled || isExempt

    const handleCheckboxChange = (checked: boolean) => {
      if (checked && onChange) {
        onChange("", true)
      }
      onExemptChange?.(checked)
    }

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!isExempt && onChange) {
        onChange(e.target.value, false)
      }
    }

    return (
      <div className={cn("flex-1 w-full", className)} data-field={name}>
        {label && (
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor={inputId}
              className="text-sm font-medium text-brand-dark dark:text-dark-heading truncate"
            >
              {label}
              {required && <span className="text-brand-red"> *</span>}
            </label>
          </div>
        )}

        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            name={name}
            type="text"
            value={isExempt ? "" : value}
            placeholder={isExempt ? "Isento" : placeholder}
            onChange={handleInputChange}
            disabled={isLocked}
            readOnly={isExempt}
            required={required && !isExempt}
            autoComplete="off"
            className={cn(
              `
              w-full h-[42px]
              bg-brand-gray dark:bg-dark-border/30
              border
              ${error ? "border-brand-red" : "border-brand-border dark:border-dark-border"}
              rounded-lg
              text-sm
              text-brand-dark dark:text-dark-heading
              placeholder:text-brand-inactive-text
              focus:outline-none
              focus:border-brand-dark dark:focus:border-dark-body
              focus:bg-white dark:focus:bg-dark-surface
              transition-colors
              ${isLocked ? "cursor-not-allowed pointer-events-none opacity-80" : ""}
              pl-4 pr-24
              py-2
            `
            )}
            {...props}
          />

          <label
            htmlFor={checkboxId}
            className={cn(
              "absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-xs text-brand-dark dark:text-dark-heading select-none",
              disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
            )}
          >
            <input
              id={checkboxId}
              name={`${name}-isento`}
              type="checkbox"
              checked={isExempt}
              onChange={(e) => handleCheckboxChange(e.target.checked)}
              disabled={disabled}
              aria-label="Marcar como isento de Inscrição Estadual"
              className={cn(
                "custom-checkbox !border",
                isExempt
                  ? "!border-brand-green"
                  : "!border-brand-border dark:!border-dark-border",
                disabled ? "cursor-not-allowed" : "cursor-pointer"
              )}
            />
            <span>Isento</span>
          </label>
        </div>

        <div className="flex justify-between mt-1">
          {error && errorMessage ? (
            <p className="text-xs text-brand-red">{errorMessage}</p>
          ) : (
            <div />
          )}
        </div>
      </div>
    )
  }
)

IEInput.displayName = "IEInput"

export default IEInput