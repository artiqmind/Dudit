"use client"

import React from "react"
import { useRouter } from "next/navigation"
import { AlertTriangle, ArrowRight } from "lucide-react"
import { Button } from "@/components/reusable"
import { useStore, isStoreShowcaseSuspended } from "@/lib/store-context"

export function ShowcaseSuspendedBanner() {
  const { selectedStore } = useStore()
  const router = useRouter()

  if (!selectedStore || !isStoreShowcaseSuspended(selectedStore)) {
    return null
  }

  const reason =
    selectedStore.showcase_suspended_reason ||
    selectedStore.partner_showcase_suspended_reason ||
    null
  const isAutoSla = reason === "auto_sla_overdue"
  const storeName = selectedStore.name || "sua loja"

  return (
    <div
      role="alert"
      className="rounded-2xl border border-amber-300/80 dark:border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 dark:bg-amber-500/20 flex items-center justify-center shrink-0 mt-0.5">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-amber-950 dark:text-amber-100 leading-snug">
            {isAutoSla
              ? "Oi! Sua vitrine na Dudit está pausada rapidinho"
              : "Sua vitrine na Dudit está pausada no momento"}
          </h2>
          <p className="text-sm text-amber-900/85 dark:text-amber-200/85 mt-1 leading-relaxed">
            {isAutoSla ? (
              <>
                A gente pausou a vitrine da <strong>{storeName}</strong> porque existem solicitações de devolução do marketplace aguardando sua resposta há mais de 2 dias úteis. Fica tranquilo(a): seu ERP continua funcionando normalmente! Assim que você responder quem está aguardando, sua loja, seus produtos e seus serviços voltam ao ar automaticamente.
              </>
            ) : (
              <>
                A vitrine online da <strong>{storeName}</strong> está temporariamente fora do ar no marketplace, mas seu ERP continua liberado normalmente. Se precisar de ajuda pra entender o motivo ou reativar, é só falar com a gente.
              </>
            )}
          </p>
        </div>
      </div>

      <div className="shrink-0 sm:pl-2">
        {isAutoSla ? (
          <Button
            variant="default"
            size="sm"
            onClick={() => router.push("/erp/devolucoes")}
            className="w-full sm:w-auto bg-amber-600 hover:bg-amber-700 text-white border-0 gap-1.5"
          >
            Responder devoluções
            <ArrowRight className="w-4 h-4" />
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/ajuda")}
            className="w-full sm:w-auto border-amber-400 dark:border-amber-500/50 text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/40 gap-1.5"
          >
            Falar com a ajuda
            <ArrowRight className="w-4 h-4" />
          </Button>
        )}
      </div>
    </div>
  )
}
