import LegalDocumentFrame from "@/components/legal/LegalDocumentFrame"
import { renderLegalDocument } from "@/lib/legal/render-document"

export default async function LegalPage() {
  const html = await renderLegalDocument("dpa-v1.0-dezembro-2026.txt")
  return <LegalDocumentFrame title="Acordo de Tratamento de Dados Pessoais" html={html} />
}
