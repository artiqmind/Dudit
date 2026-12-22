"use server"

import { requireSuperAdmin } from "@/lib/auth/admin-authorization"
import { requireStepUp } from "@/lib/admin/step-up-auth"
import { getAdminClient } from "@/lib/supabase/admin"
import { errorResponse, successResponse } from "@/lib/utils/action-helpers"

export async function toggleStoreManualVerificationAction(params: {
  storeId: string
  verified: boolean
  stepUpToken: string
}) {
  try {
    const adminUser = await requireSuperAdmin()
    await requireStepUp(adminUser.userId, params.stepUpToken)
    const admin = getAdminClient()

    const nowIso = new Date().toISOString()
    const { data: store, error: fetchError } = await admin
      .from("stores")
      .select("id, partner_id, name")
      .eq("id", params.storeId)
      .maybeSingle()

    if (fetchError || !store) {
      return errorResponse("Loja não encontrada")
    }

    const { error: updateError } = await admin
      .from("stores")
      .update({
        is_manually_verified: params.verified,
        manually_verified_at: params.verified ? nowIso : null,
        manually_verified_by: params.verified ? adminUser.userId : null,
        updated_at: nowIso,
      })
      .eq("id", params.storeId)

    if (updateError) throw updateError

    await admin.from("audit_logs").insert({
      table_name: "stores",
      action: params.verified ? "MANUAL_VERIFY_STORE" : "MANUAL_UNVERIFY_STORE",
      partner_id: store.partner_id,
      store_id: store.id,
      user_id: adminUser.userId,
      actor_user_id: adminUser.userId,
      entity_type: "store",
      entity_id: store.id,
      action_type: params.verified ? "manual_verify_store" : "manual_unverify_store",
      change_lines: [
        params.verified
          ? `Loja "${store.name}" marcada como Verificada manualmente pelo administrador.`
          : `Verificação manual da loja "${store.name}" removida pelo administrador.`,
      ],
      source: "moderation",
      metadata: { verified: params.verified },
    })

    return successResponse({ isManuallyVerified: params.verified })
  } catch (err: any) {
    return errorResponse(err?.message || "Erro ao atualizar verificação da loja")
  }
}
