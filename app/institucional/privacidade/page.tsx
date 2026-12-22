import LegalDocumentFrame from "@/components/legal/LegalDocumentFrame"
import { renderLegalDocument } from "@/lib/legal/render-document"

export default async function LegalPage() {
  const html = await renderLegalDocument("privacidade-v1.0-dezembro-2026.txt")
  return <LegalDocumentFrame title="Política de Privacidade" html={html} />
}
