const RELOAD_STORAGE_KEY = "dudit-skew-reload-at"
const RELOAD_COOLDOWN_MS = 15_000

function extractErrorText(error: unknown): { name: string; message: string } {
    if (!error) return { name: "", message: "" }
    if (typeof error === "string") return { name: "", message: error }
    if (typeof error === "object") {
        const err = error as { name?: unknown; message?: unknown; digest?: unknown }
        return {
            name: typeof err.name === "string" ? err.name : "",
            message: typeof err.message === "string" ? err.message : "",
        }
    }
    return { name: "", message: "" }
}

/**
 * Detects client/server version skew errors caused by an open tab running
 * assets from a previous deployment after a new build went live.
 */
export function isDeploymentSkewError(error: unknown): boolean {
    const { name, message } = extractErrorText(error)
    const msg = message.toLowerCase()

    if (name === "ChunkLoadError" || name === "UnrecognizedActionError") {
        return true
    }

    return (
        msg.includes("chunkloaderror") ||
        msg.includes("loading chunk") ||
        msg.includes("loading css chunk") ||
        msg.includes("failed to fetch dynamically imported module") ||
        msg.includes("importing a module script failed") ||
        msg.includes("failed to find server action") ||
        msg.includes("unrecognizedactionerror") ||
        msg.includes("server reference id did not match") ||
        (msg.includes("server action") && msg.includes("not found"))
    )
}

/**
 * Reloads the page once (with a short sessionStorage cooldown to avoid loops)
 * when a deployment skew error is detected. Returns true if a reload was
 * triggered.
 */
export function recoverFromDeploymentSkew(error: unknown): boolean {
    if (typeof window === "undefined") return false
    if (!isDeploymentSkewError(error)) return false

    try {
        const lastReload = sessionStorage.getItem(RELOAD_STORAGE_KEY)
        const now = Date.now()
        if (lastReload && now - Number.parseInt(lastReload, 10) < RELOAD_COOLDOWN_MS) {
            return false
        }
        sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now))
        window.location.reload()
        return true
    } catch {
        return false
    }
}
