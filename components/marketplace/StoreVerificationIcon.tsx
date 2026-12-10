"use client"

import React from "react"
import { Tooltip } from "@/components/reusable"
import type { StoreVerificationStatus } from "@/lib/marketplace/seller-level"

interface StoreVerificationIconProps {
  status?: StoreVerificationStatus | null
  size?: "xs" | "sm" | "md" | "lg"
  className?: string
}

const SIZE_CLASSES: Record<NonNullable<StoreVerificationIconProps["size"]>, string> = {
  xs: "w-3.5 h-3.5",
  sm: "w-4 h-4",
  md: "w-5 h-5",
  lg: "w-6 h-6",
}

export function StoreVerificationIcon({
  status,
  size = "sm",
  className = "",
}: StoreVerificationIconProps) {
  if (status !== "verified" && status !== "new") return null

  const isVerified = status === "verified"
  const src = isVerified
    ? "/images/icons/LojaVerificada.png"
    : "/images/icons/LojaNova.png"
  const alt = isVerified ? "Loja Verificada" : "Loja Nova na Dudit"
  const tooltipText = isVerified
    ? "Loja Verificada — identidade e dados confirmados pela Dudit."
    : "Loja Nova na Dudit — cadastrada recentemente na plataforma."

  return (
    <Tooltip text={tooltipText}>
      <span
        role="img"
        aria-label={alt}
        tabIndex={0}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
        }}
        className={`inline-flex items-center justify-center shrink-0 cursor-pointer align-middle ${className}`}
      >
        <img
          src={src}
          alt={alt}
          className={`${SIZE_CLASSES[size]} object-contain select-none`}
          loading="lazy"
        />
      </span>
    </Tooltip>
  )
}
