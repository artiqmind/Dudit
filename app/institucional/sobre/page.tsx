"use client";

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Store, Wrench, Mail, HelpCircle } from 'lucide-react';
import { Button } from '@/components/reusable/Button';
import { GridLines, Navbar, Footer, FaqSection } from '@/components/InstitucionalShared';
import { SOBRE_FAQ } from '@/lib/constants/institutional-faq';

export default function SobrePage() {
    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main>
                <section className="relative bg-white dark:bg-dark-surface pt-32 pb-16 overflow-hidden">
                    <GridLines />
                    <div className="max-w-[960px] w-full mx-auto px-4 relative z-10">
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.5 }}
                        >
                            <span className="text-xs font-bold uppercase tracking-wider text-brand-green block mb-3">
                                SOBRE A DUDIT
                            </span>
                            <h1 className="text-3xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mb-6 leading-tight">
                                A gente acredita que vender online não precisa custar uma fatia de cada pedido.
                            </h1>
                            <div className="space-y-4 text-brand-inactive-text text-base md:text-lg leading-relaxed">
                                <p>
                                    Quem toca uma loja pequena ou presta serviço no Brasil quase sempre fica preso entre dois extremos: ou vende no improviso pelo WhatsApp e caderninho, ou entra em plataformas que cobram comissões altas sobre cada venda.
                                </p>
                                <p>
                                    A Dudit nasceu pra ser o meio do caminho justo: um marketplace onde você pode anunciar pra sua cidade e pro Brasil inteiro com <strong className="text-brand-dark dark:text-dark-heading">0% de comissão</strong> — e, se quiser, usar também um sistema simples pra organizar o dia a dia do negócio.
                                </p>
                            </div>
                        </motion.div>
                    </div>
                </section>

                <section className="py-16 bg-brand-slate/40 dark:bg-dark-border/15 border-t border-brand-border dark:border-dark-border">
                    <div className="max-w-[960px] w-full mx-auto px-4">
                        <h2 className="text-2xl font-bold text-brand-dark dark:text-dark-heading mb-6">
                            Dois jeitos de usar a Dudit (você escolhe)
                        </h2>
                        <div className="grid md:grid-cols-2 gap-6">
                            <Link
                                href="/institucional/vender"
                                prefetch={false}
                                className="group bg-white dark:bg-dark-surface p-7 rounded-2xl border border-brand-border dark:border-dark-border hover:border-brand-green/50 transition-all flex flex-col justify-between"
                            >
                                <div>
                                    <div className="w-10 h-10 rounded-xl bg-brand-green/10 flex items-center justify-center mb-4">
                                        <Store className="w-5 h-5 text-brand-green" />
                                    </div>
                                    <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-2 group-hover:text-brand-green transition-colors">
                                        Só anunciar no Marketplace
                                    </h3>
                                    <p className="text-sm text-brand-inactive-text leading-relaxed mb-5">
                                        Pra quem já tem sistema (ou não quer usar nenhum) e só quer uma vitrine pra vender na cidade ou pro Brasil com 0% de comissão.
                                    </p>
                                </div>
                                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green">
                                    Ver como anunciar
                                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                                </span>
                            </Link>

                            <Link
                                href="/institucional/sistema"
                                prefetch={false}
                                className="group bg-white dark:bg-dark-surface p-7 rounded-2xl border border-brand-border dark:border-dark-border hover:border-brand-green/50 transition-all flex flex-col justify-between"
                            >
                                <div>
                                    <div className="w-10 h-10 rounded-xl bg-brand-green/10 flex items-center justify-center mb-4">
                                        <Wrench className="w-5 h-5 text-brand-green" />
                                    </div>
                                    <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-2 group-hover:text-brand-green transition-colors">
                                        Sistema de Gestão completo
                                    </h3>
                                    <p className="text-sm text-brand-inactive-text leading-relaxed mb-5">
                                        Pra lojas e prestadores de serviço que querem organizar caixa, estoque, agenda, orçamentos e ordens de serviço no celular ou PC.
                                    </p>
                                </div>
                                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green">
                                    Conhecer o Sistema
                                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                                </span>
                            </Link>
                        </div>
                    </div>
                </section>

                <section className="py-16 bg-white dark:bg-dark-surface border-t border-brand-border dark:border-dark-border">
                    <div className="max-w-[960px] w-full mx-auto px-4">
                        <div className="bg-brand-slate/60 dark:bg-dark-border/20 border border-brand-border dark:border-dark-border rounded-2xl p-7 md:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                            <div>
                                <h2 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-1">
                                    Quer falar com a gente?
                                </h2>
                                <p className="text-sm text-brand-inactive-text">
                                    Dúvidas, parcerias ou sugestões — respondemos direto por aqui.
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-3">
                                <Button asChild variant="outline">
                                    <Link href="/institucional/contato" prefetch={false}>
                                        <Mail className="w-4 h-4 mr-1.5" />
                                        Contato
                                    </Link>
                                </Button>
                                <Button asChild variant="outline">
                                    <Link href="/ajuda" prefetch={false}>
                                        <HelpCircle className="w-4 h-4 mr-1.5" />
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
