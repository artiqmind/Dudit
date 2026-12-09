"use server"

import { listActivePromotionsForMarketplaceAction } from "@/app/actions/shared/promotions"
import { getFinanceAccountsAction } from "@/app/actions/erp/finance-accounts"
import { getOrderResponsiblesAction } from "@/app/actions/erp/team"
import { getSalespeopleAction, getNextQuoteNumberAction } from "@/app/actions/erp/quotes"

export async function getCreateOrderBootstrapAction(partnerId: string) {
  const [promotions, accountsRes, responsiblesRes] = await Promise.all([
    listActivePromotionsForMarketplaceAction(partnerId).catch(() => []),
    getFinanceAccountsAction(partnerId).catch(() => ({ success: false as const, data: null })),
    getOrderResponsiblesAction().catch(() => ({ members: [], currentPartnerUserId: null })),
  ])

  return {
    promotions: Array.isArray(promotions) ? promotions : [],
    accounts: accountsRes.success && accountsRes.data ? accountsRes.data.accounts || [] : [],
    members: responsiblesRes?.members || [],
    currentPartnerUserId: responsiblesRes?.currentPartnerUserId || null,
  }
}

export async function getCreateQuoteBootstrapAction(
  partnerId: string,
  options?: { storeId?: string | null; includeNextNumber?: boolean },
) {
  const [salespeopleRes, promotions, nextNumberRes] = await Promise.all([
    getSalespeopleAction(partnerId).catch(() => ({ success: false as const, sellers: [] })),
    listActivePromotionsForMarketplaceAction(partnerId).catch(() => []),
    options?.includeNextNumber
      ? getNextQuoteNumberAction(partnerId, options.storeId || undefined).catch(() => ({ success: false as const, data: null }))
      : Promise.resolve({ success: false as const, data: null }),
  ])

  return {
    sellers: salespeopleRes.success && "sellers" in salespeopleRes ? salespeopleRes.sellers || [] : [],
    promotions: Array.isArray(promotions) ? promotions : [],
    nextQuoteNumber: nextNumberRes.success && "data" in nextNumberRes ? nextNumberRes.data : null,
  }
}
