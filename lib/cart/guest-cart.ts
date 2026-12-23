"use client"

export interface GuestCartItem {
  id: string
  productId: string
  productName: string
  productImage: string | null
  price: number
  quantity: number
  variantId?: string | null
  variantName?: string | null
  storeId?: string | null
  partnerId: string
  partnerName: string
  partnerLogoUrl?: string | null
  originalPrice?: number | null
  selectedAddons?: any[]
  addedAt: number
}

const GUEST_CART_KEY = "dudit_guest_cart_v1"
export const GUEST_CART_EVENT = "dudit:guest-cart-updated"

function emitGuestCartUpdate() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(GUEST_CART_EVENT))
  }
}

export function getGuestCart(): GuestCartItem[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(GUEST_CART_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item) =>
        item &&
        typeof item.productId === "string" &&
        typeof item.partnerId === "string" &&
        Number(item.quantity) > 0,
    )
  } catch {
    return []
  }
}

function saveGuestCart(items: GuestCartItem[]) {
  if (typeof window === "undefined") return
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(GUEST_CART_KEY)
    } else {
      window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items))
    }
    emitGuestCartUpdate()
  } catch {
    // ignore quota errors
  }
}

export function getGuestCartCount(): number {
  return getGuestCart().reduce((sum, item) => sum + Math.max(1, Number(item.quantity) || 1), 0)
}

export function addToGuestCart(
  input: Omit<GuestCartItem, "id" | "addedAt">,
): GuestCartItem[] {
  const current = getGuestCart()
  const addonsKey = JSON.stringify(input.selectedAddons || [])
  const matchIdx = current.findIndex(
    (item) =>
      item.productId === input.productId &&
      (item.variantId || null) === (input.variantId || null) &&
      (item.storeId || null) === (input.storeId || null) &&
      JSON.stringify(item.selectedAddons || []) === addonsKey,
  )

  if (matchIdx >= 0) {
    current[matchIdx] = {
      ...current[matchIdx],
      quantity: current[matchIdx].quantity + Math.max(1, Number(input.quantity) || 1),
      price: input.price,
      productName: input.productName,
      productImage: input.productImage || current[matchIdx].productImage,
    }
  } else {
    current.push({
      ...input,
      id: `${input.productId}:${input.variantId || "base"}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
      quantity: Math.max(1, Number(input.quantity) || 1),
      addedAt: Date.now(),
    })
  }

  saveGuestCart(current)
  return current
}

export function updateGuestCartQuantity(id: string, quantity: number): GuestCartItem[] {
  const current = getGuestCart()
  const next =
    quantity <= 0
      ? current.filter((item) => item.id !== id)
      : current.map((item) => (item.id === id ? { ...item, quantity } : item))
  saveGuestCart(next)
  return next
}

export function removeFromGuestCart(id: string): GuestCartItem[] {
  const next = getGuestCart().filter((item) => item.id !== id)
  saveGuestCart(next)
  return next
}

export function clearGuestCart() {
  saveGuestCart([])
}
