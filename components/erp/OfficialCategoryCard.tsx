"use client"

import React, { useState, useEffect, useCallback } from "react"
import { Badge, ListItem, SidebarCard } from "@/components/reusable"
import { Package } from "@/lib/icons"
import MarketplaceCategoryModal from "@/components/erp/product/MarketplaceCategoryModal"
import { getCategoryInfoClient } from "@/lib/data/marketplace-categories-client"

interface OfficialCategoryCardProps {
    categoryId?: string | null
    onChange: (categoryId: string) => void
    type?: "product" | "service"
    isEditing: boolean
}

export const OfficialCategoryCard: React.FC<OfficialCategoryCardProps> = ({
    categoryId,
    onChange,
    type = "product",
    isEditing = false,
}) => {
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [categoryPath, setCategoryPath] = useState("")
    const [categoryIconUrl, setCategoryIconUrl] = useState<string | null>(null)

    useEffect(() => {
        let alive = true
        if (!categoryId) {
            setCategoryPath("")
            setCategoryIconUrl(null)
            return
        }
        getCategoryInfoClient(categoryId, type).then((info) => {
            if (!alive) return
            setCategoryPath(info.path || "")
            setCategoryIconUrl(info.iconUrl)
        })
        return () => { alive = false }
    }, [categoryId, type])

    const handleSelect = useCallback((category: { id: string; name: string; path: string; iconUrl?: string | null }) => {
        onChange(category.id)
        setCategoryPath(category.path)
        setCategoryIconUrl(category.iconUrl ?? null)
    }, [onChange])

    const itemLabel = type === "product" ? "produto" : "serviço"

    const categorizadoBadge = categoryPath && (
        <Badge variant="green">
            <span>Categorizado</span>
        </Badge>
    )

    const categoryIcon = categoryIconUrl ? (
        <img
            src={categoryIconUrl}
            alt={categoryPath || "Categoria"}
            className="w-full h-full object-contain p-1"
        />
    ) : (
        <Package className="w-5 h-5 text-brand-inactive-text dark:text-dark-body" />
    )

    return (
        <>
            <SidebarCard
                title="Categoria Oficial"
                headerRight={categorizadoBadge}
                hasSeparator
                hasTopStrip
            >
                {isEditing ? (
                    <>
                        <p className="text-sm text-brand-inactive-text dark:text-dark-body mt-2 mb-4">
                            Selecione onde seu {itemLabel} será exibido na árvore de categorias.
                        </p>
                        <ListItem
                            icon={categoryIcon}
                            title={categoryPath || "Selecionar categoria..."}
                            description={categoryPath ? "Clique para alterar" : "Clique para selecionar"}
                            onClick={() => setIsModalOpen(true)}
                            showChevron
                            wrapRight={false}
                            className="px-4 py-3"
                        />
                    </>
                ) : (
                    <ListItem
                        icon={categoryIcon}
                        title={categoryPath || "Nenhuma categoria oficial selecionada."}
                        wrapRight={false}
                        className="px-4 py-3"
                    />
                )}
            </SidebarCard>

            <MarketplaceCategoryModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSelect={handleSelect}
                type={type}
            />
        </>
    )
}
