"use client"

import type React from "react"
import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { MapPinIcon, PlusIcon } from "@/lib/icons"
import { Button } from "@/components/reusable/Button"
import DefaultModal from "@/components/reusable/DefaultModal"
import { RadioButton } from "@/components/reusable/RadioButton"
import { AddressFormModal } from "@/components/reusable/AddressFormModal"
import { getAddressesAction, setDefaultAddressAction } from "@/app/actions/shared/addresses"
import { fetchCSRFTokenSingleton } from "@/hooks/use-csrf-token"
import {
    DUDIT_ACTIVE_ADDRESS_STORAGE_KEY,
    notifyAddressUpdated,
    useAddressSync,
} from "@/lib/utils/address-sync"

interface DeliveryAddressModalProps {
    isOpen: boolean
    onClose: () => void
    user: { id: string } | null
    onAddressSelected?: (address: any, citySlug?: string | null) => void
}

export const DeliveryAddressModal: React.FC<DeliveryAddressModalProps> = ({
    isOpen,
    onClose,
    user,
    onAddressSelected,
}) => {
    const router = useRouter()
    const userId = user?.id || ""

    const [userAddresses, setUserAddresses] = useState<any[]>([])
    const [selectedAddressId, setSelectedAddressId] = useState<string>("")
    const [isLoading, setIsLoading] = useState(false)
    const [showAddressForm, setShowAddressForm] = useState(false)

    const loadUserAddresses = useCallback(
        async (preferredId?: string) => {
            if (!userId) return
            setIsLoading(true)
            try {
                const res = await getAddressesAction(userId, "user")
                if (res.addresses && res.addresses.length > 0) {
                    const list = res.addresses as any[]
                    setUserAddresses(list)
                    const storedActiveId =
                        typeof window !== "undefined"
                            ? localStorage.getItem(DUDIT_ACTIVE_ADDRESS_STORAGE_KEY)
                            : null
                    if (preferredId && list.some((a: any) => a.id === preferredId)) {
                        setSelectedAddressId(preferredId)
                    } else if (storedActiveId && list.some((a: any) => a.id === storedActiveId)) {
                        setSelectedAddressId(storedActiveId)
                    } else {
                        const def = list.find((a: any) => a.is_default) || list[0]
                        if (def) setSelectedAddressId(def.id)
                    }
                } else {
                    setUserAddresses([])
                    setSelectedAddressId("")
                }
            } catch (err) {
                console.error("Error loading user addresses in header:", err)
            } finally {
                setIsLoading(false)
            }
        },
        [userId],
    )

    useEffect(() => {
        if (isOpen && userId) {
            void loadUserAddresses()
        }
    }, [isOpen, userId, loadUserAddresses])

    useAddressSync(
        useCallback(
            (updatedId?: string) => {
                if (isOpen && userId) {
                    void loadUserAddresses(updatedId)
                }
            },
            [isOpen, userId, loadUserAddresses],
        ),
    )

    const handleSelectAddress = (id: string) => {
        setSelectedAddressId(id)
        const addr = userAddresses.find((a) => a.id === id)
        notifyAddressUpdated(id, addr)
        onAddressSelected?.(addr)
        onClose()
    }

    const handleSetDefault = async (e: React.MouseEvent, addrId: string) => {
        e.stopPropagation()
        if (!userId) return
        try {
            const csrfToken = (await fetchCSRFTokenSingleton()) || ""
            const result = await setDefaultAddressAction(addrId, "user", userId, csrfToken)
            if (!result.error) {
                setUserAddresses((prev) => prev.map((a) => ({ ...a, is_default: a.id === addrId })))
                setSelectedAddressId(addrId)
                const target = userAddresses.find((a) => a.id === addrId)
                notifyAddressUpdated(addrId, target, (result as any)?.citySlug)
                onAddressSelected?.(target, (result as any)?.citySlug)
                router.refresh()
            }
        } catch (err) {
            console.error("Erro ao definir endereço padrão:", err)
        }
    }

    const handleNewAddressSaved = async (savedAddr: any) => {
        setUserAddresses((prev) => {
            if (savedAddr.is_default) {
                return [...prev.map((a) => ({ ...a, is_default: false })), savedAddr]
            }
            return [...prev, savedAddr]
        })
        setSelectedAddressId(savedAddr.id)
        notifyAddressUpdated(savedAddr.id, savedAddr, (savedAddr as any)?.citySlug)
        onAddressSelected?.(savedAddr, (savedAddr as any)?.citySlug)
        setShowAddressForm(false)
        onClose()
        router.refresh()
    }

    if (!isOpen && !showAddressForm) return null

    return (
        <>
            <DefaultModal
                isOpen={isOpen}
                onClose={onClose}
                title="Selecione o endereço de entrega"
                maxWidth="md"
            >
                <div className="space-y-4">
                    {!user ? (
                        <div className="text-center py-6 space-y-3">
                            <MapPinIcon size={32} className="mx-auto text-brand-inactive-text" />
                            <p className="text-sm text-brand-inactive-text dark:text-dark-body">
                                Entre na sua conta para selecionar ou cadastrar seus endereços de entrega.
                            </p>
                            <Button
                                onClick={() => {
                                    onClose()
                                    router.push("/auth/login")
                                }}
                                className="w-full"
                            >
                                Entrar na minha conta
                            </Button>
                        </div>
                    ) : isLoading && userAddresses.length === 0 ? (
                        <div className="space-y-2.5 py-2">
                            {[1, 2].map((i) => (
                                <div
                                    key={i}
                                    className="h-[76px] rounded-xl bg-brand-gray dark:bg-dark-border/30 animate-pulse"
                                />
                            ))}
                        </div>
                    ) : userAddresses.length === 0 ? (
                        <div className="text-center py-6 space-y-3">
                            <MapPinIcon size={32} className="mx-auto text-brand-inactive-text" />
                            <p className="text-sm text-brand-inactive-text dark:text-dark-body">
                                Nenhum endereço cadastrado
                            </p>
                            <Button
                                onClick={() => {
                                    onClose()
                                    setShowAddressForm(true)
                                }}
                                className="w-full"
                            >
                                Cadastrar endereço
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-2.5 max-h-[360px] overflow-y-auto custom-scrollbar pr-1">
                            {userAddresses.map((addr: any) => {
                                const isSelected = addr.id === selectedAddressId
                                return (
                                    <div
                                        key={addr.id}
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => handleSelectAddress(addr.id)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") {
                                                e.preventDefault()
                                                handleSelectAddress(addr.id)
                                            }
                                        }}
                                        className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                                            isSelected
                                                ? "border-brand-green bg-brand-green/5 shadow-sm ring-1 ring-brand-green"
                                                : "border-brand-border dark:border-dark-border hover:border-brand-dark/40 dark:hover:border-dark-heading/40 bg-white dark:bg-dark-surface"
                                        }`}
                                    >
                                        <div className="mt-0.5">
                                            <RadioButton
                                                name="header_address_selection"
                                                value={addr.id}
                                                checked={isSelected}
                                                onChange={() => handleSelectAddress(addr.id)}
                                            />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="font-semibold text-sm text-brand-dark dark:text-dark-heading truncate">
                                                    {addr.street}, {addr.number}
                                                </span>
                                                {addr.is_default ? (
                                                    <span className="text-[10px] uppercase font-bold text-brand-green bg-brand-green/10 px-1.5 py-0.5 rounded shrink-0">
                                                        Padrão
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        title="Definir como endereço padrão"
                                                        onClick={(e) => handleSetDefault(e, addr.id)}
                                                        className="text-[11px] font-medium text-brand-green hover:underline ml-auto shrink-0"
                                                    >
                                                        Tornar padrão
                                                    </button>
                                                )}
                                            </div>
                                            <p className="text-xs text-brand-inactive-text dark:text-dark-body truncate mt-0.5">
                                                {addr.neighborhood}, {addr.city} - {addr.state}
                                            </p>
                                            {addr.zip_code && (
                                                <p className="text-[11px] text-brand-inactive-text/80 dark:text-dark-body/80 mt-0.5">
                                                    CEP: {addr.zip_code}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                            {userAddresses.length < 5 && (
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        onClose()
                                        setShowAddressForm(true)
                                    }}
                                    className="w-full mt-2"
                                >
                                    <PlusIcon size={16} className="mr-1.5" />
                                    Novo endereço
                                </Button>
                            )}
                        </div>
                    )}
                </div>
            </DefaultModal>

            {userId && (
                <AddressFormModal
                    isOpen={showAddressForm}
                    onClose={() => setShowAddressForm(false)}
                    entityId={userId}
                    isFirstAddress={userAddresses.length === 0}
                    onSaved={handleNewAddressSaved}
                />
            )}
        </>
    )
}
