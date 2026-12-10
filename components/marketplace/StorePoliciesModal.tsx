"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { DefaultModal, Spinner, Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/reusable"
import { getStorePoliciesModalDataAction } from "@/app/actions/marketplace/store-policies"
import type { StoreTrustMetrics } from "@/app/actions/marketplace/store-trust"
import { StoreTrustSummaryCard } from "@/components/marketplace/StoreTrustSummaryCard"
import { getShippingPayerLabel, PLATFORM_RETURN_SLA_LABEL } from "@/lib/returns/policy"
import type { PartnerReturnPolicy } from "@/lib/returns/policy"

interface StorePoliciesModalProps {
  isOpen: boolean
  onClose: () => void
  partnerId: string
  storeName: string
}

type CachedModalData = {
  policy: PartnerReturnPolicy
  trustMetrics: StoreTrustMetrics | null
  expiresAt: number
}

const MODAL_CACHE_TTL_MS = 5 * 60 * 1000
const modalCache = new Map<string, CachedModalData>()
const inFlightRequests = new Map<string, Promise<CachedModalData | null>>()

export function prefetchStorePoliciesModalData(partnerId: string) {
  if (!partnerId) return
  const cached = modalCache.get(partnerId)
  if (cached && cached.expiresAt > Date.now()) return
  if (inFlightRequests.has(partnerId)) return

  const req = getStorePoliciesModalDataAction(partnerId)
    .then((res) => {
      if (res.success && res.data?.policy) {
        const entry: CachedModalData = {
          policy: res.data.policy,
          trustMetrics: res.data.trustMetrics || null,
          expiresAt: Date.now() + MODAL_CACHE_TTL_MS,
        }
        modalCache.set(partnerId, entry)
        return entry
      }
      return null
    })
    .catch(() => null)
    .finally(() => {
      inFlightRequests.delete(partnerId)
    })

  inFlightRequests.set(partnerId, req)
}

function getReturnMethodLabel(inPerson: boolean, shipping: boolean): string {
  if (inPerson && shipping) return "Presencial ou por envio"
  if (inPerson) return "Somente presencial na loja"
  if (shipping) return "Somente por envio"
  return "A combinar com a loja"
}

export function StorePoliciesModal({ isOpen, onClose, partnerId, storeName }: StorePoliciesModalProps) {
  const [policy, setPolicy] = useState<PartnerReturnPolicy | null>(() => {
    const cached = partnerId ? modalCache.get(partnerId) : null
    return cached && cached.expiresAt > Date.now() ? cached.policy : null
  })
  const [trustMetrics, setTrustMetrics] = useState<StoreTrustMetrics | null>(() => {
    const cached = partnerId ? modalCache.get(partnerId) : null
    return cached && cached.expiresAt > Date.now() ? cached.trustMetrics : null
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !partnerId) return

    const cached = modalCache.get(partnerId)
    if (cached && cached.expiresAt > Date.now()) {
      setPolicy(cached.policy)
      setTrustMetrics(cached.trustMetrics)
      setError(null)
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)

    const existingPromise = inFlightRequests.get(partnerId)
    const promise = existingPromise
      ? existingPromise
      : (() => {
          const p = getStorePoliciesModalDataAction(partnerId)
            .then((res) => {
              if (res.success && res.data?.policy) {
                const entry: CachedModalData = {
                  policy: res.data.policy,
                  trustMetrics: res.data.trustMetrics || null,
                  expiresAt: Date.now() + MODAL_CACHE_TTL_MS,
                }
                modalCache.set(partnerId, entry)
                return entry
              }
              return null
            })
            .finally(() => {
              inFlightRequests.delete(partnerId)
            })
          inFlightRequests.set(partnerId, p)
          return p
        })()

    promise
      .then((entry) => {
        if (cancelled) return
        if (entry) {
          setPolicy(entry.policy)
          setTrustMetrics(entry.trustMetrics)
        } else {
          setError("Não foi possível carregar as informações da loja.")
        }
      })
      .catch(() => {
        if (!cancelled) setError("Erro ao carregar as informações da loja.")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, partnerId])

  const acceptsExchange = Boolean(policy?.acceptsSizeExchange || policy?.acceptsColorExchange)

  return (
    <DefaultModal
      isOpen={isOpen}
      onClose={onClose}
      title={`Sobre ${storeName}`}
      maxWidth="3xl"
    >
      <div className="py-2 space-y-5">
        {loading && !policy ? (
          <div className="flex items-center justify-center py-10">
            <Spinner />
          </div>
        ) : error && !policy ? (
          <div className="text-center py-10 text-brand-inactive-text dark:text-dark-body text-sm">{error}</div>
        ) : policy ? (
          <>
            {trustMetrics && <StoreTrustSummaryCard metrics={trustMetrics} fallbackStoreName={storeName} />}

            <div className="text-xs text-brand-inactive-text dark:text-dark-body bg-brand-gray/50 dark:bg-dark-border/30 rounded-xl p-4 leading-relaxed">
              A Dudit conecta você diretamente à loja e fornece a tecnologia da vitrine. O pagamento, a entrega, as trocas, devoluções e reembolsos são de responsabilidade do vendedor. Quer entender todos os detalhes? Confira nossos{" "}
              <Link
                href="/institucional/termos"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-brand-green hover:underline"
              >
                Termos de Serviço
              </Link>
              .
            </div>

            <Tabs defaultValue="regras" className="w-full">
              <TabsList className="px-0">
                <TabsTrigger value="regras">Resumo das regras</TabsTrigger>
                <TabsTrigger value="politica">Política completa</TabsTrigger>
              </TabsList>

              <TabsContent value="regras" className="mt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <InfoItem label="Arrependimento (online — CDC)" value="7 dias" />
                  <InfoItem label="Prazo de resposta (SLA)" value={PLATFORM_RETURN_SLA_LABEL} />
                  <InfoItem label="Trocas (tamanho, cor ou modelo)" value={acceptsExchange ? "Aceita" : "Não aceita"} />
                  <InfoItem
                    label="Como devolver"
                    value={getReturnMethodLabel(policy.acceptsInPersonReturn, policy.acceptsShippingReturn)}
                  />
                  <InfoItem label="Frete de devolução" value={getShippingPayerLabel(policy.shippingPayer)} />
                  <InfoItem
                    label="Vale-compra"
                    value={
                      policy.acceptsStoreCredit
                        ? policy.storeCreditValidityDays > 0
                          ? `Aceita (validade ${policy.storeCreditValidityDays} dias)`
                          : "Aceita (sem validade)"
                        : "Não aceita"
                    }
                  />
                  {policy.commercialDeadlineDays > 0 && (
                    <InfoItem label="Prazo comercial para troca" value={`${policy.commercialDeadlineDays} dias`} />
                  )}
                  {policy.additionalWarrantyDays > 0 && (
                    <InfoItem label="Garantia adicional da loja" value={`${policy.additionalWarrantyDays} dias`} />
                  )}
                </div>
              </TabsContent>

              <TabsContent value="politica" className="mt-4">
                {policy.fullPolicyText ? (
                  <div className="text-sm text-brand-inactive-text dark:text-dark-body whitespace-pre-line leading-relaxed">
                    {policy.fullPolicyText}
                  </div>
                ) : (
                  <p className="text-sm text-brand-inactive-text dark:text-dark-body">
                    O vendedor não cadastrou um texto adicional de política de trocas e devoluções.
                  </p>
                )}
              </TabsContent>
            </Tabs>
          </>
        ) : null}
      </div>
    </DefaultModal>
  )
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-brand-inactive-text dark:text-dark-body">{label}</span>
      <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading">{value}</span>
    </div>
  )
}
