"use client"

import { useEffect } from "react"
import { CheckoutErrorScreen } from "@/components/marketplace/checkout/CheckoutErrorScreen"
import { recoverFromDeploymentSkew } from "@/lib/deployment-skew"

export default function CheckoutError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("Checkout error boundary:", error)
    recoverFromDeploymentSkew(error)
  }, [error])

  return (
    <CheckoutErrorScreen
      message={error?.message || "Erro inesperado"}
      onRetry={reset}
    />
  )
}
