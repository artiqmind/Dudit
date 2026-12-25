import { describe, it, expect } from "vitest"
import {
  DEFAULT_ADJUSTMENTS,
  PHOTO_PRESETS,
  buildCssFilter,
  getWarmthOverlayStyle,
  findMatchingPreset,
  computeCropForAspectRatio,
  computeExportDimensions,
} from "./photo-editor"

describe("photo-editor utilities", () => {
  it("returns 'none' filter for default adjustments", () => {
    expect(buildCssFilter(DEFAULT_ADJUSTMENTS)).toBe("none")
  })

  it("builds combined CSS filter for non-zero adjustments", () => {
    const filter = buildCssFilter({
      brightness: 20,
      contrast: -10,
      saturation: -100,
      warmth: 15,
    })
    expect(filter).toBe("brightness(1.200) contrast(0.900) saturate(0.000)")
  })

  it("computes warmth overlay style for warm, cool, and neutral values", () => {
    expect(getWarmthOverlayStyle(0)).toBeNull()
    const warm = getWarmthOverlayStyle(25)
    expect(warm?.color).toBe("rgb(255, 155, 50)")
    expect(warm?.opacity).toBeGreaterThan(0)

    const cool = getWarmthOverlayStyle(-25)
    expect(cool?.color).toBe("rgb(60, 145, 255)")
    expect(cool?.opacity).toBeGreaterThan(0)
  })

  it("matches presets accurately", () => {
    for (const preset of PHOTO_PRESETS) {
      expect(findMatchingPreset(preset.adjustments)).toBe(preset.id)
    }
    expect(
      findMatchingPreset({ brightness: 13, contrast: 7, saturation: 0, warmth: 0 })
    ).toBeNull()
  })

  it("computes centered crop rect for aspect ratio", () => {
    const wide = computeCropForAspectRatio(400, 400, 16 / 9)
    expect(wide.width).toBe(400)
    expect(wide.height).toBeCloseTo(225, 2)
    expect(wide.x).toBe(0)
    expect(wide.y).toBeCloseTo(87.5, 2)

    const tall = computeCropForAspectRatio(400, 400, 4 / 5)
    expect(tall.height).toBe(400)
    expect(tall.width).toBeCloseTo(320, 2)
    expect(tall.x).toBeCloseTo(40, 2)
    expect(tall.y).toBe(0)

    const free = computeCropForAspectRatio(400, 300, null)
    expect(free).toEqual({ x: 0, y: 0, width: 400, height: 300 })
  })

  it("clamps export dimensions to maxDim while preserving aspect ratio", () => {
    // 400px crop at 0.2 displayScale = 2000px raw -> clamped to 1200px
    const clamped = computeExportDimensions(400, 200, 0.2, 1200)
    expect(clamped.width).toBe(1200)
    expect(clamped.height).toBe(600)
    expect(clamped.outScale).toBe(3)

    // Small image stays at native resolution
    const native = computeExportDimensions(400, 400, 0.5, 1200)
    expect(native.width).toBe(800)
    expect(native.height).toBe(800)
    expect(native.outScale).toBe(2)
  })
})
