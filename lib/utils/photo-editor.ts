export interface PhotoAdjustments {
  brightness: number // -50 to 50
  contrast: number // -50 to 50
  saturation: number // -100 to 60
  warmth: number // -50 to 50
}

export type PhotoPresetId =
  | "original"
  | "enhance"
  | "bright"
  | "vibrant"
  | "warm"
  | "bw"

export interface PhotoPreset {
  id: PhotoPresetId
  label: string
  adjustments: PhotoAdjustments
}

export type BackgroundFill = "white" | "gray" | "black" | "transparent"

export interface AspectRatioOption {
  id: string
  label: string
  ratio: number | null
}

export interface CropRect {
  x: number
  y: number
  width: number
  height: number
}

export const DEFAULT_ADJUSTMENTS: PhotoAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
}

export const PHOTO_PRESETS: PhotoPreset[] = [
  {
    id: "original",
    label: "Original",
    adjustments: { brightness: 0, contrast: 0, saturation: 0, warmth: 0 },
  },
  {
    id: "enhance",
    label: "Melhorar",
    adjustments: { brightness: 6, contrast: 12, saturation: 14, warmth: 4 },
  },
  {
    id: "bright",
    label: "Claro",
    adjustments: { brightness: 18, contrast: 6, saturation: 6, warmth: 2 },
  },
  {
    id: "vibrant",
    label: "Vibrante",
    adjustments: { brightness: 4, contrast: 14, saturation: 30, warmth: 6 },
  },
  {
    id: "warm",
    label: "Quente",
    adjustments: { brightness: 5, contrast: 6, saturation: 10, warmth: 26 },
  },
  {
    id: "bw",
    label: "P&B",
    adjustments: { brightness: 4, contrast: 16, saturation: -100, warmth: 0 },
  },
]

export const ASPECT_RATIO_OPTIONS: AspectRatioOption[] = [
  { id: "free", label: "Livre", ratio: null },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "4:3", label: "4:3", ratio: 4 / 3 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
]

export const BACKGROUND_FILL_COLORS: Record<BackgroundFill, string | null> = {
  white: "#ffffff",
  gray: "#f3f4f6",
  black: "#111827",
  transparent: null,
}

export function buildCssFilter(adjustments: PhotoAdjustments): string {
  const parts: string[] = []
  if (adjustments.brightness !== 0) {
    const val = Math.max(0.2, 1 + adjustments.brightness / 100)
    parts.push(`brightness(${val.toFixed(3)})`)
  }
  if (adjustments.contrast !== 0) {
    const val = Math.max(0.2, 1 + adjustments.contrast / 100)
    parts.push(`contrast(${val.toFixed(3)})`)
  }
  if (adjustments.saturation !== 0) {
    const val = Math.max(0, 1 + adjustments.saturation / 100)
    parts.push(`saturate(${val.toFixed(3)})`)
  }
  return parts.length > 0 ? parts.join(" ") : "none"
}

export function getWarmthOverlayStyle(warmth: number): {
  color: string
  opacity: number
} | null {
  if (warmth === 0) return null
  const strength = Math.min(1, Math.abs(warmth) / 50)
  if (warmth > 0) {
    return {
      color: "rgb(255, 155, 50)",
      opacity: Number((strength * 0.28).toFixed(3)),
    }
  }
  return {
    color: "rgb(60, 145, 255)",
    opacity: Number((strength * 0.24).toFixed(3)),
  }
}

export function adjustmentsEqual(a: PhotoAdjustments, b: PhotoAdjustments): boolean {
  return (
    a.brightness === b.brightness &&
    a.contrast === b.contrast &&
    a.saturation === b.saturation &&
    a.warmth === b.warmth
  )
}

export function findMatchingPreset(adjustments: PhotoAdjustments): PhotoPresetId | null {
  const found = PHOTO_PRESETS.find((preset) =>
    adjustmentsEqual(preset.adjustments, adjustments)
  )
  return found ? found.id : null
}

export function computeCropForAspectRatio(
  containerWidth: number,
  containerHeight: number,
  ratio: number | null
): CropRect {
  if (!ratio || ratio <= 0) {
    return {
      x: 0,
      y: 0,
      width: containerWidth,
      height: containerHeight,
    }
  }

  let width = containerWidth
  let height = containerWidth / ratio
  if (height > containerHeight) {
    height = containerHeight
    width = containerHeight * ratio
  }

  return {
    x: (containerWidth - width) / 2,
    y: (containerHeight - height) / 2,
    width,
    height,
  }
}

export function computeExportDimensions(
  cropWidth: number,
  cropHeight: number,
  displayScale: number,
  maxDim = 1200
): { width: number; height: number; outScale: number } {
  const safeScale = Number.isFinite(displayScale) && displayScale > 0 ? displayScale : 1
  const rawW = Math.max(1, cropWidth / safeScale)
  const rawH = Math.max(1, cropHeight / safeScale)

  let width = Math.round(rawW)
  let height = Math.round(rawH)

  if (width > maxDim || height > maxDim) {
    const clampScale = Math.min(maxDim / width, maxDim / height)
    width = Math.max(1, Math.round(width * clampScale))
    height = Math.max(1, Math.round(height * clampScale))
  }

  const outScale = width / Math.max(1, cropWidth)
  return { width, height, outScale }
}

/**
 * Fallback pixel adjustment for browsers that don't support Canvas 2D `ctx.filter`.
 */
function applyPixelAdjustmentsFallback(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  adjustments: PhotoAdjustments
) {
  if (
    adjustments.brightness === 0 &&
    adjustments.contrast === 0 &&
    adjustments.saturation === 0
  ) {
    return
  }

  const imageData = ctx.getImageData(0, 0, width, height)
  const data = imageData.data

  const brightnessFactor = Math.max(0.2, 1 + adjustments.brightness / 100)
  const contrastFactor = Math.max(0.2, 1 + adjustments.contrast / 100)
  const saturationFactor = Math.max(0, 1 + adjustments.saturation / 100)

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue

    let r = data[i] * brightnessFactor
    let g = data[i + 1] * brightnessFactor
    let b = data[i + 2] * brightnessFactor

    r = (r - 128) * contrastFactor + 128
    g = (g - 128) * contrastFactor + 128
    b = (b - 128) * contrastFactor + 128

    if (saturationFactor !== 1) {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
      r = lum + (r - lum) * saturationFactor
      g = lum + (g - lum) * saturationFactor
      b = lum + (b - lum) * saturationFactor
    }

    data[i] = Math.max(0, Math.min(255, r))
    data[i + 1] = Math.max(0, Math.min(255, g))
    data[i + 2] = Math.max(0, Math.min(255, b))
  }

  ctx.putImageData(imageData, 0, 0)
}

export interface ExportEditedPhotoParams {
  img: HTMLImageElement
  cropperWidth: number
  cropperHeight: number
  imageBaseWidth: number
  imagePos: { x: number; y: number }
  zoom: number
  rotationDeg: number
  flipX: boolean
  flipY: boolean
  crop: CropRect
  adjustments: PhotoAdjustments
  backgroundFill: BackgroundFill
  maxDim?: number
  quality?: number
}

export function exportEditedPhoto({
  img,
  cropperWidth,
  cropperHeight,
  imageBaseWidth,
  imagePos,
  zoom,
  rotationDeg,
  flipX,
  flipY,
  crop,
  adjustments,
  backgroundFill,
  maxDim = 1200,
  quality = 0.88,
}: ExportEditedPhotoParams): string {
  const baseScale = imageBaseWidth / Math.max(1, img.naturalWidth)
  const displayScale = baseScale * zoom

  const { width: outWidth, height: outHeight, outScale } = computeExportDimensions(
    crop.width,
    crop.height,
    displayScale,
    maxDim
  )

  const outCanvas = document.createElement("canvas")
  outCanvas.width = outWidth
  outCanvas.height = outHeight
  const outCtx = outCanvas.getContext("2d")!
  outCtx.imageSmoothingEnabled = true
  outCtx.imageSmoothingQuality = "high"

  // Draw the transformed + adjusted image onto a dedicated layer first
  // so filters & warmth tint never bleed into the background padding.
  const imgCanvas = document.createElement("canvas")
  imgCanvas.width = outWidth
  imgCanvas.height = outHeight
  const imgCtx = imgCanvas.getContext("2d")!
  imgCtx.imageSmoothingEnabled = true
  imgCtx.imageSmoothingQuality = "high"

  const cx = cropperWidth / 2 + imagePos.x
  const cy = cropperHeight / 2 + imagePos.y
  const rad = (rotationDeg * Math.PI) / 180
  const scaleX = (flipX ? -1 : 1) * displayScale * outScale
  const scaleY = (flipY ? -1 : 1) * displayScale * outScale

  const cssFilter = buildCssFilter(adjustments)
  const supportsFilter = "filter" in imgCtx

  imgCtx.save()
  imgCtx.translate((cx - crop.x) * outScale, (cy - crop.y) * outScale)
  imgCtx.rotate(rad)
  imgCtx.scale(scaleX, scaleY)

  if (supportsFilter && cssFilter !== "none") {
    imgCtx.filter = cssFilter
  }

  imgCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
  imgCtx.restore()

  if (!supportsFilter && cssFilter !== "none") {
    applyPixelAdjustmentsFallback(imgCtx, outWidth, outHeight, adjustments)
  }

  // Apply warmth tint clipped strictly to the transformed image bounds
  const warmthOverlay = getWarmthOverlayStyle(adjustments.warmth)
  if (warmthOverlay) {
    imgCtx.save()
    imgCtx.translate((cx - crop.x) * outScale, (cy - crop.y) * outScale)
    imgCtx.rotate(rad)
    imgCtx.scale(scaleX, scaleY)
    imgCtx.beginPath()
    imgCtx.rect(
      -img.naturalWidth / 2,
      -img.naturalHeight / 2,
      img.naturalWidth,
      img.naturalHeight
    )
    imgCtx.clip()
    imgCtx.globalCompositeOperation = "soft-light"
    imgCtx.globalAlpha = warmthOverlay.opacity
    imgCtx.fillStyle = warmthOverlay.color
    imgCtx.fillRect(
      -img.naturalWidth / 2,
      -img.naturalHeight / 2,
      img.naturalWidth,
      img.naturalHeight
    )
    imgCtx.restore()
  }

  // Composite optional background fill behind the image layer
  const bgColor = BACKGROUND_FILL_COLORS[backgroundFill]
  if (bgColor) {
    outCtx.fillStyle = bgColor
    outCtx.fillRect(0, 0, outWidth, outHeight)
  }
  outCtx.drawImage(imgCanvas, 0, 0)

  let result = outCanvas.toDataURL("image/webp", quality)
  if (!result.startsWith("data:image/webp")) {
    // JPEG has no alpha channel; if transparent was requested on a browser
    // without WebP encoding, fall back to PNG to preserve transparency.
    result =
      backgroundFill === "transparent"
        ? outCanvas.toDataURL("image/png")
        : outCanvas.toDataURL("image/jpeg", quality)
  }

  return result
}
