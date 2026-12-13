import { beforeSend, beforeSendSpan, beforeSendTransaction, sanitizeBreadcrumb } from "./sanitize"

export function getSentryDsn(): string | undefined {
  return process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN || undefined
}

/**
 * O Sentry aqui serve para exceção e rota que falhou, não para APM. A rota vem do
 * `onRequestError` (instrumentation.ts), que é independente de tracing, então os
 * traces ficam desligados por padrão: cada transação amostrada obriga o SDK a
 * montar a árvore de spans e a sanitizar tudo (lib/sentry/sanitize.ts) dentro do
 * caminho da request. `SENTRY_TRACES_SAMPLE_RATE` (0 a 1) religa sem deploy.
 */
const DEFAULT_TRACES_SAMPLE_RATE = 0

function resolveTracesSampleRate(): number {
  const raw = process.env.SENTRY_TRACES_SAMPLE_RATE?.trim()
  if (!raw) return DEFAULT_TRACES_SAMPLE_RATE

  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
    console.warn(
      `[Sentry] SENTRY_TRACES_SAMPLE_RATE="${raw}" inválido (use 0 a 1); usando ${DEFAULT_TRACES_SAMPLE_RATE}.`,
    )
    return DEFAULT_TRACES_SAMPLE_RATE
  }
  return parsed
}

export function getSentryOptions() {
  const dsn = getSentryDsn()

  return {
    dsn,
    enabled: Boolean(dsn) && process.env.SENTRY_DISABLED !== "true",
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    sendDefaultPii: false,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: false, response: false },
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      stackFrameVariables: false,
      frameContextLines: 0,
    },
    tracesSampleRate: resolveTracesSampleRate(),
    maxBreadcrumbs: 20,
    enableLogs: false,
    beforeSend: beforeSend as any,
    beforeSendTransaction: beforeSendTransaction as any,
    beforeSendSpan: beforeSendSpan as any,
    beforeBreadcrumb: sanitizeBreadcrumb as any,
  }
}

