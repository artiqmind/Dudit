"use server"

import { getErpRequestContext } from "@/lib/auth/erp-context"
import { checkPermission } from "@/lib/permissions/access"
import {
  getCategoriesData,
  getAccountsData,
  getRecurringOccurrencesData,
  getRecurringTemplatesData,
  getPaymentMethodsData,
} from "@/lib/data/financial-data"

export interface FinancialPageMetadata {
  categories: any[]
  accounts: any[]
  recurringOccurrences: any[]
  recurringTemplates: any[]
  paymentMethods: any[]
}

export async function getFinancialPageMetadataAction(
  partnerId: string
): Promise<{ success: true; data: FinancialPageMetadata } | { success: false; error: string }> {
  try {
    const context = await getErpRequestContext()
    if (!context || context.partnerId !== partnerId) {
      return { success: false, error: "Acesso negado." }
    }

    const { allowed } = await checkPermission(partnerId, "financial", "view")
    if (!allowed) {
      return { success: false, error: "Sem permissão para visualizar dados financeiros." }
    }

    const [
      categoriesResult,
      accountsResult,
      recurringResult,
      recurringTemplatesResult,
      paymentMethodsResult,
    ] = await Promise.all([
      getCategoriesData(partnerId),
      getAccountsData(partnerId),
      getRecurringOccurrencesData(partnerId),
      getRecurringTemplatesData(partnerId),
      getPaymentMethodsData(partnerId),
    ])

    return {
      success: true,
      data: {
        categories: categoriesResult.success && categoriesResult.data ? categoriesResult.data.categories : [],
        accounts: accountsResult.success && accountsResult.data ? accountsResult.data.accounts : [],
        recurringOccurrences: recurringResult.success && recurringResult.data ? recurringResult.data : [],
        recurringTemplates: recurringTemplatesResult?.success && recurringTemplatesResult.data ? recurringTemplatesResult.data : [],
        paymentMethods: paymentMethodsResult?.methods || [],
      },
    }
  } catch (error) {
    console.error("[getFinancialPageMetadataAction] Error:", error)
    return { success: false, error: "Erro ao carregar metadados financeiros." }
  }
}
