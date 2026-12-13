"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { AlertTriangleIcon, ArrowRightIcon } from "@/lib/icons"
import { Button, ListItem } from "@/components/reusable"
import { SupportModal } from "@/components/support/SupportModal"
import { useStore, isStoreShowcaseSuspended } from "@/lib/store-context"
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
  const storeName = selectedStore.name || "sua loja"

  return (
    <>
      <ListItem
        icon={AlertTriangleIcon}
        title={isAutoSla
          ? "Oi! Sua vitrine na Dudit está pausada rapidinho"
          : "Sua vitrine na Dudit está pausada no momento"}
        description={isAutoSla ? (
          <>
            A gente pausou a vitrine da <strong>{storeName}</strong> porque existem solicitações de devolução do marketplace aguardando sua resposta há mais de 2 dias úteis. Fica tranquilo(a): seu ERP continua funcionando normalmente! Assim que você responder quem está aguardando, sua loja, seus produtos e seus serviços voltam ao ar automaticamente.
          </>
        ) : (
          <>
            A vitrine online da <strong>{storeName}</strong> está temporariamente fora do ar no marketplace, mas seu ERP continua liberado normalmente. Se precisar de ajuda pra entender o motivo ou reativar, é só falar com a gente.
          </>
        )}
        className="px-4 py-3"
        right={isAutoSla ? (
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
