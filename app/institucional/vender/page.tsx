"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    ArrowRightIcon,
    ChevronDownIcon,
    MoneyBagIcon,
    InstagramIcon,
    StoreManagementIcon,
    GlobeIcon,
} from '@/lib/icons';
import { Button } from '@/components/reusable/Button';
import { GridLines, SectionHeader, Navbar, Footer, FaqSection, CTA, CompactBanner } from '@/components/InstitucionalShared';
import { VENDER_FAQ } from '@/lib/constants/institutional-faq';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const pains = [
    {
        title: "Você vende, e a comissão não leva seu lucro",
        description:
            "Nos marketplaces grandes, taxa fixa e percentual apertam sua margem ou te obrigam a subir o preço. Na Dudit é 0% de comissão - o valor do produto fica inteiro com você.",
        icon: MoneyBagIcon,
    },
    {
        title: "Sem depender só do algoritmo do Instagram",
        description:
            "Postar todo dia e quase ninguém ver cansa. Aqui você ganha um catálogo limpo pra bio e ainda aparece nas buscas pra quem já está procurando o que você vende.",
        icon: InstagramIcon,
    },
    {
        title: "Já usa outro sistema? Continua nele",
        description:
            "Não precisa trocar de ERP nem mudar sua rotina. Use a Dudit apenas como vitrine pra atrair vendas - e se usa Tiny ou Bling, ainda dá pra conectar.",
        icon: StoreManagementIcon,
    },
    {
        title: "Marketplace local e nacional, do seu jeito",
        description:
            "Venda perto de casa com retirada ou delivery/entrega na sua cidade, ou despache pelos Correios e transportadoras pro Brasil inteiro. Você ativa só o que fizer sentido.",
        icon: GlobeIcon,
    },
];

const channels = [
    {
        title: "Quem procura perto de casa",
        description:
            "Pessoas da sua cidade buscando produtos ou serviços na Dudit encontram sua vitrine, veem preço, fotos e já chamam ou fecham o pedido.",
    },
    {
        title: "Quem compra de qualquer lugar do Brasil",
        description:
            "Se você envia pelos Correios ou transportadoras, seus produtos também aparecem nas buscas nacionais da Dudit.",
    },
    {
        title: "Quem vem do seu Instagram ou WhatsApp",
        description:
            "Coloque dudit.com.br/sualoja na bio. Em vez de responder 20 vezes \"tem tamanho M? quanto custa?\", o cliente escolhe tudo e o pedido já chega pronto.",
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

export default function InstitucionalVenderPage() {
    const [openIndex, setOpenIndex] = useState<number | null>(0);
    const [refCode, setRefCode] = useState<string | null>(null);

    useEffect(() => {
        try {
            const raw = new URLSearchParams(window.location.search).get("ref")?.trim().toUpperCase();
            if (raw && /^[A-Z0-9_-]{4,24}$/.test(raw)) {
                setRefCode(raw);
                window.sessionStorage.setItem("dudit_ref_code", raw);
            } else {
                const stored = window.sessionStorage.getItem("dudit_ref_code")?.trim().toUpperCase();
                if (stored && /^[A-Z0-9_-]{4,24}$/.test(stored)) {
                    setRefCode(stored);
                }
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    const partnerSignupHref = refCode
        ? `/auth/login?mode=partner&ref=${encodeURIComponent(refCode)}`
        : "/auth/login?mode=partner";

    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main>
                {/* Hero */}
                <section className="relative flex flex-col justify-center overflow-hidden bg-white pb-20 pt-32 dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto grid w-full max-w-[1400px] items-center gap-12 px-4 lg:grid-cols-2">
                        <motion.div
                            initial={{ opacity: 0, y: 30 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6 }}
                        >
                            <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-brand-inactive-text">
                                Marketplace Dudit · 0% de comissão
                            </span>

                            <h1 className="mb-6 text-4xl font-bold leading-tight text-brand-dark dark:text-dark-heading md:text-5xl">
                                Anuncie na sua cidade e pro Brasil todo{" "}
                                <span className="text-brand-green">sem dividir sua venda.</span>
                            </h1>

                            <p className="mb-8 max-w-xl text-lg leading-relaxed text-brand-inactive-text">
                                A Dudit é um marketplace local e nacional - pra vender com retirada, delivery na sua cidade ou envio pelos Correios e transportadoras pro Brasil todo, com 0% de comissão. Já tem sistema (ou nem quer usar um)? Sem problema, use só pra anunciar.
                            </p>

                            <div className="mb-4 flex flex-wrap gap-3">
                                <Button asChild size="lg">
                                    <Link
                                        href={partnerSignupHref}
                                        prefetch={false}
                                        onClick={() => trackEvent("cta_clicked", { source: "vender_hero", target: "start_selling", ...getAcquisitionContext() })}
                                    >
                                        Anunciar grátis <ArrowRightIcon className="h-4 w-4" />
                                    </Link>
                                </Button>
                                <Button asChild variant="outline" size="lg">
                                    <Link
                                        href="/institucional/planos"
                                        prefetch={false}
                                        onClick={() => trackEvent("cta_clicked", { source: "vender_hero", target: "pricing", ...getAcquisitionContext() })}
                                    >
                                        Ver planos
                                    </Link>
                                </Button>
                            </div>

                            <p className="text-xs leading-relaxed text-brand-inactive-text">
                                Comece grátis, sem cartão de crédito. Quer comprar?{" "}
                                <Link
                                    href="/explorar"
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "vender_hero", target: "explore", ...getAcquisitionContext() })}
                                    className="underline underline-offset-2 hover:text-brand-green"
                                >
                                    Explorar a Dudit
                                </Link>.
                            </p>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, x: 40 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.7, delay: 0.15 }}
                            className="relative mx-auto w-full max-w-lg"
                        >
                            <div className="w-full overflow-hidden rounded-3xl bg-[#eaf7f0] p-4 dark:bg-dark-border/50 md:p-6">
                                <img
                                    src="/images/mascots/MaisUmaVitrine.png"
                                    alt="Anuncie sua loja ou serviço na Dudit"
                                    width={720}
                                    height={720}
                                    className="aspect-square h-auto w-full object-contain"
                                    fetchPriority="high"
                                />
                            </div>
                        </motion.div>
                    </div>
                </section>

                {/* Dores e soluções */}
                <section className="relative border-t border-brand-border bg-white py-24 dark:border-dark-border dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4">
                        <SectionHeader
                            subtitle="Por que anunciar aqui"
                            title="Mais um canal pra vender, sem dor de cabeça"
                        />
                        <div className="grid gap-6 md:grid-cols-2">
                            {pains.map(({ title, description, icon: Icon }) => (
                                <article
                                    key={title}
                                    className="flex flex-col rounded-xl border border-brand-border bg-white p-6 transition-colors hover:border-brand-green dark:border-dark-border dark:bg-dark-surface"
                                >
                                    <div className="mb-4 flex items-center gap-3">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-green-light dark:bg-dark-border/50">
                                            <Icon className="h-[18px] w-[18px] text-brand-dark dark:text-dark-heading" />
                                        </div>
                                        <h3 className="text-lg font-bold leading-tight text-brand-dark dark:text-dark-heading">
                                            {title}
                                        </h3>
                                    </div>
                                    <p className="text-sm leading-relaxed text-brand-inactive-text">{description}</p>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Como o cliente te encontra */}
                <section className="relative overflow-hidden border-t border-brand-border bg-white py-24 dark:border-dark-border dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto grid w-full max-w-[1400px] grid-cols-1 items-center gap-12 px-4 lg:grid-cols-2 lg:gap-16">
                        <motion.div
                            initial={{ opacity: 0, x: -30 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5 }}
                        >
                            <div className="rounded-3xl bg-[#eaf7f0] p-6 dark:bg-dark-border/50 md:p-10">
                                <div className="mx-auto w-full max-w-[420px] overflow-hidden rounded-2xl">
                                    <img
                                        src="/images/mascots/OndeVoceEsta.png"
                                        alt="Alcance na sua cidade e em todo o Brasil"
                                        className="aspect-square h-auto w-full object-contain"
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
                            <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-brand-inactive-text">
                                Como as vendas chegam
                            </span>
                            <h2 className="mb-6 text-4xl font-bold tracking-tight text-brand-dark dark:text-dark-heading md:text-5xl">
                                Sua vitrine trabalhando em três frentes
                            </h2>
                            <p className="mb-6 text-lg leading-relaxed text-brand-inactive-text">
                                Você cadastra seus produtos ou serviços uma vez só - e o cliente compra direto na vitrine ou te chama no WhatsApp sem intermediários.
                            </p>

                            <div className="space-y-0">
                                {channels.map((item, idx) => {
                                    const isOpen = openIndex === idx;
                                    return (
                                        <div
                                            key={item.title}
                                            className={`border-t border-gray-200 dark:border-dark-border ${idx === channels.length - 1 ? "border-b" : ""}`}
                                        >
                                            <button
                                                type="button"
                                                aria-expanded={isOpen}
                                                aria-controls={`vender-channel-panel-${idx}`}
                                                onClick={() => setOpenIndex(isOpen ? null : idx)}
                                                className="group flex w-full cursor-pointer items-center gap-4 py-5 text-left"
                                            >
                                                <span className="w-8 shrink-0 text-sm font-medium text-brand-inactive-text">
                                                    {String(idx + 1).padStart(2, "0")}.
                                                </span>
                                                <span className="flex-1 text-lg font-bold text-brand-dark transition-colors group-hover:text-brand-green dark:text-dark-heading">
                                                    {item.title}
                                                </span>
                                                <ChevronDownIcon className={`h-5 w-5 shrink-0 text-brand-inactive-text transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} />
                                            </button>
                                            <div
                                                id={`vender-channel-panel-${idx}`}
                                                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                                            >
                                                <div className="overflow-hidden">
                                                    <p className="pb-5 pl-12 pr-8 text-sm leading-relaxed text-brand-inactive-text">
                                                        {item.description}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </motion.div>
                    </div>
                </section>

                {/* Comparativo de Margem */}
                <section className="relative border-t border-brand-border bg-white py-24 dark:border-dark-border dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4">
                        <div className="flex min-h-[540px] flex-col overflow-hidden rounded-3xl lg:flex-row">
                            <div className="relative z-10 flex flex-1 flex-col justify-center bg-brand-dark p-10 lg:p-16">
                                <div className="relative z-10 text-white">
                                    <span className="mb-4 block text-xs font-bold uppercase tracking-widest text-brand-green">
                                        Sua venda, seu dinheiro
                                    </span>
                                    <h2 className="mb-6 text-3xl font-bold leading-tight md:text-5xl">
                                        Você vende. <br />Você recebe. <br />0% de comissão.
                                    </h2>
                                    <p className="mb-6 max-w-md text-base leading-relaxed text-gray-300 md:text-lg">
                                        Em vez de deixar 14% a 20% + taxa fixa em cada pedido, na Dudit você começa no plano grátis ou paga só uma mensalidade fixa. O lucro continua sendo seu.
                                    </p>

                                    <div className="mb-8">
                                        <Link
                                            href="/ferramentas/calculadora-taxas-marketplace"
                                            prefetch={false}
                                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green hover:underline"
                                        >
                                            Simular na Calculadora de Taxas
                                            <ArrowRightIcon className="h-4 w-4" />
                                        </Link>
                                    </div>

                                    <div className="flex gap-10 pt-2">
                                        <div>
                                            <div className="mb-1 text-3xl font-bold text-brand-green">0%</div>
                                            <div className="text-xs text-gray-300">comissão por venda</div>
                                        </div>
                                        <div>
                                            <div className="mb-1 text-3xl font-bold text-brand-green">R$ 0</div>
                                            <div className="text-xs text-gray-300">pra começar agora</div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-brand-green p-6 sm:p-10 lg:p-12">
                                <div className="relative z-10 mx-auto w-full max-w-xl">
                                    <div className="mb-8 text-center">
                                        <h3 className="text-xl font-black leading-tight tracking-tight text-brand-dark sm:text-[22px]">
                                            Mesma peça. <span className="text-brand-dark/55">Margens diferentes.</span>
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

                {/* Ponte discreta pro Sistema */}
                <CompactBanner
                    text="Precisa também de um sistema pra organizar caixa, estoque ou agenda?"
                    buttonLabel="Conhecer o Sistema"
                    href="/institucional/sistema"
                    onClick={() => trackEvent("cta_clicked", { source: "vender_system_bridge", target: "sistema", ...getAcquisitionContext() })}
                />

                <FaqSection
                    title="Dúvidas sobre anunciar na Dudit"
                    description="Direto ao ponto, sem letras miúdas."
                    items={VENDER_FAQ}
                />

                <CTA
                    title="Bora colocar seus anúncios no ar?"
                    description="Crie sua vitrine de graça em poucos minutos, venda na sua cidade ou pro Brasil inteiro e fique com 100% do valor da venda."
                    buttonLabel="Criar minha vitrine grátis"
                    buttonHref={partnerSignupHref}
                    secondaryNote={
                        <span>
                            Já usa a Dudit?{" "}
                            <Link href="/institucional/indique-e-ganhe" className="font-semibold text-brand-green underline underline-offset-2 hover:text-white">
                                Indique um negócio e ganhe comissão
                            </Link>.
                        </span>
                    }
                />
            </main>
            <Footer />
        </div>
    );
}
