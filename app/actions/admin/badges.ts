"use server"

import { requireAdminScope } from "@/lib/auth/admin-authorization"
import { getReportsStats } from "@/app/actions/admin/reports"
import { getAdminDashboardStats } from "@/app/actions/admin/audit-logs"

export interface AdminSidebarBadges {
    moderation: number
    reports: number
}

export async function getAdminSidebarBadgesAction(): Promise<AdminSidebarBadges> {
    try {
        await requireAdminScope("moderation")

        const [dashStats, reportsStats] = await Promise.all([
            getAdminDashboardStats().catch(() => null),
            getReportsStats().catch(() => null),
        ])

        return {
            moderation: dashStats?.pendingModeration || 0,
            reports: reportsStats?.pending || 0,
        }
    } catch {
        return {
            moderation: 0,
            reports: 0,
        }
    }
}
