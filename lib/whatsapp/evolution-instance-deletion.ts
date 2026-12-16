import "server-only"

import { decryptWhatsappSecret } from "@/lib/whatsapp/secrets"

export interface EvolutionDeletionConnection {
  api_url?: string | null
  api_key_encrypted?: string | null
}

function normalizeEvolutionApiUrl(raw: string): string {
  let url = raw.replace(/^[\s\u200B\uFEFF\u00A0]+|[\s\u200B\uFEFF\u00A0]+$/g, "")
  if (url && !/^https?:\/\//i.test(url)) {
    url = `https://${url}`
  }
  return url.replace(/\/+$/, "")
}

/**
 * Resolves the Evolution API URL/key for a connection row.
 * Prefers the per-connection values stored at creation time and falls back to
 * server env vars (EVOLUTION_API_URL / EVOLUTION_API_KEY).
 */
export function resolveEvolutionDeletionTarget(
  connection: EvolutionDeletionConnection,
): { apiUrl: string; apiKey: string } | null {
  const apiUrl = normalizeEvolutionApiUrl(
    connection.api_url ||
    process.env.EVOLUTION_API_URL ||
    process.env.WHATSAPP_EVOLUTION_API_URL ||
    "",
  )

  const apiKey = (
    decryptWhatsappSecret(connection.api_key_encrypted) ||
    process.env.EVOLUTION_API_KEY ||
    ""
  ).trim()

  if (!apiUrl || !apiKey) return null
  return { apiUrl, apiKey }
}

/**
 * Deletes (logs out and removes) an instance from the Evolution API server.
 * A 404 means the instance no longer exists, which counts as deleted.
 */
export async function deleteEvolutionInstance(params: {
  apiUrl: string
  apiKey: string
  instanceName: string
}): Promise<"deleted" | "not_found"> {
  const response = await fetch(
    `${params.apiUrl}/instance/delete/${encodeURIComponent(params.instanceName)}`,
    {
      method: "DELETE",
      headers: { apikey: params.apiKey },
      signal: AbortSignal.timeout(15_000),
    },
  )

  if (response.ok) return "deleted"
  if (response.status === 404) return "not_found"
  throw new Error(`Evolution API instance deletion failed with HTTP ${response.status}`)
}

export function describeDeletionError(error: unknown): string {
  if (error instanceof Error) {
    const cause = (error as Error & { cause?: unknown }).cause
    if (cause instanceof Error && cause.message && cause.message !== error.message) {
      return `${error.message} (${cause.message})`
    }
    return error.message
  }
  return String(error)
}
