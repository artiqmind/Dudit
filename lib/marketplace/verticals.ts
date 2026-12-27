export type MarketplaceVertical = "all" | "delivery" | "produtos" | "servicos"

export interface VerticalConfig {
    id: MarketplaceVertical
    label: string
    shortLabel: string
    href: string
    searchPlaceholder: string
    exploreType: "produtos" | "servicos" | "vitrines" | null
    description: string
}

export const MARKETPLACE_VERTICALS: VerticalConfig[] = [
    {
        id: "all",
        label: "Início",
        shortLabel: "Início",
        href: "/",
        searchPlaceholder: "Busque o que quiser...",
        exploreType: null,
        description: "Tudo da sua cidade e do Brasil em um só lugar",
    },
    {
        id: "delivery",
        label: "Delivery",
        shortLabel: "Delivery",
        href: "/delivery",
        searchPlaceholder: "Buscar lojas com entrega rápida...",
        exploreType: "vitrines",
        description: "Lojas com entrega local rápida na sua cidade",
    },
    {
        id: "produtos",
        label: "Produtos",
        shortLabel: "Produtos",
        href: "/produtos",
        searchPlaceholder: "Buscar produtos e ofertas...",
        exploreType: "produtos",
        description: "Compre perto de você ou com envio para todo o Brasil",
    },
    {
        id: "servicos",
        label: "Serviços",
        shortLabel: "Serviços",
        href: "/servicos",
        searchPlaceholder: "Buscar serviços e profissionais...",
        exploreType: "servicos",
        description: "Agende horários ou peça orçamentos na sua cidade",
    },
]

export const VERTICAL_MAP: Record<MarketplaceVertical, VerticalConfig> = {
    all: MARKETPLACE_VERTICALS[0],
    delivery: MARKETPLACE_VERTICALS[1],
    produtos: MARKETPLACE_VERTICALS[2],
    servicos: MARKETPLACE_VERTICALS[3],
}

export function parseMarketplaceVertical(raw?: string | null): MarketplaceVertical {
    if (raw === "delivery" || raw === "produtos" || raw === "servicos") {
        return raw
    }
    return "all"
}

export function resolveVerticalFromPathname(pathname?: string | null): MarketplaceVertical {
    if (!pathname) return "all"
    if (pathname === "/delivery" || pathname.startsWith("/delivery/")) return "delivery"
    if (pathname === "/produtos" || pathname.startsWith("/produtos/")) return "produtos"
    if (pathname === "/servicos" || pathname.startsWith("/servicos/")) return "servicos"
    return "all"
}
