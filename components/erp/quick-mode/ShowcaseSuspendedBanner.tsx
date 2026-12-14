"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertTriangleIcon, ArrowRightIcon } from "@/lib/icons"
import { Button, ListItem } from "@/components/reusable"
import { SupportModal } from "@/components/support/SupportModal"
import { useStore, isStoreShowcaseSuspended, SHOWCASE_SLA_HELP_URL } from "@/lib/store-context"
import { useSupabase } from "@/providers/supabase-provider"

export function ShowcaseSuspendedBanner() {
  const { selectedStore } = useStore()
  const { user, sessionData } = useSupabase()
  const router = useRouter()
  const [isSupportOpen, setIsSupportOpen] = useState(false)

  if (!selectedStore || !isStoreShowcaseSuspended(selectedStore)) {
    return null
  }

  const reason =
    selectedStore.showcase_suspended_reason ||
    selectedStore.partner_showcase_suspended_reason ||
    null
  const isAutoSla = reason === "auto_sla_overdue"
  const isAutoRestoreBlocked = Boolean(selectedStore.auto_sla_restore_blocked)
  const overdueCount =
    typeof selectedStore.overdue_return_slas_count === "number"
      ? selectedStore.overdue_return_slas_count
      : null
  const storeName = selectedStore.name || "sua loja"

  return (
    <>
      <ListItem
        icon={AlertTriangleIcon}
        title={isAutoSla
          ? "Oi! Sua vitrine na Dudit está pausada rapidinho"
          : "Sua vitrine na Dudit está pausada no momento"}
        description={isAutoSla ? (
          isAutoRestoreBlocked ? (
            <>
              A vitrine da <strong>{storeName}</strong> foi pausada por devoluções do marketplace sem resposta dentro de 2 dias úteis e atingiu o limite de reativações automáticas nos últimos 90 dias. Seu ERP continua funcionando normalmente — fale com a nossa equipe para liberar a vitrine novamente.
            </>
          ) : (
            <>
              A gente pausou a vitrine da <strong>{storeName}</strong> porque{" "}
              {overdueCount !== null && overdueCount > 0 ? (
                <>
                  ainda {overdueCount === 1 ? "existe" : "existem"}{" "}
                  <strong>
                    {overdueCount} {overdueCount === 1 ? "solicitação" : "solicitações"} de devolução do marketplace
                  </strong>{" "}
                  com prazo de 2 dias úteis vencido aguardando sua resposta.
                </>
              ) : (
                <>
                  existem solicitações de devolução do marketplace aguardando sua resposta há mais de 2 dias úteis.
                </>
              )}{" "}
              Fica tranquilo(a): seu ERP continua funcionando normalmente! Assim que você responder todas as pendências vencidas, sua loja, seus produtos e seus serviços voltam ao ar automaticamente.{" "}
              <Link
                href={SHOWCASE_SLA_HELP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium underline underline-offset-2 text-brand-primary hover:opacity-80"
              >
                Saiba mais
              </Link>
              {" · "}
              <button
                type="button"
                onClick={() => setIsSupportOpen(true)}
                className="font-medium underline underline-offset-2 text-brand-primary hover:opacity-80 cursor-pointer"
              >
                Preciso de ajuda
              </button>
            </>
          )
        ) : (
          <>
            A vitrine online da <strong>{storeName}</strong> está temporariamente fora do ar no marketplace, mas seu ERP continua liberado normalmente. Se precisar de ajuda pra entender o motivo ou reativar, é só falar com a gente.
          </>
        )}
        className="px-4 py-3"
        right={isAutoSla && !isAutoRestoreBlocked ? (
          <Button
            leftIcon={<ArrowRightIcon />}
            onClick={() => router.push("/erp/devolucoes")}
          >
            Responder devoluções
          </Button>
        ) : (
          <Button
            leftIcon={<ArrowRightIcon />}
            onClick={() => setIsSupportOpen(true)}
          >
            Falar com a ajuda
          </Button>
        )}
      />

      <SupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        userEmail={user?.email}
        partnerId={selectedStore.partner_id}
        partnerPlan={sessionData?.partner?.plan ?? sessionData?.plan ?? null}
        userRole={selectedStore.user_role}
      />
    </>
  )
}
