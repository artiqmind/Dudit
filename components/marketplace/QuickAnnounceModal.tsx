"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { DefaultModal, ListItem } from "@/components/reusable"
import { Package, WrenchIcon, ChevronRightIcon } from "@/lib/icons"
import { getUserPartnerAnnounceCapabilities } from "@/app/actions/auth/partner-access"

interface QuickAnnounceModalProps {
    isOpen: boolean
    onClose: () => void
    userProfile?: any
}

export function QuickAnnounceModal({ isOpen, onClose, userProfile }: QuickAnnounceModalProps) {
    const router = useRouter()
    const [capabilities, setCapabilities] = useState<{
        hasPartner: boolean
        sellsProducts: boolean
        sellsServices: boolean
    }>({
        hasPartner: false,
        sellsProducts: true,
        sellsServices: true,
    })

    useEffect(() => {
        if (isOpen) {
            getUserPartnerAnnounceCapabilities()
                .then((cap) => {
                    setCapabilities(cap)
                })
                .catch(() => { })
        }
    }, [isOpen])

    const handleSelect = async (type: "product" | "service") => {
        onClose()
        if (capabilities.hasPartner) {
            if (type === "product") {
                router.push("/erp/produtos?create=true")
            } else {
                router.push("/erp/servicos?create=true")
            }
        } else {
            router.push(`/auth/login?mode=partner&announce=${type}`)
        }
    }

    const showProducts = capabilities.sellsProducts || (!capabilities.sellsProducts && !capabilities.sellsServices)
    const showServices = capabilities.sellsServices || (!capabilities.sellsProducts && !capabilities.sellsServices)

    return (
        <DefaultModal
            isOpen={isOpen}
            onClose={onClose}
            title="O que você deseja anunciar?"
            description="Escolha uma opção para começar a vender na Dudit hoje mesmo"
            maxWidth="md"
        >
            <div className="space-y-3 py-1">
                {showProducts && (
                    <ListItem
                        icon={Package}
                        title="Produto ou Desapego"
                        description="Venda itens novos, usados, eletrônicos, roupas ou produtos da sua loja"
                        right={<ChevronRightIcon />}
                        onClick={() => handleSelect("product")}
                        className="px-4 py-3"
                    />
                )}

                {showServices && (
                    <ListItem
                        icon={WrenchIcon}
                        title="Serviço ou Atendimento"
                        description="Divulgue seus serviços, agendamentos, consultoria, manutenções ou procedimentos"
                        right={<ChevronRightIcon />}
                        onClick={() => handleSelect("service")}
                        className="px-4 py-3"
                    />
                )}
            </div>
        </DefaultModal>
    )
}
