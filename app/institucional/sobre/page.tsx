"use client";

import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    ArrowRightIcon,
    StoreIcon,
    StoreManagementIcon,
    MailIcon,
    HelpCircleIcon,
} from '@/lib/icons';
import { Button } from '@/components/reusable/Button';
import { GridLines, Navbar, Footer, FaqSection } from '@/components/InstitucionalShared';
import { SOBRE_FAQ } from '@/lib/constants/institutional-faq';

export default function SobrePage() {
    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main>
                <section className="relative overflow-hidden bg-white pb-16 pt-32 dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto w-full max-w-[960px] px-4">
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.5 }}
                        >
                            <nav aria-label="Você está aqui" className="mb-6 text-sm text-brand-inactive-text">
                                <Link href="/" className="hover:text-brand-green">Início</Link>
                                <span aria-hidden="true" className="px-2">/</span>
                                <span aria-current="page" className="text-brand-dark dark:text-dark-heading">Sobre a Dudit</span>
                            </nav>

                            <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-brand-inactive-text">
                                Sobre a Dudit
                            </span>

                            <h1 className="mb-6 text-3xl font-bold leading-tight text-brand-dark dark:text-dark-heading md:text-5xl">
                                A gente acredita que vender online não precisa custar uma fatia de cada pedido.
                            </h1>

                            <div className="space-y-4 text-base leading-relaxed text-brand-inactive-text md:text-lg">
                                <p>
                                    Quem toca uma loja pequena ou presta serviço no Brasil quase sempre fica preso entre dois extremos: ou vende no improviso pelo WhatsApp e caderninho, ou entra em plataformas que cobram comissões altas sobre cada venda.
                                </p>
                                <p>
                                    A Dudit é um <strong className="text-brand-dark dark:text-dark-heading">marketplace local e nacional com 0% de comissão</strong>: serve tanto pra vender por retirada ou delivery/entrega na sua cidade quanto pra enviar pelos Correios e transportadoras pro Brasil inteiro — e, se você quiser, ainda traz um sistema simples pra organizar o dia a dia do negócio.
                                </p>
                            </div>
                        </motion.div>
                    </div>
                </section>

                <section className="border-t border-brand-border bg-brand-gray py-16 dark:border-dark-border dark:bg-dark-background">
                    <div className="mx-auto w-full max-w-[960px] px-4">
                        <h2 className="mb-6 text-2xl font-bold text-brand-dark dark:text-dark-heading">
                            Dois jeitos de usar a Dudit
                        </h2>
                        <div className="grid gap-6 md:grid-cols-2">
                            <Link
                                href="/institucional/vender"
                                prefetch={false}
                                className="group flex flex-col justify-between rounded-xl border border-brand-border bg-white p-6 transition-colors hover:border-brand-green/40 dark:border-dark-border dark:bg-dark-surface md:p-8"
                            >
                                <div>
                                    <div className="mb-6 flex items-center justify-between">
                                        <span className="text-sm font-bold tracking-widest text-brand-green">01</span>
                                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-green/10 text-brand-green">
                                            <StoreIcon className="h-5 w-5" />
                                        </span>
                                    </div>
                                    <h3 className="mb-2 text-lg font-bold text-brand-dark transition-colors group-hover:text-brand-green dark:text-dark-heading">
                                        Só anunciar no Marketplace
                                    </h3>
                                    <p className="mb-5 text-sm leading-relaxed text-brand-inactive-text">
                                        Pra quem já tem sistema (ou não quer usar nenhum) e só quer uma vitrine pra vender na cidade ou pro Brasil com 0% de comissão.
                                    </p>
                                </div>
                                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green">
                                    Ver como anunciar <ArrowRightIcon className="h-4 w-4" />
                                </span>
                            </Link>

                            <Link
                                href="/institucional/sistema"
                                prefetch={false}
                                className="group flex flex-col justify-between rounded-xl border border-brand-border bg-white p-6 transition-colors hover:border-brand-green/40 dark:border-dark-border dark:bg-dark-surface md:p-8"
                            >
                                <div>
                                    <div className="mb-6 flex items-center justify-between">
                                        <span className="text-sm font-bold tracking-widest text-brand-green">02</span>
                                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-green/10 text-brand-green">
                                            <StoreManagementIcon className="h-5 w-5" />
                                        </span>
                                    </div>
                                    <h3 className="mb-2 text-lg font-bold text-brand-dark transition-colors group-hover:text-brand-green dark:text-dark-heading">
                                        Sistema de Gestão completo
                                    </h3>
                                    <p className="mb-5 text-sm leading-relaxed text-brand-inactive-text">
                                        Pra lojas e prestadores de serviço que querem organizar caixa, estoque, agenda, orçamentos e ordens de serviço no celular ou PC.
                                    </p>
                                </div>
                                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green">
                                    Conhecer o Sistema <ArrowRightIcon className="h-4 w-4" />
                                </span>
                            </Link>
                        </div>
                    </div>
                </section>

                <section className="border-t border-brand-border bg-white py-16 dark:border-dark-border dark:bg-dark-surface">
                    <div className="mx-auto w-full max-w-[960px] px-4">
                        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-brand-border bg-brand-gray p-6 dark:border-dark-border dark:bg-dark-background sm:flex-row sm:items-center md:p-8">
                            <div>
                                <h2 className="mb-1 text-xl font-bold text-brand-dark dark:text-dark-heading">
                                    Quer falar com a gente?
                                </h2>
                                <p className="text-sm text-brand-inactive-text">
                                    Dúvidas, parcerias ou sugestões — respondemos direto por aqui.
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-3">
                                <Button asChild variant="outline">
                                    <Link href="/institucional/contato" prefetch={false}>
                                        <MailIcon className="h-4 w-4" />
                                        Contato
                                    </Link>
                                </Button>
                                <Button asChild variant="outline">
                                    <Link href="/ajuda" prefetch={false}>
                                        <HelpCircleIcon className="h-4 w-4" />
                                        Central de Ajuda
                                    </Link>
                                </Button>
                            </div>
                        </div>
                    </div>
                </section>

                <FaqSection
                    title="Perguntas rápidas"
                    items={SOBRE_FAQ}
                />
            </main>
            <Footer />
        </div>
    );
}
