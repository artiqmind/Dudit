"use client"

import { useState, useEffect, useMemo } from "react"
import { motion, AnimatePresence } from "framer-motion"
import DefaultModal from "@/components/reusable/DefaultModal"
import { createClient } from "@/lib/supabase/client"
import { normalizeText } from "@/lib/search/accent-insensitive"
import { IconPlaceholder, Input, ListItem } from "@/components/reusable"
import { Spinner } from "@/components/reusable/Spinner"
import { ChevronRight, ChevronLeft, Tag } from "lucide-react"
import { SearchIcon, TagIcon } from "@/lib/icons"
import { FALLBACK_PARTNER_CATEGORIES } from "@/components/marketplace/explorar-constants"

interface Category {
    id: string
    name: string
    slug: string
    parent_id: string | null
    icon_url?: string | null
}

const PARTNER_CATEGORY_ICON_FALLBACKS: Record<string, string> = {
    ...Object.fromEntries(FALLBACK_PARTNER_CATEGORIES.map((cat) => [cat.slug, cat.icon_url])),
    "outros-negocios": "/images/categories/Outros.png",
}

function getCategoryIconUrl(category: Category): string | null {
    const icon = category.icon_url?.trim()
    if (icon && (icon.startsWith("http://") || icon.startsWith("https://") || icon.startsWith("/"))) {
        return icon
    }
    return PARTNER_CATEGORY_ICON_FALLBACKS[category.slug] || null
}

interface PartnerCategoryModalProps {
    isOpen: boolean
    onClose: () => void
    onSelect: (category: { categoryId: string; subcategoryId: string | null; name: string; path: string; iconUrl?: string | null }) => void
}

export default function PartnerCategoryModal({
    isOpen,
    onClose,
    onSelect,
}: PartnerCategoryModalProps) {
    const [allCategories, setAllCategories] = useState<Category[]>([])
    const [loading, setLoading] = useState(false)
    const [currentParentId, setCurrentParentId] = useState<string | null>(null)
    const [search, setSearch] = useState("")

    useEffect(() => {
        if (isOpen) {
            setSearch("")
            setCurrentParentId(null)
            loadAllCategories()
        }
    }, [isOpen])

    const loadAllCategories = async () => {
        setLoading(true)
        try {
            const supabase = createClient()
            const { data, error } = await supabase
                .from("marketplace_partner_categories")
                .select("id, name, slug, icon_url, parent_id")
                .order("name")
            if (error) throw error
            setAllCategories(data || [])
        } catch (error) {
            console.error("Erro ao carregar categorias", error)
        } finally {
            setLoading(false)
        }
    }

    const displayCategories = useMemo(() => {
        if (search.trim().length > 0) {
            const q = normalizeText(search).trim()
            return allCategories.filter(c => normalizeText(c.name).includes(q))
        } else {
            return allCategories.filter(c => c.parent_id === currentParentId)
        }
    }, [allCategories, currentParentId, search])

    const currentParent = useMemo(() => {
        if (!currentParentId) return null
        return allCategories.find(c => c.id === currentParentId) || null
    }, [allCategories, currentParentId])

    const handleCategoryClick = (category: Category) => {
        // Check if this category has subcategories
        const subcategories = allCategories.filter(c => c.parent_id === category.id)

        if (subcategories.length > 0) {
            // It has subcategories, drill down
            setCurrentParentId(category.id)
            setSearch("")
        } else {
            // No subcategories, select it
            if (category.parent_id) {
                // It is a subcategory
                const parent = allCategories.find(p => p.id === category.parent_id)
                const fullPath = parent ? `${parent.name} > ${category.name}` : category.name
                const iconUrl = getCategoryIconUrl(category) || (parent ? getCategoryIconUrl(parent) : null)
                onSelect({
                    categoryId: category.parent_id,
                    subcategoryId: category.id,
                    name: category.name,
                    path: fullPath,
                    iconUrl,
                })
            } else {
                // It is a top-level category without subcategories
                onSelect({
                    categoryId: category.id,
                    subcategoryId: null,
                    name: category.name,
                    path: category.name,
                    iconUrl: getCategoryIconUrl(category),
                })
            }
            onClose()
        }
    }

    const handleBack = () => {
        if (search) {
            setSearch("")
        } else {
            setCurrentParentId(null)
        }
    }

    return (
        <DefaultModal
            isOpen={isOpen}
            onClose={onClose}
            title="Categoria do Negócio"
            description="Selecione a categoria principal e subcategoria do seu negócio."
        >
            <div className="h-[480px] flex flex-col text-gray-700">
                {/* Header: Breadcrumbs */}
                <div className="flex items-center gap-3 p-1 mb-4 border-b border-gray-100 pb-4">
                    {(currentParentId || search) ? (
                        <button
                            onClick={handleBack}
                            className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition-colors"
                        >
                            <ChevronLeft className="w-5 h-5" />
                        </button>
                    ) : (
                        <div className="w-9 h-9 flex items-center justify-center bg-green-50 rounded-full text-brand-green">
                            <Tag className="w-5 h-5" />
                        </div>
                    )}

                    <div className="flex-1 overflow-hidden flex items-center text-sm">
                        {search ? (
                            <span className="text-gray-500 font-medium">Resultados da busca</span>
                        ) : !currentParent ? (
                            <span className="text-gray-500 font-medium">Todas as Categorias</span>
                        ) : (
                            <>
                                <span className="text-gray-500 truncate max-w-[150px]">Todas as Categorias</span>
                                <ChevronRight className="w-4 h-4 text-gray-300 mx-1 shrink-0" />
                                <span className="font-bold text-gray-800 truncate">{currentParent.name}</span>
                            </>
                        )}
                    </div>
                </div>

                {/* Search */}
                <div className="mb-4">
                    <Input
                        placeholder="Buscar categoria ou subcategoria (ex: oficina, lanchonete...)"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        variant="full-rounded"
                        prefix={
                            <SearchIcon
                                size={18}
                                className="text-brand-inactive-text shrink-0"
                            />
                        }
                    />
                </div>

                {/* List */}
                <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-2">
                    {loading ? (
                        <div className="h-full flex items-center justify-center">
                            <Spinner size={18} />
                        </div>
                    ) : displayCategories.length > 0 ? (
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={currentParentId + "_" + (search ? "search" : "list")}
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -10 }}
                                className="space-y-2 w-full"
                            >
                                {currentParent && !search && (
                                    <ListItem
                                        icon={getCategoryIconUrl(currentParent) ? (
                                            <img
                                                src={getCategoryIconUrl(currentParent)!}
                                                alt={currentParent.name}
                                                className="w-full h-full object-contain p-1"
                                            />
                                        ) : (
                                            <Tag className="w-5 h-5 text-brand-green" />
                                        )}
                                        title={`Selecionar toda a categoria "${currentParent.name}"`}
                                        onClick={() => {
                                            onSelect({
                                                categoryId: currentParent.id,
                                                subcategoryId: null,
                                                name: currentParent.name,
                                                path: currentParent.name,
                                                iconUrl: getCategoryIconUrl(currentParent),
                                            })
                                            onClose()
                                        }}
                                        showChevron
                                        wrapRight={false}
                                        titleClassName="text-brand-green"
                                        iconContainerClassName="bg-brand-green/10 border-brand-green/20"
                                        className="w-full px-4 py-3 gap-4 mb-2 border-brand-green/20 bg-brand-green/5 hover:bg-brand-green/10 hover:border-brand-green/40"
                                    />
                                )}
                                {displayCategories.map((cat) => {
                                    const hasSubs = allCategories.some(c => c.parent_id === cat.id)
                                    const parentCat = cat.parent_id ? allCategories.find(p => p.id === cat.parent_id) : null

                                    return (
                                        <ListItem
                                            key={cat.id}
                                            icon={getCategoryIconUrl(cat) ? (
                                                <img
                                                    src={getCategoryIconUrl(cat)!}
                                                    alt={cat.name}
                                                    className="w-full h-full object-contain p-1"
                                                />
                                            ) : (
                                                <Tag className="w-5 h-5 text-brand-inactive-text dark:text-dark-body" />
                                            )}
                                            title={cat.name}
                                            description={parentCat ? `em ${parentCat.name}` : undefined}
                                            onClick={() => handleCategoryClick(cat)}
                                            showChevron={hasSubs}
                                            wrapRight={false}
                                            right={!hasSubs ? (
                                                <span className="text-sm text-brand-green font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                                                    Selecionar
                                                </span>
                                            ) : undefined}
                                            className="w-full px-4 py-3"
                                        />
                                    )
                                })}
                            </motion.div>
                        </AnimatePresence>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full">
                            <IconPlaceholder
                                icon={TagIcon}
                                title="Nenhuma categoria encontrada"
                            />
                        </div>
                    )}
                </div>
            </div>
        </DefaultModal>
    )
}
