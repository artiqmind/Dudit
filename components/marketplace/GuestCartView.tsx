"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button, IconPlaceholder, Spinner } from "@/components/reusable"
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader"
import { MarketplaceFooter } from "@/components/marketplace/MarketplaceFooter"
import {
  clearGuestCart,
  getGuestCart,
  GUEST_CART_EVENT,
  removeFromGuestCart,
  updateGuestCartQuantity,
  type GuestCartItem,
} from "@/lib/cart/guest-cart"
import { addToCartAction } from "@/app/actions/marketplace/cart"
import { fetchCSRFTokenSingleton } from "@/hooks/use-csrf-token"
import { invalidateCartCache } from "@/hooks/use-cart"
import { formatCurrency } from "@/lib/utils/formatters"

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

export function GuestCartView() {
  const router = useRouter()
  const [items, setItems] = useState<GuestCartItem[]>([])
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    const load = () => {
      setItems(getGuestCart())
      setHydrated(true)
    }
    load()
    window.addEventListener(GUEST_CART_EVENT, load)
    window.addEventListener("storage", load)
    return () => {
      window.removeEventListener(GUEST_CART_EVENT, load)
      window.removeEventListener("storage", load)
    }
  }, [])

  const groupedByPartner = useMemo(() => {
    const map = new Map<string, { partnerId: string; partnerName: string; items: GuestCartItem[]; subtotal: number }>()
    for (const item of items) {
      const existing = map.get(item.partnerId)
      const lineTotal = (Number(item.price) || 0) * Math.max(1, Number(item.quantity) || 1)
      if (existing) {
        existing.items.push(item)
        existing.subtotal += lineTotal
      } else {
        map.set(item.partnerId, {
          partnerId: item.partnerId,
          partnerName: item.partnerName || "Loja Parceira",
          items: [item],
          subtotal: lineTotal,
        })
      }
    }
    return Array.from(map.values())
  }, [items])

  const totalCount = useMemo(
    () => items.reduce((sum, i) => sum + Math.max(1, Number(i.quantity) || 1), 0),
    [items],
  )

  return (
    <div className="min-h-screen flex flex-col bg-brand-background dark:bg-dark-background">
      <MarketplaceHeader />
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-brand-dark dark:text-dark-heading">Sua sacola</h1>
            <p className="text-sm text-brand-inactive-text dark:text-dark-body mt-1">
              Seus itens ficam salvos aqui. Entre na sua conta só na hora de finalizar o pedido.
            </p>
          </div>
          {totalCount > 0 && (
            <span className="text-sm font-semibold text-brand-green">
              {totalCount} {totalCount === 1 ? "item" : "itens"}
            </span>
          )}
        </div>

        {!hydrated ? (
          <div className="py-16 flex justify-center">
            <Spinner size={28} />
          </div>
        ) : groupedByPartner.length === 0 ? (
          <div className="py-10">
            <IconPlaceholder
              placeholderType="image"
              imageSrc="/images/mascots/SacolaVazia.png"
              imageAlt="Sua sacola está vazia"
              title="Sua sacola está vazia"
              subtitle="Adicione produtos para comparar e finalizar sua compra quando quiser."
              buttons={[
                {
                  text: "Explorar produtos",
                  action: "/explorar",
                  variant: "default",
                },
              ]}
            />
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByPartner.map((group) => (
              <div
                key={group.partnerId}
                className="bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-brand-border dark:border-dark-border pb-3">
                  <h2 className="font-bold text-base text-brand-dark dark:text-dark-heading">
                    {group.partnerName}
                  </h2>
                  <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                    Subtotal: {formatCurrency(group.subtotal)}
                  </span>
                </div>

                <div className="divide-y divide-brand-border/60 dark:divide-dark-border/60">
                  {group.items.map((item) => (
                    <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center gap-4">
                      <div className="w-16 h-16 rounded-xl border border-brand-border dark:border-dark-border bg-white flex items-center justify-center overflow-hidden shrink-0">
                        {item.productImage ? (
                          <img
                            src={item.productImage}
                            alt={item.productName}
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <span className="text-xs text-brand-inactive-text">Sem foto</span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-brand-dark dark:text-dark-heading truncate">
                          {item.productName}
                        </p>
                        {item.variantName && (
                          <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-0.5 truncate">
                            {item.variantName}
                          </p>
                        )}
                        <p className="text-sm font-bold text-brand-green mt-1">
                          {formatCurrency(item.price)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateGuestCartQuantity(item.id, item.quantity - 1)}
                          className="w-8 h-8 rounded-lg border border-brand-border dark:border-dark-border flex items-center justify-center text-sm font-bold hover:bg-brand-gray dark:hover:bg-dark-border/50"
                          aria-label="Diminuir quantidade"
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-sm font-semibold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateGuestCartQuantity(item.id, item.quantity + 1)}
                          className="w-8 h-8 rounded-lg border border-brand-border dark:border-dark-border flex items-center justify-center text-sm font-bold hover:bg-brand-gray dark:hover:bg-dark-border/50"
                          aria-label="Aumentar quantidade"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromGuestCart(item.id)}
                          className="ml-2 text-xs text-brand-inactive-text hover:text-brand-red font-medium"
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-brand-border dark:border-dark-border flex flex-col sm:flex-row items-center justify-between gap-3">
                  <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                    Pagamento protegido pelo Mercado Pago • Frete calculado no próximo passo
                  </p>
                  <Button
                    className="w-full sm:w-auto h-11 px-6 font-bold"
                    onClick={() => router.push("/auth/login?next=%2Fsacola")}
                  >
                    Entrar para finalizar pedido
                  </Button>
                </div>
              </div>
            ))}

            <div className="text-center pt-2">
              <Link
                href="/explorar"
                className="text-sm font-semibold text-brand-green hover:underline"
              >
                Continuar comprando
              </Link>
            </div>
          </div>
        )}
      </main>
      <MarketplaceFooter />
    </div>
  )
}
