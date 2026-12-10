/**
 * Utilitários para descobrir qual tipo de variação é o "dono" das imagens.
 *
 * No ERP apenas um tipo de variação pode usar imagens (ex.: "Cor"). As imagens
 * são gravadas em cada combinação de variante, então tamanhos herdam a mesma
 * imagem da cor. Sem saber qual tipo usa imagens, a vitrine acaba exibindo
 * miniaturas também para "Tamanho", "Material", etc.
 */

const MIN_IMAGE_LENGTH = 5

export interface VariantImageSource {
    /** Atributos da variante (ex.: { Cor: "Azul", Tamanho: "P" }) */
    attributes: Record<string, string> | null | undefined
    /** URL (ou chave) da imagem da variante */
    image?: string | null
}

/** Metadados gravados em `variant_options` que não são atributos de variação. */
export const VARIANT_OPTIONS_META_KEYS = new Set(["image", "image_attribute"])

export function normalizeVariantImage(image?: string | null): string | null {
    if (typeof image !== "string") return null
    const trimmed = image.trim()
    return trimmed.length > MIN_IMAGE_LENGTH ? trimmed : null
}

function collectAttributeKeys(variants: VariantImageSource[]): string[] {
    const keys: string[] = []
    for (const variant of variants) {
        const attributes = variant?.attributes
        if (!attributes || typeof attributes !== "object") continue
        for (const key of Object.keys(attributes)) {
            if (!key || keys.includes(key)) continue
            keys.push(key)
        }
    }
    return keys
}

/**
 * Retorna o tipo de variação que deve exibir imagens (ex.: "Cor").
 *
 * - `preferredKey`: valor salvo pelo ERP (`variant_options.image_attribute`).
 * - Sem preferência, infere pelo tipo cujos valores possuem imagens distintas
 *   e consistentes (todas as variantes de um mesmo valor compartilham a imagem).
 * - Como fallback (produtos antigos), usa o primeiro tipo que tenha imagens.
 */
export function resolveVariantImageAttributeKey(
    variants: VariantImageSource[],
    preferredKey?: string | null,
): string | null {
    if (!Array.isArray(variants) || variants.length === 0) return null

    const keys = collectAttributeKeys(variants)
    if (keys.length === 0) return null
    if (!variants.some((variant) => normalizeVariantImage(variant?.image))) return null

    const normalizedPreferred = typeof preferredKey === "string" ? preferredKey.trim().toLowerCase() : ""
    if (normalizedPreferred) {
        const match = keys.find((key) => key.trim().toLowerCase() === normalizedPreferred)
        if (match) return match
    }

    let best: { key: string; valueCount: number } | null = null

    for (const key of keys) {
        const imageByValue = new Map<string, string>()
        let consistent = true

        for (const variant of variants) {
            const value = variant?.attributes?.[key]
            if (!value) continue
            const image = normalizeVariantImage(variant?.image)
            if (!image) continue
            const previous = imageByValue.get(value)
            if (previous && previous !== image) {
                // O mesmo valor aponta para imagens diferentes: não é este tipo.
                consistent = false
                break
            }
            imageByValue.set(value, image)
        }

        if (!consistent || imageByValue.size === 0) continue
        // Cada valor precisa ter a sua própria imagem (senão é um tipo herdado).
        if (new Set(imageByValue.values()).size !== imageByValue.size) continue

        if (!best || imageByValue.size > best.valueCount) {
            best = { key, valueCount: imageByValue.size }
        }
    }

    if (best) return best.key

    // Produtos antigos com imagens por combinação: usa o primeiro tipo com imagem.
    return (
        keys.find((key) =>
            variants.some(
                (variant) => variant?.attributes?.[key] && normalizeVariantImage(variant?.image),
            ),
        ) ?? null
    )
}

/**
 * Monta o rótulo exibido sobre cada imagem (ex.: "Cor: Azul").
 * Quando o tipo de imagem é conhecido, apenas ele é exibido.
 */
export function buildVariantImageLabels(
    variants: VariantImageSource[],
    imageAttributeKey?: string | null,
): Record<string, string> {
    const labels: Record<string, string> = {}
    if (!Array.isArray(variants)) return labels

    for (const variant of variants) {
        const image = normalizeVariantImage(variant?.image)
        if (!image) continue

        const attributes = variant.attributes && typeof variant.attributes === "object" ? variant.attributes : {}
        const value = imageAttributeKey ? attributes[imageAttributeKey] : undefined
        const parts = value
            ? [`${imageAttributeKey}: ${value}`]
            : Object.entries(attributes).map(([key, val]) => `${key}: ${val}`)

        const label = parts.join(" · ")
        if (label) labels[image] = label
    }

    return labels
}
