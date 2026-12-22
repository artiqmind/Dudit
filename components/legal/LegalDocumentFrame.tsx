"use client"

import { useRouter } from "next/navigation"
import { GridLines, Navbar, Footer } from "@/components/InstitucionalShared"

export default function LegalDocumentFrame({ title, html }: { title: string; html: string }) {
  const router = useRouter()
  const onNavigate = (page: string) => {
    const routes: Record<string, string> = {
      home: "/institucional/vender",
      segments: "/institucional/segmentos",
      pricing: "/institucional/planos",
      terms: "/institucional/termos",
      privacidade: "/institucional/privacidade",
      dpa: "/institucional/dpa",
      "start-selling": "/auth/login?mode=partner",
    }
    if (routes[page]) router.push(routes[page])
  }

  return (
    <div className="min-h-screen bg-white dark:bg-dark-surface">
      <Navbar onNavigate={onNavigate} />
      <main className="pt-32 pb-24">
        <section className="relative overflow-hidden pb-12">
          <GridLines />
          <div className="relative z-10 mx-auto max-w-4xl px-4 text-center">
            <p className="mb-4 text-sm font-bold text-brand-dark dark:text-dark-heading">Versão 1.0 · Dezembro de 2026</p>
            <h1 className="text-3xl font-bold text-brand-dark dark:text-dark-heading md:text-5xl">{title}</h1>
          </div>
        </section>
        <article
          className="mx-auto max-w-4xl overflow-x-auto px-4 text-brand-dark dark:text-dark-heading
            [&_h1]:mb-6 [&_h1]:text-2xl [&_h1]:font-bold
            [&_h2]:mb-4 [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-bold
            [&_h3]:mb-3 [&_h3]:mt-8 [&_h3]:text-lg [&_h3]:font-bold
            [&_p]:my-4 [&_p]:leading-relaxed [&_li]:my-2 [&_ul]:list-disc [&_ul]:pl-6
            [&_ol]:list-decimal [&_ol]:pl-6 [&_a]:underline [&_table]:my-6
            [&_th]:border [&_th]:p-3 [&_td]:border [&_td]:p-3 [&_hr]:my-8"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </main>
      <Footer onNavigate={onNavigate} />
    </div>
  )
}
