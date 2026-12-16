import { AdminHeader } from "@/components/admin/admin-header"
import AdminAnalyticsDashboard from "@/components/admin/analytics/AdminAnalyticsDashboard"
import {
    getAdminOverviewAnalyticsAction,
    getUserAnalyticsAction,
    getPartnerAnalyticsAction,
    getFeatureUsageAnalyticsAction,
    type OverviewAnalyticsData,
    type UserAnalyticsData,
    type PartnerAnalyticsData,
    type FeatureUsageData,
} from "@/app/actions/admin/analytics"

export const dynamic = "force-dynamic"

export default async function AdminAnalyticsPage() {
    let initialOverview: OverviewAnalyticsData = {
        periodRange: { label: "Últimos 30 dias", start: "", end: "" },
        userStats: { total: 0, newPeriod: 0, activePeriod: 0, retentionRate: 0 },
        partnerStats: { total: 0, newPeriod: 0, activePeriod: 0, totalStores: 0 },
        activityStats: { ordersCount: 0, appointmentsCount: 0 },
        plansStats: { upgrades: 0, downgrades: 0, cancellations: 0 },
    }

    let initialUsers: UserAnalyticsData = {
        totalUsers: 0,
        newSignups: 0,
        newSignupsChange: 0,
        activeUsers: 0,
        activeUsersChange: 0,
        retainedUsers: 0,
        retentionRate: 0,
        dailySignupsTimeline: [],
    }

    let initialPartners: PartnerAnalyticsData = {
        periodRange: { label: "Últimos 30 dias", start: "", end: "" },
        totalPartners: 0,
        newPartners: 0,
        newPartnersChange: 0,
        activePartners: 0,
        partnerRetentionRate: 0,
        totalStores: 0,
        planUpgrades: 0,
        planDowngrades: 0,
        planCancellations: 0,
        recentPlanChanges: [],
        dailyPartnersTimeline: [],
    }

    let initialFeatures: FeatureUsageData = {
        featuresRanked: [],
        mostUsedFeatures: [],
        leastUsedFeatures: [],
        totalPlatformInteractions: 0,
    }

    try {
        const [overviewRes, usersRes, partnersRes, featuresRes] = await Promise.all([
            getAdminOverviewAnalyticsAction("30d"),
            getUserAnalyticsAction("30d"),
            getPartnerAnalyticsAction("30d"),
            getFeatureUsageAnalyticsAction("30d"),
        ])

        initialOverview = overviewRes
        initialUsers = usersRes
        initialPartners = partnersRes
        initialFeatures = featuresRes
    } catch (err) {
        console.error("[ADMIN_ANALYTICS_PAGE] Error fetching analytics data:", err)
    }

    return (
        <>
            <AdminHeader pageTitle="Analytics da Dudit" />
            <AdminAnalyticsDashboard
                initialOverview={initialOverview}
                initialUsers={initialUsers}
                initialPartners={initialPartners}
                initialFeatures={initialFeatures}
            />
        </>
    )
}
