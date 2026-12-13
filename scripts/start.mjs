/**
 * Start de produção com teto de heap opcional.
 *
 * Por que existir: em container (Railway) o Node enxerga a RAM do host no
 * `totalmem()`, então o V8 acha que pode crescer até ~2 GB mesmo num plano de
 * 512 MB e só coleta depois que o container já foi morto por OOM. Colocar
 * `--max-old-space-size` força o GC a agir antes disso.
 *
 * Por que não usar NODE_OPTIONS direto no Railway: a mesma env roda no
 * `next build`, e o webpack precisa de muito mais heap que o runtime. Aqui a
 * flag é aplicada só no processo do `next start`.
 *
 * Sem DUDIT_MAX_OLD_SPACE_MB definido, o comportamento é idêntico ao
 * `next start` puro.
 */
import { spawn } from "node:child_process"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const nextBin = require.resolve("next/dist/bin/next")

function positiveInteger(name, raw) {
  if (raw === undefined || raw === null || String(raw).trim() === "") return null
  const value = Number.parseInt(String(raw), 10)
  if (!Number.isFinite(value) || value <= 0) {
    console.warn(`[dudit-start] ${name}="${raw}" inválido, ignorando.`)
    return null
  }
  return value
}

const heapMb = positiveInteger("DUDIT_MAX_OLD_SPACE_MB", process.env.DUDIT_MAX_OLD_SPACE_MB)
const semiSpaceMb = positiveInteger("DUDIT_MAX_SEMI_SPACE_MB", process.env.DUDIT_MAX_SEMI_SPACE_MB)

const nodeOptions = [
  process.env.NODE_OPTIONS?.trim() || "",
  heapMb ? `--max-old-space-size=${heapMb}` : "",
  semiSpaceMb ? `--max-semi-space-size=${semiSpaceMb}` : "",
]
  .filter(Boolean)
  .join(" ")

const env = { ...process.env }
if (nodeOptions) {
  env.NODE_OPTIONS = nodeOptions
  console.info(`[dudit-start] node ${nodeOptions}`)
}

const child = spawn(process.execPath, [nextBin, "start", ...process.argv.slice(2)], {
  env,
  stdio: "inherit",
})

// Railway envia SIGTERM no deploy; repassar garante shutdown limpo do Next
// em vez de deixar o processo órfão até o timeout da plataforma.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    if (!child.killed) child.kill(signal)
  })
}

child.on("error", (error) => {
  console.error("[dudit-start] falha ao iniciar o Next.js:", error)
  process.exit(1)
})

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }
  process.exit(code ?? 1)
})
