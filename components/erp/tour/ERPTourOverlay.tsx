"use client"

import React, { useEffect, useState, useCallback, useLayoutEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import {
  MenuIcon,
  HomeIcon,
  GridIcon,
  ShoppingCartIcon,
  ChartIcon,
  Package,
  WrenchIcon,
  Users,
  MoneyIcon,
  MegaphoneIcon,
  RepeatIcon,
  SettingsIcon,
  StoreIcon,
  SparklesIcon,
  ArrowRightIcon,
  ArrowLeftIcon,
  XIcon,
  CheckIcon,
} from "@/lib/icons"
import { Button } from "@/components/reusable"
import { cn } from "@/lib/utils"
import type { ERPTourStep, TourStepIconKey } from "@/lib/erp/tour-steps"

interface TargetRect {
  top: number
  left: number
  width: number
  height: number
}

interface ERPTourOverlayProps {
  isOpen: boolean
  steps: ERPTourStep[]
  currentIndex: number
  badgeLabel: string
  isModeUpgradeTour: boolean
  onNext: () => void
  onPrev: () => void
  onSkip: () => void
  onComplete: () => void
}

const ICON_MAP: Record<TourStepIconKey, React.ComponentType<{ className?: string }>> = {
  menu: MenuIcon,
  inicio: HomeIcon,
  dashboard: GridIcon,
  vendas: ShoppingCartIcon,
  desempenho: ChartIcon,
  produtos: Package,
  servicos: WrenchIcon,
  clientes: Users,
  financeiro: MoneyIcon,
  marketing: MegaphoneIcon,
  assinaturas: RepeatIcon,
  configuracoes: SettingsIcon,
  store: StoreIcon,
}

const SPOTLIGHT_PADDING = 6
const CARD_GAP = 16
const VIEWPORT_MARGIN = 16
const CARD_MAX_WIDTH = 340

function isElementVisible(el: HTMLElement | null): boolean {
  if (!el) return false
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return false
  const style = window.getComputedStyle(el)
  return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0"
}

export function ERPTourOverlay({
  isOpen,
  steps,
  currentIndex,
  badgeLabel,
  isModeUpgradeTour,
  onNext,
  onPrev,
  onSkip,
  onComplete,
}: ERPTourOverlayProps) {
  const [mounted, setMounted] = useState(false)
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null)
  const [viewport, setViewport] = useState({ width: 1280, height: 800 })
  const cardRef = useRef<HTMLDivElement>(null)
  const [cardHeight, setCardHeight] = useState(240)

  const currentStep = steps[currentIndex]
  const isFirst = currentIndex === 0
  const isLast = currentIndex === steps.length - 1
  const isMobileViewport = viewport.width < 768

  useEffect(() => {
    setMounted(true)
  }, [])

  const measureTarget = useCallback(() => {
    if (typeof window === "undefined") return
    setViewport({ width: window.innerWidth, height: window.innerHeight })

    if (!isOpen || !currentStep) {
      setTargetRect(null)
      return
    }

    const el = document.querySelector<HTMLElement>(`[data-tour="${currentStep.targetId}"]`)
    if (!el || !isElementVisible(el)) {
      setTargetRect(null)
      return
    }

    const rect = el.getBoundingClientRect()
    setTargetRect({
      top: Math.max(0, rect.top - SPOTLIGHT_PADDING),
      left: Math.max(0, rect.left - SPOTLIGHT_PADDING),
      width: rect.width + SPOTLIGHT_PADDING * 2,
      height: rect.height + SPOTLIGHT_PADDING * 2,
    })
  }, [isOpen, currentStep])

  // Faz scroll suave no elemento alvo (ex: item mais embaixo na sidebar) e mede a posição
  useEffect(() => {
    if (!isOpen || !currentStep) return

    const el = document.querySelector<HTMLElement>(`[data-tour="${currentStep.targetId}"]`)
    if (el && isElementVisible(el)) {
      try {
        el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" })
      } catch {
        // ignore
      }
    }

    measureTarget()
    const raf1 = requestAnimationFrame(measureTarget)
    const timer = window.setTimeout(measureTarget, 260)

    window.addEventListener("resize", measureTarget)
    window.addEventListener("scroll", measureTarget, true)

    return () => {
      cancelAnimationFrame(raf1)
      window.clearTimeout(timer)
      window.removeEventListener("resize", measureTarget)
      window.removeEventListener("scroll", measureTarget, true)
    }
  }, [isOpen, currentStep, measureTarget])

  // Mede a altura real do card para evitar corte na borda inferior da tela
  useLayoutEffect(() => {
    if (cardRef.current) {
      const h = cardRef.current.getBoundingClientRect().height
      if (h > 0) setCardHeight(h)
    }
  }, [currentIndex, isOpen, isMobileViewport])

  // Atalhos de teclado: Esc (pular), Setas / Enter (navegar)
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        onSkip()
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault()
        if (isLast) onComplete()
        else onNext()
      } else if (e.key === "ArrowLeft") {
        e.preventDefault()
        if (!isFirst) onPrev()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isOpen, isFirst, isLast, onNext, onPrev, onSkip, onComplete])

  if (!mounted || !isOpen || !currentStep) return null

  const StepIcon = ICON_MAP[currentStep.icon] || SparklesIcon
  const progressPercent = ((currentIndex + 1) / Math.max(steps.length, 1)) * 100

  // Calcula posicionamento do card no desktop (ou mobile quando há alvo visível no header)
  const computeCardStyle = (): React.CSSProperties => {
    // Mobile sem alvo visível (ex: itens do menu que ficam dentro do drawer):
    // dock elegante e compacto na parte inferior
    if (isMobileViewport && !targetRect) {
      return {
        position: "fixed",
        left: VIEWPORT_MARGIN,
        right: VIEWPORT_MARGIN,
        bottom: `calc(${VIEWPORT_MARGIN}px + env(safe-area-inset-bottom, 0px))`,
        width: "auto",
      }
    }

    // Mobile com alvo visível no topo (ex: botão do menu no header)
    if (isMobileViewport && targetRect) {
      const top = Math.min(
        targetRect.top + targetRect.height + CARD_GAP,
        viewport.height - cardHeight - VIEWPORT_MARGIN,
      )
      return {
        position: "fixed",
        left: VIEWPORT_MARGIN,
        right: VIEWPORT_MARGIN,
        top: Math.max(VIEWPORT_MARGIN, top),
        width: "auto",
      }
    }

    // Desktop sem alvo encontrado (fallback centralizado)
    if (!targetRect) {
      return {
        position: "fixed",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        width: CARD_MAX_WIDTH,
      }
    }

    const placement = currentStep.placement || "right"
    const cardW = Math.min(CARD_MAX_WIDTH, viewport.width - VIEWPORT_MARGIN * 2)

    if (placement === "bottom") {
      const idealLeft = targetRect.left
      const clampedLeft = Math.max(
        VIEWPORT_MARGIN,
        Math.min(idealLeft, viewport.width - cardW - VIEWPORT_MARGIN),
      )
      const idealTop = targetRect.top + targetRect.height + CARD_GAP
      const clampedTop = Math.max(
        VIEWPORT_MARGIN,
        Math.min(idealTop, viewport.height - cardHeight - VIEWPORT_MARGIN),
      )
      return {
        position: "fixed",
        top: clampedTop,
        left: clampedLeft,
        width: cardW,
      }
    }

    // Padrão desktop: à direita do item da sidebar
    const idealLeft = targetRect.left + targetRect.width + CARD_GAP
    const fitsRight = idealLeft + cardW + VIEWPORT_MARGIN <= viewport.width
    const left = fitsRight
      ? idealLeft
      : Math.max(VIEWPORT_MARGIN, targetRect.left - cardW - CARD_GAP)

    const idealTop = targetRect.top + targetRect.height / 2 - cardHeight / 2
    const clampedTop = Math.max(
      VIEWPORT_MARGIN,
      Math.min(idealTop, viewport.height - cardHeight - VIEWPORT_MARGIN),
    )

    return {
      position: "fixed",
      top: clampedTop,
      left,
      width: cardW,
    }
  }

  const cardStyle = computeCardStyle()

  const content = (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[200]"
          role="dialog"
          aria-modal="true"
          aria-label={`Tour pelo painel: ${currentStep.title}`}
        >
          {/* Backdrop: quando há spotlight, o próprio spotlight faz o recorte escuro ao redor */}
          {targetRect ? (
            <>
              {/* Camada transparente que bloqueia cliques acidentais fora do card */}
              <div className="fixed inset-0" aria-hidden="true" />
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={{
                  opacity: 1,
                  top: targetRect.top,
                  left: targetRect.left,
                  width: targetRect.width,
                  height: targetRect.height,
                }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 360, damping: 32 }}
                className="fixed rounded-xl pointer-events-none ring-2 ring-brand-green"
                style={{
                  boxShadow: "0 0 0 9999px rgba(10, 15, 24, 0.62)",
                }}
              />
            </>
          ) : (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1.5px]"
            />
          )}

          {/* Card flutuante do Tour */}
          <motion.div
            ref={cardRef}
            key={currentStep.id}
            initial={{ opacity: 0, y: isMobileViewport ? 16 : 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            style={cardStyle}
            className={cn(
              "z-[201] overflow-hidden rounded-2xl border shadow-2xl",
              "bg-white dark:bg-dark-surface",
              "border-brand-border dark:border-dark-border",
              "text-brand-dark dark:text-dark-heading",
            )}
          >
            {/* Barra de progresso fina no topo */}
            <div className="h-1 w-full bg-brand-gray dark:bg-dark-border/60 overflow-hidden">
              <motion.div
                className="h-full bg-brand-green"
                initial={false}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.25, ease: "easeOut" }}
              />
            </div>

            <div className="p-4 sm:p-5">
              {/* Linha superior: Badge de contexto + contador + fechar */}
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold truncate",
                      isModeUpgradeTour || currentStep.isNewFeature
                        ? "bg-brand-green/15 text-brand-green"
                        : "bg-brand-gray dark:bg-dark-border/70 text-brand-inactive-text dark:text-dark-body",
                    )}
                  >
                    {(isModeUpgradeTour || currentStep.isNewFeature) && (
                      <SparklesIcon className="w-3 h-3 shrink-0" />
                    )}
                    <span className="truncate">{badgeLabel}</span>
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-medium text-brand-inactive-text dark:text-dark-body tabular-nums">
                    {currentIndex + 1} de {steps.length}
                  </span>
                  <button
                    type="button"
                    onClick={onSkip}
                    aria-label="Pular tour"
                    title="Pular tour (Esc)"
                    className="p-1 -mr-1 rounded-lg text-brand-inactive-text hover:text-brand-dark dark:hover:text-white hover:bg-brand-gray dark:hover:bg-dark-border/50 transition-colors cursor-pointer"
                  >
                    <XIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Cabeçalho do passo: Ícone + Título */}
              <div className="flex items-start gap-3 mb-2">
                <div className="w-9 h-9 rounded-xl bg-brand-green/12 text-brand-green flex items-center justify-center shrink-0 mt-0.5">
                  <StepIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[15px] font-bold leading-snug text-brand-dark dark:text-white">
                    {currentStep.title}
                  </h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-brand-inactive-text dark:text-dark-body">
                    {currentStep.description}
                  </p>
                </div>
              </div>

              {/* Pílulas rápidas dos sub-itens (quando houver) */}
              {currentStep.highlights && currentStep.highlights.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3 pl-12">
                  {currentStep.highlights.map((chip) => (
                    <span
                      key={chip}
                      className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-brand-gray/80 dark:bg-dark-background/80 text-brand-dark/80 dark:text-dark-body border border-brand-border/60 dark:border-dark-border"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              )}

              {/* Rodapé: Pular | Voltar + Próximo / Concluir */}
              <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-brand-border/70 dark:border-dark-border">
                <button
                  type="button"
                  onClick={onSkip}
                  className="text-xs font-medium text-brand-inactive-text hover:text-brand-dark dark:text-dark-body dark:hover:text-white transition-colors px-1.5 py-1 rounded-md cursor-pointer"
                >
                  Pular
                </button>

                <div className="flex items-center gap-2">
                  {!isFirst && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onPrev}
                      className="h-8 px-3 text-xs gap-1"
                    >
                      <ArrowLeftIcon className="w-3.5 h-3.5" />
                      <span>Voltar</span>
                    </Button>
                  )}

                  {isLast ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={onComplete}
                      className="h-8 px-3.5 text-xs gap-1.5"
                    >
                      <CheckIcon className="w-3.5 h-3.5" />
                      <span>Entendi!</span>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={onNext}
                      className="h-8 px-3.5 text-xs gap-1"
                    >
                      <span>Próximo</span>
                      <ArrowRightIcon className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )

  return createPortal(content, document.body)
}
