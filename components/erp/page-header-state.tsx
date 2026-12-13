"use client"

import { useEffect } from "react"
import { useSidebar } from "@/lib/sidebar-context"

interface ERPPageHeaderProps {
  title?: string
  backHref?: string
  onBack?: () => void
  isSubPage?: boolean
}

/**
 * Component to declaratively set the ERP Header state from any page (Server or Client).
 * Usage: <ERPPageHeader title="Products" backHref="/erp" />
 */
export function ERPPageHeader({ title, backHref, onBack, isSubPage }: ERPPageHeaderProps) {
  const { setBaseHeader, setHeaderOverride } = useSidebar()

  useEffect(() => {
    const config = {
      title,
      backHref,
      onBack,
      isSubPage,
    }
    if (isSubPage) {
      setHeaderOverride(config)
      return () => setHeaderOverride(null)
    }
    setBaseHeader(config)
  }, [title, backHref, onBack, isSubPage, setBaseHeader, setHeaderOverride])

  return null
}
