export type StoreVerificationStatus = "verified" | "new" | "standard"

export interface SellerReputationLevel {
  name: "Bronze" | "Prata" | "Ouro" | "Platina" | "Diamante"
  badgeSrc: string
  description: string
  level: 1 | 2 | 3 | 4 | 5
}

/**
 * Resolve o status de verificação visual de uma loja.
 * Prioridade: Verificada (manual ou MP KYC) > Nova (<= 30 dias) > Padrão.
 */
export function resolveStoreVerificationStatus(params: {
  isVerified?: boolean | null
  isManuallyVerified?: boolean | null
  mpHolderVerified?: boolean | null
  createdAt?: string | null
}): StoreVerificationStatus {
  if (params.isVerified || params.isManuallyVerified || params.mpHolderVerified) {
    return "verified"
  }
  if (params.createdAt) {
    const createdMs = new Date(params.createdAt).getTime()
    if (!Number.isNaN(createdMs)) {
      const ageDays = (Date.now() - createdMs) / (1000 * 60 * 60 * 24)
      if (ageDays <= 30) {
        return "new"
      }
    }
  }
  return "standard"
}

/**
 * Calcula o nível do Selo Dudit do vendedor.
 * Lojas verificadas recebem um pequeno bônus no progresso de vendas (+15% + 5 vendas equivalentes)
 * como incentivo por manterem identidade/titularidade confirmada.
 */
export function calculateSellerReputationLevel(params: {
  sales: number
  rating: number
  isVerified?: boolean
}): SellerReputationLevel {
  const baseSales = Math.max(0, Number(params.sales) || 0)
  const effectiveSales = params.isVerified
    ? Math.round(baseSales * 1.15) + 5
    : baseSales
  const rating = Number(params.rating) > 0 ? Number(params.rating) : 5.0

  if (effectiveSales >= 2000 && rating >= 4.7) {
    return {
      name: "Diamante",
      badgeSrc: "/images/selos/Diamante.png",
      description: "Vendedor Diamante com excelente histórico de atendimento.",
      level: 5,
    }
  }
  if (effectiveSales >= 500 && rating >= 4.5) {
    return {
      name: "Platina",
      badgeSrc: "/images/selos/Platina.png",
      description: "Vendedor Destaque Platina na Dudit.",
      level: 4,
    }
  }
  if (effectiveSales >= 100 && rating >= 4.3) {
    return {
      name: "Ouro",
      badgeSrc: "/images/selos/Ouro.png",
      description: "Vendedor com reputação Ouro e ótimo serviço.",
      level: 3,
    }
  }
  if (effectiveSales >= 20 && rating >= 4.0) {
    return {
      name: "Prata",
      badgeSrc: "/images/selos/Prata.png",
      description: "Vendedor Prata consistente na plataforma.",
      level: 2,
    }
  }
  return {
    name: "Bronze",
    badgeSrc: "/images/selos/Bronze.png",
    description: "Vendedor Bronze iniciando suas vendas na Dudit.",
    level: 1,
  }
}
