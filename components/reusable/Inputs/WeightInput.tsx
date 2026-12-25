"use client"

import React, { useEffect, useState } from "react"
import { Input } from "../Input"
import { formatNumber, parseDecimalInput } from "@/lib/utils"

interface WeightInputProps extends Omit<React.ComponentProps<typeof Input>, "onChange" | "value"> {
    value?: number | string
    onChange?: (value: number) => void
    min?: number
    max?: number
}

export function formatWeightKg(value: number): string {
    if (!Number.isFinite(value) || value <= 0) return ""
    return formatNumber(value, 3, 3)
}

export function parseWeightDigits(inputVal: string, max?: number): number {
    const numericString = inputVal.replace(/\D/g, "")
    if (numericString === "") return 0

    let numericValue = Number(numericString) / 1000
    if (max !== undefined && numericValue > max) {
        numericValue = max
    }
    return numericValue
}

export function WeightInput({ value = 0, onChange, min, max, ...props }: WeightInputProps) {
    const numericVal = parseDecimalInput(value)

    const [displayValue, setDisplayValue] = useState(formatWeightKg(numericVal))

    useEffect(() => {
        const currentNumericValue = parseDecimalInput(displayValue)
        if (Math.round(numericVal * 1000) !== Math.round(currentNumericValue * 1000)) {
            setDisplayValue(formatWeightKg(numericVal))
        }
    }, [numericVal, displayValue])

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const numericValue = parseWeightDigits(e.target.value, max)

        if (numericValue <= 0) {
            onChange?.(0)
            setDisplayValue("")
            return
        }

        onChange?.(numericValue)
        setDisplayValue(formatWeightKg(numericValue))
    }

    const handleBlur: React.FocusEventHandler<
        HTMLInputElement | HTMLTextAreaElement
    > = (e) => {
        let finalValue = numericVal
        if (min !== undefined && finalValue < min) {
            finalValue = min
            onChange?.(finalValue)
        }
        setDisplayValue(formatWeightKg(finalValue))
        props.onBlur?.(e)
    }

    return (
        <Input
            {...props}
            value={displayValue}
            onChange={handleInputChange}
            onBlur={handleBlur}
            inputMode="numeric"
            placeholder={props.placeholder || "0,000"}
            suffix={props.suffix ?? <span className="text-brand-inactive-text dark:text-dark-body text-sm font-medium">kg</span>}
        />
    )
}
