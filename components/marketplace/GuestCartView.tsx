"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { CartPageClient } from "@/components/marketplace/CartPage"
import {
  clearGuestCart,
  getGuestCart,
  GUEST_CART_EVENT,
  type GuestCartItem,
} from "@/lib/cart/guest-cart"
import { addToCartAction } from "@/app/actions/marketplace/cart"
import { fetchCSRFTokenSingleton } from "@/hooks/use-csrf-token"
import { invalidateCartCache } from "@/hooks/use-cart"

export function GuestCartSync() {
  const router = useRouter()
  const syncedRef = useRef(false)

  useEffect(() => {
    if (syncedRef.current) return
    const items = getGuestCart()
    if (items.length === 0) return
    syncedRef.current = true

    let active = true
    ;(async () => {
      try {
        const token = (await fetchCSRFTokenSingleton()) || ""
        let syncedAny = false
        for (const item of items) {
          const res = await addToCartAction(
            item.productId,
            item.quantity,
            token,
            item.variantId || undefined,
            item.storeId || undefined,
            item.selectedAddons,
          )
          if (!res?.error) syncedAny = true
        }
        clearGuestCart()
        if (active && syncedAny) {
          invalidateCartCache()
          router.refresh()
        }
      } catch (err) {
        console.warn("[GuestCartSync] Failed to merge guest cart:", err)
      }
    })()

    return () => {
      active = false
    }
  }, [router])

  return null
}

function buildGuestItemsByPartner(items: GuestCartItem[]) {
  const acc: Record<string, any> = {}

  for (const g of items) {
    const storeKey = g.storeId ? `${g.partnerId}:${g.storeId}` : g.partnerId
    if (!acc[storeKey]) {
      const partnerObj = {
        id: g.partnerId,
        name: g.partnerName || "Loja Parceira",
        store_name: g.partnerName || "Loja Parceira",
        logo_url: g.partnerLogoUrl || null,
        addresses: [],
      }
      const storeObj = g.storeId
        ? {
            id: g.storeId,
            partner_id: g.partnerId,
            name: g.partnerName || "Loja Parceira",
            logo_url: g.partnerLogoUrl || null,
            is_showcase_active: true,
            accept_orders_when_closed: true,
            addresses: [],
          }
        : null

      acc[storeKey] = {
        storeId: g.storeId || null,
        partnerId: g.partnerId,
        partner: partnerObj,
        store: storeObj,
        isShowcaseActive: true,
        acceptOrdersWhenClosed: true,
        openingHours: null,
        timezone: "America/Sao_Paulo",
        isStoreOpen: true,
        isAcceptingOrders: true,
        shippingEnabled: true,
        items: [],
        products: [],
        services: [],
        subscriptions: [],
        paymentMethods: [],
        deliverySettings: null,
        promotions: [],
      }
    }

    const basePrice = Number(g.originalPrice && g.originalPrice > g.price ? g.originalPrice : g.price) || 0
    const promoPrice = g.originalPrice && g.originalPrice > g.price ? Number(g.price) : null

    const cartRow = {
      id: g.id,
      item_type: "product",
      product_id: g.productId,
      variant_id: g.variantId || null,
      store_id: g.storeId || null,
      quantity: Math.max(1, Number(g.quantity) || 1),
      selected: true,
      selected_addons: g.selectedAddons || [],
      products: {
        id: g.productId,
        name: g.productName,
        price: basePrice,
        promotional_price: promoPrice,
        is_on_promotion: promoPrice !== null,
        images: g.productImage ? [g.productImage] : [],
        stock_quantity: 99,
        allow_sell_without_stock: true,
        is_active: true,
        status: "ativo",
        fulfillment_modes: ["delivery", "pickup", "shipping"],
        partner_id: g.partnerId,
        store_id: g.storeId || null,
      },
      product_variants: g.variantId
        ? {
            id: g.variantId,
            product_id: g.productId,
            variant_name: g.variantName || "",
            price_adjustment: Number(g.price) || basePrice,
            stock_quantity: 99,
            is_active: true,
          }
        : null,
    }

    acc[storeKey].items.push(cartRow)
    acc[storeKey].products.push(cartRow)
  }

  return acc
}

export function GuestCartView() {
  const [items, setItems] = useState<GuestCartItem[]>([])

  useEffect(() => {
    const load = () => setItems(getGuestCart())
    load()
    window.addEventListener(GUEST_CART_EVENT, load)
    window.addEventListener("storage", load)
    return () => {
      window.removeEventListener(GUEST_CART_EVENT, load)
      window.removeEventListener("storage", load)
    }
  }, [])

  const itemsByPartner = useMemo(() => buildGuestItemsByPartner(items), [items])
  const totalCount = useMemo(
    () => items.reduce((sum, i) => sum + Math.max(1, Number(i.quantity) || 1), 0),
    [items],
  )

  return (
    <CartPageClient
      itemsByPartner={itemsByPartner}
      userId=""
      initialCartCount={totalCount}
      initialUserProfile={null}
      initialUserAddresses={[]}
    />
  )
}
