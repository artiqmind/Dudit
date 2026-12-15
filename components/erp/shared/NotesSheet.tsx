"use client"

import React from "react"
import { XIcon } from "@/lib/icons"
import { Button, FormTextarea } from "@/components/reusable"
import BottomSheet from "@/components/BottomSheet"
import Portal from "@/components/Portal"
import { useMediaQuery } from "@/components/erp/hooks"
import { useModalLayer } from "@/lib/modal-stack"

function DesktopSheet({
    isOpen,
    onClose,
    title,
    children,
    footer,
}: {
    isOpen: boolean
    onClose: () => void
    title: string
    children: React.ReactNode
    footer?: React.ReactNode
}) {
    // z-index dinâmico: este sheet abre acima de tudo que já estava aberto.
    const zIndex = useModalLayer(isOpen)
    return (
        <Portal>
            <div
                className={`fixed inset-0 z-50 bg-black/50 transition-opacity duration-300 ${isOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
                style={{ zIndex }}
                onClick={onClose}
            >
                <div
                    className={`fixed right-4 top-4 bottom-4 w-[450px] overflow-hidden rounded-2xl bg-white shadow-2xl transition-transform duration-300 dark:bg-dark-surface ${isOpen ? "translate-x-0" : "translate-x-[120%]"}`}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="flex h-full flex-col bg-white dark:bg-dark-surface">
                        <header className="flex shrink-0 items-center justify-between border-b border-brand-border bg-white p-6 dark:border-dark-border dark:bg-dark-surface">
                            <h2 className="text-xl font-bold text-brand-dark dark:text-dark-heading">{title}</h2>
                            <Button variant="filled" onClick={onClose} size="icon" className="hidden lg:flex">
                                <XIcon className="h-5 w-5" />
                            </Button>
                        </header>
                        <div className="flex-1 overflow-y-auto">{children}</div>
                        {footer && (
                            <div className="shrink-0 border-t border-brand-border p-6 dark:border-dark-border">
                                {footer}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </Portal>
    )
}

interface NotesSheetProps {
    isOpen: boolean
    onClose: () => void
    onConfirm: () => void
    title?: string
    value: string
    onChange: (value: string) => void
    placeholder?: string
    confirmText?: string
}

export default function NotesSheet({
    isOpen,
    onClose,
    onConfirm,
    title = "Adicionar Observação",
    value,
    onChange,
    placeholder = "Digite alguma observação que sairá no pedido...",
    confirmText = "Confirmar",
}: NotesSheetProps) {
    const isMobile = useMediaQuery("(max-width: 1024px)")

    const textarea = (
        <FormTextarea
            label=""
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            name="notes"
            rows={5}
            maxLength={500}
            showCharacterCount
        />
    )

    const actions = (
        <div className="flex items-center gap-3">
            <Button variant="outline" className="flex-1" onClick={onClose}>
                Cancelar
            </Button>
            <Button className="flex-1" onClick={onConfirm}>
                {confirmText}
            </Button>
        </div>
    )

    const content = (
        <div className="space-y-4 p-6">
            {textarea}
        </div>
    )

    if (isMobile) {
        return (
            <BottomSheet isOpen={isOpen} onClose={onClose} title={title} footer={actions}>
                {textarea}
            </BottomSheet>
        )
    }

    return (
        <DesktopSheet isOpen={isOpen} onClose={onClose} title={title} footer={actions}>
            {content}
        </DesktopSheet>
    )
}
