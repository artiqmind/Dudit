"use client"

import { useEffect } from "react"
import { recoverFromDeploymentSkew } from "@/lib/deployment-skew"

/**
 * Listens globally for unhandled version-skew errors (stale Server Action IDs
 * or missing JS/CSS chunks after a deploy) and triggers a single guarded page
 * reload without any background polling or extra network requests.
 */
export function DeploymentSkewHandler() {
    useEffect(() => {
        const handleError = (event: ErrorEvent) => {
            if (recoverFromDeploymentSkew(event.error ?? event.message)) {
                event.preventDefault()
            }
        }

        const handleRejection = (event: PromiseRejectionEvent) => {
            if (recoverFromDeploymentSkew(event.reason)) {
                event.preventDefault()
            }
        }

        window.addEventListener("error", handleError)
        window.addEventListener("unhandledrejection", handleRejection)

        return () => {
            window.removeEventListener("error", handleError)
            window.removeEventListener("unhandledrejection", handleRejection)
        }
    }, [])

    return null
}
