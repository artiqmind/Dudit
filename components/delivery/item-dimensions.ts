type DimensionSource = {
    width?: unknown
    height?: unknown
    length?: unknown
}

function firstSource(value: unknown): DimensionSource | null {
    if (!value) return null
    if (Array.isArray(value)) return (value[0] as DimensionSource) || null
    return value as DimensionSource
}

function readDimensions(source: DimensionSource | null) {
    if (!source) return { width: 0, height: 0, length: 0 }
    return {
        width: Number(source.width ?? 0) || 0,
        height: Number(source.height ?? 0) || 0,
        length: Number(source.length ?? 0) || 0,
    }
}

/**
 * Resolve as dimensões do item a partir das origens possíveis:
 * - item já normalizado (width/height/length no próprio item)
 * - item.products.product_logistics (ERP / RPC de entregas aceitas)
 * - item.product_logistics (quando a RPC entrega a logística direto no item)
 */
export function getDeliveryItemDimensions(item: any) {
    const product = item?.products || item?.product || {}

    const candidates: Array<DimensionSource | null> = [
        item,
        firstSource(item?.product_logistics),
        firstSource(product?.product_logistics),
        product,
    ]

    for (const candidate of candidates) {
        const dims = readDimensions(candidate)
        if (dims.width > 0 || dims.height > 0 || dims.length > 0) return dims
    }

    return { width: 0, height: 0, length: 0 }
}

export function formatDeliveryItemDimensions(item: any): string | null {
    const { width, height, length } = getDeliveryItemDimensions(item)
    if (![width, height, length].some((value) => value > 0)) return null

    const format = (value: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(value)
    if (width > 0 && height > 0 && length > 0) return `${format(width)} × ${format(height)} × ${format(length)} cm`

    const partial = [
        width > 0 ? `Larg. ${format(width)}` : null,
        height > 0 ? `Alt. ${format(height)}` : null,
        length > 0 ? `Comp. ${format(length)}` : null,
    ].filter(Boolean)
    return `${partial.join(" × ")} cm`
}
