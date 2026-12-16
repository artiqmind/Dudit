import { AdminHeader } from "@/components/admin/admin-header"
import { AdminModerationPanel, type ModerationSearchType } from "@/components/admin/moderation/AdminModerationPanel"
import { getModerationQueue } from "@/app/actions/admin/moderation"

const VALID_SEARCH_TYPES: ModerationSearchType[] = ["product", "service", "recurring_plan", "partner", "review"]

export default async function ModerationPage({
    searchParams,
}: {
    searchParams: Promise<{ type?: string; id?: string }>
}) {
    const initialData = await getModerationQueue(null, 50, "all")
    const params = await searchParams
    const type = VALID_SEARCH_TYPES.includes(params.type as ModerationSearchType)
        ? (params.type as ModerationSearchType)
        : null
    const id = typeof params.id === "string" && params.id.trim() ? params.id.trim() : null
    const initialTarget = type && id ? { type, id } : null

    return (
        <>
            <AdminHeader pageTitle="Moderação" />
            <AdminModerationPanel initialData={initialData} initialTarget={initialTarget} />
        </>
    )
}
