"use client"

import React, { useState } from "react"
import Link from "next/link"
import { submitFeedbackAction } from "@/app/actions/feedback"
import { getClientFeedbackContext } from "@/lib/utils/client-feedback-context"
import { Button, DefaultModal, FormTextarea } from "@/components/reusable"
import { HelpArticle } from "@/lib/help-data"
import { Check } from "lucide-react"
import { cn } from "@/lib/utils"

type Sentiment = "positive" | "neutral" | "negative"
type FeedbackVariant = "inline" | "sidebar"

const HELP_EMOJIS: { sentiment: Sentiment; emoji: string; label: string }[] = [
    { sentiment: "positive", emoji: "😊", label: "Útil" },
    { sentiment: "neutral", emoji: "😐", label: "Mais ou menos" },
    { sentiment: "negative", emoji: "🙁", label: "Não ajudou" },
]

interface HelpFeedbackProps {
    article: HelpArticle
    variant?: FeedbackVariant
    className?: string
}

/**
 * Widget de feedback do artigo. Usado tanto na barra lateral (TOC) quanto
 * inline no final do conteúdo - garantindo que o mobile também consiga avaliar.
 */
export default function HelpFeedback({ article, variant = "inline", className }: HelpFeedbackProps) {
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [selectedSentiment, setSelectedSentiment] = useState<Sentiment>("positive")
    const [commentText, setCommentText] = useState("")
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [submittedSentiment, setSubmittedSentiment] = useState<Sentiment | null>(null)
    const [authError, setAuthError] = useState(false)

    const openFor = (sentiment: Sentiment) => {
        setAuthError(false)
        setSelectedSentiment(sentiment)
        setCommentText("")
        setIsModalOpen(true)
    }

    const handleSend = async () => {
        setAuthError(false)
        setIsSubmitting(true)

        try {
            const clientContext = getClientFeedbackContext()
            const sentimentLabel =
                selectedSentiment === "positive"
                    ? "Positivo"
                    : selectedSentiment === "neutral"
                        ? "Neutro"
                        : "Negativo"

            const comment = commentText.trim()
            const message = comment
                ? `Artigo ("${article.title}") [${sentimentLabel}]: ${comment}`
                : `Artigo avaliado como ${sentimentLabel}: "${article.title}"`

            const res = await submitFeedbackAction({
                type: "help_article",
                sentiment: selectedSentiment,
                message,
                pageUrl: clientContext.pageUrl,
                metadata: {
                    browser: clientContext.browser,
                    screen: clientContext.screen,
                    app_area: "Central de Ajuda",
                    article_id: article.id,
                    article_title: article.title,
                    article_category: article.category,
                },
            })

            if (res.success) {
                setSubmittedSentiment(selectedSentiment)
                setIsModalOpen(false)
            } else if (res.error?.includes("autenticado")) {
                setAuthError(true)
                setIsModalOpen(false)
            }
        } catch {
            // Silencioso: feedback não deve quebrar a leitura do artigo
        } finally {
            setIsSubmitting(false)
        }
    }

    const prompt =
        selectedSentiment === "positive"
            ? "Que bom que ajudou! Quer deixar algum comentário ou sugestão?"
            : selectedSentiment === "neutral"
                ? "O que achou confuso ou o que poderíamos detalhar melhor?"
                : "Sentimos muito. O que faltou ou não funcionou para você?"

    const successMessage = (
        <div
            className={cn(
                "flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-3 py-2 rounded-xl",
                variant === "inline" && "justify-center text-sm px-4 py-3",
            )}
        >
            <Check className="w-4 h-4" />
            <span>Obrigado pelo seu feedback!</span>
        </div>
    )

    const emojiButtons = (
        <div className={cn("flex gap-2", variant === "inline" && "justify-center gap-3")}>
            {HELP_EMOJIS.map(item => (
                <button
                    key={item.sentiment}
                    onClick={() => openFor(item.sentiment)}
                    className={cn(
                        "rounded-full border border-gray-100 dark:border-dark-border flex items-center justify-center hover:bg-gray-50 dark:hover:bg-dark-surface transition-all hover:scale-110 active:scale-95 text-xl",
                        variant === "inline" ? "w-12 h-12" : "w-10 h-10",
                    )}
                    title={item.label}
                    aria-label={item.label}
                >
                    {item.emoji}
                </button>
            ))}
        </div>
    )

    const authErrorNote = authError && (
        <p className={cn("text-[11px] text-amber-600 dark:text-amber-400 mt-2", variant === "inline" && "text-center text-xs")}>
            <Link
                href={`/auth/login?redirect=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname : "/ajuda")}`}
                className="underline font-semibold"
            >
                Entrar na conta
            </Link>{" "}
            para enviar feedback.
        </p>
    )

    return (
        <>
            {variant === "sidebar" ? (
                <div className={className}>
                    <p className="text-[13px] text-gray-500 dark:text-dark-body mb-4">Isto foi útil?</p>
                    {submittedSentiment ? successMessage : emojiButtons}
                    {authErrorNote}
                </div>
            ) : (
                <div
                    className={cn(
                        "my-10 rounded-2xl border border-brand-border dark:border-dark-border bg-brand-gray/40 dark:bg-dark-border/20 px-6 py-6",
                        className,
                    )}
                >
                    <div className="flex flex-col items-center gap-4 text-center">
                        <div>
                            <h3 className="text-base font-bold text-brand-dark dark:text-dark-heading">Este artigo foi útil?</h3>
                            <p className="text-sm text-brand-inactive-text dark:text-dark-body mt-1">
                                Sua avaliação nos ajuda a melhorar a Central de Ajuda.
                            </p>
                        </div>
                        {submittedSentiment ? successMessage : emojiButtons}
                        {authErrorNote}
                    </div>
                </div>
            )}

            <DefaultModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title="Este artigo foi útil?"
                maxWidth="sm"
                footer={
                    <div className="flex w-full items-center gap-3 sm:justify-end">
                        <Button onClick={handleSend} disabled={isSubmitting} className="h-11 flex-1 sm:flex-none">
                            {isSubmitting ? "Enviando..." : "Enviar"}
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4 pt-1">
                    <div className="flex items-center justify-center gap-4 py-2">
                        {HELP_EMOJIS.map(item => {
                            const isSelected = selectedSentiment === item.sentiment
                            return (
                                <button
                                    key={item.sentiment}
                                    type="button"
                                    onClick={() => setSelectedSentiment(item.sentiment)}
                                    className={`w-12 h-12 rounded-full border flex items-center justify-center text-2xl transition-all ${isSelected
                                        ? "border-brand-primary bg-brand-primary/10 ring-2 ring-brand-primary scale-110"
                                        : "border-brand-border dark:border-dark-border bg-gray-50/50 dark:bg-dark-surface opacity-60 hover:opacity-100 hover:scale-105"
                                        }`}
                                    title={item.label}
                                >
                                    <span>{item.emoji}</span>
                                </button>
                            )
                        })}
                    </div>

                    <p className="text-xs text-center text-brand-inactive-text dark:text-dark-body">{prompt}</p>

                    <div>
                        <FormTextarea
                            label="Comentário (opcional)"
                            placeholder="Escreva seu comentário aqui se desejar..."
                            value={commentText}
                            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setCommentText(e.target.value)}
                            maxLength={1000}
                            showCharacterCount
                            className="min-h-[85px] text-xs"
                        />
                    </div>
                </div>
            </DefaultModal>
        </>
    )
}
