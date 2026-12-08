"use client"

import type React from "react"
import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
    MapPinIcon,
    HomeIcon,
    BriefcaseIcon,
    CheckCircleIcon,
    PlusIcon,
    SearchIcon,
    XIcon,
    ChevronRightIcon,
} from "@/lib/icons"
import { Button } from "@/components/reusable/Button"
import DefaultModal from "@/components/reusable/DefaultModal"
import { Input } from "@/components/reusable/Input"
import { InfoCard } from "@/components/reusable"
import { AddressFormModal } from "@/components/reusable/AddressFormModal"
import { useSupabase } from "@/providers/supabase-provider"
import { setDefaultAddressAction } from "@/app/actions/shared/addresses"
import { fetchCSRFTokenSingleton } from "@/hooks/use-csrf-token"
import { notifyAddressUpdated } from "@/lib/utils/address-sync"
import { getCitiesData } from "@/lib/data/cities-loader"

interface SavedAddress {
    id: string
    street: string | null
    number: string | null
    complement: string | null
    neighborhood: string | null
    city: string | null
    state: string | null
    zip_code: string | null
    address_type: string | null
    is_default: boolean
}

interface DeliveryAddressModalProps {
    isOpen: boolean
    onClose: () => void
    user: { id: string } | null
    onSelectVisitorCity: (slug: string) => void
    onRequestLocation: () => void
    isLocationLoading?: boolean
    locationError?: string | null
    formatCitySlugForDisplay: (slug: string) => string
    onAddressSelected?: (address: SavedAddress, citySlug?: string | null) => void
}

function getAddressTypeLabel(type: string | null | undefined): string {
    switch (type) {
        case "casa":
            return "Casa"
        case "trabalho":
            return "Trabalho"
        case "outro":
            return "Outro"
        default:
            return "Endereço"
    }
}

function getAddressTypeIcon(type: string | null | undefined) {
    switch (type) {
        case "casa":
            return <HomeIcon size={16} className="text-brand-dark dark:text-dark-heading shrink-0" />
        case "trabalho":
            return <BriefcaseIcon size={16} className="text-brand-dark dark:text-dark-heading shrink-0" />
        default:
            return <MapPinIcon size={16} className="text-brand-dark dark:text-dark-heading shrink-0" />
    }
}

export const DeliveryAddressModal: React.FC<DeliveryAddressModalProps> = ({
    isOpen,
    onClose,
    user,
    onSelectVisitorCity,
    onRequestLocation,
    isLocationLoading = false,
    locationError,
    formatCitySlugForDisplay,
    onAddressSelected,
}) => {
    const { supabase } = useSupabase()
    const router = useRouter()

    const [addresses, setAddresses] = useState<SavedAddress[]>([])
    const [isLoadingAddresses, setIsLoadingAddresses] = useState(false)
    const [selectingId, setSelectingId] = useState<string | null>(null)
    const [errorMessage, setErrorMessage] = useState<string | null>(null)
    const [isAddModalOpen, setIsAddModalOpen] = useState(false)

    // Visitor city search
    const [visitorSearchQuery, setVisitorSearchQuery] = useState("")
    const [citiesList, setCitiesList] = useState<string[]>([])

    const loadAddresses = useCallback(async () => {
        if (!user?.id) return
        setIsLoadingAddresses(true)
        setErrorMessage(null)
        try {
            const { data, error } = await supabase
                .from("addresses")
                .select("id, street, number, complement, neighborhood, city, state, zip_code, address_type, is_default")
                .eq("user_id", user.id)
                .order("is_default", { ascending: false })
                .order("created_at", { ascending: false })

            if (error) {
                setErrorMessage("Não foi possível carregar seus endereços.")
            } else {
                setAddresses((data as SavedAddress[]) || [])
            }
        } catch {
            setErrorMessage("Não foi possível carregar seus endereços.")
        } finally {
            setIsLoadingAddresses(false)
        }
    }, [supabase, user?.id])

    useEffect(() => {
        if (!isOpen) {
            setVisitorSearchQuery("")
            setErrorMessage(null)
            return
        }
        if (user?.id) {
            void loadAddresses()
        } else if (citiesList.length === 0) {
            getCitiesData().then(setCitiesList).catch(() => {})
        }
    }, [isOpen, user?.id, loadAddresses, citiesList.length])

    const filteredCities = useMemo(() => {
        const trimmed = visitorSearchQuery.trim()
        if (trimmed.length < 2 || citiesList.length === 0) return []
        const q = trimmed
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[-\s]+/g, " ")
            .trim()
        return citiesList
            .filter((slug) => {
                const norm = slug
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .replace(/[-\s]+/g, " ")
                return norm.includes(q)
            })
            .slice(0, 5)
    }, [visitorSearchQuery, citiesList])

    const handleSelectAddress = async (addr: SavedAddress) => {
        if (!user?.id || selectingId) return
        if (addr.is_default) {
            onClose()
            return
        }

        setSelectingId(addr.id)
        setErrorMessage(null)
        try {
            const csrfToken = await fetchCSRFTokenSingleton()
            const result = await setDefaultAddressAction(addr.id, "user", user.id, csrfToken || undefined)
            if (result.error) {
                setErrorMessage(result.error)
                return
            }

            const updatedTarget = (result.address as SavedAddress) || { ...addr, is_default: true }
            setAddresses((prev) =>
                prev.map((item) => ({
                    ...item,
                    is_default: item.id === addr.id,
                })),
            )
            notifyAddressUpdated(addr.id, updatedTarget, result.citySlug)
            onAddressSelected?.(updatedTarget, result.citySlug)
            onClose()
            router.refresh()
        } catch {
            setErrorMessage("Erro ao selecionar endereço de entrega.")
        } finally {
            setSelectingId(null)
        }
    }

    const handleNewAddressSaved = async (
        savedAddress: any,
        meta: { isEdit: boolean; citySlug?: string | null },
    ) => {
        setIsAddModalOpen(false)
        await loadAddresses()
        if (savedAddress?.is_default || addresses.length === 0) {
            notifyAddressUpdated(savedAddress?.id, savedAddress, meta.citySlug)
            onAddressSelected?.(savedAddress, meta.citySlug)
            onClose()
            router.refresh()
        }
    }

    if (!isOpen && !isAddModalOpen) return null

    return (
        <>
            <DefaultModal
                isOpen={isOpen}
                onClose={onClose}
                maxWidth="md"
                title="Enviar para"
            >
                <p className="text-[13px] text-brand-inactive-text dark:text-dark-body -mt-1 mb-4">
                    {user
                        ? "Escolha o endereço para entrega e cálculo de frete."
                        : "Entre na sua conta para usar seus endereços salvos ou informe sua cidade."}
                </p>
                {user ? (
                    <div className="flex flex-col gap-3">
                        {errorMessage && <InfoCard message={errorMessage} color="red" />}

                        {isLoadingAddresses ? (
                            <div className="space-y-2.5 py-2">
                                {[1, 2].map((i) => (
                                    <div
                                        key={i}
                                        className="h-[84px] rounded-2xl bg-brand-gray dark:bg-dark-border/30 animate-pulse"
                                    />
                                ))}
                            </div>
                        ) : addresses.length === 0 ? (
                            <div className="py-6 text-center space-y-3">
                                <div className="w-12 h-12 rounded-full bg-brand-green/10 text-brand-green flex items-center justify-center mx-auto">
                                    <MapPinIcon size={22} />
                                </div>
                                <div>
                                    <p className="text-[15px] font-bold text-brand-dark dark:text-dark-heading">
                                        Nenhum endereço cadastrado
                                    </p>
                                    <p className="text-[13px] text-brand-inactive-text dark:text-dark-body mt-1 max-w-xs mx-auto">
                                        Adicione um endereço para ver opções de entrega local e calcular frete nacional.
                                    </p>
                                </div>
                                <Button
                                    onClick={() => setIsAddModalOpen(true)}
                                    leftIcon={<PlusIcon size={16} />}
                                    className="mx-auto"
                                >
                                    Adicionar endereço
                                </Button>
                            </div>
                        ) : (
                            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-0.5">
                                {addresses.map((addr) => {
                                    const isSelected = addr.is_default
                                    const isSaving = selectingId === addr.id
                                    const streetLine = [
                                        addr.street && addr.number ? `${addr.street}, ${addr.number}` : addr.street,
                                        addr.complement,
                                    ]
                                        .filter(Boolean)
                                        .join(" - ")
                                    const cityLine = [addr.neighborhood, addr.city && addr.state ? `${addr.city} - ${addr.state}` : addr.city || addr.state]
                                        .filter(Boolean)
                                        .join(" · ")

                                    return (
                                        <button
                                            key={addr.id}
                                            type="button"
                                            disabled={Boolean(selectingId)}
                                            onClick={() => handleSelectAddress(addr)}
                                            className={`w-full text-left p-4 rounded-2xl border transition-all flex items-start gap-3 cursor-pointer disabled:opacity-60 ${
                                                isSelected
                                                    ? "border-brand-green bg-brand-green/[0.04] ring-1 ring-brand-green/25"
                                                    : "border-brand-border dark:border-dark-border hover:border-brand-dark/30 dark:hover:border-white/25 bg-white dark:bg-dark-surface"
                                            }`}
                                        >
                                            <div className="mt-0.5">{getAddressTypeIcon(addr.address_type)}</div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="text-[14px] font-bold text-brand-dark dark:text-dark-heading">
                                                        {getAddressTypeLabel(addr.address_type)}
                                                    </span>
                                                    {isSelected && (
                                                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-brand-green/15 text-brand-green">
                                                            Selecionado
                                                        </span>
                                                    )}
                                                </div>
                                                {streetLine && (
                                                    <p className="text-[13px] text-brand-dark dark:text-dark-heading truncate">
                                                        {streetLine}
                                                    </p>
                                                )}
                                                {cityLine && (
                                                    <p className="text-[12px] text-brand-inactive-text dark:text-dark-body truncate">
                                                        {cityLine}
                                                    </p>
                                                )}
                                                {addr.zip_code && (
                                                    <p className="text-[12px] text-brand-inactive-text dark:text-dark-body">
                                                        CEP {addr.zip_code}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="shrink-0 mt-0.5">
                                                {isSaving ? (
                                                    <div className="w-5 h-5 border-2 border-brand-green border-t-transparent rounded-full animate-spin" />
                                                ) : isSelected ? (
                                                    <CheckCircleIcon size={20} className="text-brand-green" />
                                                ) : (
                                                    <div className="w-5 h-5 rounded-full border-2 border-gray-300 dark:border-dark-border" />
                                                )}
                                            </div>
                                        </button>
                                    )
                                })}
                            </div>
                        )}

                        <div className="pt-3 mt-1 border-t border-brand-border dark:border-dark-border flex flex-col sm:flex-row items-center justify-between gap-2">
                            {addresses.length > 0 && addresses.length < 5 && (
                                <Button
                                    variant="outline"
                                    onClick={() => setIsAddModalOpen(true)}
                                    leftIcon={<PlusIcon size={16} />}
                                    className="w-full sm:w-auto"
                                >
                                    Novo endereço
                                </Button>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    onClose()
                                    router.push("/perfil?tab=enderecos")
                                }}
                                className="text-[13px] font-medium text-brand-green hover:underline flex items-center gap-1 py-1.5 ml-auto"
                            >
                                <span>Gerenciar endereços</span>
                                <ChevronRightIcon size={14} />
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col gap-4">
                        <Button
                            onClick={() => {
                                onClose()
                                router.push("/auth/login")
                            }}
                            className="w-full"
                        >
                            Entrar na minha conta
                        </Button>

                        <div className="relative flex items-center py-1">
                            <div className="flex-grow border-t border-brand-border dark:border-dark-border" />
                            <span className="shrink-0 mx-3 text-[12px] text-brand-inactive-text dark:text-dark-body">
                                ou informe sua cidade
                            </span>
                            <div className="flex-grow border-t border-brand-border dark:border-dark-border" />
                        </div>

                        <div className="space-y-2">
                            <Input
                                placeholder="Buscar cidade... (ex: São Paulo, Bauru)"
                                value={visitorSearchQuery}
                                onChange={(e) => setVisitorSearchQuery(e.target.value)}
                                className="h-[42px] w-full"
                                variant="full-rounded"
                                prefix={<SearchIcon size={18} className="text-brand-inactive-text shrink-0" />}
                                suffix={
                                    visitorSearchQuery ? (
                                        <button
                                            type="button"
                                            onClick={() => setVisitorSearchQuery("")}
                                            className="text-gray-400 hover:text-brand-dark"
                                        >
                                            <XIcon size={16} />
                                        </button>
                                    ) : undefined
                                }
                            />

                            {filteredCities.length > 0 && (
                                <div className="flex flex-col gap-1 border border-brand-border dark:border-dark-border rounded-xl p-1">
                                    {filteredCities.map((slug) => (
                                        <button
                                            key={slug}
                                            type="button"
                                            onClick={() => {
                                                onClose()
                                                onSelectVisitorCity(slug)
                                            }}
                                            className="w-full text-left px-3 py-2.5 rounded-lg flex items-center gap-2 text-sm font-medium text-brand-dark dark:text-dark-heading hover:bg-brand-gray dark:hover:bg-dark-border/30 transition-colors"
                                        >
                                            <MapPinIcon size={15} className="text-brand-green shrink-0" />
                                            <span>{formatCitySlugForDisplay(slug)}</span>
                                        </button>
                                    ))}
                                </div>
                            )}

                            {visitorSearchQuery.trim().length >= 2 &&
                                filteredCities.length === 0 &&
                                citiesList.length > 0 && (
                                    <p className="text-center text-xs text-brand-inactive-text py-2">
                                        Nenhuma cidade encontrada
                                    </p>
                                )}
                        </div>

                        <Button
                            onClick={() => {
                                onClose()
                                onRequestLocation()
                            }}
                            disabled={isLocationLoading}
                            variant="outline"
                            className="w-full"
                        >
                            <MapPinIcon className="w-4 h-4" />
                            <span>{isLocationLoading ? "Localizando..." : "Usar minha localização"}</span>
                        </Button>

                        {locationError && <InfoCard message={locationError} color="red" />}
                    </div>
                )}
            </DefaultModal>

            {user?.id && (
                <AddressFormModal
                    isOpen={isAddModalOpen}
                    onClose={() => setIsAddModalOpen(false)}
                    entityId={user.id}
                    entityType="user"
                    isFirstAddress={addresses.length === 0}
                    onSaved={handleNewAddressSaved}
                />
            )}
        </>
    )
}
