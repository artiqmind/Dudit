"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import type { HelpCategorySummary } from "@/lib/help-types"
import { getCategoryMeta, getCategorySubGroups, getAreaForCategory, getAreaPrimaryCategorySlug } from "@/lib/help-taxonomy"
import { Badge, Button, Input, ListItem } from "@/components/reusable"
import { ChevronRightIcon, FileIcon, SearchIcon } from "@/lib/icons"
import { SupportModal } from "@/components/support/SupportModal"

const normalizeText = (text: string) =>
    text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

export default function HelpCategoryPage({ category }: { category: HelpCategorySummary }) {
    const [query, setQuery] = useState("")
    const [isSupportOpen, setIsSupportOpen] = useState(false)

    const meta = getCategoryMeta(category.id)
    const area = getAreaForCategory(category.id)
    const subGroups = useMemo(() => getCategorySubGroups(category), [category])

    const trimmed = query.trim()
    const filteredArticles = useMemo(() => {
        if (!trimmed) return null
        const normQuery = normalizeText(trimmed)
        return category.articles.filter(
            article =>
                normalizeText(article.title).includes(normQuery) ||
                normalizeText(article.description || "").includes(normQuery),
        )
    }, [trimmed, category])

    return (
        <>
            <div className="w-full max-w-4xl mx-auto px-6 lg:px-12 py-8 lg:py-12 animate-fade-in">
                {/* Breadcrumbs */}
                <nav className="flex items-center gap-2 text-xs font-medium text-brand-text-inactive dark:text-dark-body mb-6 overflow-x-auto whitespace-nowrap scrollbar-hide">
                    <Link href="/ajuda" className="hover:text-brand-green transition-colors">Central de Ajuda</Link>
                    <ChevronRightIcon size={12} />
                    {area && (
                        <>
                            {getAreaPrimaryCategorySlug(area) ? (
                                <Link href={`/ajuda/${getAreaPrimaryCategorySlug(area)}`} className="hover:text-brand-green transition-colors">
                                    {area.shortTitle}
                                </Link>
                            ) : (
                                <span>{area.shortTitle}</span>
                            )}
                            <ChevronRightIcon size={12} />
                        </>
                    )}
                    <span className="text-brand-dark dark:text-dark-heading font-bold">{category.title}</span>
                </nav>

                {/* Hero da categoria */}
                <header className="mb-8">
                    <div className="flex items-start gap-4">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-3">
                                <h1 className="text-3xl lg:text-4xl font-bold text-brand-dark dark:text-dark-heading">
                                    {category.title}
                                </h1>
                                <Badge variant="gray" icon={null}>
                                    {category.articles.length} {category.articles.length === 1 ? "artigo" : "artigos"}
                                </Badge>
                            </div>
                            <p className="text-base lg:text-lg text-brand-inactive-text dark:text-dark-body leading-relaxed mt-2 max-w-2xl">
                                {meta.description}
                            </p>
                        </div>
                    </div>
                </header>

                {/* Busca dentro da categoria */}
                <div className="mb-10 max-w-xl">
                    <Input
                        variant="full-rounded"
                        placeholder={`Buscar em ${category.title}...`}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        prefix={<SearchIcon size={18} className="text-gray-400 dark:text-dark-body" />}
                        className="w-full"
                    />
                </div>

                {/* Resultado de busca (lista plana) */}
                {filteredArticles ? (
                    filteredArticles.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {filteredArticles.map(article => (
                                <Link
                                    key={article.id}
                                    href={`/ajuda/${category.id}/${article.slug}`}
                                    className="block h-full"
                                >
                                    <ListItem
                                        icon={<FileIcon className="text-brand-green" />}
                                        title={article.title}
                                        description={article.description}
                                        className="px-4 py-3 h-full"
                                        showChevron
                                    />
                                </Link>
                            ))}
                        </div>
                    ) : (
                        <div className="rounded-2xl border border-brand-border dark:border-dark-border bg-brand-gray/40 dark:bg-dark-border/20 px-6 py-12 text-center">
                            <p className="text-base font-semibold text-brand-dark dark:text-dark-heading">
                                Nenhum artigo encontrado para “{trimmed}”
                            </p>
                            <p className="text-sm text-brand-inactive-text dark:text-dark-body mt-1">
                                Tente outra palavra ou fale com o nosso suporte.
                            </p>
                            <Button className="mt-5" onClick={() => setIsSupportOpen(true)}>
                                Falar com suporte
                            </Button>
                        </div>
                    )
                ) : (
                    <div className="space-y-10">
                        {subGroups.map((group, index) => (
                            <section key={group.title ?? `group-${index}`}>
                                {group.title && (
                                    <h2 className="text-sm font-bold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body mb-4">
                                        {group.title}
                                    </h2>
                                )}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {group.articles.map(article => (
                                        <Link
                                            key={article.id}
                                            href={`/ajuda/${category.id}/${article.slug}`}
                                            className="block h-full"
                                        >
                                            <ListItem
                                                icon={<FileIcon className="text-brand-green" />}
                                                title={article.title}
                                                description={article.description}
                                                className="px-4 py-3 h-full"
                                                showChevron
                                            />
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        ))}
                    </div>
                )}

                {/* CTA de suporte */}
                <div className="mt-14 p-6 sm:p-8 rounded-2xl bg-brand-gray/60 dark:bg-dark-border/30 border border-brand-border dark:border-dark-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                    <div className="space-y-1 max-w-xl">
                        <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading">
                            Não encontrou o que procurava?
                        </h3>
                        <p className="text-sm text-brand-inactive-text dark:text-dark-body leading-relaxed">
                            Nossa equipe está pronta para ajudar com dúvidas técnicas ou de uso da plataforma.
                        </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 w-full sm:w-auto">
                        <Button className="w-full sm:w-auto" onClick={() => setIsSupportOpen(true)}>
                            Falar com suporte
                        </Button>
                        <Button asChild variant="outline" className="w-full sm:w-auto">
                            <Link href="/ajuda">Ver todos os tópicos</Link>
                        </Button>
                    </div>
                </div>
            </div>

            <SupportModal isOpen={isSupportOpen} onClose={() => setIsSupportOpen(false)} />
        </>
    )
}
