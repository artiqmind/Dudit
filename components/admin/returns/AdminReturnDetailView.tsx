"use client"

import { useEffect, useState } from "react"
import { IconPlaceholder, ThreeDotsLoader } from "@/components/reusable"
import { ReturnIcon } from "@/lib/icons"
import { getAdminReturnRequestDetail } from "@/app/actions/admin/return-detail"
import AdminReturnDetailClient from "./AdminReturnDetailClient"

interface AdminReturnDetailViewProps {
    returnId: string
    onBack: () => void
    /** view = somente leitura (mesmo layout do detalhe do ERP); edit = formulário admin. */
    mode?: "view" | "edit"
    /** Abre o modo de edição a partir do detalhe (dropdown "Editar"). */
    onEdit?: () => void
}

/**
 * Detalhe de devolução no painel admin.
 *
 * Busca o detalhe completo por ID (funciona também em deep links
 * `/ddt-admin/returns?view=<id>`, quando o item não está na listagem carregada)
 * e renderiza o mesmo `CreateReturnPage` do ERP, com aba extra
 * "Comprador e Loja" usando os cards padrão do admin.
 */
export default function AdminReturnDetailView({
    returnId,
    onBack,
    mode = "view",
    onEdit,
}: AdminReturnDetailViewProps) {
    const [detail, setDetail] = useState<any>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [refreshKey, setRefreshKey] = useState(0)

    useEffect(() => {
        let cancelled = false
        setIsLoading(true)
        setDetail(null)

        const fetchDetail = async () => {
            try {
                const data = await getAdminReturnRequestDetail(returnId)
                if (!cancelled) setDetail(data)
            } catch (err) {
                console.error("[ADMIN_RETURN_DETAIL] fetch failed:", err)
            } finally {
                if (!cancelled) setIsLoading(false)
            }
        }

        if (returnId) {
            fetchDetail()
        } else {
            setIsLoading(false)
        }

        return () => {
            cancelled = true
        }
    }, [returnId, refreshKey])

    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <ThreeDotsLoader />
            </div>
        )
    }

    if (!detail) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] p-6 text-center">
                <IconPlaceholder
                    icon={ReturnIcon}
                    containerSize="w-16 h-16 mb-2"
                    iconSize="w-6 h-6"
                    title="Solicitação não encontrada"
                    subtitle="A solicitação pode ter sido removida ou o link está incorreto."
                    itemButton={{
                        text: "Voltar às devoluções",
                        action: onBack,
                        variant: "outline",
                    }}
                />
            </div>
        )
    }

    return (
        <AdminReturnDetailClient
            detail={detail}
            onBack={onBack}
            mode={mode}
            onEdit={onEdit}
            onRefresh={() => setRefreshKey((k) => k + 1)}
        />
    )
}
