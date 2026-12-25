/**
 * Shared accent-insensitive, case-insensitive search helpers for both
 * client-side filtering and server-side Supabase/PostgREST queries.
 */

const DIACRITICS_REGEX = /[\u0300-\u036f]/g
const POSIX_REGEX_SPECIAL_CHARS = /[.*+?^${}()|[\]\\]/g

/**
 * Maps base Latin letters to case-complete PostgreSQL POSIX character classes.
 * Including both lowercase and uppercase accented characters guarantees
 * case-insensitive matching under `~*` regardless of database locale/collation.
 */
const ACCENT_CHAR_CLASSES: Record<string, string> = {
  a: "[aáàâãäåÁÀÂÃÄÅ]",
  e: "[eéèêëÉÈÊË]",
  i: "[iíìîïÍÌÎÏ]",
  o: "[oóòôõöøÓÒÔÕÖØ]",
  u: "[uúùûüÚÙÛÜ]",
  c: "[cçÇ]",
  n: "[nñÑ]",
  y: "[yýÿÝŸ]",
}

const MAX_REGEX_SEARCH_LENGTH = 120

/**
 * Strips diacritics (accents/cedilla) and lowercases any value.
 * Example: "Lâmpada LED" -> "lampada led"
 */
export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ""
  return String(value)
    .normalize("NFD")
    .replace(DIACRITICS_REGEX, "")
    .toLowerCase()
}

/**
 * Accent-insensitive, case-insensitive substring check.
 * Example: includesNormalized("Lâmpada LED", "lampada") -> true
 */
export function includesNormalized(haystack: unknown, needle: string): boolean {
  const normalizedNeedle = normalizeText(needle).trim()
  if (!normalizedNeedle) return true
  return normalizeText(haystack).includes(normalizedNeedle)
}

/**
 * Returns true if any of the provided fields contains the query (ignoring case and accents).
 */
export function matchesNormalizedSearch(
  query: string,
  ...fields: Array<unknown>
): boolean {
  const normalizedQuery = normalizeText(query).trim()
  if (!normalizedQuery) return true
  return fields.some((field) => normalizeText(field).includes(normalizedQuery))
}

/**
 * Builds a safe PostgreSQL POSIX regex (`~*` / PostgREST `imatch`) pattern
 * that matches the search term ignoring case and Portuguese/Latin accents.
 *
 * Example: "lampada" -> "l[aáàâãäåÁÀÂÃÄÅ]mp[aáàâãäåÁÀÂÃÄÅ]d[aáàâãäåÁÀÂÃÄÅ]"
 */
export function buildAccentInsensitiveRegex(rawSearch: string): string {
  const normalized = normalizeText(rawSearch).trim().slice(0, MAX_REGEX_SEARCH_LENGTH)
  if (!normalized) return ""

  const escaped = normalized.replace(POSIX_REGEX_SPECIAL_CHARS, "\\$&")
  return escaped.replace(/[aeioucny]/g, (ch) => ACCENT_CHAR_CLASSES[ch] ?? ch)
}

/**
 * Quotes a value for safe inclusion inside PostgREST `.or(...)` filter strings.
 */
export function quotePostgrestValue(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`
}

/**
 * Builds a single PostgREST `.or(...)` condition using `imatch`.
 * Example: buildPostgrestImatchCondition("name", "lampada")
 *   -> 'name.imatch."l[aáàâãäåÁÀÂÃÄÅ]mp[aáàâãäåÁÀÂÃÄÅ]d[aáàâãäåÁÀÂÃÄÅ]"'
 */
export function buildPostgrestImatchCondition(
  column: string,
  rawSearch: string
): string {
  const pattern = buildAccentInsensitiveRegex(rawSearch)
  if (!pattern) return ""
  return `${column}.imatch.${quotePostgrestValue(pattern)}`
}

/**
 * Builds a comma-separated PostgREST `.or(...)` filter across multiple columns
 * using accent-insensitive `imatch`.
 */
export function buildPostgrestImatchOr(
  columns: readonly string[],
  rawSearch: string
): string {
  const pattern = buildAccentInsensitiveRegex(rawSearch)
  if (!pattern || columns.length === 0) return ""
  const quoted = quotePostgrestValue(pattern)
  return columns.map((col) => `${col}.imatch.${quoted}`).join(",")
}

/**
 * Builds an array of PostgREST `.or(...)` condition strings for the given columns.
 * Useful when combining text search with additional `.in.(...)` or `.eq.` conditions.
 */
export function buildPostgrestImatchParts(
  columns: readonly string[],
  rawSearch: string
): string[] {
  const pattern = buildAccentInsensitiveRegex(rawSearch)
  if (!pattern || columns.length === 0) return []
  const quoted = quotePostgrestValue(pattern)
  return columns.map((col) => `${col}.imatch.${quoted}`)
}
