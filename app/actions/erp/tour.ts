"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { requireUser } from "@/lib/auth/authorization"
import {
  readTourState,
  toBusinessInfoRecord,
  type BusinessMode,
  type PartnerTourState,
} from "@/lib/business-info"
import { updateTag } from "next/cache"
import { TAGS } from "@/lib/utils/revalidation-tags"

const VALID_MODES = new Set<BusinessMode>(["desapego", "quick", "showcase", "erp"])

export async function savePartnerTourStateAction(
  partnerId: string,
  incoming: {
    seenStepIds?: string[]
    completedModes?: BusinessMode[]
  },
): Promise<{ success: boolean; data?: PartnerTourState; error?: string }> {
  try {
    if (!partnerId) {
      return { success: false, error: "Parceiro inválido" }
    }

    const user = await requireUser()
    if (!user) {
      return { success: false, error: "Não autenticado" }
    }

    const supabase = createAdminClient()

    // Valida vínculo do usuário com o parceiro (proprietário ou membro)
    const [{ data: partnerData, error: partnerError }, { data: partnerUser }] = await Promise.all([
      supabase
        .from("partners")
        .select("id, user_id, business_info")
        .eq("id", partnerId)
        .maybeSingle(),
      supabase
        .from("partner_users")
        .select("role_id")
        .eq("partner_id", partnerId)
        .eq("user_id", user.id)
        .maybeSingle(),
    ])

    if (partnerError || !partnerData) {
      return { success: false, error: "Parceiro não encontrado" }
    }

    const hasAccess = partnerData.user_id === user.id || Boolean(partnerUser)
    if (!hasAccess) {
      return { success: false, error: "Sem permissão para atualizar este parceiro" }
    }

    const rawBusinessInfo = toBusinessInfoRecord(partnerData.business_info)
    const existing = readTourState(rawBusinessInfo)

    const incomingStepIds = Array.isArray(incoming.seenStepIds)
      ? incoming.seenStepIds.filter((s): s is string => typeof s === "string" && s.length > 0 && s.length <= 64)
      : []

    const incomingModes = Array.isArray(incoming.completedModes)
      ? incoming.completedModes.filter((m): m is BusinessMode => VALID_MODES.has(m))
      : []

    const mergedState: PartnerTourState = {
      seenStepIds: Array.from(new Set([...existing.seenStepIds, ...incomingStepIds])).slice(0, 100),
      completedModes: Array.from(new Set([...existing.completedModes, ...incomingModes])),
      updatedAt: new Date().toISOString(),
    }

    const updatedBusinessInfo = {
      ...rawBusinessInfo,
      tourState: mergedState,
    }

    const { error: updateError } = await supabase
      .from("partners")
      .update({ business_info: updatedBusinessInfo })
      .eq("id", partnerId)

    if (updateError) {
      return { success: false, error: updateError.message }
    }

    try {
      updateTag(TAGS.userAccess(user.id))
      updateTag(TAGS.partner(partnerId))
    } catch {
      // ignore cache tag revalidation errors outside request scope
    }

    return { success: true, data: mergedState }
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao salvar estado do tour" }
  }
}
