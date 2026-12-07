"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/reusable/Button";
import { Badge } from "@/components/reusable/Badge";
import { Card, CardContent } from "@/components/ui/card";
import { MoneyInput } from "@/components/reusable/Inputs/MoneyInput";
import { PercentageInput } from "@/components/reusable/Inputs/PercentageInput";
import {
    ArrowRightIcon,
    CheckCircleIcon,
    ChevronDownIcon,
    MoneyIcon,
    Store,
    XIcon,
} from "@/lib/icons";
import {
    GridLines,
    SectionHeader,
    Navbar,
    Footer,
    FaqSection,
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
        answer: "Não. A Dudit cobra 0% de comissão sobre as vendas em todos os planos. Você usa o plano Grátis ou paga apenas a mensalidade fixa do plano escolhido. Em pagamentos online integrados via Mercado Pago, aplicam-se apenas as taxas normais do próprio meio de pagamento.",
    },
    {
        question: "Qual a diferença prática entre o plano Grátis e o plano Crescer?",
        answer: "No plano Grátis você coloca sua vitrine no ar com até 15 itens e 25 pedidos por mês. No plano Crescer (R$ 29,90/mês) você libera variações de cor e tamanho, Ordens de Serviço (OS), complementos e adicionais, entregas locais configuradas, checkout online com Mercado Pago, controle financeiro com visão do lucro e integração com Tiny e Bling.",
    },
    {
        question: "Existe fidelidade ou multa se eu quiser cancelar?",
        answer: "Não. Todos os planos são sem fidelidade e sem multa. Você pode trocar de plano ou cancelar quando quiser direto pela sua conta.",
    },
    {
        question: "Consigo usar no celular ou preciso de computador?",
        answer: "Você consegue usar tanto no celular quanto no computador. Dá para cadastrar produtos, abrir ordens de serviço, passar vendas no caixa e acompanhar pedidos direto pelo celular.",
    },
    {
        question: "Já uso Tiny ERP ou Bling. Preciso trocar de sistema?",
        answer: "Não precisa. A partir do plano Crescer, a Dudit integra com Tiny ERP e Bling para sincronizar estoque e enviar pedidos automaticamente, funcionando como sua vitrine online com 0% de comissão.",
    },
    {
        question: "Funciona para quem presta serviço ou só para lojas de produtos?",
        answer: "Funciona para os dois. Lojas físicas, confeitarias, assistências técnicas, oficinas, salões, barbearias e autônomos usam a Dudit para vender produtos, agendar horários, abrir ordens de serviço e organizar o caixa.",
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
                        <div className="mb-5">
                            <Badge variant="green" icon={<Store />}>
                                Vitrine online + gestão
                            </Badge>
                        </div>

                        <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mb-6 leading-tight">
                            Vitrine online e gestão completa com{" "}
                            <span className="text-brand-green">0% de comissão.</span>
                        </h1>

                        <p className="text-brand-inactive-text text-lg md:text-xl mb-8 max-w-xl leading-relaxed">
                            Coloque o link na bio, receba pedidos organizados no WhatsApp e controle caixa, estoque, agenda e ordens de serviço no mesmo lugar — a partir de R$ 29,90/mês ou começando grátis.
                        </p>

                        <div className="flex flex-wrap gap-4 mb-5">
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
                                    Ver planos
                                </Link>
                            </Button>
                        </div>

                        <p className="text-xs text-brand-inactive-text">
                            0% de comissão da Dudit · Sem fidelidade · Cancele quando quiser
                        </p>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, x: 40 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.7, delay: 0.15 }}
                        className="lg:col-span-5"
                    >
                        <Card className="bg-white dark:bg-dark-surface border-brand-border dark:border-dark-border rounded-3xl shadow-none py-0 overflow-hidden">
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
        "Vitrine online com link pronto para Instagram e WhatsApp",
        "Pedidos organizados no WhatsApp ou pagos online via Mercado Pago",
        "Grade de cor e tamanho, estoque sincronizado e caixa no celular",
        "Ordens de serviço (OS), orçamentos em PDF e agenda online 24h",
        "Controle financeiro com visão do lucro e integração Tiny e Bling",
    ];

    return (
        <section className="py-24 bg-brand-slate/60 dark:bg-dark-border/20 relative border-t border-brand-border dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="TUDO NO MESMO LUGAR"
                    title="Menos ferramentas soltas, menos custo no fim do mês"
                />

                <div className="grid lg:grid-cols-2 gap-6 items-stretch">
                    <Card className="bg-white dark:bg-dark-surface border-brand-border dark:border-dark-border rounded-3xl shadow-none py-0 flex flex-col">
                        <CardContent className="px-6 py-8 md:px-8 flex-1 flex flex-col justify-between">
                            <div>
                                <span className="text-xs font-bold uppercase tracking-wider text-brand-inactive-text block mb-2">
                                    CONTRATANDO SEPARADO
                                </span>
                                <h3 className="text-2xl font-bold text-brand-dark dark:text-dark-heading mb-6">
                                    Vários sistemas + comissões por pedido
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

                    <Card className="bg-brand-dark border-brand-dark rounded-3xl shadow-none py-0 text-white flex flex-col">
                        <CardContent className="px-6 py-8 md:px-8 flex-1 flex flex-col justify-between">
                            <div>
                                <span className="text-xs font-bold uppercase tracking-wider text-brand-green block mb-2">
                                    NA DUDIT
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
            desc: "Controle grade de cor e tamanho sem planilhas, imprima etiquetas com código de barras e deixe a vitrine na bio para o cliente escolher e mandar o pedido pronto no WhatsApp.",
            href: "/segmentos/lojas-de-roupas-e-calcados",
        },
        {
            num: "02",
            title: "Assistências técnicas e oficinas",
            desc: "Abra Ordens de Serviço (OS) pelo celular com fotos da entrada, envie orçamentos em PDF para aprovação no WhatsApp e dê baixa automática nas peças do estoque.",
            href: "/segmentos/assistencia-tecnica-celulares",
        },
        {
            num: "03",
            title: "Confeitarias, docerias e comércio local",
            desc: "Monte seu catálogo digital com adicionais, complementos e entrega local configurada. O pedido chega completo no WhatsApp sem pagar comissão por venda.",
            href: "/segmentos/confeitarias-e-alimentacao",
        },
        {
            num: "04",
            title: "Salões, barbearias e prestadores de serviço",
            desc: "Deixe o cliente agendar horário online 24h pelo link na bio, acompanhe o caixa diário e organize seus clientes e serviços no celular.",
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
                            FEITA PARA O COMÉRCIO DO DIA A DIA
                        </span>
                        <h2 className="text-4xl md:text-5xl font-bold tracking-tight text-brand-dark dark:text-dark-heading mb-6">
                            Funciona para o jeito que você já trabalha
                        </h2>
                        <p className="text-brand-inactive-text text-lg leading-relaxed mb-10">
                            Atenda no balcão, receba encomendas no WhatsApp, faça entregas locais ou envie para todo o Brasil — tudo conectado no mesmo estoque.
                        </p>

                        <div className="space-y-0">
                            {items.map((item, idx) => {
                                const isOpen = openIndex === idx;
                                return (
                                    <div
                                        key={item.num}
                                        className={`border-t border-gray-200 dark:border-dark-border ${
                                            idx === items.length - 1 ? "border-b" : ""
                                        }`}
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
                                                className={`w-5 h-5 text-brand-inactive-text transition-transform duration-300 shrink-0 ${
                                                    isOpen ? "rotate-180" : ""
                                                }`}
                                            />
                                        </button>
                                        <div
                                            id={`lancamento-niche-panel-${idx}`}
                                            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                                                isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                                            }`}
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
    const steps = [
        {
            num: "01",
            title: "Apoio para colocar no ar",
            desc: "Ajudamos você a configurar sua vitrine, entregas locais e os primeiros produtos ou serviços para já sair vendendo.",
        },
        {
            num: "02",
            title: "Suporte próximo no dia a dia",
            desc: "Nos planos pagos você tem suporte prioritário direto com o time para tirar dúvidas sem travar a sua operação.",
        },
        {
            num: "03",
            title: "0% de comissão e sem fidelidade",
            desc: "O valor da venda fica com você. Comece grátis ou escolha o plano ideal com liberdade para mudar quando quiser.",
        },
    ];

    return (
        <section className="py-20 bg-brand-slate/60 dark:bg-dark-border/20 relative border-t border-brand-border dark:border-dark-border">
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
                    <div>
                        <span className="text-sm font-medium tracking-wider uppercase mb-3 block text-brand-inactive-text">
                            COMECE SEM COMPLICAÇÃO
                        </span>
                        <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-brand-dark dark:text-dark-heading">
                            Sua loja funcionando em poucos minutos
                        </h2>
                    </div>
                    <Button asChild variant="outline">
                        <Link
                            href="/auth/login?mode=partner"
                            prefetch={false}
                            onClick={() =>
                                trackEvent("cta_clicked", {
                                    source: "lancamento_steps",
                                    target: "start_selling",
                                    ...getAcquisitionContext(),
                                })
                            }
                        >
                            Criar conta grátis
                        </Link>
                    </Button>
                </div>

                <div className="grid md:grid-cols-3 gap-6">
                    {steps.map((step) => (
                        <div
                            key={step.num}
                            className="bg-white dark:bg-dark-surface p-6 rounded-2xl border border-brand-border dark:border-dark-border"
                        >
                            <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-brand-green/15 text-brand-green font-bold text-xs mb-4">
                                {step.num}
                            </span>
                            <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-2">
                                {step.title}
                            </h3>
                            <p className="text-sm text-brand-inactive-text leading-relaxed">
                                {step.desc}
                            </p>
                        </div>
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
            name: "Grátis",
            ctaLabel: "Criar conta grátis",
            price: "0",
            objective: "Pra colocar sua vitrine no ar e começar a vender",
            features: [
                "Vitrine online para seus clientes",
                "Pedidos e agendamentos pelo WhatsApp",
                "Caixa para vendas presenciais",
                "Agenda com agendamentos online",
                "Orçamentos simples em PDF",
                "Até 15 itens no catálogo e 25 pedidos/mês",
            ],
            popular: false,
            isDark: false,
        },
        {
            slug: "crescer",
            name: "Crescer",
            ctaLabel: "Escolher Crescer",
            price: "29,90",
            objective: "Pra quem quer vender pelo site e organizar a operação",
            features: [
                "Tudo do plano Grátis + até 100 itens e 150 pedidos/mês",
                "Pagamentos online com Mercado Pago",
                "Variações (cor, tamanho) e adicionais",
                "Ordens de serviço (OS) e entregas locais",
                "Controle financeiro com visão do lucro",
                "Integração com Tiny e Bling + Suporte prioritário",
            ],
            popular: true,
            isDark: false,
        },
        {
            slug: "escalar",
            name: "Escalar",
            ctaLabel: "Escolher Escalar",
            price: "49,90",
            objective: "Pra negócios sem limites e com envio nacional",
            features: [
                "Tudo do plano Crescer + itens e pedidos ilimitados",
                "Frete nacional automático (Correios e transportadoras)",
                "Fluxo de caixa, DRE e importação XML",
                "Lembretes automáticos via WhatsApp",
                "Planos recorrentes, campanhas e até 10 usuários",
                "Suporte prioritário",
            ],
            popular: false,
            isDark: true,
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
                    <Badge icon={<MoneyIcon />} variant="green">
                        Nossos Planos
                    </Badge>
                    <h2 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mt-4 mb-4">
                        Planos simples com 0% de comissão.
                    </h2>
                    <p className="text-brand-inactive-text text-lg max-w-2xl mx-auto">
                        Sem fidelidade e sem porcentagem sobre suas vendas. Comece grátis ou escolha o plano que acompanha o ritmo do seu negócio.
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
                            className={`rounded-3xl p-8 flex flex-col h-full relative border overflow-hidden transition-all duration-300 ${
                                plan.isDark
                                    ? "bg-brand-dark border-brand-dark md:-translate-y-4 shadow-xl"
                                    : plan.popular
                                      ? "bg-white dark:bg-dark-surface border-2 border-brand-green md:-translate-y-2 shadow-lg"
                                      : "bg-white dark:bg-dark-surface border-brand-border hover:border-brand-green/30"
                            }`}
                        >
                            {plan.popular && (
                                <div className="absolute top-6 -right-12 bg-brand-green text-white text-xs font-bold py-1 w-40 text-center transform rotate-45">
                                    Mais Popular
                                </div>
                            )}

                            <div className="mb-8">
                                <h3
                                    className={`text-xl font-bold mb-1 ${
                                        plan.isDark
                                            ? "text-white"
                                            : "text-brand-dark dark:text-dark-heading"
                                    }`}
                                >
                                    {plan.name}
                                </h3>
                                <p className="text-[11px] font-bold mb-6 text-brand-green">
                                    {plan.objective}
                                </p>
                                <div className="flex items-baseline gap-1">
                                    <span
                                        className={`text-sm ${
                                            plan.isDark
                                                ? "text-brand-inactive-text/80"
                                                : "text-gray-300"
                                        }`}
                                    >
                                        R$
                                    </span>
                                    <span
                                        className={`text-5xl font-bold ${
                                            plan.isDark
                                                ? "text-white"
                                                : "text-brand-dark dark:text-dark-heading"
                                        }`}
                                    >
                                        {plan.price}
                                    </span>
                                    <span
                                        className={`text-sm ${
                                            plan.isDark
                                                ? "text-brand-inactive-text/80"
                                                : "text-gray-300"
                                        }`}
                                    >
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
                                                <CheckCircleIcon
                                                    size={16}
                                                    className="text-brand-green mt-0.5 shrink-0"
                                                />
                                                <span
                                                    className={
                                                        plan.isDark
                                                            ? "text-gray-300"
                                                            : "text-gray-600 dark:text-dark-body"
                                                    }
                                                >
                                                    {feature}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>

                            <Button
                                asChild
                                variant={plan.isDark ? "default" : "outline"}
                                className={`w-full mt-10 h-11 ${
                                    plan.isDark
                                        ? "bg-brand-green text-white hover:bg-brand-green/90 border-0"
                                        : ""
                                }`}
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
                            <p
                                className={`text-[11px] text-center mt-3 ${
                                    plan.isDark ? "text-gray-400" : "text-brand-inactive-text"
                                }`}
                            >
                                Sem fidelidade · Cancele quando quiser
                            </p>
                        </motion.div>
                    ))}
                </div>

                <div className="text-center mt-8">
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
            <div className="flex flex-col lg:flex-row min-h-[540px] rounded-3xl overflow-hidden shadow-xl">
                <div className="flex-1 bg-brand-dark p-10 lg:p-16 flex flex-col justify-center relative z-10">
                    <div className="relative z-10 text-white">
                        <span className="text-brand-green text-xs uppercase tracking-widest font-bold mb-4 block">
                            SUA VENDA, SUA MARGEM.
                        </span>
                        <h2 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
                            Uma venda fora de comissão já paga o mês inteiro.
                        </h2>
                        <p className="text-gray-300 text-lg mb-8 max-w-md leading-relaxed">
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

                <div className="flex-1 bg-brand-green relative overflow-hidden flex items-center justify-center p-6 sm:p-10 lg:p-12">
                    <div className="absolute inset-0 pointer-events-none">
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] border border-white/20 rounded-full opacity-30" />
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] border border-white/20 rounded-full opacity-30" />
                    </div>

                    <div className="relative z-10 w-full max-w-xl mx-auto">
                        <div className="mb-6 text-center">
                            <h3 className="text-xl font-black leading-tight tracking-tight text-brand-dark sm:text-[22px]">
                                Mesma venda.{" "}
                                <span className="text-brand-dark/55">Margens diferentes.</span>
                            </h3>
                            <span className="mx-auto mt-2 block h-0.5 w-10 rounded-full bg-brand-dark/25" />
                        </div>

                        <img
                            src="/images/landing/Marketplace-Comparision-Cards.png"
                            alt="Comparação de margens: Marketplace vs Dudit"
                            className="w-full max-w-[720px] mx-auto object-contain"
                            loading="lazy"
                        />
                    </div>
                </div>
            </div>
        </div>
    </section>
);

const CtaFinal = () => (
    <section className="py-10 bg-white dark:bg-dark-background relative">
        <div className="max-w-[1400px] mx-auto px-4 relative z-10">
            <div className="relative bg-brand-dark rounded-3xl p-8 md:p-10 flex flex-col md:flex-row items-center gap-8 md:gap-12 overflow-hidden">
                <div className="absolute inset-0 opacity-10 pointer-events-none select-none">
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] sm:w-[800px] sm:h-[800px] lg:w-[1000px] lg:h-[1000px] border border-white rounded-full" />
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] sm:w-[600px] sm:h-[600px] lg:w-[750px] lg:h-[750px] border border-white rounded-full" />
                </div>

                <div className="flex-1 text-center md:text-left relative z-10">
                    <h2 className="text-2xl md:text-[32px] font-black text-white mb-3 leading-tight">
                        Coloque sua loja no ar hoje
                    </h2>
                    <p className="text-white/70 text-base md:text-lg leading-relaxed mb-6">
                        Monte sua vitrine em minutos, compartilhe o link na bio e receba pedidos organizados no WhatsApp com 0% de comissão.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 justify-center md:justify-start">
                        <Button asChild className="h-11">
                            <Link
                                href="/auth/login?mode=partner&plan=crescer"
                                prefetch={false}
                                onClick={() =>
                                    trackEvent("cta_clicked", {
                                        source: "lancamento_cta_final",
                                        target: "start_selling",
                                        plan: "crescer",
                                        ...getAcquisitionContext(),
                                    })
                                }
                            >
                                Criar minha loja
                            </Link>
                        </Button>
                    </div>
                    <p className="mt-4 text-sm text-white/70">
                        Conhece outro negócio que precisa disso?{" "}
                        <Link
                            href="/institucional/indique-e-ganhe"
                            className="font-semibold text-brand-green underline underline-offset-2 hover:text-white"
                        >
                            Indique e ganhe 20% recorrente
                        </Link>
                        .
                    </p>
                </div>

                <div className="w-[160px] md:w-[220px] shrink-0 flex items-center justify-center relative z-10">
                    <img
                        src="/images/mascots/Carousel2.png"
                        alt="Venda na Dudit"
                        className="w-full h-auto object-contain select-none"
                    />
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
                <FaqSection
                    title="Dúvidas frequentes"
                    description="Respostas diretas antes de colocar sua loja no ar."
                    items={LANCAMENTO_FAQ}
                />
                <CtaFinal />
            </main>
            <Footer />
        </div>
    );
}
