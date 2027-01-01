"use client"

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { usePermissions } from "@/lib/permission-context"
import {
  normalizeBusinessInfo,
  readTourState,
  type PartnerTourState,
} from "@/lib/business-info"
import {
  computeTourPlan,
  getTourStorageKey,
  mergeTourStates,
  toCanonicalTourMode,
  type TourPlan,
} from "@/lib/erp/tour-steps"
import { savePartnerTourStateAction } from "@/app/actions/erp/tour"
import { hasOpenModalLayers, useHasOpenModalLayer } from "@/lib/modal-stack"
import { ERPTourOverlay } from "./ERPTourOverlay"

interface ERPTourContextValue {
  /** Inicia o tour manualmente (`"full"` mostra todos os itens do modo atual) */
  startTour: (variant?: "auto" | "full") => void
  /** Fecha/pula o tour ativo */
  skipTour: () => void
  isTourOpen: boolean
}

const ERPTourContext = createContext<ERPTourContextValue>({
  startTour: () => {},
  skipTour: () => {},
  isTourOpen: false,
})

export function useERPTour() {
  return useContext(ERPTourContext)
}

function readLocalTourState(partnerId: string): PartnerTourState | null {
  if (typeof window === "undefined" || !partnerId) return null
  try {
    const raw = window.localStorage.getItem(getTourStorageKey(partnerId))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return readTourState({ tourState: parsed })
  } catch {
    return null
  }
}

function writeLocalTourState(partnerId: string, state: PartnerTourState) {
  if (typeof window === "undefined" || !partnerId) return
  try {
    window.localStorage.setItem(getTourStorageKey(partnerId), JSON.stringify(state))
  } catch {
    // ignore storage quota / private mode errors
  }
}

function collectAvailableTourTargets(): string[] {
  if (typeof document === "undefined") return []
  const nodes = document.querySelectorAll<HTMLElement>("[data-tour]")
  const ids = new Set<string>()
  nodes.forEach((node) => {
    const id = node.getAttribute("data-tour")
    if (id) ids.add(id)
  })
  return Array.from(ids)
}

function hasBlockingDialogOpen(): boolean {
  if (hasOpenModalLayers()) return true
  if (typeof document === "undefined") return false
  return Boolean(
    document.querySelector(
      '[role="dialog"][data-state="open"], [data-radix-dialog-content], [data-onboarding-wizard="open"]',
    ),
  )
}

function isErpPageLoading(): boolean {
  if (typeof document === "undefined") return false
  return Boolean(document.querySelector('[data-erp-page-loading="true"]'))
}

export function ERPTourProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { partnerId, businessInfo: rawBusinessInfo, role } = usePermissions()
  const hasOpenModalLayer = useHasOpenModalLayer()

  const normalizedBusinessInfo = useMemo(
    () => normalizeBusinessInfo(rawBusinessInfo),
    [rawBusinessInfo],
  )
  const currentMode = toCanonicalTourMode(normalizedBusinessInfo.mode)
  const serverTourState = useMemo(
    () => readTourState(rawBusinessInfo),
    [rawBusinessInfo],
  )

  const [activePlan, setActivePlan] = useState<TourPlan | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const autoCheckedKeyRef = useRef<string | null>(null)
  const activePlanSourceRef = useRef<"auto" | "full" | null>(null)

  const getMergedState = useCallback((): PartnerTourState => {
    const localState = readLocalTourState(partnerId)
    return mergeTourStates(serverTourState, localState)
  }, [partnerId, serverTourState])

  const persistProgress = useCallback(
    (plan: TourPlan, markAllCurrentTargetsSeen: boolean) => {
      if (!partnerId) return
      const existing = getMergedState()
      const currentTargets = markAllCurrentTargetsSeen
        ? collectAvailableTourTargets()
        : []

      const newStepIds = [
        ...plan.steps.map((s) => s.id),
        ...currentTargets.filter((id) => id.startsWith("nav-") || id === "header-store"),
      ]

      const nextState = mergeTourStates(existing, {
        seenStepIds: newStepIds,
        completedModes: [plan.mode],
        updatedAt: new Date().toISOString(),
      })

      // Persistência imediata no localStorage (zero flash) + sync silencioso no banco
      writeLocalTourState(partnerId, nextState)
      void savePartnerTourStateAction(partnerId, {
        seenStepIds: nextState.seenStepIds,
        completedModes: nextState.completedModes,
      })
    },
    [partnerId, getMergedState],
  )

  const startTour = useCallback(
    (variant: "auto" | "full" = "full") => {
      if (typeof window === "undefined" || !partnerId) return
      if (hasBlockingDialogOpen()) return
      const targets = collectAvailableTourTargets()
      if (targets.length === 0) return

      const isMobile = window.innerWidth < 768
      const mergedState = getMergedState()

      const plan = computeTourPlan({
        mode: currentMode,
        availableTargetIds: targets,
        tourState: mergedState,
        isMobile,
        forceFull: variant === "full",
      })

      if (plan.steps.length === 0) {
        // Se mudou de modo mas já viu todos os itens desse modo (ex: voltou para um modo mais simples),
        // marca o modo como concluído silenciosamente para não reavaliar toda vez.
        if (
          variant === "auto" &&
          !mergedState.completedModes.map(toCanonicalTourMode).includes(currentMode)
        ) {
          persistProgress(plan, true)
        }
        return
      }

      activePlanSourceRef.current = variant
      setActivePlan(plan)
      setCurrentIndex(0)
    },
    [partnerId, currentMode, getMergedState, persistProgress],
  )

  const finishTour = useCallback(() => {
    if (activePlan) {
      persistProgress(activePlan, true)
    }
    activePlanSourceRef.current = null
    setActivePlan(null)
    setCurrentIndex(0)
  }, [activePlan, persistProgress])

  const skipTour = useCallback(() => {
    finishTour()
  }, [finishTour])

  const handleNext = useCallback(() => {
    if (!activePlan) return
    if (currentIndex + 1 >= activePlan.steps.length) {
      finishTour()
    } else {
      setCurrentIndex((prev) => prev + 1)
    }
  }, [activePlan, currentIndex, finishTour])

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => Math.max(0, prev - 1))
  }, [])

  // Disparo automático na primeira visita ou após trocar de modo (Vitrine / Gestão)
  useEffect(() => {
    if (!partnerId) return
    if (role === "DELIVERY") return
    if (!pathname || pathname === "/erp/pdv") return
    if (hasOpenModalLayer) return

    // Não interrompe fluxos de criação/edição/visualização de entidade
    const hasEntityParam =
      searchParams.has("create") ||
      searchParams.has("edit") ||
      searchParams.has("view") ||
      searchParams.has("duplicate")
    if (hasEntityParam) return

    const checkKey = `${partnerId}:${currentMode}`
    if (autoCheckedKeyRef.current === checkKey) return

    let cancelled = false
    let timerId: number | null = null

    const attemptAutoStart = () => {
      if (cancelled) return
      if (hasBlockingDialogOpen()) return

      // Aguarda o conteúdo principal da página sair do skeleton de Suspense
      // (ex: /erp/inicio pode abrir automaticamente o Guia de configuração assim que carregar).
      if (isErpPageLoading()) {
        timerId = window.setTimeout(attemptAutoStart, 400)
        return
      }

      const targets = collectAvailableTourTargets()
      if (targets.length === 0) return

      autoCheckedKeyRef.current = checkKey
      startTour("auto")
    }

    timerId = window.setTimeout(attemptAutoStart, 750)

    return () => {
      cancelled = true
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [partnerId, role, pathname, searchParams, currentMode, hasOpenModalLayer, startTour])

  // Nunca sobrepor o tour a modais/guias abertos (ex: Guia de configuração).
  // Se um modal abrir enquanto o tour estava ativo, fecha o tour imediatamente;
  // se foi disparo automático, permite reavaliar após o modal fechar (com a sidebar já atualizada).
  useEffect(() => {
    if (!hasOpenModalLayer || !activePlan) return
    if (activePlanSourceRef.current === "auto") {
      autoCheckedKeyRef.current = null
    }
    activePlanSourceRef.current = null
    setActivePlan(null)
    setCurrentIndex(0)
  }, [hasOpenModalLayer, activePlan])

  // Fecha o tour se o usuário navegar para o PDV
  useEffect(() => {
    if (pathname === "/erp/pdv" && activePlan) {
      activePlanSourceRef.current = null
      setActivePlan(null)
    }
  }, [pathname, activePlan])

  const contextValue = useMemo<ERPTourContextValue>(
    () => ({
      startTour,
      skipTour,
      isTourOpen: Boolean(activePlan && !hasOpenModalLayer),
    }),
    [startTour, skipTour, activePlan, hasOpenModalLayer],
  )

  return (
    <ERPTourContext.Provider value={contextValue}>
      {children}
      <ERPTourOverlay
        isOpen={Boolean(activePlan && activePlan.steps.length > 0 && !hasOpenModalLayer)}
        steps={activePlan?.steps || []}
        currentIndex={currentIndex}
        badgeLabel={activePlan?.badgeLabel || ""}
        isModeUpgradeTour={Boolean(activePlan?.isModeUpgradeTour)}
        onNext={handleNext}
        onPrev={handlePrev}
        onSkip={skipTour}
        onComplete={finishTour}
      />
    </ERPTourContext.Provider>
  )
}
