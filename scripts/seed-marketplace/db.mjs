import "dotenv/config"
import pg from "pg"
import { createClient } from "@supabase/supabase-js"

export function getPostgresUrl() {
  const raw = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL
  if (!raw) throw new Error("POSTGRES_URL_NON_POOLING/POSTGRES_URL não configurado")
  return raw + (raw.includes("?") ? "&" : "?") + "uselibpqcompat=true"
}

export function createPgClient() {
  return new pg.Client({
    connectionString: getPostgresUrl(),
    ssl: { rejectUnauthorized: false },
  })
}

export function createSupabaseAdmin() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error("SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY não configurado")
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

/**
 * Garante usuário no Supabase Auth (cria se não existir) e retorna { id, email }.
 * Usa lookup em auth.users via Postgres para idempotência.
 */
export async function ensureAuthUser(pg, supabaseAdmin, { email, name, partner = false }) {
  const existing = await pg.query("select id, email from auth.users where lower(email) = lower($1)", [email])
  if (existing.rows.length > 0) return existing.rows[0]

  const password = "Dd-" + Math.random().toString(36).slice(2, 12) + "!9" + Date.now().toString(36)
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name, wants_partner: partner },
  })
  if (error) {
    // Corrida ou usuário criado em paralelo: tenta buscar novamente
    const retry = await pg.query("select id, email from auth.users where lower(email) = lower($1)", [email])
    if (retry.rows.length > 0) return retry.rows[0]
    throw new Error(`Falha ao criar usuário ${email}: ${error.message}`)
  }
  const row = data.user
  return { id: row.id, email: row.email }
}

export async function upsert(client, table, row, conflictCols) {
  const cols = Object.keys(row)
  if (cols.length === 0) throw new Error(`upsert ${table}: linha vazia`)
  const values = []
  const placeholders = cols.map((c, i) => {
    values.push(row[c])
    return `$${i + 1}`
  })
  const conflict = conflictCols || ["id"]
  const updates = cols
    .filter((c) => !conflict.includes(c))
    .map((c) => `"${c}" = EXCLUDED."${c}"`)
  const action = updates.length
    ? `DO UPDATE SET ${updates.join(", ")}`
    : `DO NOTHING`
  const sql = `INSERT INTO public."${table}" (${cols.map((c) => `"${c}"`).join(", ")}) VALUES (${placeholders.join(", ")}) ON CONFLICT (${conflict.map((c) => `"${c}"`).join(", ")}) ${action}`
  return client.query(sql, values)
}

export async function upsertMany(client, table, rows, conflictCols) {
  for (const row of rows) await upsert(client, table, row, conflictCols)
}

export async function one(client, sql, params) {
  const r = await client.query(sql, params)
  return r.rows[0]
}

export async function insertIgnore(client, table, row, conflictCols) {
  return upsert(client, table, row, conflictCols)
}
