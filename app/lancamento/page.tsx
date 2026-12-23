"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/reusable/Button";
import { Card, CardContent } from "@/components/ui/card";
import { MoneyInput } from "@/components/reusable/Inputs/MoneyInput";
import { PercentageInput } from "@/components/reusable/Inputs/PercentageInput";
import {
    ArrowRightIcon,
    CheckCircleIcon,
    ChevronDownIcon,
    StoreIcon,
    StoreManagementIcon,
    MoneyBagIcon,
    GlobeIcon,
    ShoppingBagIcon,
    XIcon,
} from "@/lib/icons";
import {
    GridLines,
    SectionHeader,
    Navbar,
    Footer,
    FaqSection,
    CTA,
    CompactBanner,
} from "@/components/InstitucionalShared";
import { trackEvent, getAcquisitionContext } from "@/lib/analytics";

const DUDIT_CRESCER_MONTHLY = 29.9;

const formatBRL = (value: number) =>
    new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
    }).format(value);

const LANCAMENTO_FAQ = [
    {
        question: "A Dudit cobra alguma porcentagem sobre as minhas vendas?",
        answer: "Não. É 0% de comissão da Dudit em todos os planos. Você começa grátis ou paga só a mensalidade fixa do plano escolhido. Em pagamentos online via Mercado Pago, entra apenas a taxa normal do próprio meio de pagamento.",
    },
    {
        question: "Os pedidos caem só no WhatsApp ou também direto no sistema?",
        answer: "Você escolhe como prefere trabalhar. No plano Começar os pedidos chegam prontos no seu WhatsApp. A partir do plano Crescer (ou com o Pacote Venda Online no Começar), você já recebe os pedidos direto no painel da Dudit, com pagamento online, status, acompanhamento pro cliente e baixa automática no estoque.",
    },
    {
        question: "Já uso Tiny ERP, Bling ou outro sistema. Preciso trocar?",
        answer: "Não precisa. Você pode usar a Dudit só pra anunciar no marketplace local e nacional — e a partir do Crescer ela integra com Tiny e Bling pra sincronizar estoque e enviar pedidos automaticamente.",
    },
    {
        question: "Como funcionam os aplicativos extras (add-ons)?",
        answer: "São recursos avulsos pra você ativar só o que precisar sem precisar mudar de plano: Pacote Venda Online (R$ 19,90/mês no Começar), Frete Nacional SuperFrete (R$ 9,90/mês no Crescer) e apps de vendas e retenção (Lembrete de Sacola, Order Bump, Recall e Aniversário por R$ 4,90/mês cada). No plano Escalar, todos já vêm inclusos.",
    },
    {
        question: "Tem fidelidade ou multa se eu quiser cancelar?",
        answer: "Nenhuma. Você muda de plano, ativa ou cancela aplicativos e encerra quando quiser direto pela sua conta, sem multa.",
    },
    {
        question: "Funciona tanto pra loja de produtos quanto pra quem presta serviço?",
        answer: "Sim. Lojas físicas, confeitarias, oficinas, assistências técnicas, salões, barbearias e autônomos usam a Dudit pra vender na cidade e no Brasil, agendar horários, abrir OS e organizar o caixa no celular ou PC.",
    },
];

const marginCards = [
    {
        channel: "Marketplace",
        badge: "-12% + R$ 4 fixo",
        price: "R$ 100",
        oldPrice: null as string | null,
        profit: "R$ 24",
        diff: null as string | null,
        isNegative: true,
        elevated: false,
    },
    {
        channel: "Dudit",
        badge: "0% de comissão",
        price: "R$ 100",
        oldPrice: null as string | null,
        profit: "R$ 40",
        diff: "+R$ 16",
        isNegative: false,
        elevated: true,
    },
    {
        channel: "Dudit",
        badge: "R$ 10 mais barato",
        price: "R$ 90",
        oldPrice: "R$ 100",
        profit: "R$ 30",
        diff: "+R$ 6",
        isNegative: false,
        elevated: false,
    },
];

const HeroLancamento = () => {
    const [faturamento, setFaturamento] = useState<number>(6000);
    const [taxaPercentual, setTaxaPercentual] = useState<number>(16);

    const custoMarketplaceMensal = (faturamento * taxaPercentual) / 100;
    const economiaMensal = Math.max(0, custoMarketplaceMensal - DUDIT_CRESCER_MONTHLY);
    const economiaAnual = economiaMensal * 12;

    return (
        <section className="relative bg-white dark:bg-dark-surface pt-32 pb-20 overflow-hidden flex flex-col justify-center">
            <GridLines />
            <div className="flex-1 flex flex-col max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                    <motion.div
                        initial={{ opacity: 0, y: 30 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                        className="lg:col-span-7"
                    >
                        <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-brand-inactive-text">
                            Marketplace local e nacional + sistema de gestão
                        </span>

                        <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mb-6 leading-tight">
                            Venda na sua cidade e pro Brasil todo com{" "}
                            <span className="text-brand-green">0% de comissão.</span>
                        </h1>

                        <p className="text-brand-inactive-text text-lg md:text-xl mb-8 max-w-xl leading-relaxed">
                            Use a Dudit só como vitrine pra anunciar (com retirada, delivery na cidade ou Correios e transportadoras) ou organize tudo no mesmo lugar — recebendo pedidos direto no sistema, não só no WhatsApp.
                        </p>

                        <div className="flex flex-wrap gap-3 mb-5">
                            <Button asChild size="lg">
                                <Link
                                    href="/auth/login?mode=partner&plan=crescer"
                                    prefetch={false}
                                    onClick={() =>
                                        trackEvent("cta_clicked", {
                                            source: "lancamento_hero_primary",
                                            target: "start_selling",
                                            plan: "crescer",
                                            ...getAcquisitionContext(),
                                        })
                                    }
                                >
                                    Criar minha loja agora
                                    <ArrowRightIcon className="w-4 h-4" />
                                </Link>
                            </Button>

                            <Button asChild variant="outline" size="lg">
                                <Link
                                    href="#planos"
                                    onClick={() =>
                                        trackEvent("cta_clicked", {
                                            source: "lancamento_hero_plans",
                                            target: "pricing_section",
                                            ...getAcquisitionContext(),
                                        })
                                    }
                                >
                                    Ver planos e aplicativos
                                </Link>
                            </Button>
                        </div>

                        <p className="text-xs text-brand-inactive-text">
                            Comece grátis ou a partir de R$ 19,90/mês · 0% de comissão · Sem fidelidade
                        </p>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, x: 40 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.7, delay: 0.15 }}
                        className="lg:col-span-5"
                    >
                        <Card className="bg-white dark:bg-dark-surface border-brand-border dark:border-dark-border rounded-[24px] shadow-none py-0 overflow-hidden">
                            <CardContent className="px-6 py-6 space-y-5">
                                <div>
                                    <span className="text-xs font-bold uppercase tracking-wider text-brand-green block mb-1">
                                        Simule sua economia
                                    </span>
                                    <h2 className="text-xl font-bold text-brand-dark dark:text-dark-heading">
                                        Quanto você deixa em comissões?
                                    </h2>
                                </div>

                                <div className="grid sm:grid-cols-2 gap-4">
                                    <MoneyInput
                                        label="Vendas por mês"
                                        name="lancamento-faturamento"
                                        value={faturamento}
                                        onChange={setFaturamento}
                                    />
                                    <PercentageInput
                                        label="Taxa de app / marketplace"
                                        name="lancamento-comissao"
                                        value={taxaPercentual}
                                        onChange={setTaxaPercentual}
                                    />
                                </div>

                                <div className="rounded-2xl bg-brand-dark p-5 text-white space-y-3">
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="text-gray-300">Comissão ({taxaPercentual}%)</span>
                                        <span className="font-semibold text-white">
                                            {formatBRL(custoMarketplaceMensal)}/mês
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="text-gray-300">Dudit Crescer (0% comissão)</span>
                                        <span className="font-semibold text-white">
                                            {formatBRL(DUDIT_CRESCER_MONTHLY)}/mês
                                        </span>
                                    </div>
                                    <div className="pt-3 border-t border-white/10 flex items-baseline justify-between gap-4">
                                        <span className="text-xs text-gray-300">
                                            Economia estimada no ano
                                        </span>
                                        <span className="text-2xl font-bold text-brand-green">
                                            {formatBRL(economiaAnual)}
                                        </span>
                                    </div>
                                </div>

                                <Button asChild className="w-full h-11">
                                    <Link
                                        href="/auth/login?mode=partner&plan=crescer"
                                        prefetch={false}
                                        onClick={() =>
                                            trackEvent("cta_clicked", {
                                                source: "lancamento_simulator",
                                                target: "start_selling",
                                                plan: "crescer",
                                                monthly_revenue: faturamento,
                                                ...getAcquisitionContext(),
                                            })
                                        }
                                    >
                                        Começar com 0% de comissão
                                        <ArrowRightIcon className="w-4 h-4" />
                                    </Link>
                                </Button>
                            </CardContent>
                        </Card>
                    </motion.div>
                </div>
            </div>
        </section>
    );
};

const ComparativoFerramentas = () => {
    const custosSeparados = [
        { label: "Loja virtual ou catálogo online", value: "R$ 59/mês" },
        { label: "Sistema de OS ou agendamento", value: "R$ 69/mês" },
        { label: "Caixa (PDV), estoque e financeiro", value: "R$ 89/mês" },
        { label: "Comissões em marketplaces e apps", value: "12% a 27% por venda" },
    ];

    const inclusoDudit = [
        "Vitrine no marketplace local e nacional (delivery, retirada e envio Brasil)",
        "Pedidos recebidos direto no sistema ou prontos no WhatsApp",
        "Pagamento online com Mercado Pago, cupons, variações e estoque sincronizado",
        "Ordens de serviço (OS), orçamentos em PDF e agenda online 24h",
        "Controle financeiro com visão do lucro e integração com Tiny e Bling",
    ];

    return (
        <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-brand-border dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="Menos custo no fim do mês"
                    title="Em vez de pagar 3 ferramentas + comissão por pedido"
                />

                <div className="grid lg:grid-cols-2 gap-6 items-stretch">
                    <Card className="bg-white dark:bg-dark-surface border-brand-border dark:border-dark-border rounded-[24px] shadow-none py-0 flex flex-col">
                        <CardContent className="px-6 py-8 md:px-8 flex-1 flex flex-col justify-between">
                            <div>
                                <span className="text-xs font-bold uppercase tracking-wider text-brand-inactive-text block mb-2">
                                    Contratando separado
                                </span>
                                <h3 className="text-2xl font-bold text-brand-dark dark:text-dark-heading mb-6">
                                    Vários sistemas + comissões por venda
                                </h3>

                                <ul className="space-y-4">
                                    {custosSeparados.map((item) => (
                                        <li
                                            key={item.label}
                                            className="flex items-center justify-between gap-4 pb-3 border-b border-brand-border/60 dark:border-dark-border text-sm"
                                        >
                                            <span className="flex items-center gap-2.5 text-brand-inactive-text">
                                                <XIcon size={16} className="text-brand-inactive-text/50 shrink-0" />
                                                {item.label}
                                            </span>
                                            <span className="font-semibold text-brand-dark dark:text-dark-heading shrink-0">
                                                {item.value}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="mt-8 pt-4 border-t border-brand-border dark:border-dark-border flex items-baseline justify-between">
                                <span className="text-sm text-brand-inactive-text">
                                    Custo médio fora da Dudit
                                </span>
                                <span className="text-xl font-bold text-brand-dark dark:text-dark-heading">
                                    R$ 217+/mês + taxas
                                </span>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="bg-brand-dark border-brand-dark rounded-[24px] shadow-none py-0 text-white flex flex-col">
                        <CardContent className="px-6 py-8 md:px-8 flex-1 flex flex-col justify-between">
                            <div>
                                <span className="text-xs font-bold uppercase tracking-wider text-brand-green block mb-2">
                                    Na Dudit
                                </span>
                                <h3 className="text-2xl font-bold text-white mb-6">
                                    Plano Crescer com 0% de comissão
                                </h3>

                                <ul className="space-y-3.5 text-sm">
                                    {inclusoDudit.map((item) => (
                                        <li key={item} className="flex items-start gap-3">
                                            <CheckCircleIcon
                                                size={16}
                                                className="text-brand-green mt-0.5 shrink-0"
                                            />
                                            <span className="text-gray-300">{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="mt-8 pt-5 border-t border-white/10">
                                <div className="flex items-baseline justify-between mb-5">
                                    <span className="text-sm text-gray-300">Mensalidade fixa</span>
                                    <div>
                                        <span className="text-4xl font-bold text-white">R$ 29,90</span>
                                        <span className="text-sm text-gray-400">/mês</span>
                                    </div>
                                </div>
                                <Button
                                    asChild
                                    className="w-full h-11 bg-brand-green text-white hover:bg-brand-green/90 border-0"
                                >
                                    <Link
                                        href="/auth/login?mode=partner&plan=crescer"
                                        prefetch={false}
                                        onClick={() =>
                                            trackEvent("cta_clicked", {
                                                source: "lancamento_comparison",
                                                target: "start_selling",
                                                plan: "crescer",
                                                ...getAcquisitionContext(),
                                            })
                                        }
                                    >
                                        Escolher Plano Crescer
                                        <ArrowRightIcon className="w-4 h-4" />
                                    </Link>
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </section>
    );
};

const ComoAjudaPorNegocio = () => {
    const [openIndex, setOpenIndex] = useState<number | null>(0);

    const items = [
        {
            num: "01",
            title: "Lojas de roupas, calçados e acessórios",
            desc: "Controle grade de cor e tamanho sem planilhas, imprima etiquetas com código de barras e receba pedidos no sistema ou no WhatsApp usando o mesmo estoque.",
            href: "/segmentos/lojas-de-roupas-e-calcados",
        },
        {
            num: "02",
            title: "Assistências técnicas e oficinas",
            desc: "Abra Ordens de Serviço (OS) pelo celular com fotos da entrada, envie orçamentos em PDF pra aprovação no WhatsApp e dê baixa automática nas peças.",
            href: "/segmentos/assistencia-tecnica-celulares",
        },
        {
            num: "03",
            title: "Confeitarias, docerias e comércio local",
            desc: "Monte seu catálogo digital com adicionais, complementos e delivery local configurado. Receba pedidos prontos sem pagar comissão por venda.",
            href: "/segmentos/confeitarias-e-alimentacao",
        },
        {
            num: "04",
            title: "Salões, barbearias e prestadores de serviço",
            desc: "Deixe o cliente agendar horário online 24h, acompanhe o caixa diário e organize clientes, serviços e comissões direto no celular.",
            href: "/segmentos/saloes-e-barbearias",
        },
    ];

    return (
        <section className="relative py-24 bg-white dark:bg-dark-surface overflow-hidden border-t border-brand-border dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                    <motion.div
                        initial={{ opacity: 0, x: -30 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="bg-[#eaf7f0] dark:bg-dark-border/40 rounded-3xl p-6 md:p-10">
                            <div className="mx-auto w-full max-w-[420px] overflow-hidden rounded-2xl">
                                <img
                                    src="/images/mascots/MaisUmaVitrine.png"
                                    alt="Dudit para lojas e prestadores de serviço"
                                    className="w-full h-auto object-contain aspect-square"
                                    loading="lazy"
                                />
                            </div>
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, x: 30 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.5, delay: 0.1 }}
                    >
                        <span className="text-sm font-medium tracking-wider uppercase mb-4 block text-brand-inactive-text">
                            Feita pra rotina real
                        </span>
                        <h2 className="text-4xl md:text-5xl font-bold tracking-tight text-brand-dark dark:text-dark-heading mb-6">
                            Funciona pro jeito que você já trabalha
                        </h2>
                        <p className="text-brand-inactive-text text-lg leading-relaxed mb-10">
                            Atenda no balcão, receba pedidos direto no sistema ou no WhatsApp, entregue na cidade ou envie pro Brasil todo — ou use só como vitrine se já tem seu próprio ERP.
                        </p>

                        <div className="space-y-0">
                            {items.map((item, idx) => {
                                const isOpen = openIndex === idx;
                                return (
                                    <div
                                        key={item.num}
                                        className={`border-t border-gray-200 dark:border-dark-border ${idx === items.length - 1 ? "border-b" : ""}`}
                                    >
                                        <button
                                            type="button"
                                            aria-expanded={isOpen}
                                            aria-controls={`lancamento-niche-panel-${idx}`}
                                            onClick={() => setOpenIndex(isOpen ? null : idx)}
                                            className="w-full flex items-center gap-4 py-5 text-left group cursor-pointer"
                                        >
                                            <span className="text-sm font-medium text-brand-inactive-text w-8 shrink-0">
                                                {item.num}.
                                            </span>
                                            <span className="text-lg font-bold flex-1 text-brand-dark dark:text-dark-heading group-hover:text-brand-green transition-colors">
                                                {item.title}
                                            </span>
                                            <ChevronDownIcon
                                                className={`w-5 h-5 text-brand-inactive-text transition-transform duration-300 shrink-0 ${isOpen ? "rotate-180" : ""}`}
                                            />
                                        </button>
                                        <div
                                            id={`lancamento-niche-panel-${idx}`}
                                            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                                        >
                                            <div className="overflow-hidden">
                                                <div className="pb-5 pl-12 pr-8 space-y-2">
                                                    <p className="text-brand-inactive-text text-sm leading-relaxed">
                                                        {item.desc}
                                                    </p>
                                                    <Link
                                                        href={item.href}
                                                        prefetch={false}
                                                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-green hover:underline"
                                                    >
                                                        Ver detalhes do segmento
                                                        <ArrowRightIcon className="w-3.5 h-3.5" />
                                                    </Link>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
};

const ComoComecar = () => {
    const cards = [
        {
            title: "Use só como vitrine ou com gestão completa",
            desc: "Já usa outro sistema? Anuncie na Dudit sem trocar de ERP. Quer organizar tudo num lugar só? Caixa, estoque, agenda e OS já estão prontos aqui.",
            icon: StoreIcon,
        },
        {
            title: "Pedidos direto no sistema, não só no WhatsApp",
            desc: "Além do WhatsApp, receba pedidos direto no painel com pagamento online, controle de status, entrega local ou frete nacional e baixa automática de estoque.",
            icon: StoreManagementIcon,
        },
        {
            title: "0% de comissão e sem fidelidade",
            desc: "O dinheiro da venda fica com você. Comece grátis ou ative planos e aplicativos extras conforme o seu negócio cresce, sem contrato nem multa.",
            icon: MoneyBagIcon,
        },
    ];

    return (
        <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-brand-border dark:border-dark-border">
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="Sem complicação"
                    title="Sua loja no ar em poucos minutos"
                />

                <div className="grid md:grid-cols-3 gap-6">
                    {cards.map(({ title, desc, icon: Icon }) => (
                        <article
                            key={title}
                            className="flex flex-col rounded-[24px] border border-brand-border bg-white p-6 transition-colors hover:border-brand-green/40 dark:border-dark-border dark:bg-dark-surface"
                        >
                            <div className="mb-4 flex items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-green-light dark:bg-dark-border/40">
                                    <Icon className="h-[18px] w-[18px] text-brand-dark dark:text-dark-heading" />
                                </div>
                                <h3 className="text-lg font-bold leading-tight text-brand-dark dark:text-dark-heading">
                                    {title}
                                </h3>
                            </div>
                            <p className="text-sm text-brand-inactive-text leading-relaxed">
                                {desc}
                            </p>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
};

const PlanosLancamento = () => {
    const plans = [
        {
            slug: "free",
            name: "Começar",
            ctaLabel: "Criar conta grátis",
            price: "0",
            objective: "Pra colocar sua vitrine no ar, receber pedidos no WhatsApp e começar a vender.",
            features: [
                "Vitrine no marketplace com 0% de comissão",
                "Pedidos e agendamentos pelo WhatsApp",
                "Link para compartilhar sua loja na bio",
                "PDV para vendas presenciais",
                "Agenda online e orçamentos em PDF",
                "Cadastro de produtos, serviços e clientes",
            ],
            limits: [
                "Até 15 itens no catálogo (5 fotos por item)",
                "Até 25 pedidos/mês · 30 agendamentos/mês",
                "1 usuário",
            ],
            popular: false,
            isDark: false,
        },
        {
            slug: "crescer",
            name: "Crescer",
            ctaLabel: "Escolher Crescer",
            price: "29,90",
            objective: "Pra receber pedidos direto no sistema, vender todo dia e organizar a rotina.",
            features: [
                "Tudo do plano Começar +",
                "Receba pedidos diretamente pelo sistema (com status e estoque)",
                "Pagamentos online com Mercado Pago",
                "Delivery local, cupons, variações e adicionais",
                "Integração com Tiny e Bling pra quem já usa ERP",
                "Financeiro com visão do lucro, trocas, fornecedores, OS e XML",
            ],
            limits: [
                "Até 200 itens no catálogo (8 fotos por item)",
                "Até 150 pedidos/mês · 150 agendamentos/mês",
                "Até 20 importações XML/mês · 3 usuários",
            ],
            popular: true,
            isDark: false,
        },
        {
            slug: "escalar",
            name: "Escalar",
            ctaLabel: "Escolher Escalar",
            price: "49,90",
            objective: "Pra vender pro Brasil inteiro, rodar sem limites e ter todos os apps inclusos.",
            features: [
                "Tudo do plano Crescer +",
                "Frete nacional automático com Correios e transportadoras",
                "Todos os aplicativos de vendas e logística inclusos",
                "Fluxo de caixa, DRE e metas da equipe",
                "Campanhas promocionais, lembretes no WhatsApp e planos recorrentes",
            ],
            limits: [
                "Itens, pedidos, OS, agendamentos e XML ilimitados",
                "Até 15 fotos por item",
                "Até 10 usuários",
            ],
            popular: false,
            isDark: true,
        },
    ];

    const quickAddons = [
        {
            title: "Pacote Venda Online · R$ 19,90/mês",
            desc: "No plano Começar: libera pedidos no sistema, Mercado Pago, delivery local, envio nacional SuperFrete, variações de produto e sobe pra 30 itens e 50 pedidos/mês.",
            icon: StoreIcon,
        },
        {
            title: "Frete Nacional SuperFrete · R$ 9,90/mês",
            desc: "No plano Crescer: cotação automática e etiquetas com desconto pelos Correios e transportadoras sem trocar de plano.",
            icon: GlobeIcon,
        },
        {
            title: "Apps de Vendas e Retenção · R$ 4,90/mês",
            desc: "Lembrete de Sacola, Order Bump, Lembrete de Retorno (Recall) e Aniversário com Cupom. Todos inclusos grátis no plano Escalar.",
            icon: ShoppingBagIcon,
        },
    ];

    return (
        <section
            id="planos"
            className="py-24 bg-white dark:bg-dark-surface relative border-t border-brand-border dark:border-dark-border"
        >
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="text-center mb-12">
                    <span className="mb-3 block text-sm font-medium uppercase tracking-wider text-brand-inactive-text">
                        Planos e aplicativos
                    </span>
                    <h2 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mb-4">
                        Planos simples com 0% de comissão.
                    </h2>
                    <p className="text-brand-inactive-text text-lg max-w-2xl mx-auto">
                        Sem fidelidade e sem porcentagem sobre suas vendas. Comece grátis ou escolha o plano (ou aplicativo avulso) pro seu momento.
                    </p>
                </div>

                <div className="grid md:grid-cols-3 gap-8 items-stretch pt-8">
                    {plans.map((plan, index) => (
                        <motion.div
                            key={plan.slug}
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: index * 0.1 }}
                            className={`rounded-3xl p-8 flex flex-col h-full relative border overflow-hidden transition-colors ${plan.isDark
                                ? "bg-brand-dark border-brand-dark md:-translate-y-4"
                                : plan.popular
                                    ? "bg-white dark:bg-dark-surface border-2 border-brand-green md:-translate-y-2"
                                    : "bg-white dark:bg-dark-surface border-brand-border hover:border-brand-green/40"
                                }`}
                        >
                            {plan.popular && (
                                <div className="absolute top-6 -right-12 bg-brand-green text-white text-xs font-bold py-1 w-40 text-center transform rotate-45">
                                    Mais Popular
                                </div>
                            )}

                            <div className="mb-8">
                                <h3
                                    className={`text-xl font-bold mb-1 ${plan.isDark
                                        ? "text-white"
                                        : "text-brand-dark dark:text-dark-heading"
                                        }`}
                                >
                                    {plan.name}
                                </h3>
                                <p className="text-xs font-semibold text-brand-green mb-4 leading-relaxed">
                                    {plan.objective}
                                </p>
                                <div className="flex items-baseline gap-1">
                                    <span className={`text-sm ${plan.isDark ? "text-brand-inactive-text/80" : "text-gray-400"}`}>
                                        R$
                                    </span>
                                    <span className={`text-5xl font-bold ${plan.isDark ? "text-white" : "text-brand-dark dark:text-dark-heading"}`}>
                                        {plan.price}
                                    </span>
                                    <span className={`text-sm ${plan.isDark ? "text-brand-inactive-text/80" : "text-gray-400"}`}>
                                        /mês
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-6 flex-1">
                                <div>
                                    <p className="text-xs font-bold uppercase mb-4 text-brand-green">
                                        O que está incluso:
                                    </p>
                                    <ul className="space-y-3">
                                        {plan.features.map((feature, i) => (
                                            <li key={i} className="flex items-start gap-3 text-sm">
                                                <CheckCircleIcon size={16} className="text-brand-green mt-0.5 shrink-0" />
                                                <span className={plan.isDark ? "text-gray-300" : "text-gray-600 dark:text-dark-body"}>
                                                    {feature}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <div className={`pt-5 border-t ${plan.isDark ? "border-white/10" : "border-brand-border"}`}>
                                    <p className={`text-xs font-bold uppercase mb-3 ${plan.isDark ? "text-gray-400" : "text-brand-inactive-text"}`}>
                                        Limites do plano:
                                    </p>
                                    <ul className="space-y-2">
                                        {plan.limits.map((limit, i) => (
                                            <li key={i} className="flex items-center gap-2 text-xs">
                                                <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${plan.isDark ? "bg-brand-green" : "bg-brand-green/60"}`} />
                                                <span className={plan.isDark ? "text-gray-300" : "text-brand-inactive-text"}>
                                                    {limit}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>

                            <Button
                                asChild
                                variant={plan.isDark ? "default" : "outline"}
                                className={`w-full mt-10 h-11 ${plan.isDark ? "bg-brand-green text-white hover:bg-brand-green/90 border-0" : ""}`}
                            >
                                <Link
                                    href={`/auth/login?mode=partner&plan=${plan.slug}`}
                                    prefetch={false}
                                    onClick={() =>
                                        trackEvent("cta_clicked", {
                                            source: "lancamento_plan_card",
                                            target: "start_selling",
                                            plan: plan.slug,
                                            ...getAcquisitionContext(),
                                        })
                                    }
                                >
                                    {plan.ctaLabel}
                                </Link>
                            </Button>
                            <p className={`text-[11px] text-center mt-3 ${plan.isDark ? "text-gray-400" : "text-brand-inactive-text"}`}>
                                Sem fidelidade · Cancele quando quiser
                            </p>
                        </motion.div>
                    ))}
                </div>

                {/* Aplicativos extras (Add-ons) */}
                <div className="mt-16">
                    <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                        <div>
                            <h3 className="text-2xl font-bold text-brand-dark dark:text-dark-heading">
                                Quer só um recurso extra sem mudar de plano?
                            </h3>
                            <p className="text-sm text-brand-inactive-text mt-1">
                                Ative aplicativos avulsos direto no painel — no plano Escalar todos já vêm inclusos.
                            </p>
                        </div>
                        <Link
                            href="/institucional/planos#aplicativos"
                            prefetch={false}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green hover:underline shrink-0"
                        >
                            Ver todos os aplicativos
                            <ArrowRightIcon className="w-4 h-4" />
                        </Link>
                    </div>

                    <div className="grid md:grid-cols-3 gap-6">
                        {quickAddons.map(({ title, desc, icon: Icon }) => (
                            <article
                                key={title}
                                className="flex flex-col rounded-[24px] border border-brand-border bg-white p-6 transition-colors hover:border-brand-green/40 dark:border-dark-border dark:bg-dark-surface"
                            >
                                <div className="mb-4 flex items-center gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-green-light dark:bg-dark-border/40">
                                        <Icon className="h-[18px] w-[18px] text-brand-dark dark:text-dark-heading" />
                                    </div>
                                    <h4 className="text-base font-bold leading-tight text-brand-dark dark:text-dark-heading">
                                        {title}
                                    </h4>
                                </div>
                                <p className="text-sm leading-relaxed text-brand-inactive-text">{desc}</p>
                            </article>
                        ))}
                    </div>
                </div>

                <div className="text-center mt-10">
                    <Link
                        href="/institucional/planos"
                        prefetch={false}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green hover:underline"
                    >
                        Ver comparação completa de recursos
                        <ArrowRightIcon className="w-4 h-4" />
                    </Link>
                </div>
            </div>
        </section>
    );
};

const MargemReal = () => (
    <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-brand-border dark:border-dark-border">
        <GridLines />
        <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
            <div className="flex flex-col lg:flex-row min-h-[540px] rounded-3xl overflow-hidden">
                <div className="flex-1 bg-brand-dark p-10 lg:p-16 flex flex-col justify-center relative z-10">
                    <div className="relative z-10 text-white">
                        <span className="text-brand-green text-xs uppercase tracking-widest font-bold mb-4 block">
                            Sua venda, sua margem
                        </span>
                        <h2 className="text-3xl md:text-5xl font-bold mb-6 leading-tight">
                            Uma venda fora de comissão já paga o mês inteiro.
                        </h2>
                        <p className="text-gray-300 text-base md:text-lg mb-8 max-w-md leading-relaxed">
                            Em uma única venda de R$ 200 num app ou marketplace que cobra 16%, você deixa R$ 32 em comissão — mais caro que a mensalidade inteira do plano Crescer na Dudit.
                        </p>
                        <Button asChild className="h-11">
                            <Link
                                href="/auth/login?mode=partner&plan=crescer"
                                prefetch={false}
                                onClick={() =>
                                    trackEvent("cta_clicked", {
                                        source: "lancamento_margin_cta",
                                        target: "start_selling",
                                        plan: "crescer",
                                        ...getAcquisitionContext(),
                                    })
                                }
                            >
                                Colocar minha loja no ar
                                <ArrowRightIcon className="w-4 h-4" />
                            </Link>
                        </Button>
                    </div>
                </div>

                <div className="flex-1 bg-brand-green relative overflow-hidden flex flex-col items-center justify-center p-6 sm:p-10 lg:p-12">
                    <div className="relative z-10 w-full max-w-xl mx-auto">
                        <div className="mb-8 text-center">
                            <h3 className="text-xl font-black leading-tight tracking-tight text-brand-dark sm:text-[22px]">
                                Mesma peça.{" "}
                                <span className="text-brand-dark/55">Margens diferentes.</span>
                            </h3>
                            <span className="mx-auto mt-2 block h-0.5 w-10 rounded-full bg-brand-dark/25" />
                        </div>

                        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3 sm:items-end">
                            {marginCards.map((card, idx) => (
                                <div
                                    key={idx}
                                    className={`rounded-2xl bg-white p-3 text-brand-dark ${card.elevated ? "sm:-translate-y-3" : ""}`}
                                >
                                    <div className="relative mb-3 overflow-hidden rounded-xl bg-[#f3f5f9] aspect-[4/3]">
                                        <img
                                            src="/images/landing/tenis-air.jpg"
                                            alt="Tênis Air Zoom Ultra"
                                            className="h-full w-full object-cover"
                                            loading="lazy"
                                        />
                                        <span className="absolute left-2 top-2 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-brand-dark">
                                            {card.channel}
                                        </span>
                                        <span className="absolute bottom-2 left-2 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-brand-dark">
                                            {card.badge}
                                        </span>
                                    </div>

                                    <div className="px-0.5">
                                        <div className="text-[11px] text-brand-inactive-text">Tênis unissex</div>
                                        <div className="text-sm font-bold text-brand-dark">Air Zoom Ultra</div>
                                        <div className="mt-1 flex items-baseline gap-1.5">
                                            <span className="text-lg font-extrabold text-brand-dark">{card.price}</span>
                                            {card.oldPrice && (
                                                <span className="text-xs text-brand-inactive-text line-through">{card.oldPrice}</span>
                                            )}
                                        </div>
                                    </div>

                                    <div
                                        className={`mt-3 flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-xs ${card.isNegative
                                            ? "bg-brand-red-secondary text-brand-red-dark"
                                            : "bg-brand-green-secondary text-brand-dark"
                                            }`}
                                    >
                                        <span className="font-medium opacity-80">Lucro</span>
                                        <div className="flex items-center gap-1">
                                            <span className="font-bold">{card.profit}</span>
                                            {card.diff && (
                                                <span className="rounded-full bg-brand-green px-1.5 py-0.5 text-[10px] font-bold text-white">
                                                    {card.diff}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <p className="mt-4 text-center text-[11px] font-medium text-brand-dark/70">
                            Exemplo considerando custo de R$ 60 por peça.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    </section>
);

export default function LancamentoPage() {
    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main>
                <HeroLancamento />
                <ComparativoFerramentas />
                <ComoAjudaPorNegocio />
                <ComoComecar />
                <PlanosLancamento />
                <MargemReal />
                <CompactBanner
                    text="Conhece outro negócio que pode sair das comissões? Indique e ganhe 20% recorrente."
                    buttonLabel="Ver Indique e Ganhe"
                    href="/institucional/indique-e-ganhe"
                />
                <FaqSection
                    title="Dúvidas frequentes"
                    description="Respostas diretas antes de colocar sua loja no ar."
                    items={LANCAMENTO_FAQ}
                />
                <CTA
                    title="Coloque sua loja no ar hoje"
                    description="Monte sua vitrine em minutos, receba pedidos direto no sistema ou no WhatsApp e venda na cidade e no Brasil com 0% de comissão."
                    buttonLabel="Criar minha loja"
                    buttonHref="/auth/login?mode=partner&plan=crescer"
                />
            </main>
            <Footer />
        </div>
    );
}
