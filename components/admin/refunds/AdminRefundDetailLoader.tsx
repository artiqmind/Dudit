"use client"

import React, { useEffect, useState } from "react"
import { ThreeDotsLoader, IconPlaceholder } from "@/components/reusable"
import { FileIcon } from "@/lib/icons"
import { getAdminRefundRequestDetail } from "@/app/actions/admin/refund-detail"
import AdminRefundDetailView from "./AdminRefundDetailView"

interface AdminRefundDetailLoaderProps {
    refundId: string
    initialRefund?: any | null
    onBack: () => void
}

export function AdminRefundDetailLoader({
    refundId,
    initialRefund,
    onBack,
}: AdminRefundDetailLoaderProps) {
    const [detail, setDetail] = useState<any>(
        initialRefund ? { refund: initialRefund, events: [] } : null
    )
    const [isLoading, setIsLoading] = useState(true)

    useEffect(() => {
        let cancelled = false
        setIsLoading(true)
        setDetail(initialRefund ? { refund: initialRefund, events: [] } : null)

        getAdminRefundRequestDetail(refundId)
            .then((data) => {
                if (!cancelled && data) setDetail(data)
            })
            .catch((err) => {
                console.error("[ADMIN_REFUND_DETAIL] Failed to fetch detail:", err)
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false)
            })

        return () => {
            cancelled = true
        }
    }, [refundId])

    if (isLoading && !detail) {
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
                    icon={FileIcon}
                    containerSize="w-16 h-16 mb-2"
                    iconSize="w-6 h-6"
                    title="Solicitação não encontrada"
                    subtitle="A solicitação pode ter sido removida ou o link está incorreto."
                    itemButton={{
                        text: "Voltar para reembolsos",
                        action: onBack,
                        variant: "outline",
                    }}
                />
            </div>
        )
    }

    return <AdminRefundDetailView detail={detail} onBack={onBack} />
}

export default AdminRefundDetailLoader
