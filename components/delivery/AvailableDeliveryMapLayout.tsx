"use client"

import { useState } from "react"
import { Button, Input } from "@/components/reusable"
import { ReloadIcon, SearchIcon } from "@/lib/icons"
import AvailableDeliveryGridCard from "./AvailableDeliveryGridCard"
import AvailableDeliveriesMap from "./AvailableDeliveriesMap"
import type { AvailableDeliveryOffer } from "./AvailableDeliveryListRow"

export default function AvailableDeliveryMapLayout({
    offers, search, onSearch, onRefresh, onAccept, onDecline, onView, acceptingId, decliningId, refreshing,
}: {
  offers: AvailableDeliveryOffer[]
  search: string
  onSearch: (value: string) => void
  onRefresh: () => void
  onAccept: (id: string) => void
  onDecline: (id: string) => void
  onView: (offer: AvailableDeliveryOffer) => void
  acceptingId: string | null
  decliningId: string | null
  refreshing: boolean
}) {
  const [mobileTab, setMobileTab] = useState<"entregas" | "mapa">("entregas")
  return (
    <section className="flex min-h-[calc(100dvh-150px)] flex-col overflow-hidden bg-white dark:bg-dark-background">
      <header className="flex flex-col gap-4 border-b border-brand-border px-4 py-4 dark:border-dark-border md:flex-row md:items-center md:justify-between md:px-6">
        <div>
          <h1 className="text-xl font-bold text-brand-dark dark:text-dark-heading md:text-2xl">Entregas Disponíveis</h1>
          <p className="mt-1 text-sm text-brand-inactive-text dark:text-dark-body">Ofertas de entrega em tempo real aguardando aceite na sua região.</p>
        </div>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1 md:w-80 md:flex-none">
            <Input name="search" label="" placeholder="Buscar loja, cliente ou endereço" value={search} onChange={(event) => onSearch(event.target.value)} prefix={<SearchIcon size={17} />} className="h-10" variant="full-rounded" />
          </div>
          <Button variant="outline" onClick={onRefresh} disabled={refreshing} className="h-10 w-10 shrink-0 p-0" aria-label="Atualizar entregas"><ReloadIcon size={16} className={refreshing ? "animate-spin" : ""} /></Button>
        </div>
      </header>

      <div className="grid grid-cols-2 border-b border-brand-border dark:border-dark-border lg:hidden">
        {([ ["entregas", `Entregas (${offers.length})`], ["mapa", "Mapa"] ] as const).map(([tab, label]) => (
          <button key={tab} onClick={() => setMobileTab(tab)} className={`py-3 text-sm font-semibold ${mobileTab === tab ? "border-b-2 border-brand-green text-brand-green" : "text-brand-inactive-text"}`}>{label}</button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-2">
        <div className={`${mobileTab === "mapa" ? "hidden lg:block" : ""} min-h-0 overflow-y-auto border-r border-brand-border p-4 dark:border-dark-border md:p-6`}>
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold text-brand-dark dark:text-dark-heading">{offers.length} {offers.length === 1 ? "oportunidade" : "oportunidades"}</h2><span className="text-xs text-brand-inactive-text dark:text-dark-body">Toque em um card para ver os detalhes</span></div>
          {offers.length ? <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {offers.map((offer) => <AvailableDeliveryGridCard key={offer.assignment_id || offer.id} offer={offer} onAccept={onAccept} onDecline={onDecline} onView={onView} isAccepting={acceptingId === (offer.assignment_id || offer.id)} isDeclining={decliningId === (offer.assignment_id || offer.id)} />)}
          </div> : <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-brand-border p-8 text-center dark:border-dark-border"><div><p className="font-semibold text-brand-dark dark:text-dark-heading">Nenhuma entrega encontrada</p><p className="mt-1 text-sm text-brand-inactive-text">As oportunidades disponíveis na sua região aparecem aqui.</p></div></div>}
        </div>
        <div className={`${mobileTab === "entregas" ? "hidden lg:block" : ""} min-h-[55vh] bg-brand-gray p-4 dark:bg-dark-border/20 lg:min-h-0`}>
          <AvailableDeliveriesMap offers={offers} />
        </div>
      </div>
    </section>
  )
}
