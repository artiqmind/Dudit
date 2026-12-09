"use client";

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    ArrowRightIcon,
    ShoppingBagIcon,
    ClockIcon,
    SettingsIcon,
    FileVerifiedIcon,
    StoreIcon,
    BriefcaseIcon,
} from '@/lib/icons';
import { Button } from '@/components/reusable/Button';
import { GridLines, SectionHeader, CTA, Navbar, Footer, FaqSection, CompactBanner } from '@/components/InstitucionalShared';
import { SEGMENTOS_FAQ } from '@/lib/constants/institutional-faq';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const segments = [
    {
        icon: ShoppingBagIcon,
        title: "Lojas de Roupas e Calçados",
        description: "Controle grade de cores e tamanhos, imprima etiquetas com código de barras, passe vendas no celular e venda online com o mesmo estoque.",
        type: "fashion",
        href: "/segmentos/lojas-de-roupas-e-calcados",
    },
    {
        icon: ClockIcon,
        title: "Salões de Beleza e Barbearias",
        description: "Agenda online 24h pro cliente marcar sozinho, venda de produtos no balcão e controle de comissões da equipe.",
        type: "beauty",
        href: "/segmentos/saloes-e-barbearias",
    },
    {
        icon: SettingsIcon,
        title: "Oficinas Mecânicas e Auto Centers",
        description: "Envie orçamentos pra aprovação no WhatsApp, abra ordens de serviço (OS) com fotos e controle peças no estoque.",
        type: "technical",
        href: "/segmentos/oficinas-e-tecnicos",
    },
    {
        icon: FileVerifiedIcon,
        title: "Assistência Técnica e Celulares",
        description: "Ficha de entrada com fotos do aparelho, aprovação pelo WhatsApp, baixa automática de peças e histórico de garantia.",
        type: "assistance",
        href: "/segmentos/assistencia-tecnica-celulares",
    },
    {
        icon: StoreIcon,
        title: "Confeitarias, Docerias e Marmitas",
        description: "Cardápio digital na bio com sabores, tamanhos e adicionais — o pedido chega pronto no WhatsApp sem pagar comissão.",
        type: "confectionery",
        href: "/segmentos/confeitarias-e-alimentacao",
    },
    {
        icon: BriefcaseIcon,
        title: "Autônomos e Prestadores de Serviços",
        description: "Vitrine do seu trabalho, orçamentos em PDF enviados pelo WhatsApp e agenda de atendimentos organizada no celular.",
        type: "freelance",
        href: "/segmentos/autonomos-e-prestadores-de-servicos",
    },
];

export default function SegmentsPage() {
    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main>
                <section className="relative flex flex-col justify-center overflow-hidden bg-white pb-20 pt-32 dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto grid w-full max-w-[1400px] items-center gap-12 px-4 lg:grid-cols-2">
                        <motion.div
                            initial={{ opacity: 0, y: 30 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6 }}
                        >
                            <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-brand-inactive-text">
                                Soluções por segmento
                            </span>

                            <h1 className="mb-6 text-4xl font-bold leading-tight text-brand-dark dark:text-dark-heading md:text-5xl">
                                Cada negócio tem sua própria correria.{" "}
                                <span className="text-brand-green">Escolha o seu.</span>
                            </h1>

                            <p className="mb-8 max-w-xl text-lg leading-relaxed text-brand-inactive-text">
                                Veja como o Sistema de Gestão e a vitrine da Dudit funcionam na prática pro seu ramo — seja loja física, delivery ou prestação de serviço.
                            </p>

                            <div className="flex flex-wrap gap-3">
                                <Button asChild size="lg">
                                    <Link
                                        href="/auth/login?mode=partner"
                                        prefetch={false}
                                        onClick={() => trackEvent("cta_clicked", { source: "segmentos_hero", target: "start_selling", ...getAcquisitionContext() })}
                                    >
                                        Começar grátis <ArrowRightIcon className="h-4 w-4" />
                                    </Link>
                                </Button>
                                <Button asChild variant="outline" size="lg">
                                    <Link href="/institucional/sistema" prefetch={false}>
                                        Ver visão geral do Sistema
                                    </Link>
                                </Button>
                            </div>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, x: 40 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.7, delay: 0.15 }}
                            className="relative mx-auto w-full max-w-lg"
                        >
                            <div className="w-full overflow-hidden rounded-3xl bg-[#eaf7f0] p-4 dark:bg-dark-border/50 md:p-6">
                                <img
                                    src="/images/mascots/Segmentos.png"
                                    alt="Mascote Segmentos Dudit"
                                    width={720}
                                    height={720}
                                    className="aspect-square h-auto w-full object-contain"
                                    fetchPriority="high"
                                />
                            </div>
                        </motion.div>
                    </div>
                </section>

                <section className="relative border-t border-brand-border bg-white py-24 dark:border-dark-border dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4">
                        <SectionHeader
                            subtitle="Escolha seu ramo"
                            title="Como a Dudit ajuda na rotina de cada segmento"
                        />

                        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                            {segments.map(({ icon: Icon, title, description, type, href }) => (
                                <Link
                                    key={href}
                                    href={href}
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "segmentos_card", target: "segment", segment: type, ...getAcquisitionContext() })}
                                    className="group flex h-full flex-col justify-between rounded-[24px] border border-brand-border bg-white p-6 transition-colors hover:border-brand-green/40 dark:border-dark-border dark:bg-dark-surface"
                                >
                                    <div>
                                        <div className="mb-4 flex items-center gap-3">
                                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-green-light dark:bg-dark-border/50">
                                                <Icon className="h-[18px] w-[18px] text-brand-dark dark:text-dark-heading" />
                                            </div>
                                            <h3 className="text-lg font-bold leading-tight text-brand-dark transition-colors group-hover:text-brand-green dark:text-dark-heading">
                                                {title}
                                            </h3>
                                        </div>
                                        <p className="mb-6 text-sm leading-relaxed text-brand-inactive-text">
                                            {description}
                                        </p>
                                    </div>
                                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green">
                                        Ver solução <ArrowRightIcon className="h-4 w-4" />
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>

                <CompactBanner
                    text="Seu ramo não está na lista — ou você só quer anunciar?"
                    buttonLabel="Anunciar na Dudit"
                    href="/institucional/vender"
                />

                <FaqSection
                    title="Dúvidas sobre segmentos"
                    items={SEGMENTOS_FAQ}
                />
                <CTA
                    title="Teste na prática pro seu negócio"
                    description="Comece grátis no celular ou computador, sem cadastrar cartão e com 0% de comissão."
                    buttonLabel="Começar grátis"
                />
            </main>
            <Footer />
        </div>
    );
}
