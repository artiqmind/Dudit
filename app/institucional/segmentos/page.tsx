"use client";

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    Shirt,
    Scissors,
    Wrench,
    Smartphone,
    Cake,
    Briefcase,
    ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/reusable/Button';
import { GridLines, SectionHeader, CTA, Navbar, Footer, FaqSection } from '@/components/InstitucionalShared';
import { SEGMENTOS_FAQ } from '@/lib/constants/institutional-faq';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const segments = [
    {
        icon: <Shirt className="w-5 h-5 text-brand-green" />,
        title: "Lojas de Roupas e Calçados",
        pain: "CHEGA DE VENDER PEÇA QUE JÁ ACABOU",
        description: "Controle grade de cores e tamanhos, imprima etiquetas com código de barras, passe vendas no celular e venda online com o mesmo estoque.",
        type: "fashion",
        href: "/segmentos/lojas-de-roupas-e-calcados",
    },
    {
        icon: <Scissors className="w-5 h-5 text-brand-green" />,
        title: "Salões de Beleza e Barbearias",
        pain: "CHEGA DE RESPONDER HORÁRIO MEIA-NOITE",
        description: "Agenda online 24h pro cliente marcar sozinho, venda de produtos no balcão e controle de comissões da equipe.",
        type: "beauty",
        href: "/segmentos/saloes-e-barbearias",
    },
    {
        icon: <Wrench className="w-5 h-5 text-brand-green" />,
        title: "Oficinas Mecânicas e Auto Centers",
        pain: "CHEGA DE ORÇAMENTO PERDIDO",
        description: "Envie orçamentos pra aprovação no WhatsApp, abra ordens de serviço (OS) com fotos e controle peças no estoque.",
        type: "technical",
        href: "/segmentos/oficinas-e-tecnicos",
    },
    {
        icon: <Smartphone className="w-5 h-5 text-brand-green" />,
        title: "Assistência Técnica e Celulares",
        pain: "CHEGA DE DÚVIDA SOBRE GARANTIA",
        description: "Ficha de entrada com fotos do aparelho, aprovação pelo WhatsApp, baixa automática de peças e histórico de garantia.",
        type: "assistance",
        href: "/segmentos/assistencia-tecnica-celulares",
    },
    {
        icon: <Cake className="w-5 h-5 text-brand-green" />,
        title: "Confeitarias, Docerias e Marmitas",
        pain: "CHEGA DE PEDIDO BAGUNÇADO NO ZAP",
        description: "Cardápio digital na bio com sabores, tamanhos e adicionais — o pedido chega pronto no WhatsApp sem pagar comissão.",
        type: "confectionery",
        href: "/segmentos/confeitarias-e-alimentacao",
    },
    {
        icon: <Briefcase className="w-5 h-5 text-brand-green" />,
        title: "Autônomos e Prestadores de Serviços",
        pain: "CHEGA DE ORÇAMENTO IMPROVISADO",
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
                <section className="relative bg-white dark:bg-dark-surface pt-32 pb-20 overflow-hidden flex flex-col justify-center">
                    <GridLines />
                    <div className="flex-1 flex flex-col max-w-[1400px] w-full mx-auto px-4 relative z-10">
                        <div className="grid lg:grid-cols-2 gap-12 items-center">
                            <motion.div
                                initial={{ opacity: 0, y: 24 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.55 }}
                            >
                                <span className="text-xs font-bold uppercase tracking-wider text-brand-green block mb-3">
                                    SOLUÇÕES POR SEGMENTO
                                </span>
                                <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mb-6 leading-tight">
                                    Cada negócio tem sua própria correria.{" "}
                                    <span className="text-brand-green">Escolha o seu.</span>
                                </h1>
                                <p className="text-brand-inactive-text text-lg md:text-xl mb-8 max-w-lg leading-relaxed">
                                    Veja como o Sistema de Gestão e a vitrine da Dudit funcionam na prática pro seu ramo — seja loja física, delivery ou prestação de serviço.
                                </p>
                                <div className="flex flex-wrap gap-4">
                                    <Button asChild size="lg">
                                        <Link
                                            href="/auth/login?mode=partner"
                                            prefetch={false}
                                            onClick={() => trackEvent("cta_clicked", { source: "segmentos_hero", target: "start_selling", ...getAcquisitionContext() })}
                                        >
                                            Começar grátis
                                        </Link>
                                    </Button>
                                    <Button asChild size="lg" variant="outline">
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
                                className="relative flex items-center justify-center"
                            >
                                <div className="relative z-10 w-full max-w-[440px]">
                                    <img
                                        src="/images/mascots/Segmentos.png"
                                        alt="Mascote Segmentos Dudit"
                                        className="w-full h-auto"
                                    />
                                </div>
                            </motion.div>
                        </div>
                    </div>
                </section>

                <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-brand-border">
                    <GridLines />
                    <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                        <SectionHeader
                            subtitle="ESCOLHA SEU RAMO"
                            title="Como a Dudit ajuda na rotina de cada segmento"
                        />

                        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {segments.map((segment, idx) => (
                                <motion.article
                                    key={segment.href}
                                    initial={{ opacity: 0, y: 18 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    viewport={{ once: true }}
                                    transition={{ delay: idx * 0.06 }}
                                    className="group"
                                >
                                    <Link
                                        href={segment.href}
                                        prefetch={false}
                                        onClick={() => trackEvent("cta_clicked", { source: "segmentos_card", target: "segment", segment: segment.type, ...getAcquisitionContext() })}
                                        className="flex flex-col justify-between h-full bg-brand-slate/50 dark:bg-dark-border/20 border border-brand-border dark:border-dark-border rounded-2xl p-7 hover:border-brand-green/50 hover:shadow-md transition-all"
                                    >
                                        <div>
                                            <div className="w-10 h-10 rounded-xl bg-brand-green/10 flex items-center justify-center mb-4">
                                                {segment.icon}
                                            </div>
                                            <span className="text-[11px] font-bold tracking-wider uppercase text-brand-green block mb-2">
                                                {segment.pain}
                                            </span>
                                            <h3 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-2 group-hover:text-brand-green transition-colors">
                                                {segment.title}
                                            </h3>
                                            <p className="text-brand-inactive-text text-sm leading-relaxed mb-6">
                                                {segment.description}
                                            </p>
                                        </div>
                                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green">
                                            Ver página do segmento
                                            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                                        </span>
                                    </Link>
                                </motion.article>
                            ))}
                        </div>

                        <div className="mt-12 bg-brand-slate/60 dark:bg-dark-border/20 border border-brand-border dark:border-dark-border rounded-2xl p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
                            <div>
                                <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-1">
                                    Seu ramo não está na lista — ou você só quer anunciar?
                                </h3>
                                <p className="text-sm text-brand-inactive-text">
                                    A Dudit funciona pra qualquer loja ou prestador de serviço. Você pode criar sua vitrine e anunciar na cidade e pro Brasil com 0% de comissão.
                                </p>
                            </div>
                            <Button asChild variant="outline" className="shrink-0">
                                <Link href="/institucional/vender" prefetch={false}>
                                    Anunciar na Dudit
                                    <ArrowRight className="w-4 h-4 ml-1.5" />
                                </Link>
                            </Button>
                        </div>
                    </div>
                </section>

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
