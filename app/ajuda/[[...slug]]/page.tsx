import React from "react"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { helpCategories, getArticleBySlug, type HelpArticle } from "@/lib/help-data"
import type { HelpCategorySummary, HelpArticleSummary } from "@/lib/help-types"
import { getCategoryMeta } from "@/lib/help-taxonomy"
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld"
import { absoluteAsset } from "@/lib/assets/static-assets"
import HelpCenterLayout from "@/components/help/HelpCenterLayout"
import HelpContent from "@/components/help/HelpContent"
import HelpHome from "@/components/help/HelpHome"
import HelpTOC from "@/components/help/HelpTOC"
import HelpCategoryPage from "@/components/help/HelpCategoryPage"

export const revalidate = 86400 // Cache 24h

type Props = {
    params: Promise<{ slug?: string[] }>
}

export async function generateStaticParams() {
    const paramsList: { slug: string[] }[] = [
        { slug: [] },
    ]

    for (const cat of helpCategories) {
        paramsList.push({ slug: [cat.id] })
        for (const art of cat.articles) {
            paramsList.push({ slug: [cat.id, art.slug] })
        }
    }

    return paramsList
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { slug = [] } = await params

    const isHome = slug.length === 0
    const articleSlug = slug[slug.length - 1]
    const categorySlug = slug.length > 1 ? slug[0] : (slug.length === 1 ? slug[0] : null)

    const category = categorySlug ? helpCategories.find(c => c.id === categorySlug) : null
    const article = articleSlug ? getArticleBySlug(articleSlug) : null

    if (isHome) {
        const title = "Central de Ajuda e Tutoriais"
        const description = "Aprenda a gerenciar suas vendas, controlar estoque, emitir orçamentos e ordens de serviço, e usar seu catálogo online sem comissão na Dudit."
        const canonical = "https://dudit.com.br/ajuda"

        return {
            title,
            description,
            alternates: { canonical },
            openGraph: {
                title,
                description,
                url: canonical,
                siteName: "Dudit",
                locale: "pt_BR",
                type: "website",
                images: [
                    {
                        url: "https://dudit.com.br/og-image.png",
                        width: 1200,
                        height: 630,
                        alt: "Central de Ajuda Dudit",
                    },
                ],
            },
            twitter: {
                card: "summary_large_image",
                title,
                description,
            },
        }
    }

    if (article) {
        const title = `${article.title} | Central de Ajuda Dudit`
        const description = article.description || `Guia passo a passo: ${article.title}. Saiba como configurar e gerenciar na plataforma Dudit.`
        const canonical = `https://dudit.com.br/ajuda/${article.category}/${article.slug}`

        return {
            title,
            description,
            alternates: { canonical },
            openGraph: {
                title,
                description,
                url: canonical,
                siteName: "Dudit",
                locale: "pt_BR",
                type: "article",
                images: [
                    {
                        url: "https://dudit.com.br/og-image.png",
                        width: 1200,
                        height: 630,
                        alt: article.title,
                    },
                ],
            },
            twitter: {
                card: "summary_large_image",
                title,
                description,
            },
        }
    }

    if (category) {
        const title = `${category.title} - Tutoriais e Ajuda`
        const description = getCategoryMeta(category.id).description
        const canonical = `https://dudit.com.br/ajuda/${category.id}`

        return {
            title,
            description,
            alternates: { canonical },
            openGraph: {
                title,
                description,
                url: canonical,
                siteName: "Dudit",
                locale: "pt_BR",
                type: "website",
            },
        }
    }

    return {
        title: "Página não encontrada | Central de Ajuda Dudit",
        robots: { index: false, follow: false },
    }
}

function parseFaqFromMarkdown(content: string) {
    const faqMatch = content.match(/## Perguntas frequentes([\s\S]*?)(?:$|##\s)/i)
    if (!faqMatch) return []

    const faqText = faqMatch[1]
    const questions: { q: string; a: string }[] = []
    const regex = /\*\*(.*?)\*\*\s*\n([\s\S]*?)(?=\*\*|$)/g
    let match

    while ((match = regex.exec(faqText)) !== null) {
        const q = match[1].trim()
        const a = match[2].trim().replace(/\n+/g, " ")
        if (q && a) {
            questions.push({ q, a })
        }
    }

    return questions
}

export default async function HelpCenterPage({ params }: Props) {
    const { slug = [] } = await params

    const isHome = slug.length === 0

    // Categoria quando o primeiro segmento bate com um id de categoria.
    const categoryData = slug.length > 0 ? helpCategories.find(c => c.id === slug[0]) ?? null : null

    let article: HelpArticle | null = null
    let showCategoryPage = false

    if (!isHome) {
        if (slug.length === 1) {
            if (categoryData) {
                // /ajuda/[categoria] -> página de categoria
                showCategoryPage = true
            } else {
                // Compatibilidade: link direto para artigo (/ajuda/[artigo])
                article = getArticleBySlug(slug[0]) || null
            }
        } else {
            // /ajuda/[categoria]/[artigo]
            article = getArticleBySlug(slug[slug.length - 1]) || null
        }
    }

    if (!isHome && !article && !showCategoryPage) {
        notFound()
    }

    // Build Structured Data (JSON-LD)
    const jsonLdElements: any[] = []

    if (isHome) {
        // BreadcrumbList for Home
        jsonLdElements.push({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: "https://dudit.com.br" },
                { "@type": "ListItem", position: 2, name: "Central de Ajuda", item: "https://dudit.com.br/ajuda" },
            ],
        })

        // CollectionPage
        jsonLdElements.push({
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: "Central de Ajuda e Tutoriais Dudit",
            description: "Guias passo a passo para gerenciar seu negócio, catálogo, PDV e vendas locais.",
            url: "https://dudit.com.br/ajuda",
            publisher: {
                "@type": "Organization",
                name: "Dudit",
                url: "https://dudit.com.br",
                logo: absoluteAsset("/images/Logo.png"),
            },
        })
    } else if (showCategoryPage && categoryData) {
        const meta = getCategoryMeta(categoryData.id)
        const categoryUrl = `https://dudit.com.br/ajuda/${categoryData.id}`

        // BreadcrumbList
        jsonLdElements.push({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: "https://dudit.com.br" },
                { "@type": "ListItem", position: 2, name: "Central de Ajuda", item: "https://dudit.com.br/ajuda" },
                { "@type": "ListItem", position: 3, name: categoryData.title, item: categoryUrl },
            ],
        })

        // CollectionPage da categoria
        jsonLdElements.push({
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: `${categoryData.title} - Central de Ajuda Dudit`,
            description: meta.description,
            url: categoryUrl,
            hasPart: categoryData.articles.map(art => ({
                "@type": "TechArticle",
                headline: art.title,
                url: `https://dudit.com.br/ajuda/${categoryData.id}/${art.slug}`,
            })),
            publisher: {
                "@type": "Organization",
                name: "Dudit",
                url: "https://dudit.com.br",
                logo: absoluteAsset("/images/Logo.png"),
            },
        })
    } else if (article) {
        const canonicalUrl = `https://dudit.com.br/ajuda/${article.category}/${article.slug}`
        const catName = article.category.replace(/-/g, " ")
        const formattedCat = catName.charAt(0).toUpperCase() + catName.slice(1)

        // BreadcrumbList
        jsonLdElements.push({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: "https://dudit.com.br" },
                { "@type": "ListItem", position: 2, name: "Central de Ajuda", item: "https://dudit.com.br/ajuda" },
                { "@type": "ListItem", position: 3, name: formattedCat, item: `https://dudit.com.br/ajuda/${article.category}` },
                { "@type": "ListItem", position: 4, name: article.title, item: canonicalUrl },
            ],
        })

        // Article Schema
        jsonLdElements.push({
            "@context": "https://schema.org",
            "@type": "TechArticle",
            headline: article.title,
            description: article.description || article.title,
            url: canonicalUrl,
            inLanguage: "pt-BR",
            publisher: {
                "@type": "Organization",
                name: "Dudit",
                url: "https://dudit.com.br",
                logo: absoluteAsset("/images/Logo.png"),
            },
            author: {
                "@type": "Organization",
                name: "Equipe Dudit",
                url: "https://dudit.com.br",
            },
        })

        // Parse FAQs if present
        const parsedFaqs = parseFaqFromMarkdown(article.content)
        if (parsedFaqs.length > 0) {
            jsonLdElements.push({
                "@context": "https://schema.org",
                "@type": "FAQPage",
                mainEntity: parsedFaqs.map(faq => ({
                    "@type": "Question",
                    name: faq.q,
                    acceptedAnswer: {
                        "@type": "Answer",
                        text: faq.a,
                    },
                })),
            })
        }
    }

    const catalogSummary: HelpCategorySummary[] = helpCategories.map((cat) => ({
        id: cat.id,
        title: cat.title,
        icon: cat.icon,
        articles: cat.articles.map(({ id, title, description, slug, category }) => ({
            id,
            title,
            description,
            slug,
            category,
        })),
    }))

    const categorySummary = categoryData
        ? catalogSummary.find((c) => c.id === categoryData.id) ?? null
        : null

    let prevArticle: HelpArticleSummary | null = null
    let nextArticle: HelpArticleSummary | null = null
    let relatedArticles: HelpArticleSummary[] = []
    let articleCategoryTitle: string | undefined
    let articleCategoryIcon: string | undefined

    if (article) {
        const allSummaries = catalogSummary.flatMap((c) => c.articles)
        const currentIndex = allSummaries.findIndex((a) => a.id === article.id)
        prevArticle = currentIndex > 0 ? allSummaries[currentIndex - 1] : null
        nextArticle = currentIndex >= 0 && currentIndex < allSummaries.length - 1 ? allSummaries[currentIndex + 1] : null
        const artCat = catalogSummary.find((c) => c.id === article.category)
        articleCategoryTitle = artCat?.title
        articleCategoryIcon = artCat?.icon
        relatedArticles = artCat ? artCat.articles.filter((a) => a.id !== article.id).slice(0, 4) : []
    }

    return (
        <>
            {jsonLdElements.map((schema, idx) => (
                <script
                    key={idx}
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(schema) }}
                />
            ))}

            <HelpCenterLayout
                categories={catalogSummary}
                toc={!isHome && article ? <HelpTOC content={article.content} article={article} /> : null}
            >
                {isHome ? (
                    <HelpHome categories={catalogSummary} />
                ) : showCategoryPage && categorySummary ? (
                    <HelpCategoryPage category={categorySummary} />
                ) : (
                    article && (
                        <HelpContent
                            article={article}
                            prevArticle={prevArticle}
                            nextArticle={nextArticle}
                            relatedArticles={relatedArticles}
                            categoryTitle={articleCategoryTitle}
                            categoryIcon={articleCategoryIcon}
                        />
                    )
                )}
            </HelpCenterLayout>
        </>
    )
}
