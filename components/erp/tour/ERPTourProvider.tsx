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
  if (typeof document === "undefined") return false
  return Boolean(
    document.querySelector(
      '[role="dialog"][data-state="open"], [data-radix-dialog-content]',
    ),
  )
}

export function ERPTourProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { partnerId, businessInfo: rawBusinessInfo, role } = usePermissions()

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

      setActivePlan(plan)
      setCurrentIndex(0)
    },
    [partnerId, currentMode, getMergedState, persistProgress],
  )

  const finishTour = useCallback(() => {
    if (activePlan) {
      persistProgress(activePlan, true)
    }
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

    // Não interrompe fluxos de criação/edição/visualização de entidade
    const hasEntityParam =
      searchParams.has("create") ||
      searchParams.has("edit") ||
      searchParams.has("view") ||
      searchParams.has("duplicate")
    if (hasEntityParam) return

    const checkKey = `${partnerId}:${currentMode}`
    if (autoCheckedKeyRef.current === checkKey) return

    const timer = window.setTimeout(() => {
      if (hasBlockingDialogOpen()) return
      const targets = collectAvailableTourTargets()
      if (targets.length === 0) return

      autoCheckedKeyRef.current = checkKey
      startTour("auto")
    }, 750)

    return () => window.clearTimeout(timer)
  }, [partnerId, role, pathname, searchParams, currentMode, startTour])

  // Fecha o tour se o usuário navegar para o PDV
  useEffect(() => {
    if (pathname === "/erp/pdv" && activePlan) {
      setActivePlan(null)
    }
  }, [pathname, activePlan])

  const contextValue = useMemo<ERPTourContextValue>(
    () => ({
      startTour,
      skipTour,
      isTourOpen: Boolean(activePlan),
    }),
    [startTour, skipTour, activePlan],
  )

  return (
    <ERPTourContext.Provider value={contextValue}>
      {children}
      <ERPTourOverlay
        isOpen={Boolean(activePlan && activePlan.steps.length > 0)}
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
