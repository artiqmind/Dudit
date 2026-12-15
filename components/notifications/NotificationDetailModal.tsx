"use client"

import { useCallback, useEffect, useState, type ComponentType } from "react"
import Link from "next/link"
import {
  Badge,
  Button,
  DefaultModal,
  FormSection,
  IconPlaceholder,
  InfoCard,
  ListItem,
  ThreeDotsLoader,
} from "@/components/reusable"
import { EnforcementAppealModal } from "@/components/erp/EnforcementAppealModal"
import { getNotificationDetailAction } from "@/app/actions/notifications"
import {
  NOTIFICATION_DETAIL_KIND_LABELS,
  type NotificationDetail,
  type NotificationDetailKind,
} from "@/lib/notifications/detail"
import type { NotificationRecord } from "@/lib/notifications/types"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { formatDateTime } from "@/lib/date"
import {
  AlertTriangleIcon,
  InfoIcon,
  PackageIcon,
  ServiceIcon,
  ShieldIcon,
  StoreIcon,
  WrenchIcon,
} from "@/lib/icons"

const KIND_ICONS: Record<NotificationDetailKind, ComponentType<{ className?: string }>> = {
  report: ShieldIcon,
  showcase: StoreIcon,
  risk: AlertTriangleIcon,
  enforcement: ShieldIcon,
  service_order: WrenchIcon,
  appeal: InfoIcon,
}

const ENTITY_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  product: PackageIcon,
  service: ServiceIcon,
  partner: StoreIcon,
  store: StoreIcon,
}

interface NotificationDetailModalProps {
  notification: NotificationRecord | null
  onClose: () => void
}

export function NotificationDetailModal({ notification, onClose }: NotificationDetailModalProps) {
  const [detail, setDetail] = useState<NotificationDetail | null>(null)
  const [detailForId, setDetailForId] = useState<string | null>(null)
  const [hasError, setHasError] = useState(false)
  const [showAppeal, setShowAppeal] = useState(false)

  const notificationId = notification?.id ?? null

  const loadDetail = useCallback(async () => {
    if (!notificationId) return
    setHasError(false)

    try {
      const result = await getNotificationDetailAction(notificationId)
      if ("detail" in result && result.detail) {
        setDetail(result.detail)
      } else {
        setDetail(null)
        setHasError(true)
      }
    } catch {
      setDetail(null)
      setHasError(true)
    } finally {
      setDetailForId(notificationId)
    }
  }, [notificationId])

  useEffect(() => {
    if (!notificationId) {
      setDetail(null)
      setDetailForId(null)
      setHasError(false)
      setShowAppeal(false)
      return
    }

    setDetail(null)
    setDetailForId(null)
    setShowAppeal(false)
    void loadDetail()
  }, [notificationId, loadDetail])

  // Evita mostrar o conteúdo da notificação anterior no primeiro paint depois
  // de trocar o item selecionado.
  const visibleDetail = detailForId === notificationId ? detail : null
  const isPending = Boolean(notificationId) && !visibleDetail && !hasError

  const notificationType = String(notification?.type ?? "")
  const fallbackKind: NotificationDetailKind | null =
    notificationType === "service_order_assigned" ||
    notificationType === "service_order_status_changed" ||
    notification?.entity_type === "service_order"
      ? "service_order"
      : null

  const title = visibleDetail
    ? NOTIFICATION_DETAIL_KIND_LABELS[visibleDetail.kind]
    : fallbackKind
      ? NOTIFICATION_DETAIL_KIND_LABELS[fallbackKind]
      : "Detalhes da notificação"

  const EntityIcon = visibleDetail?.entity
    ? ENTITY_ICONS[visibleDetail.entity.type] ?? InfoIcon
    : InfoIcon
  const KindIcon = visibleDetail ? KIND_ICONS[visibleDetail.kind] : InfoIcon

  return (
    <>
      <DefaultModal
        isOpen={Boolean(notification)}
        onClose={onClose}
        title={title}
        maxWidth="md"
        footer={
          visibleDetail && (visibleDetail.appeal || visibleDetail.cta) ? (
            <div className="flex w-full items-center gap-3 sm:justify-end">
              {visibleDetail.appeal && (
                <Button variant="outline" onClick={() => setShowAppeal(true)} className="h-11 flex-1 sm:flex-none">
                  Recorrer
                </Button>
              )}
              {visibleDetail.cta && (
                <Button asChild className="h-11 flex-1 sm:flex-none">
                  <Link href={visibleDetail.cta.href} onClick={onClose} prefetch={false}>
                    {visibleDetail.cta.label}
                  </Link>
                </Button>
              )}
            </div>
          ) : undefined
        }
      >
        {isPending ? (
          <div className="space-y-4">
            {notification?.message ? (
              <InfoCard title={notification.title} message={notification.message} color="gray" />
            ) : null}
            <div className="flex items-center justify-center py-6">
              <ThreeDotsLoader />
            </div>
          </div>
        ) : hasError ? (
          <IconPlaceholder
            title="Não foi possível abrir os detalhes"
            subtitle="Tente novamente em instantes."
            buttons={[{ text: "Tentar de novo", action: () => void loadDetail() }]}
          />
        ) : visibleDetail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-border bg-brand-slate dark:border-dark-border dark:bg-dark-border/50">
                  <KindIcon className="h-4 w-4 text-brand-inactive-text dark:text-dark-body" />
                </span>
                <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                  {formatDateTime(new Date(visibleDetail.createdAt))}
                </p>
              </div>
              {visibleDetail.statusLabel ? (
                <Badge variant={visibleDetail.statusTone}>{visibleDetail.statusLabel}</Badge>
              ) : null}
            </div>

            {visibleDetail.entity ? (
              <ListItem
                icon={
                  visibleDetail.entity.image
                    ? getR2ImageUrl(visibleDetail.entity.image, "thumb")
                    : EntityIcon
                }
                title={visibleDetail.entity.name || visibleDetail.entity.label}
                description={visibleDetail.entity.label}
              />
            ) : null}

            {visibleDetail.reason ? (
              <InfoCard title="Motivo" message={visibleDetail.reason} color="orange" />
            ) : null}

            {visibleDetail.details ? (
              <InfoCard title="Descrição" message={visibleDetail.details} color="gray" />
            ) : null}

            {visibleDetail.resolution ? (
              <InfoCard
                title="Resposta da moderação"
                message={visibleDetail.resolution}
                color="green"
              />
            ) : null}

            {visibleDetail.facts.length > 0 ? (
              <FormSection title="Detalhes">
                <div className="rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface px-4">
                  {visibleDetail.facts.map((fact, index) => (
                    <div
                      key={`${fact.label}-${index}`}
                      className="flex items-start justify-between gap-4 py-3 border-b border-brand-border last:border-0 dark:border-dark-border"
                    >
                      <span className="text-xs text-brand-inactive-text dark:text-dark-body">
                        {fact.label}
                      </span>
                      <span className="text-sm font-semibold text-right text-brand-dark dark:text-dark-heading break-words">
                        {fact.value}
                      </span>
                    </div>
                  ))}
                </div>
              </FormSection>
            ) : null}
          </div>
        ) : null}
      </DefaultModal>

      {visibleDetail?.appeal ? (
        <EnforcementAppealModal
          isOpen={showAppeal}
          onClose={() => setShowAppeal(false)}
          caseId={visibleDetail.appeal.caseId}
          entityId={visibleDetail.appeal.entityId}
          entityName={visibleDetail.appeal.entityName}
          entityType={visibleDetail.appeal.entityType}
          reason={visibleDetail.appeal.reason}
        />
      ) : null}
    </>
  )
}
