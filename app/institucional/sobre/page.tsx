"use client";

import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    ArrowRightIcon,
    StoreIcon,
    StoreManagementIcon,
} from '@/lib/icons';
import { Button } from '@/components/reusable/Button';
import { GridLines, SectionHeader, Navbar, Footer, FaqSection, CTA, CompactBanner } from '@/components/InstitucionalShared';
import { SOBRE_FAQ } from '@/lib/constants/institutional-faq';

const pillars = [
    {
        title: "Só anunciar no Marketplace",
        description:
            "Pra quem já tem sistema (ou não quer usar nenhum) e só quer uma vitrine pra vender por retirada, delivery na cidade ou envio pelos Correios e transportadoras pro Brasil todo, com 0% de comissão.",
        href: "/institucional/vender",
        linkLabel: "Ver como anunciar",
        icon: StoreIcon,
    },
    {
        title: "Sistema de Gestão completo",
        description:
            "Pra lojas e prestadores de serviço que querem organizar caixa, estoque, agenda online, orçamentos em PDF e ordens de serviço direto no celular ou computador.",
        href: "/institucional/sistema",
        linkLabel: "Conhecer o Sistema",
        icon: StoreManagementIcon,
    },
];

export default function SobrePage() {
    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main>
                {/* Hero padronizado com as demais institucionais */}
                <section className="relative flex flex-col justify-center overflow-hidden bg-white pb-20 pt-32 dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto grid w-full max-w-[1400px] items-center gap-12 px-4 lg:grid-cols-2">
                        <motion.div
                            initial={{ opacity: 0, y: 30 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6 }}
                        >
                            <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-brand-inactive-text">
                                Sobre a Dudit
                            </span>

                            <h1 className="mb-6 text-4xl font-bold leading-tight text-brand-dark dark:text-dark-heading md:text-5xl">
                                Vender online não precisa custar uma fatia{" "}
                                <span className="text-brand-green">de cada pedido.</span>
                            </h1>

                            <p className="mb-6 max-w-xl text-lg leading-relaxed text-brand-inactive-text">
                                A Dudit é um marketplace local e nacional com 0% de comissão: serve tanto pra vender por retirada ou delivery na sua cidade quanto pra enviar pelos Correios e transportadoras pro Brasil inteiro — e, se você quiser, ainda traz um sistema simples pra organizar o dia a dia do negócio.
                            </p>

                            <div className="flex flex-wrap gap-3">
                                <Button asChild size="lg">
                                    <Link href="/auth/login?mode=partner" prefetch={false}>
                                        Começar grátis <ArrowRightIcon className="h-4 w-4" />
                                    </Link>
                                </Button>
                                <Button asChild variant="outline" size="lg">
                                    <Link href="/explorar" prefetch={false}>
                                        Explorar Dudit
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
                            <div className="w-full overflow-hidden rounded-3xl bg-[#eaf7f0] p-4 dark:bg-dark-border/40 md:p-6">
                                <img
                                    src="/images/mascots/OndeVoceEsta.png"
                                    alt="Dudit - Marketplace local e nacional com 0% de comissão"
                                    width={720}
                                    height={720}
                                    className="aspect-square h-auto w-full object-contain"
                                    fetchPriority="high"
                                />
                            </div>
                        </motion.div>
                    </div>
                </section>

                {/* Dois jeitos de usar */}
                <section className="relative border-t border-brand-border bg-white py-24 dark:border-dark-border dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4">
                        <SectionHeader
                            subtitle="Como funciona"
                            title="Dois jeitos de usar a Dudit"
                        />

                        <div className="grid gap-6 md:grid-cols-2">
                            {pillars.map(({ title, description, href, linkLabel, icon: Icon }) => (
                                <Link
                                    key={href}
                                    href={href}
                                    prefetch={false}
                                    className="group flex flex-col justify-between rounded-[24px] border border-brand-border bg-white p-6 transition-colors hover:border-brand-green/40 dark:border-dark-border dark:bg-dark-surface"
                                >
                                    <div>
                                        <div className="mb-4 flex items-center gap-3">
                                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-green-light dark:bg-dark-border/40">
                                                <Icon className="h-[18px] w-[18px] text-brand-dark dark:text-dark-heading" />
                                            </div>
                                            <h3 className="text-lg font-bold leading-tight text-brand-dark transition-colors group-hover:text-brand-green dark:text-dark-heading">
                                                {title}
                                            </h3>
                                        </div>
                                        <p className="mb-5 text-sm leading-relaxed text-brand-inactive-text">
                                            {description}
                                        </p>
                                    </div>
                                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green">
                                        {linkLabel} <ArrowRightIcon className="h-4 w-4" />
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>

                <CompactBanner
                    text="Quer falar com a gente? Dúvidas, parcerias ou sugestões."
                    buttonLabel="Fale com a gente"
                    href="/institucional/contato"
                />

                <FaqSection
                    title="Perguntas rápidas"
                    items={SOBRE_FAQ}
                />

                <CTA
                    title="Coloque seu negócio no ar hoje"
                    description="Comece grátis no marketplace local e nacional da Dudit, com 0% de comissão."
                    buttonLabel="Começar grátis"
                />
            </main>
            <Footer />
        </div>
    );
}
