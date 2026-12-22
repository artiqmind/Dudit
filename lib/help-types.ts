export interface HelpArticleSummary {
    id: string
    title: string
    description: string
    slug: string
    category: string
}

export interface HelpArticle extends HelpArticleSummary {
    content: string
}

export interface HelpCategorySummary {
    id: string
    title: string
    icon?: string
    articles: HelpArticleSummary[]
}

export interface HelpCategory {
    id: string
    title: string
    icon?: string
    articles: HelpArticle[]
}
