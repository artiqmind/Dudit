"use client";

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    Store,
    Wrench,
    CheckCircle2,
    ArrowRight,
    Smartphone,
    Package,
    Receipt,
    Calendar,
    FileText,
    ClipboardCheck,
    Scissors,
    Shirt,
    Cake,
    Briefcase,
    Sparkles,
} from 'lucide-react';
import { Button } from '@/components/reusable/Button';
import { Badge } from '@/components/reusable/Badge';
import { GridLines, SectionHeader, Navbar, Footer, FaqSection, CTA } from '@/components/InstitucionalShared';
import { SISTEMA_FAQ } from '@/lib/constants/institutional-faq';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const Hero = () => {
    return (
        <section className="relative bg-white dark:bg-dark-surface pt-32 pb-20 overflow-hidden flex flex-col justify-center">
            <GridLines />
            <div className="flex-1 flex flex-col max-w-[1400px] w-full mx-auto px-4">
                <div className="grid lg:grid-cols-2 gap-12 items-center">
                    <motion.div
                        initial={{ opacity: 0, y: 24 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.55 }}
                    >
                        <Badge icon={<Sparkles className="w-3.5 h-3.5" />} variant="green" className="mb-6">
                            Sistema de Gestão Dudit · Lojas e Serviços
                        </Badge>

                        <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mb-6 leading-tight">
                            Chega de tocar o negócio no caderninho e{" "}
                            <span className="text-brand-green">no improviso.</span>
                        </h1>

                        <p className="text-brand-inactive-text text-lg md:text-xl mb-8 max-w-xl leading-relaxed">
                            Um sistema simples que funciona no celular e no computador pra organizar sua loja ou seus serviços — sem precisar de treinamento, sem complicação e sem mensalidade absurda.
                        </p>

                        <div className="flex flex-wrap gap-4 mb-6">
                            <Button asChild size="lg">
                                <Link
                                    href="/auth/login?mode=partner"
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "sistema_hero", target: "start_selling", ...getAcquisitionContext() })}
                                >
                                    Testar grátis
                                </Link>
                            </Button>
                            <Button asChild size="lg" variant="outline">
                                <Link
                                    href="#segmentos"
                                    onClick={() => trackEvent("cta_clicked", { source: "sistema_hero", target: "segments", ...getAcquisitionContext() })}
                                >
                                    Ver pro meu ramo
                                </Link>
                            </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-brand-inactive-text">
                            <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
                                Funciona no celular e PC
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
                                Comece de graça, sem cartão
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
                                Sem fidelidade
                            </span>
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, x: 40 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.7, delay: 0.15 }}
                        className="relative"
                    >
                        <div className="bg-brand-slate/70 dark:bg-dark-border/30 rounded-3xl p-6 md:p-10 border border-brand-border dark:border-dark-border relative overflow-hidden">
                            <div className="mx-auto w-full max-w-[380px]">
                                <img
                                    src="/images/mascots/GestaoCompleta.png"
                                    alt="Sistema de gestão Dudit para lojas e prestadores de serviço"
                                    className="w-full h-auto object-contain"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3 mt-4">
                                <div className="bg-white dark:bg-dark-surface rounded-xl p-3.5 border border-brand-border dark:border-dark-border flex items-center gap-3 shadow-xs">
                                    <div className="w-9 h-9 rounded-lg bg-brand-green/10 flex items-center justify-center shrink-0">
                                        <Store className="w-4 h-4 text-brand-green" />
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-brand-dark dark:text-dark-heading">Para Lojas</div>
                                        <div className="text-[11px] text-brand-inactive-text">Caixa, estoque e lucro</div>
                                    </div>
                                </div>
                                <div className="bg-white dark:bg-dark-surface rounded-xl p-3.5 border border-brand-border dark:border-dark-border flex items-center gap-3 shadow-xs">
                                    <div className="w-9 h-9 rounded-lg bg-brand-green/10 flex items-center justify-center shrink-0">
                                        <Wrench className="w-4 h-4 text-brand-green" />
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-brand-dark dark:text-dark-heading">Para Serviços</div>
                                        <div className="text-[11px] text-brand-inactive-text">Agenda, PDF e OS</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
};

const LojaOuServico = () => {
    const [tab, setTab] = useState<'loja' | 'servico'>('loja');

    const content = {
        loja: {
            intro: "Pra quem vende no balcão, no Instagram ou online — e quer parar de perder venda por falta de controle.",
            cards: [
                {
                    icon: <Package className="w-5 h-5 text-brand-green" />,
                    pain: "VENDER O QUE JÁ ACABOU",
                    title: "Estoque real, sem susto",
                    desc: "Controle tamanhos, cores e variações num lugar só. Passou no balcão ou saiu online, a quantidade atualiza na hora.",
                },
                {
                    icon: <Smartphone className="w-5 h-5 text-brand-green" />,
                    pain: "FILA E ANOTAÇÃO NO PAPEL",
                    title: "Caixa rápido direto no celular",
                    desc: "Leia o código de barras com a câmera do celular, feche a venda em segundos e imprima etiquetas quando precisar.",
                },
                {
                    icon: <Receipt className="w-5 h-5 text-brand-green" />,
                    pain: "TRABALHAR MUITO E NÃO VER A COR DO DINHEIRO",
                    title: "Saiba quanto realmente sobrou no mês",
                    desc: "Acompanhe o que entrou, o que saiu, contas a pagar e o resultado do mês sem precisar montar planilha.",
                },
            ],
        },
        servico: {
            intro: "Pra salões, barbearias, oficinas, assistências técnicas e autônomos — que precisam organizar agenda, clientes e orçamentos.",
            cards: [
                {
                    icon: <Calendar className="w-5 h-5 text-brand-green" />,
                    pain: "MENSAGEM MEIA-NOITE PERGUNTANDO HORÁRIO",
                    title: "Agenda online que trabalha por você",
                    desc: "O cliente vê seus horários livres e agenda sozinho. Menos furo, menos troca de mensagem e sua semana organizada no celular.",
                },
                {
                    icon: <FileText className="w-5 h-5 text-brand-green" />,
                    pain: "ORÇAMENTO SOLTO NO TEXTO DO WHATSAPP",
                    title: "Proposta em PDF que passa confiança",
                    desc: "Monte o orçamento com itens, valores e condições, gere o PDF com a sua cara e mande pelo WhatsApp pro cliente aprovar.",
                },
                {
                    icon: <ClipboardCheck className="w-5 h-5 text-brand-green" />,
                    pain: "CONFUSÃO COM PEÇA, PRAZO E GARANTIA",
                    title: "Ordem de serviço (OS) com tudo registrado",
                    desc: "Salve fotos da entrada, peças usadas, histórico do cliente e prazo de garantia — tudo fácil de achar quando ele voltar.",
                },
            ],
        },
    };

    const current = content[tab];

    return (
        <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-brand-border dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
                    <div>
                        <span className="text-sm font-medium tracking-wider uppercase mb-3 block text-brand-inactive-text">
                            FEITO PRA SUA ROTINA
                        </span>
                        <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-brand-dark dark:text-dark-heading">
                            Escolha o que mais parece com o seu dia a dia
                        </h2>
                    </div>

                    <div className="inline-flex p-1.5 rounded-2xl bg-brand-slate dark:bg-dark-border/40 border border-brand-border dark:border-dark-border self-start lg:self-auto">
                        <button
                            type="button"
                            onClick={() => setTab('loja')}
                            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                                tab === 'loja'
                                    ? 'bg-brand-dark text-white shadow-sm'
                                    : 'text-brand-inactive-text hover:text-brand-dark dark:hover:text-white'
                            }`}
                        >
                            <Store className="w-4 h-4" />
                            Tenho uma Loja
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('servico')}
                            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                                tab === 'servico'
                                    ? 'bg-brand-dark text-white shadow-sm'
                                    : 'text-brand-inactive-text hover:text-brand-dark dark:hover:text-white'
                            }`}
                        >
                            <Wrench className="w-4 h-4" />
                            Presto Serviço
                        </button>
                    </div>
                </div>

                <p className="text-brand-inactive-text text-base md:text-lg mb-10 max-w-2xl leading-relaxed">
                    {current.intro}
                </p>

                <div className="grid md:grid-cols-3 gap-6">
                    {current.cards.map((card, idx) => (
                        <motion.div
                            key={`${tab}-${idx}`}
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.3, delay: idx * 0.06 }}
                            className="bg-brand-slate/60 dark:bg-dark-border/20 border border-brand-border dark:border-dark-border rounded-2xl p-7 flex flex-col"
                        >
                            <div className="w-10 h-10 rounded-xl bg-brand-green/10 flex items-center justify-center mb-4">
                                {card.icon}
                            </div>
                            <span className="text-xs font-bold tracking-wider uppercase text-brand-green mb-2">
                                {card.pain}
                            </span>
                            <h3 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-2">
                                {card.title}
                            </h3>
                            <p className="text-sm md:text-base text-brand-inactive-text leading-relaxed">
                                {card.desc}
                            </p>
                        </motion.div>
                    ))}
                </div>

                <p className="text-sm text-brand-inactive-text mt-8">
                    Vende produtos <strong className="text-brand-dark dark:text-dark-heading">e</strong> presta serviço no mesmo negócio (como barbearia com produtos ou oficina com peças)? Os dois funcionam juntos na mesma conta.
                </p>
            </div>
        </section>
    );
};

const BonusVitrine = () => {
    return (
        <section className="py-20 bg-brand-slate/40 dark:bg-dark-border/15 relative border-t border-brand-border dark:border-dark-border">
            <div className="max-w-[1400px] w-full mx-auto px-4">
                <div className="bg-brand-dark rounded-3xl p-8 md:p-12 flex flex-col lg:flex-row items-center gap-10 overflow-hidden relative">
                    <div className="flex-1 text-white relative z-10">
                        <span className="text-brand-green text-xs font-bold uppercase tracking-widest block mb-3">
                            SEM RETRABALHO
                        </span>
                        <h2 className="text-3xl md:text-4xl font-bold mb-4 leading-tight">
                            Cadastrou no sistema? Já pode vender online também.
                        </h2>
                        <p className="text-gray-300 text-base md:text-lg leading-relaxed mb-6 max-w-xl">
                            Você não precisa cadastrar tudo duas vezes. Quando quiser, ativa sua vitrine no marketplace da Dudit pra aparecer na sua cidade e no Brasil — com o mesmo estoque e 0% de comissão. E se preferir usar só internamente, é só deixar no privado.
                        </p>
                        <Link
                            href="/institucional/vender"
                            prefetch={false}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green hover:underline"
                        >
                            Ver como funciona a vitrine no marketplace
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>

                    <div className="w-full max-w-[280px] shrink-0 flex justify-center relative z-10">
                        <img
                            src="/images/mascots/Estoque.png"
                            alt="Sistema integrado com vitrine online"
                            className="w-full h-auto object-contain"
                            loading="lazy"
                        />
                    </div>
                </div>
            </div>
        </section>
    );
};

const SegmentosDoSistema = () => {
    const segments = [
        {
            icon: <Shirt className="w-5 h-5 text-brand-green" />,
            title: "Lojas de Roupas e Calçados",
            pain: "Grade de cor e tamanho, etiquetas com código de barras e caixa no celular.",
            href: "/segmentos/lojas-de-roupas-e-calcados",
            slug: "fashion",
        },
        {
            icon: <Scissors className="w-5 h-5 text-brand-green" />,
            title: "Salões de Beleza e Barbearias",
            pain: "Agenda online 24h pro cliente marcar sozinho, venda de produtos e comissão da equipe.",
            href: "/segmentos/saloes-e-barbearias",
            slug: "beauty",
        },
        {
            icon: <Wrench className="w-5 h-5 text-brand-green" />,
            title: "Oficinas Mecânicas e Auto Centers",
            pain: "Orçamento no WhatsApp, ordem de serviço com fotos e baixa de peças no estoque.",
            href: "/segmentos/oficinas-e-tecnicos",
            slug: "technical",
        },
        {
            icon: <Smartphone className="w-5 h-5 text-brand-green" />,
            title: "Assistência Técnica e Celulares",
            pain: "Ficha de entrada com fotos do aparelho, status do conserto e controle de garantia.",
            href: "/segmentos/assistencia-tecnica-celulares",
            slug: "assistance",
        },
        {
            icon: <Cake className="w-5 h-5 text-brand-green" />,
            title: "Confeitarias, Docerias e Marmitas",
            pain: "Cardápio organizado com sabores e adicionais, encomendas sem bagunça no WhatsApp.",
            href: "/segmentos/confeitarias-e-alimentacao",
            slug: "confectionery",
        },
        {
            icon: <Briefcase className="w-5 h-5 text-brand-green" />,
            title: "Autônomos e Prestadores de Serviço",
            pain: "Orçamentos em PDF pelo WhatsApp, agenda de atendimentos e histórico de clientes.",
            href: "/segmentos/autonomos-e-prestadores-de-servicos",
            slug: "freelance",
        },
    ];

    return (
        <section id="segmentos" className="py-24 bg-white dark:bg-dark-surface relative border-t border-brand-border dark:border-dark-border scroll-mt-20">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="POR TIPO DE NEGÓCIO"
                    title="Veja como fica na rotina do seu ramo"
                />
                <p className="text-brand-inactive-text max-w-2xl mb-12 text-lg -mt-8 leading-relaxed">
                    Cada negócio tem sua própria dor. Clique no seu segmento pra ver na prática como a Dudit se adapta.
                </p>

                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {segments.map((seg) => (
                        <Link
                            key={seg.href}
                            href={seg.href}
                            prefetch={false}
                            onClick={() => trackEvent("cta_clicked", { source: "sistema_segment_card", target: "segment", segment: seg.slug, ...getAcquisitionContext() })}
                            className="group bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-2xl p-6 flex flex-col justify-between hover:border-brand-green/50 hover:shadow-md transition-all"
                        >
                            <div>
                                <div className="w-10 h-10 rounded-xl bg-brand-green/10 flex items-center justify-center mb-4">
                                    {seg.icon}
                                </div>
                                <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-2 group-hover:text-brand-green transition-colors">
                                    {seg.title}
                                </h3>
                                <p className="text-sm text-brand-inactive-text leading-relaxed mb-5">
                                    {seg.pain}
                                </p>
                            </div>
                            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green">
                                Ver solução
                                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                            </span>
                        </Link>
                    ))}
                </div>
            </div>
        </section>
    );
};

const PonteParaAnunciar = () => {
    return (
        <section className="py-12 bg-white dark:bg-dark-surface border-t border-brand-border dark:border-dark-border">
            <div className="max-w-[1400px] w-full mx-auto px-4">
                <div className="bg-brand-slate/60 dark:bg-dark-border/20 border border-brand-border dark:border-dark-border rounded-2xl p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
                    <div>
                        <h3 className="text-lg md:text-xl font-bold text-brand-dark dark:text-dark-heading mb-1">
                            Já usa outro sistema e só quer anunciar pra vender mais?
                        </h3>
                        <p className="text-sm text-brand-inactive-text">
                            Sem problema! Você pode usar a Dudit apenas como vitrine no marketplace, sem trocar seu ERP atual.
                        </p>
                    </div>
                    <Button asChild variant="outline" className="shrink-0">
                        <Link href="/institucional/vender" prefetch={false}>
                            Quero só anunciar
                            <ArrowRight className="w-4 h-4 ml-1.5" />
                        </Link>
                    </Button>
                </div>
            </div>
        </section>
    );
};

export default function InstitucionalSistemaPage() {
    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main>
                <Hero />
                <LojaOuServico />
                <BonusVitrine />
                <SegmentosDoSistema />
                <PonteParaAnunciar />
                <FaqSection
                    title="Dúvidas sobre o Sistema de Gestão"
                    description="Tudo o que você precisa saber antes de testar."
                    items={SISTEMA_FAQ}
                />
                <CTA
                    title="Teste o sistema no seu negócio hoje"
                    description="Crie sua conta grátis em poucos minutos, organize sua rotina no celular ou computador e só mude de plano se fizer sentido pra você."
                    buttonLabel="Começar grátis"
                />
            </main>
            <Footer />
        </div>
    );
}
