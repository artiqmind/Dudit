export function formatDeliveryItemDimensions(item: any): string | null {
    const product = item?.products || item?.product || {}
    const length = Number(product.length ?? item?.length ?? item?.length_cm ?? 0)
    const width = Number(product.width ?? item?.width ?? item?.width_cm ?? 0)
    const height = Number(product.height ?? item?.height ?? item?.height_cm ?? 0)
    if (![length, width, height].some((value) => value > 0)) return null

    const format = (value: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(value)
    if (width > 0 && height > 0 && length > 0) return `${format(width)} × ${format(height)} × ${format(length)} cm`

    const partial = [
        width > 0 ? `Larg. ${format(width)}` : null,
        height > 0 ? `Alt. ${format(height)}` : null,
        length > 0 ? `Comp. ${format(length)}` : null,
    ].filter(Boolean)
    return `${partial.join(" × ")} cm`
}
