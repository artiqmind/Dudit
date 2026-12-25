"use client"

import type React from "react"
import {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  memo,
} from "react"
import {
  Crop,
  SlidersHorizontal,
  Sparkles,
  RotateCcw,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Maximize2,
  Eye,
  Sun,
  Contrast,
  Droplets,
  Thermometer,
  ZoomIn,
  ZoomOut,
  Undo2,
} from "lucide-react"

import DefaultModal from "@/components/reusable/DefaultModal"
import { Button } from "@/components/reusable"
import { useMediaQuery } from "@/components/erp/hooks"
import { UploadIcon } from "@/lib/icons"
import { isGifFile } from "@/lib/security/file-validator"
import { cn } from "@/lib/utils"
import {
  type PhotoAdjustments,
  type BackgroundFill,
  type CropRect,
  DEFAULT_ADJUSTMENTS,
  PHOTO_PRESETS,
  ASPECT_RATIO_OPTIONS,
  BACKGROUND_FILL_COLORS,
  buildCssFilter,
  getWarmthOverlayStyle,
  adjustmentsEqual,
  findMatchingPreset,
  computeCropForAspectRatio,
  exportEditedPhoto,
} from "@/lib/utils/photo-editor"

interface Props {
  isOpen: boolean
  onClose: () => void
  onConfirm?: (img: string) => void
  onCropComplete?: (img: string) => void
  imageFile?: File | null
  imageSrc?: string | null
  aspectRatio?: number
}

type EditorTab = "crop" | "filters" | "adjust"
type DragType =
  | "move-img"
  | "nw"
  | "ne"
  | "sw"
  | "se"
  | "n"
  | "s"
  | "e"
  | "w"
  | ""

const MIN_ZOOM = 0.4
const MAX_ZOOM = 5
const MIN_CROP = 50
const INERTIA = 0.9

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundImage:
    "linear-gradient(45deg, rgba(156,163,175,0.22) 25%, transparent 25%), linear-gradient(-45deg, rgba(156,163,175,0.22) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(156,163,175,0.22) 75%), linear-gradient(-45deg, transparent 75%, rgba(156,163,175,0.22) 75%)",
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
}

const BACKGROUND_OPTIONS: {
  id: BackgroundFill
  label: string
  swatchClass?: string
}[] = [
  { id: "white", label: "Branco", swatchClass: "bg-white border-gray-300" },
  { id: "gray", label: "Cinza", swatchClass: "bg-gray-200 border-gray-300" },
  { id: "black", label: "Preto", swatchClass: "bg-gray-900 border-gray-700" },
  { id: "transparent", label: "Transparente" },
]

interface EditorSliderProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  defaultValue?: number
  formatValue?: (val: number) => string
  icon?: React.ReactNode
  onChange: (val: number) => void
}

const EditorSlider: React.FC<EditorSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  defaultValue = 0,
  formatValue,
  icon,
  onChange,
}) => {
  const isModified = value !== defaultValue
  const displayValue = formatValue
    ? formatValue(value)
    : `${value > 0 ? "+" : ""}${value}`

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 font-medium text-brand-dark dark:text-dark-heading">
          {icon}
          {label}
        </span>
        <button
          type="button"
          onClick={() => onChange(defaultValue)}
          title={isModified ? "Clique para zerar" : undefined}
          className={cn(
            "tabular-nums font-semibold px-1.5 py-0.5 rounded-md transition-colors",
            isModified
              ? "text-brand-green bg-brand-green/10 hover:bg-brand-green/20 cursor-pointer"
              : "text-brand-inactive-text dark:text-dark-body cursor-default"
          )}
        >
          {displayValue}
        </button>
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 rounded-full appearance-none bg-gray-200 dark:bg-dark-border accent-brand-green cursor-pointer"
      />
    </div>
  )
}

const ImageCropperModal = memo(({
  isOpen,
  onClose,
  onConfirm,
  onCropComplete,
  imageFile,
  imageSrc: imageSrcProp,
  aspectRatio,
}: Props) => {
  const isDesktop = useMediaQuery("(min-width: 1024px)")
  const isWideCrop = !!aspectRatio && aspectRatio > 1.35
  const useSideBySide = isDesktop && !isWideCrop

  const SIZE = isDesktop ? (isWideCrop ? 640 : 400) : 320
  const cropperWidth = SIZE
  const cropperHeight = isWideCrop
    ? Math.max(120, Math.round(SIZE / aspectRatio))
    : SIZE

  const containerRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const rafRef = useRef<number>(0)
  const inertiaRef = useRef<number>(0)
  const velocity = useRef({ x: 0, y: 0 })

  const activePointers = useRef(new Map<number, { x: number; y: number }>())
  const pinchState = useRef({ active: false, startDist: 0, startZoom: 1 })

  const drag = useRef({
    active: false,
    type: "" as DragType,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    initialPos: { x: 0, y: 0 },
    initialCrop: { x: 0, y: 0, width: 400, height: 400 },
  })

  const [activeTab, setActiveTab] = useState<EditorTab>("crop")
  const [imageSrc, setImageSrc] = useState("")
  const [imageBaseSize, setImageBaseSize] = useState<{
    width: number
    height: number
  } | null>(null)

  const [zoom, setZoom] = useState(1)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom

  const [rotation, setRotation] = useState(0)
  const [straighten, setStraighten] = useState(0)
  const [flipX, setFlipX] = useState(false)
  const [flipY, setFlipY] = useState(false)
  const [selectedRatio, setSelectedRatio] = useState<number | null>(
    aspectRatio ?? null
  )
  const [backgroundFill, setBackgroundFill] = useState<BackgroundFill>("white")
  const [adjustments, setAdjustments] =
    useState<PhotoAdjustments>(DEFAULT_ADJUSTMENTS)

  const [isInteracting, setIsInteracting] = useState(false)
  const [isComparing, setIsComparing] = useState(false)

  const [imagePos, setImagePos] = useState({ x: 0, y: 0 })
  const imagePosRef = useRef(imagePos)
  imagePosRef.current = imagePos

  const [crop, setCrop] = useState<CropRect>({
    x: 0,
    y: 0,
    width: cropperWidth,
    height: cropperHeight,
  })
  const cropRef = useRef(crop)
  cropRef.current = crop

  const effectiveRatio = aspectRatio ?? selectedRatio
  const effectiveRatioRef = useRef(effectiveRatio)
  effectiveRatioRef.current = effectiveRatio

  const totalRotation = rotation + straighten

  const clampPan = useCallback(
    (pos: { x: number; y: number }, currentZoom: number) => {
      const limitX = Math.max(cropperWidth * 0.85, cropperWidth * currentZoom * 0.65)
      const limitY = Math.max(cropperHeight * 0.85, cropperHeight * currentZoom * 0.65)
      return {
        x: Math.min(limitX, Math.max(-limitX, pos.x)),
        y: Math.min(limitY, Math.max(-limitY, pos.y)),
      }
    },
    [cropperWidth, cropperHeight]
  )

  /* RESET */
  const reset = useCallback(() => {
    cancelAnimationFrame(inertiaRef.current)
    cancelAnimationFrame(rafRef.current)
    setZoom(1)
    setRotation(0)
    setStraighten(0)
    setFlipX(false)
    setFlipY(false)
    setImagePos({ x: 0, y: 0 })
    setAdjustments(DEFAULT_ADJUSTMENTS)
    setBackgroundFill("white")
    setIsComparing(false)
    const initialRatio = aspectRatio ?? null
    setSelectedRatio(initialRatio)
    setCrop(computeCropForAspectRatio(cropperWidth, cropperHeight, initialRatio))
  }, [aspectRatio, cropperWidth, cropperHeight])

  // Sync crop when container size changes or modal opens
  useEffect(() => {
    if (isOpen) {
      reset()
    }
  }, [SIZE, isOpen, reset])

  // Cleanup animation frames on unmount
  useEffect(() => {
    return () => {
      cancelAnimationFrame(inertiaRef.current)
      cancelAnimationFrame(rafRef.current)
    }
  }, [])

  /* LOAD IMAGE */
  useEffect(() => {
    if (!isOpen) return

    setImageBaseSize(null)
    setActiveTab("crop")

    if (imageSrcProp) {
      setImageSrc(
        imageSrcProp.startsWith("http")
          ? `${imageSrcProp}${imageSrcProp.includes("?") ? "&" : "?"}cb=${Date.now()}`
          : imageSrcProp
      )
    } else if (imageFile) {
      if (isGifFile(imageFile)) {
        onCloseRef.current()
        return
      }

      const reader = new FileReader()
      reader.onload = (e) => setImageSrc(e.target?.result as string)
      reader.readAsDataURL(imageFile)
    }

    reset()
  }, [imageFile, imageSrcProp, isOpen, reset])

  /* NATIVE WHEEL ZOOM (non-passive so modal doesn't scroll) */
  useEffect(() => {
    const el = containerRef.current
    if (!el || !isOpen) return

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault()
      const delta = -e.deltaY * 0.0012
      setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number((z + delta).toFixed(3)))))
    }

    el.addEventListener("wheel", handleWheel, { passive: false })
    return () => el.removeEventListener("wheel", handleWheel)
  }, [isOpen])

  /* IMAGE LOAD */
  const onImageLoad = () => {
    const img = imgRef.current
    if (!img) return

    const fit = Math.min(
      cropperWidth / img.naturalWidth,
      cropperHeight / img.naturalHeight
    )
    const baseScale = Number.isFinite(fit) && fit > 0 ? fit : 1

    setImageBaseSize({
      width: img.naturalWidth * baseScale,
      height: img.naturalHeight * baseScale,
    })
    reset()
  }

  /* FIT ENTIRE IMAGE INSIDE CURRENT CROP */
  const fitImageToCrop = () => {
    if (!imageBaseSize) return
    const rad = (totalRotation * Math.PI) / 180
    const cos = Math.abs(Math.cos(rad))
    const sin = Math.abs(Math.sin(rad))
    const rotW = imageBaseSize.width * cos + imageBaseSize.height * sin
    const rotH = imageBaseSize.width * sin + imageBaseSize.height * cos

    const fitScale = Math.min(crop.width / rotW, crop.height / rotH)
    const targetZoom = Math.min(
      MAX_ZOOM,
      Math.max(MIN_ZOOM, Number(fitScale.toFixed(2)))
    )

    setZoom(targetZoom)
    setImagePos({
      x: crop.x + crop.width / 2 - cropperWidth / 2,
      y: crop.y + crop.height / 2 - cropperHeight / 2,
    })
  }

  /* ASPECT RATIO CHANGE */
  const handleSelectAspectRatio = (ratio: number | null) => {
    setSelectedRatio(ratio)
    setCrop(computeCropForAspectRatio(cropperWidth, cropperHeight, ratio))
  }

  /* INERTIA */
  const runInertia = () => {
    cancelAnimationFrame(inertiaRef.current)

    const loop = () => {
      velocity.current.x *= INERTIA
      velocity.current.y *= INERTIA

      if (
        Math.abs(velocity.current.x) < 0.15 &&
        Math.abs(velocity.current.y) < 0.15
      ) {
        return
      }

      setImagePos((p) =>
        clampPan(
          {
            x: p.x + velocity.current.x,
            y: p.y + velocity.current.y,
          },
          zoomRef.current
        )
      )

      inertiaRef.current = requestAnimationFrame(loop)
    }

    loop()
  }

  /* POINTER DOWN */
  const pointerDown = (e: React.PointerEvent, type: DragType) => {
    e.preventDefault()
    cancelAnimationFrame(inertiaRef.current)

    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    containerRef.current?.setPointerCapture(e.pointerId)

    // Two-finger pinch-to-zoom on touch screens
    if (type === "move-img" && activePointers.current.size === 2) {
      const pts = Array.from(activePointers.current.values())
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      pinchState.current = {
        active: true,
        startDist: Math.max(1, dist),
        startZoom: zoomRef.current,
      }
      drag.current.active = false
      setIsInteracting(true)
      return
    }

    drag.current.active = true
    drag.current.type = type
    drag.current.pointerId = e.pointerId
    drag.current.startX = e.clientX
    drag.current.startY = e.clientY
    drag.current.lastX = e.clientX
    drag.current.lastY = e.clientY
    drag.current.initialPos = imagePosRef.current
    drag.current.initialCrop = cropRef.current
    velocity.current = { x: 0, y: 0 }
    setIsInteracting(true)
  }

  /* POINTER MOVE */
  const pointerMove = (e: React.PointerEvent) => {
    if (activePointers.current.has(e.pointerId)) {
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }

    // Pinch zoom
    if (pinchState.current.active && activePointers.current.size === 2) {
      const pts = Array.from(activePointers.current.values())
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      const nextZoom =
        pinchState.current.startZoom * (dist / pinchState.current.startDist)
      setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(nextZoom.toFixed(3)))))
      return
    }

    if (!drag.current.active || e.pointerId !== drag.current.pointerId) return

    const clientX = e.clientX
    const clientY = e.clientY

    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      const dx = clientX - drag.current.startX
      const dy = clientY - drag.current.startY

      velocity.current = {
        x: clientX - drag.current.lastX,
        y: clientY - drag.current.lastY,
      }
      drag.current.lastX = clientX
      drag.current.lastY = clientY

      if (drag.current.type === "move-img") {
        setImagePos(
          clampPan(
            {
              x: drag.current.initialPos.x + dx,
              y: drag.current.initialPos.y + dy,
            },
            zoomRef.current
          )
        )
        return
      }

      const c = { ...drag.current.initialCrop }
      const lockedRatio = effectiveRatioRef.current

      if (lockedRatio) {
        if (
          drag.current.type === "se" ||
          drag.current.type === "ne" ||
          drag.current.type === "e"
        ) {
          c.width = Math.min(
            Math.max(MIN_CROP, drag.current.initialCrop.width + dx),
            cropperWidth - c.x
          )
          c.height = c.width / lockedRatio

          if (c.y + c.height > cropperHeight) {
            c.height = cropperHeight - c.y
            c.width = c.height * lockedRatio
          }

          if (drag.current.type === "ne") {
            const desiredY =
              drag.current.initialCrop.y +
              (drag.current.initialCrop.height - c.height)
            if (desiredY < 0) {
              c.height =
                drag.current.initialCrop.y + drag.current.initialCrop.height
              c.width = c.height * lockedRatio
              c.y = 0
            } else {
              c.y = desiredY
            }
          }
        } else if (
          drag.current.type === "sw" ||
          drag.current.type === "nw" ||
          drag.current.type === "w"
        ) {
          const maxWidthAllowedByX =
            drag.current.initialCrop.x + drag.current.initialCrop.width
          const desiredW = Math.max(
            MIN_CROP,
            drag.current.initialCrop.width - dx
          )
          c.width = Math.min(desiredW, maxWidthAllowedByX)
          c.height = c.width / lockedRatio

          if (c.y + c.height > cropperHeight) {
            c.height = cropperHeight - c.y
            c.width = c.height * lockedRatio
          }

          c.x = maxWidthAllowedByX - c.width

          if (drag.current.type === "nw") {
            const desiredY =
              drag.current.initialCrop.y +
              (drag.current.initialCrop.height - c.height)
            if (desiredY < 0) {
              c.height =
                drag.current.initialCrop.y + drag.current.initialCrop.height
              c.width = c.height * lockedRatio
              c.y = 0
              c.x = maxWidthAllowedByX - c.width
            } else {
              c.y = desiredY
            }
          }
        } else if (drag.current.type === "s") {
          c.height = Math.min(
            Math.max(MIN_CROP, drag.current.initialCrop.height + dy),
            cropperHeight - c.y
          )
          c.width = c.height * lockedRatio
          if (c.x + c.width > cropperWidth) {
            c.width = cropperWidth - c.x
            c.height = c.width / lockedRatio
          }
        } else if (drag.current.type === "n") {
          const maxHeightAllowedByY =
            drag.current.initialCrop.y + drag.current.initialCrop.height
          const desiredH = Math.max(
            MIN_CROP,
            drag.current.initialCrop.height - dy
          )
          c.height = Math.min(desiredH, maxHeightAllowedByY)
          c.width = c.height * lockedRatio

          if (c.x + c.width > cropperWidth) {
            c.width = cropperWidth - c.x
            c.height = c.width / lockedRatio
          }

          c.y = maxHeightAllowedByY - c.height
        }
      } else {
        if (drag.current.type.includes("e")) {
          c.width = Math.min(
            Math.max(MIN_CROP, drag.current.initialCrop.width + dx),
            cropperWidth - c.x
          )
        }
        if (drag.current.type.includes("s")) {
          c.height = Math.min(
            Math.max(MIN_CROP, drag.current.initialCrop.height + dy),
            cropperHeight - c.y
          )
        }
        if (drag.current.type.includes("w")) {
          const maxWidthAllowedByX =
            drag.current.initialCrop.x + drag.current.initialCrop.width
          const desiredW = Math.max(
            MIN_CROP,
            drag.current.initialCrop.width - dx
          )
          c.width = Math.min(desiredW, maxWidthAllowedByX)
          c.x = maxWidthAllowedByX - c.width
        }
        if (drag.current.type.includes("n")) {
          const maxHeightAllowedByY =
            drag.current.initialCrop.y + drag.current.initialCrop.height
          const desiredH = Math.max(
            MIN_CROP,
            drag.current.initialCrop.height - dy
          )
          c.height = Math.min(desiredH, maxHeightAllowedByY)
          c.y = maxHeightAllowedByY - c.height
        }
      }

      setCrop(c)
    })
  }

  /* POINTER UP */
  const pointerUp = (e: React.PointerEvent) => {
    activePointers.current.delete(e.pointerId)

    if (activePointers.current.size < 2) {
      pinchState.current.active = false
    }

    if (drag.current.active && e.pointerId === drag.current.pointerId) {
      const wasMovingImg = drag.current.type === "move-img"
      drag.current.active = false
      if (containerRef.current?.hasPointerCapture(e.pointerId)) {
        containerRef.current.releasePointerCapture(e.pointerId)
      }
      if (wasMovingImg) {
        runInertia()
      }
    }

    if (activePointers.current.size === 0) {
      setIsInteracting(false)
    }
  }

  /* DERIVED STYLES */
  const cssFilter = useMemo(
    () => (isComparing ? "none" : buildCssFilter(adjustments)),
    [adjustments, isComparing]
  )

  const warmthOverlay = useMemo(
    () => (isComparing ? null : getWarmthOverlayStyle(adjustments.warmth)),
    [adjustments.warmth, isComparing]
  )

  const activePreset = useMemo(
    () => findMatchingPreset(adjustments),
    [adjustments]
  )

  const hasAdjustments = !adjustmentsEqual(adjustments, DEFAULT_ADJUSTMENTS)

  const hasAnyEdits =
    hasAdjustments ||
    zoom !== 1 ||
    rotation !== 0 ||
    straighten !== 0 ||
    flipX ||
    flipY ||
    imagePos.x !== 0 ||
    imagePos.y !== 0 ||
    backgroundFill !== "white" ||
    (!aspectRatio && selectedRatio !== null)

  /* EXPORT */
  const exportImage = () => {
    const img = imgRef.current
    if (!img || !imageBaseSize) return

    const result = exportEditedPhoto({
      img,
      cropperWidth,
      cropperHeight,
      imageBaseWidth: imageBaseSize.width,
      imagePos,
      zoom,
      rotationDeg: totalRotation,
      flipX,
      flipY,
      crop,
      adjustments,
      backgroundFill,
    })

    onConfirm?.(result)
    onCropComplete?.(result)
    onClose()
  }

  const bgHex = BACKGROUND_FILL_COLORS[backgroundFill]
  const imageTransform = `translate(-50%,-50%) translate(${imagePos.x}px,${imagePos.y}px) rotate(${totalRotation}deg) scale(${
    flipX ? -zoom : zoom
  },${flipY ? -zoom : zoom})`

  return (
    <DefaultModal
      isOpen={isOpen}
      onClose={onClose}
      title="Editar foto"
      maxWidth={useSideBySide ? "4xl" : "3xl"}
      icon={<UploadIcon className="w-5 h-5" />}
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={reset}
            disabled={!hasAnyEdits}
            leftIcon={<Undo2 className="w-4 h-4" />}
            className="h-10 px-3 text-xs sm:text-sm"
          >
            Resetar
          </Button>
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="h-10 px-5"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={exportImage}
              disabled={!imageBaseSize}
              className="h-10 px-6"
            >
              Aplicar
            </Button>
          </div>
        </div>
      }
    >
      <div
        className={cn(
          "flex gap-5",
          useSideBySide ? "flex-row items-start" : "flex-col items-center"
        )}
      >
        {/* LEFT / TOP: INTERACTIVE CANVAS VIEWPORT */}
        <div className="flex flex-col items-center gap-2.5 shrink-0">
          <div
            ref={containerRef}
            style={{
              width: cropperWidth,
              height: cropperHeight,
              touchAction: "none",
              ...(bgHex ? { backgroundColor: bgHex } : CHECKERBOARD_STYLE),
            }}
            className="relative overflow-hidden border border-brand-border dark:border-dark-border rounded-xl select-none cursor-grab active:cursor-grabbing shadow-inner"
            onPointerDown={(e) => {
              const target = e.target as HTMLElement
              if (target.closest("[data-handle]") || target.closest("[data-ui-control]")) {
                return
              }
              pointerDown(e, "move-img")
            }}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={pointerUp}
          >
            {/* IMAGE + WARMTH WRAPPER */}
            <div
              className={cn(
                "absolute top-1/2 left-1/2 will-change-transform pointer-events-none",
                !isInteracting && "transition-transform duration-150 ease-out"
              )}
              style={{
                width: imageBaseSize?.width,
                height: imageBaseSize?.height,
                transform: imageTransform,
              }}
            >
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Prévia da foto"
                onLoad={onImageLoad}
                draggable={false}
                crossOrigin={
                  imageSrc.startsWith("http") ? "anonymous" : undefined
                }
                className="w-full h-full block select-none"
                style={{ filter: cssFilter }}
              />
              {warmthOverlay && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundColor: warmthOverlay.color,
                    opacity: warmthOverlay.opacity,
                    mixBlendMode: "soft-light",
                  }}
                />
              )}
            </div>

            {/* CROP BOX */}
            <div
              className="absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.52)] pointer-events-none"
              style={{
                left: crop.x,
                top: crop.y,
                width: crop.width,
                height: crop.height,
              }}
            >
              {/* RULE OF THIRDS GRID */}
              <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-35 pointer-events-none">
                {[...Array(9)].map((_, i) => (
                  <div key={i} className="border-white/70 border-[0.5px]" />
                ))}
              </div>

              {/* RESIZE HANDLES */}
              {(["nw", "ne", "sw", "se", "n", "s", "e", "w"] as const).map(
                (pos) => (
                  <div
                    key={pos}
                    data-handle
                    onPointerDown={(e) => {
                      e.stopPropagation()
                      pointerDown(e, pos)
                    }}
                    className={cn(
                      "absolute w-4 h-4 bg-white border-2 border-brand-green rounded-full z-10 shadow-sm pointer-events-auto transition-transform hover:scale-125",
                      pos === "nw" && "-top-2 -left-2 cursor-nw-resize",
                      pos === "ne" && "-top-2 -right-2 cursor-ne-resize",
                      pos === "sw" && "-bottom-2 -left-2 cursor-sw-resize",
                      pos === "se" && "-bottom-2 -right-2 cursor-se-resize",
                      pos === "n" &&
                        "-top-2 left-1/2 -translate-x-1/2 cursor-n-resize",
                      pos === "s" &&
                        "-bottom-2 left-1/2 -translate-x-1/2 cursor-s-resize",
                      pos === "e" &&
                        "top-1/2 -right-2 -translate-y-1/2 cursor-e-resize",
                      pos === "w" &&
                        "top-1/2 -left-2 -translate-y-1/2 cursor-w-resize"
                    )}
                  />
                )
              )}
            </div>

            {/* ORIGINAL BADGE WHILE COMPARING */}
            {isComparing && (
              <div className="absolute top-2.5 left-2.5 z-20 px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-semibold backdrop-blur-sm pointer-events-none">
                Original
              </div>
            )}

            {/* COMPARE (HOLD) BUTTON */}
            {hasAdjustments && (
              <button
                type="button"
                data-ui-control
                onPointerDown={(e) => {
                  e.stopPropagation()
                  setIsComparing(true)
                }}
                onPointerUp={() => setIsComparing(false)}
                onPointerLeave={() => setIsComparing(false)}
                onPointerCancel={() => setIsComparing(false)}
                title="Segure para ver a foto original"
                className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/65 hover:bg-black/80 text-white text-xs font-medium backdrop-blur-sm transition-colors select-none cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Comparar</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-brand-inactive-text dark:text-dark-body text-center">
            Arraste para mover • Role ou use pinça para dar zoom
          </p>
        </div>

        {/* RIGHT / BOTTOM: CONTROLS PANEL */}
        <div
          className={cn(
            "flex flex-col gap-4 w-full",
            useSideBySide ? "flex-1 min-w-0" : "max-w-[460px]"
          )}
        >
          {/* MODE TABS */}
          <div className="grid grid-cols-3 p-1 rounded-xl bg-gray-100 dark:bg-dark-border/60 gap-1">
            {(
              [
                { id: "crop", label: "Recortar", icon: Crop },
                { id: "filters", label: "Filtros", icon: Sparkles },
                { id: "adjust", label: "Ajustar", icon: SlidersHorizontal },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = activeTab === id
              const showDot =
                (id === "adjust" && hasAdjustments) ||
                (id === "filters" &&
                  activePreset !== null &&
                  activePreset !== "original")

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={cn(
                    "relative flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                    active
                      ? "bg-white dark:bg-dark-surface text-brand-dark dark:text-dark-heading shadow-sm"
                      : "text-brand-inactive-text dark:text-dark-body hover:text-brand-dark dark:hover:text-dark-heading"
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                  {showDot && (
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-green" />
                  )}
                </button>
              )
            })}
          </div>

          {/* TAB 1: CROP & TRANSFORM */}
          {activeTab === "crop" && (
            <div className="flex flex-col gap-4">
              {/* ASPECT RATIO PRESETS (only when not locked by prop) */}
              {!aspectRatio && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-brand-dark dark:text-dark-heading">
                    Proporção
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ASPECT_RATIO_OPTIONS.map((opt) => {
                      const isSelected = selectedRatio === opt.ratio
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectAspectRatio(opt.ratio)}
                          className={cn(
                            "px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer",
                            isSelected
                              ? "bg-brand-green text-white border-brand-green"
                              : "bg-white dark:bg-dark-surface text-brand-dark dark:text-dark-heading border-brand-border dark:border-dark-border hover:bg-gray-50 dark:hover:bg-dark-border/60"
                          )}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* ZOOM CONTROLS */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-brand-dark dark:text-dark-heading">
                    Zoom
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) =>
                          Math.max(MIN_ZOOM, Number((z - 0.15).toFixed(2)))
                        )
                      }
                      aria-label="Diminuir zoom"
                      className="p-1 rounded-md hover:bg-gray-100 dark:hover:bg-dark-border text-brand-dark dark:text-dark-heading cursor-pointer"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoom(1)}
                      title="Clique para voltar a 1.0x"
                      className="tabular-nums font-semibold px-1.5 py-0.5 rounded-md text-brand-inactive-text dark:text-dark-body hover:text-brand-green cursor-pointer"
                    >
                      {zoom.toFixed(1)}x
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) =>
                          Math.min(MAX_ZOOM, Number((z + 0.15).toFixed(2)))
                        )
                      }
                      aria-label="Aumentar zoom"
                      className="p-1 rounded-md hover:bg-gray-100 dark:hover:bg-dark-border text-brand-dark dark:text-dark-heading cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Zoom"
                  min={MIN_ZOOM}
                  max={MAX_ZOOM}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full h-1.5 rounded-full appearance-none bg-gray-200 dark:bg-dark-border accent-brand-green cursor-pointer"
                />
              </div>

              {/* QUICK TRANSFORM ACTIONS */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-brand-dark dark:text-dark-heading">
                  Girar e enquadrar
                </span>
                <div className="grid grid-cols-5 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRotation((r) => r - 90)}
                    title="Girar 90° à esquerda"
                    className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface hover:bg-gray-50 dark:hover:bg-dark-border/60 text-brand-dark dark:text-dark-heading transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span className="text-[10px] font-medium">-90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation((r) => r + 90)}
                    title="Girar 90° à direita"
                    className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface hover:bg-gray-50 dark:hover:bg-dark-border/60 text-brand-dark dark:text-dark-heading transition-colors cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                    <span className="text-[10px] font-medium">+90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlipX((v) => !v)}
                    title="Espelhar horizontalmente"
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 py-2 rounded-xl border transition-colors cursor-pointer",
                      flipX
                        ? "border-brand-green bg-brand-green/10 text-brand-green"
                        : "border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface hover:bg-gray-50 dark:hover:bg-dark-border/60 text-brand-dark dark:text-dark-heading"
                    )}
                  >
                    <FlipHorizontal2 className="w-4 h-4" />
                    <span className="text-[10px] font-medium">Esp. H</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlipY((v) => !v)}
                    title="Espelhar verticalmente"
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 py-2 rounded-xl border transition-colors cursor-pointer",
                      flipY
                        ? "border-brand-green bg-brand-green/10 text-brand-green"
                        : "border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface hover:bg-gray-50 dark:hover:bg-dark-border/60 text-brand-dark dark:text-dark-heading"
                    )}
                  >
                    <FlipVertical2 className="w-4 h-4" />
                    <span className="text-[10px] font-medium">Esp. V</span>
                  </button>
                  <button
                    type="button"
                    onClick={fitImageToCrop}
                    title="Encaixar a foto inteira dentro do recorte"
                    className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface hover:bg-gray-50 dark:hover:bg-dark-border/60 text-brand-dark dark:text-dark-heading transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4" />
                    <span className="text-[10px] font-medium">Encaixar</span>
                  </button>
                </div>
              </div>

              {/* STRAIGHTEN SLIDER */}
              <EditorSlider
                label="Endireitar"
                value={straighten}
                min={-45}
                max={45}
                step={1}
                defaultValue={0}
                formatValue={(v) => `${v > 0 ? "+" : ""}${v}°`}
                onChange={setStraighten}
              />

              {/* BACKGROUND FILL */}
              <div className="flex items-center justify-between pt-1 border-t border-brand-border/70 dark:border-dark-border/70">
                <span className="text-xs font-medium text-brand-dark dark:text-dark-heading">
                  Cor do fundo
                </span>
                <div className="flex items-center gap-2">
                  {BACKGROUND_OPTIONS.map((opt) => {
                    const selected = backgroundFill === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.label}
                        aria-label={`Fundo ${opt.label}`}
                        onClick={() => setBackgroundFill(opt.id)}
                        style={
                          opt.id === "transparent"
                            ? CHECKERBOARD_STYLE
                            : undefined
                        }
                        className={cn(
                          "w-6 h-6 rounded-full border transition-all cursor-pointer",
                          opt.swatchClass ?? "border-gray-300 dark:border-dark-border",
                          selected &&
                            "ring-2 ring-brand-green ring-offset-2 dark:ring-offset-dark-surface scale-110"
                        )}
                      />
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ONE-CLICK PRESETS */}
          {activeTab === "filters" && (
            <div className="flex flex-col gap-3">
              <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                Escolha um estilo pronto. Você pode refinar depois na aba{" "}
                <strong className="text-brand-dark dark:text-dark-heading">
                  Ajustar
                </strong>
                .
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {PHOTO_PRESETS.map((preset) => {
                  const isSelected = activePreset === preset.id
                  const thumbFilter = buildCssFilter(preset.adjustments)
                  const thumbWarmth = getWarmthOverlayStyle(
                    preset.adjustments.warmth
                  )

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setAdjustments({ ...preset.adjustments })}
                      className={cn(
                        "group flex flex-col items-center gap-1.5 p-1.5 rounded-xl border transition-all cursor-pointer",
                        isSelected
                          ? "border-brand-green bg-brand-green/5 ring-1 ring-brand-green"
                          : "border-brand-border dark:border-dark-border hover:border-gray-400 dark:hover:border-gray-500"
                      )}
                    >
                      <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-gray-100 dark:bg-dark-border">
                        {imageSrc && (
                          <img
                            src={imageSrc}
                            alt={preset.label}
                            crossOrigin={
                              imageSrc.startsWith("http")
                                ? "anonymous"
                                : undefined
                            }
                            className="w-full h-full object-cover"
                            style={{ filter: thumbFilter }}
                          />
                        )}
                        {thumbWarmth && (
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              backgroundColor: thumbWarmth.color,
                              opacity: thumbWarmth.opacity,
                              mixBlendMode: "soft-light",
                            }}
                          />
                        )}
                      </div>
                      <span
                        className={cn(
                          "text-xs font-semibold",
                          isSelected
                            ? "text-brand-green"
                            : "text-brand-dark dark:text-dark-heading"
                        )}
                      >
                        {preset.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* TAB 3: ESSENTIAL ADJUSTMENTS */}
          {activeTab === "adjust" && (
            <div className="flex flex-col gap-4">
              <EditorSlider
                label="Brilho"
                icon={<Sun className="w-3.5 h-3.5 text-amber-500" />}
                value={adjustments.brightness}
                min={-50}
                max={50}
                onChange={(brightness) =>
                  setAdjustments((prev) => ({ ...prev, brightness }))
                }
              />
              <EditorSlider
                label="Contraste"
                icon={<Contrast className="w-3.5 h-3.5 text-slate-500" />}
                value={adjustments.contrast}
                min={-50}
                max={50}
                onChange={(contrast) =>
                  setAdjustments((prev) => ({ ...prev, contrast }))
                }
              />
              <EditorSlider
                label="Saturação"
                icon={<Droplets className="w-3.5 h-3.5 text-sky-500" />}
                value={adjustments.saturation}
                min={-100}
                max={60}
                onChange={(saturation) =>
                  setAdjustments((prev) => ({ ...prev, saturation }))
                }
              />
              <EditorSlider
                label="Temperatura"
                icon={<Thermometer className="w-3.5 h-3.5 text-orange-500" />}
                value={adjustments.warmth}
                min={-50}
                max={50}
                onChange={(warmth) =>
                  setAdjustments((prev) => ({ ...prev, warmth }))
                }
              />

              {hasAdjustments && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setAdjustments(DEFAULT_ADJUSTMENTS)}
                    className="text-xs font-semibold text-brand-inactive-text hover:text-brand-green transition-colors cursor-pointer"
                  >
                    Zerar ajustes de cor
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </DefaultModal>
  )
})

ImageCropperModal.displayName = "ImageCropperModal"

export default ImageCropperModal
export { ImageCropperModal }
