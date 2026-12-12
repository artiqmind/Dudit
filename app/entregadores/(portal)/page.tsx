import type { Metadata } from "next"
import { FadeIn } from "@/components/animations/FadeIn"
import { getDeliveryDashboardAction, listMyDeliveryAssignmentsAction } from "@/app/actions/delivery-drivers"
import DeliveryDashboard from "@/components/delivery/DeliveryDashboard"

export const metadata: Metadata = {
  title: "Início do Entregador",
  robots: {
    index: false,
    follow: false,
  },
}

export const dynamic = "force-dynamic"

export default function DeliveryPortalPage() {
  return <PortalHome />
}

async function PortalHome() {
  const [dashboardResult, assignmentsResult] = await Promise.all([
    getDeliveryDashboardAction(),
    listMyDeliveryAssignmentsAction({ bucket: "all", limit: 50 }),
  ])

  return (
    <FadeIn className="p-4">
      <DeliveryDashboard
        dashboard={dashboardResult.success ? dashboardResult.data : null}
        deliveries={assignmentsResult.success ? assignmentsResult.items || [] : []}
      />
    </FadeIn>
  )
}
