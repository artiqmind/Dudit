import "server-only"

import { cache } from "react"
import { getAdminClient } from "@/lib/supabase/admin"
import type { PermissionTemplate } from "@/lib/permissions/rbac-types"

const TEMPLATE_ROLE_ID = "__base_template"
const TEMPLATE_FALLBACK_SOURCE_ROLE = "operator"

function deriveTemplateFromExample(raw: unknown): PermissionTemplate | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const root = raw as Record<string, unknown>
  const out: any = {}

  for (const [k, v] of Object.entries(root)) {
    if (!v || typeof v !== "object" || Array.isArray(v)) continue
    out[k] = {}
    for (const kk of Object.keys(v as Record<string, unknown>)) {
      out[k][kk] = false
    }
  }

  if (Object.keys(out).length === 0) return null
  return out as PermissionTemplate
}

let templateCache: { data: PermissionTemplate; expiresAt: number } | null = null
let inFlightTemplatePromise: Promise<PermissionTemplate> | null = null
const TEMPLATE_CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

async function fetchPermissionTemplateFromDb(): Promise<PermissionTemplate> {
  const admin = getAdminClient()
  // 1 única query busca __base_template e o fallback operator simultaneamente
  const { data: rows } = await admin
    .from("roles")
    .select("id, permissions")
    .in("id", [TEMPLATE_ROLE_ID, TEMPLATE_FALLBACK_SOURCE_ROLE])

  const baseRow = Array.isArray(rows) ? rows.find((r: any) => r.id === TEMPLATE_ROLE_ID) : null
  const raw = baseRow?.permissions
  if (raw && typeof raw === "object") {
    const template = raw as PermissionTemplate
    templateCache = { data: template, expiresAt: Date.now() + TEMPLATE_CACHE_TTL_MS }
    return template
  }

  const exampleRow = Array.isArray(rows) ? rows.find((r: any) => r.id === TEMPLATE_FALLBACK_SOURCE_ROLE) : null
  const derived = deriveTemplateFromExample(exampleRow?.permissions)
  if (derived) {
    templateCache = { data: derived, expiresAt: Date.now() + TEMPLATE_CACHE_TTL_MS }
    return derived
  }

  // Safe deny-all fallback: roles table only changes via migrations, so cache for the full TTL
  // instead of re-querying every 10 seconds when empty.
  const emptyTemplate = {} as PermissionTemplate
  templateCache = { data: emptyTemplate, expiresAt: Date.now() + TEMPLATE_CACHE_TTL_MS }
  return emptyTemplate
}

/**
 * Load the canonical RBAC permission template from DB.
 * If missing, derives a template from an existing role record in DB (safe fallback).
 * Uses in-memory cache + in-flight deduplication to prevent repetitive DB queries across requests.
 */
export const getPermissionTemplate = cache(async (): Promise<PermissionTemplate> => {
  if (templateCache && Date.now() < templateCache.expiresAt) {
    return templateCache.data
  }

  if (!inFlightTemplatePromise) {
    inFlightTemplatePromise = fetchPermissionTemplateFromDb().finally(() => {
      inFlightTemplatePromise = null
    })
  }

  return inFlightTemplatePromise
})

