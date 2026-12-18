import { createClient } from "@/lib/supabase/client"
import { FALLBACK_PARTNER_CATEGORIES } from "@/components/marketplace/explorar-constants"

const PARTNER_CATEGORY_ICON_FALLBACKS: Record<string, string> = {
  ...Object.fromEntries(FALLBACK_PARTNER_CATEGORIES.map((cat) => [cat.slug, cat.icon_url])),
  "outros-negocios": "/images/categories/Outros.png",
}

export function resolvePartnerCategoryIconUrl(category: { slug?: string | null; icon_url?: string | null }): string | null {
  const icon = category.icon_url?.trim()
  if (icon && (icon.startsWith("http://") || icon.startsWith("https://") || icon.startsWith("/"))) {
    return icon
  }
  if (category.slug && PARTNER_CATEGORY_ICON_FALLBACKS[category.slug]) {
    return PARTNER_CATEGORY_ICON_FALLBACKS[category.slug]
  }
  return null
}

export interface PartnerCategoryInfo {
  name: string
  path: string
  iconUrl: string | null
}

export async function getPartnerCategoriesClient(parentId: string | null = null) {
  const supabase = createClient()
  
  let query = supabase
    .from("marketplace_partner_categories")
    .select("id, name, slug, icon_url, parent_id")
    .order("name")

  if (parentId) {
    query = query.eq("parent_id", parentId)
  } else {
    query = query.is("parent_id", null)
  }

  const { data, error } = await query
  if (error) {
    console.error("Error fetching partner categories:", error)
    return []
  }

  return data || []
}

export async function getPartnerCategoryInfoClient(categoryId: string): Promise<PartnerCategoryInfo> {
  const supabase = createClient()
  const path: string[] = []
  let currentId: string | null = categoryId
  let leafName = ""
  let iconUrl: string | null = null

  while (currentId) {
    const { data, error }: { data: any; error: any } = await supabase
      .from("marketplace_partner_categories")
      .select("id, name, slug, icon_url, parent_id")
      .eq("id", currentId)
      .single()

    if (error || !data) break
    if (!leafName) leafName = data.name
    if (!iconUrl) {
      iconUrl = resolvePartnerCategoryIconUrl(data)
    }
    path.unshift(data.name)
    currentId = data.parent_id
  }

  return {
    name: leafName,
    path: path.join(" > "),
    iconUrl,
  }
}

export async function getPartnerCategoryPathClient(categoryId: string) {
  const info = await getPartnerCategoryInfoClient(categoryId)
  return info.path
}
