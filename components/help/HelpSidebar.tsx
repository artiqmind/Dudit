"use client"

import { useId, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import type { HelpCategorySummary, HelpArticleSummary } from "@/lib/help-types"
import { helpAreas, getAreaCategories, getUncoveredCategories, getCategorySubGroups } from "@/lib/help-taxonomy"
import { ChevronDownIcon, ChevronRightIcon, InstagramIcon, TwitterIcon } from "@/lib/icons"
import { cn } from "@/lib/utils"
import { Button } from "@/components/reusable"

interface CategoryGroup {
    id: string
    title: string
    icon: string
    categories: HelpCategorySummary[]
}

const normalizeText = (text: string) =>
    text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

function buildCategoryGroups(categories: HelpCategorySummary[]): CategoryGroup[] {
    const groups: CategoryGroup[] = helpAreas.map(area => ({
        id: area.id,
        title: area.shortTitle,
        icon: area.emoji,
        categories: getAreaCategories(area, categories),
    }))

    const uncovered = getUncoveredCategories(categories)
    if (uncovered.length > 0) {
        groups.push({ id: "outros", title: "Outros", icon: "📁", categories: uncovered })
    }

    return groups
}

const getCategoryEmoji = (id: string) => {
    if (id === "boas-vindas") return "👋"
    if (id === "login-registro") return "🔐"
    if (id === "vendas") return "🛒"
    if (id === "entregas") return "🚚"
    if (id === "financeiro") return "💰"
    if (id === "produtos-estoque") return "📦"
    if (id === "servicos") return "🛠️"
    if (id === "clientes") return "👥"
    if (id === "vitrine-online") return "🛍️"
    if (id === "marketing") return "📢"
    if (id === "integracoes") return "🔌"
    if (id === "assinaturas") return "🔁"
    if (id === "desempenho") return "📊"
    if (id === "configuracoes") return "⚙️"
    if (id === "marketplace") return "🛒"
    if (id === "planos") return "💳"
    return "📁"
}

function ArticleLinks({
    categoryId,
    articles,
    currentSlug,
    indicatorId,
}: {
    categoryId: string
    articles: HelpArticleSummary[]
    currentSlug?: string
    indicatorId: string
}) {
    return (
        <ul className="mt-0.5 space-y-0.5 ml-2">
            {articles.map(article => {
                const isActive = currentSlug === article.slug
                return (
                    <li key={article.id}>
                        <Link
                            href={`/ajuda/${categoryId}/${article.slug}`}
                            className={cn(
                                "flex items-center gap-3 px-3 py-2 rounded-lg text-[12px] transition-all group relative cursor-pointer",
                                isActive
                                    ? "bg-brand-green/10 text-brand-green font-semibold"
                                    : "text-brand-inactive-text dark:text-dark-body hover:bg-brand-gray dark:hover:bg-dark-border/40 hover:text-brand-dark dark:hover:text-dark-heading"
                            )}
                        >
                            {isActive && (
                                <motion.div
                                    layoutId={indicatorId}
                                    className="bg-brand-green w-1 rounded-full self-stretch shrink-0 min-h-4"
                                />
                            )}
                            <span className="flex-1 truncate">{article.title}</span>
                            <ChevronRightIcon
                                size={12}
                                className={cn(
                                    "opacity-0 group-hover:opacity-100 transition-opacity",
                                    isActive ? "text-brand-green" : "text-gray-300 dark:text-dark-border"
                                )}
                            />
                        </Link>
                    </li>
                )
            })}
        </ul>
    )
}

export default function HelpSidebar({
    className,
    searchQuery,
    categories,
}: {
    className?: string,
    searchQuery: string,
    categories: HelpCategorySummary[],
}) {
    const categoryGroups = useMemo(() => buildCategoryGroups(categories), [categories])
    const params = useParams()
    const slugParam = params.slug
    const slugArr = Array.isArray(slugParam) ? slugParam : slugParam ? [slugParam] : []
    const currentCategoryId = slugArr[0]
    const currentSlug = slugArr[slugArr.length - 1]
    const indicatorId = useId()
    const activeGroup = categoryGroups.find(group =>
        group.categories.some(category => category.id === currentCategoryId)
    )

    const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
        if (activeGroup) {
            return Object.fromEntries(categoryGroups.map(group => [group.id, group.id === activeGroup.id]))
        }
        // Na home, abre todos os grupos para facilitar a descoberta.
        return Object.fromEntries(categoryGroups.map(group => [group.id, true]))
    })
    const [openCategories, setOpenCategories] = useState<Record<string, boolean>>(() =>
        currentCategoryId ? { [currentCategoryId]: true } : {}
    )
    // Submenus usados quando um grupo tem uma única categoria (ex.: Marketplace).
    const [openSubGroups, setOpenSubGroups] = useState<Record<string, boolean>>(() => {
        if (!currentSlug) return {}
        const initial: Record<string, boolean> = {}
        for (const category of categories) {
            for (const sub of getCategorySubGroups(category)) {
                if (sub.title && sub.articles.some(article => article.slug === currentSlug)) {
                    initial[`${category.id}::${sub.title}`] = true
                }
            }
        }
        return initial
    })

    const toggleGroup = (id: string) => {
        setOpenGroups(prev => ({ ...prev, [id]: !prev[id] }))
    }

    const toggleCategory = (id: string) => {
        setOpenCategories(prev => ({ ...prev, [id]: !prev[id] }))
    }

    const toggleSubGroup = (key: string) => {
        setOpenSubGroups(prev => ({ ...prev, [key]: !prev[key] }))
    }

    const filterArticles = (articles: HelpArticleSummary[]) => {
        const query = normalizeText(searchQuery.trim())
        if (!query) return articles
        return articles.filter(art =>
            normalizeText(art.title).includes(query) ||
            normalizeText(art.description).includes(query)
        )
    }

    const filteredGroups = categoryGroups.map(group => ({
        ...group,
        categories: group.categories.map(cat => ({
            ...cat,
            articles: filterArticles(cat.articles)
        })).filter(cat => cat.articles.length > 0)
    })).filter(group => group.categories.length > 0)

    const searchActive = searchQuery.length > 0

    return (
        <aside className={cn("flex flex-col h-[calc(100vh-72px)] bg-white dark:bg-dark-surface border-r border-gray-100 dark:border-dark-border overflow-y-auto custom-scrollbar sticky top-[72px]", className)}>
            <nav className="flex-1 px-2 pt-4 pb-8">
                {filteredGroups.map(group => {
                    // Usa a quantidade original de categorias do grupo: durante a busca
                    // não queremos transformar um grupo de várias categorias em "single".
                    const groupDef = categoryGroups.find(item => item.id === group.id)
                    const isSingle = (groupDef?.categories.length ?? group.categories.length) === 1

                    return (
                        <div key={group.id} className="mb-2">
                            <button
                                onClick={() => toggleGroup(group.id)}
                                className={cn(
                                    "w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-bold text-brand-dark dark:text-dark-heading transition-all group cursor-pointer",
                                    "hover:bg-brand-gray dark:hover:bg-dark-border/40 hover:text-brand-dark dark:hover:text-dark-heading"
                                )}
                            >
                                <div className="flex items-center gap-2">
                                    <span className="text-sm">{group.icon}</span>
                                    <span>{group.title}</span>
                                </div>
                                <div className="transition-transform duration-200">
                                    {openGroups[group.id] ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
                                </div>
                            </button>

                            <AnimatePresence initial={false}>
                                {(openGroups[group.id] || searchActive) && (
                                    <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: "auto", opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        transition={{ duration: 0.2 }}
                                        className="overflow-hidden"
                                    >
                                        <div className="ml-2 mt-1 space-y-1">
                                            {isSingle ? (
                                                <SingleCategoryMenu
                                                    category={group.categories[0]}
                                                    currentSlug={currentSlug}
                                                    currentCategoryId={currentCategoryId}
                                                    openSubGroups={openSubGroups}
                                                    toggleSubGroup={toggleSubGroup}
                                                    searchActive={searchActive}
                                                    getCategoryEmoji={getCategoryEmoji}
                                                    indicatorId={indicatorId}
                                                />
                                            ) : (
                                                group.categories.map(category => (
                                                    <div key={category.id}>
                                                        <button
                                                            onClick={() => toggleCategory(category.id)}
                                                            className={cn(
                                                                "w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-semibold transition-all group cursor-pointer",
                                                                currentCategoryId === category.id
                                                                    ? "bg-brand-green/10 text-brand-green dark:bg-brand-green/15 dark:text-brand-green"
                                                                    : "text-brand-dark/80 dark:text-dark-heading/80 hover:bg-brand-gray dark:hover:bg-dark-border/40 hover:text-brand-dark dark:hover:text-dark-heading"
                                                            )}
                                                        >
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-xs">{category.icon || getCategoryEmoji(category.id)}</span>
                                                                <span>{category.title}</span>
                                                            </div>
                                                            <div className="transition-transform duration-200">
                                                                {openCategories[category.id] ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
                                                            </div>
                                                        </button>

                                                        <AnimatePresence initial={false}>
                                                            {(openCategories[category.id] || searchActive) && (
                                                                <motion.div
                                                                    initial={{ height: 0, opacity: 0 }}
                                                                    animate={{ height: "auto", opacity: 1 }}
                                                                    exit={{ height: 0, opacity: 0 }}
                                                                    transition={{ duration: 0.2 }}
                                                                    className="overflow-hidden"
                                                                >
                                                                    <ArticleLinks
                                                                        categoryId={category.id}
                                                                        articles={category.articles}
                                                                        currentSlug={currentSlug}
                                                                        indicatorId={indicatorId}
                                                                    />
                                                                </motion.div>
                                                            )}
                                                        </AnimatePresence>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    )
                })}
            </nav>

            <div className="p-4 mt-auto border-t border-gray-100 dark:border-dark-border">
                <div className="flex items-center justify-center gap-3">
                    <Button
                        variant="outline"
                        className="rounded-full w-10 h-10 p-0 border-gray-200 dark:border-dark-border text-gray-500 dark:text-dark-body hover:text-brand-green dark:hover:text-brand-green hover:border-brand-green dark:hover:border-brand-green transition-all"
                        onClick={() => window.open("https://instagram.com/usedudit", "_blank")}
                    >
                        <InstagramIcon size={18} />
                    </Button>
                    <Button
                        variant="outline"
                        className="rounded-full w-10 h-10 p-0 border-gray-200 dark:border-dark-border text-gray-500 dark:text-dark-body hover:text-brand-green dark:hover:text-brand-green hover:border-brand-green dark:hover:border-brand-green transition-all"
                        onClick={() => window.open("https://x.com/usedudit", "_blank")}
                    >
                        <TwitterIcon size={18} />
                    </Button>
                </div>
            </div>
        </aside>
    )
}

/**
 * Grupo com uma única categoria: em vez de repetir o nome da categoria
 * (ex.: "Comprando na Dudit" dentro de "Comprando na Dudit"), mostra os
 * submenus ou os artigos diretamente com ícones.
 */
function SingleCategoryMenu({
    category,
    currentSlug,
    currentCategoryId,
    openSubGroups,
    toggleSubGroup,
    searchActive,
    getCategoryEmoji,
    indicatorId,
}: {
    category: HelpCategorySummary
    currentSlug?: string
    currentCategoryId?: string
    openSubGroups: Record<string, boolean>
    toggleSubGroup: (key: string) => void
    searchActive: boolean
    getCategoryEmoji: (id: string) => string
    indicatorId: string
}) {
    const subGroups = getCategorySubGroups(category)
    const hasSubGroups = subGroups.some(sub => sub.title !== null)

    if (!hasSubGroups) {
        const only = subGroups[0]
        if (!only) return null
        return (
            <ArticleLinks categoryId={category.id} articles={only.articles} currentSlug={currentSlug} indicatorId={indicatorId} />
        )
    }

    return (
        <div className="space-y-1">
            {subGroups.map(sub => {
                if (!sub.title) return null
                const key = `${category.id}::${sub.title}`
                const isOpen = openSubGroups[key] || searchActive
                return (
                    <div key={key}>
                        <button
                            onClick={() => toggleSubGroup(key)}
                            className={cn(
                                "w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-semibold transition-all group cursor-pointer",
                                currentCategoryId === category.id
                                    ? "text-brand-dark dark:text-dark-heading"
                                    : "text-brand-dark/80 dark:text-dark-heading/80",
                                "hover:bg-brand-gray dark:hover:bg-dark-border/40 hover:text-brand-dark dark:hover:text-dark-heading"
                            )}
                        >
                            <div className="flex items-center gap-2">
                                <span className="text-xs">{getCategoryEmoji(category.id)}</span>
                                <span>{sub.title}</span>
                            </div>
                            <div className="transition-transform duration-200">
                                {isOpen ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
                            </div>
                        </button>

                        <AnimatePresence initial={false}>
                            {isOpen && (
                                <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.2 }}
                                    className="overflow-hidden"
                                >
                                    <ArticleLinks
                                        categoryId={category.id}
                                        articles={sub.articles}
                                        currentSlug={currentSlug}
                                        indicatorId={indicatorId}
                                    />
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )
            })}

            <Link
                href={`/ajuda/${category.id}`}
                className="flex items-center gap-1 px-3 py-2 text-[11px] font-semibold text-brand-green hover:underline"
            >
                <span className="text-xs">{getCategoryEmoji(category.id)}</span>
                Ver todos os artigos
            </Link>
        </div>
    )
}
