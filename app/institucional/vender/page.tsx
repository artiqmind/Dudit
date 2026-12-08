"use client";

import { useState } from 'react';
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
import { GridLines, SectionHeader, Navbar, Footer, FaqSection, CTA } from '@/components/InstitucionalShared';
import { VENDER_FAQ } from '@/lib/constants/institutional-faq';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const pains = [
    {
        number: "01",
        title: "Você vende, e a comissão não leva seu lucro",
        description:
            "Nos marketplaces grandes, taxa fixa e percentual apertam sua margem ou te obrigam a subir o preço. Na Dudit é 0% de comissão — o valor do produto fica inteiro com você.",
        icon: MoneyBagIcon,
    },
    {
        number: "02",
        title: "Sem depender só do algoritmo do Instagram",
        description:
            "Postar todo dia e quase ninguém ver cansa. Aqui você ganha um catálogo limpo pra bio e ainda aparece nas buscas pra quem já está procurando o que você vende.",
        icon: InstagramIcon,
    },
    {
        number: "03",
        title: "Já usa outro sistema? Continua nele",
        description:
            "Não precisa trocar de ERP nem mudar sua rotina. Use a Dudit apenas como vitrine pra atrair vendas — e se usa Tiny ou Bling, ainda dá pra conectar.",
        icon: StoreManagementIcon,
    },
    {
        number: "04",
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

export default function InstitucionalVenderPage() {
    const [openIndex, setOpenIndex] = useState<number | null>(0);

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
                            <nav aria-label="Você está aqui" className="mb-6 text-sm text-brand-inactive-text">
                                <Link href="/" className="hover:text-brand-green">Início</Link>
                                <span aria-hidden="true" className="px-2">/</span>
                                <span aria-current="page" className="text-brand-dark dark:text-dark-heading">Anunciar na Dudit</span>
                            </nav>

                            <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-brand-inactive-text">
                                Marketplace Dudit · 0% de comissão
                            </span>

                            <h1 className="mb-6 text-4xl font-bold leading-tight text-brand-dark dark:text-dark-heading md:text-5xl">
                                Anuncie na sua cidade e pro Brasil todo{" "}
                                <span className="text-brand-green">sem dividir sua venda.</span>
                            </h1>

                            <p className="mb-8 max-w-xl text-lg leading-relaxed text-brand-inactive-text">
                                A Dudit é um marketplace local e nacional — pra vender com retirada, delivery na sua cidade ou envio pelos Correios e transportadoras pro Brasil todo, com 0% de comissão. Já tem sistema (ou nem quer usar um)? Sem problema, use só pra anunciar.
                            </p>

                            <div className="mb-4 flex flex-wrap gap-3">
                                <Button asChild size="lg">
                                    <Link
                                        href="/auth/login?mode=partner"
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
                            <div className="w-full overflow-hidden rounded-3xl bg-[#eaf7f0] p-4 dark:bg-dark-border/40 md:p-6">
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
                <section className="relative border-t border-brand-border bg-brand-gray py-24 dark:border-dark-border dark:bg-dark-background">
                    <GridLines />
                    <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4">
                        <SectionHeader
                            subtitle="Por que anunciar aqui"
                            title="Mais um canal pra vender, sem dor de cabeça"
                        />
                        <div className="grid gap-6 md:grid-cols-2">
                            {pains.map(({ number, title, description, icon: Icon }, idx) => (
                                <motion.article
                                    key={number}
                                    initial={{ opacity: 0, y: 20 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    transition={{ delay: idx * 0.08 }}
                                    viewport={{ once: true }}
                                    className="flex flex-col rounded-xl border border-brand-border bg-white p-6 dark:border-dark-border dark:bg-dark-surface md:p-8"
                                >
                                    <div className="mb-6 flex items-center justify-between">
                                        <span className="text-sm font-bold tracking-widest text-brand-green">{number}</span>
                                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-green/10 text-brand-green">
                                            <Icon className="h-5 w-5" />
                                        </span>
                                    </div>
                                    <h3 className="mb-3 text-xl font-bold text-brand-dark dark:text-dark-heading">{title}</h3>
                                    <p className="text-sm leading-relaxed text-brand-inactive-text">{description}</p>
                                </motion.article>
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
                            <div className="rounded-3xl bg-[#eaf7f0] p-6 dark:bg-dark-border/40 md:p-10">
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
                                Você cadastra seus produtos ou serviços uma vez só — e o cliente compra direto na vitrine ou te chama no WhatsApp sem intermediários.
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
                        <div className="flex min-h-[560px] flex-col overflow-hidden rounded-3xl lg:flex-row">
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

                            <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-brand-green p-6 sm:p-10 lg:p-12">
                                <div className="relative z-10 mx-auto w-full max-w-xl">
                                    <div className="mb-6 text-center">
                                        <h3 className="text-xl font-black leading-tight tracking-tight text-brand-dark sm:text-[22px]">
                                            Mesma peça. <span className="text-brand-dark/55">Margens diferentes.</span>
                                        </h3>
                                        <span className="mx-auto mt-2 block h-0.5 w-10 rounded-full bg-brand-dark/25" />
                                    </div>

                                    <img
                                        src="/images/landing/Marketplace-Comparision-Cards.png"
                                        alt="Comparação de margens: Marketplace tradicional vs Dudit"
                                        className="mx-auto w-full max-w-[720px] object-contain"
                                        loading="lazy"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Ponte discreta pro Sistema */}
                <section className="border-t border-brand-border bg-brand-gray py-16 dark:border-dark-border dark:bg-dark-background">
                    <div className="mx-auto w-full max-w-[1400px] px-4">
                        <div className="flex flex-col items-center justify-between gap-8 rounded-2xl border border-brand-border bg-white p-8 dark:border-dark-border dark:bg-dark-surface lg:flex-row">
                            <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
                                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-[#eaf7f0] p-2 dark:bg-dark-border/40">
                                    <img
                                        src="/images/mascots/Gestao.png"
                                        alt="Sistema de Gestão Dudit"
                                        className="h-full w-full object-contain"
                                        loading="lazy"
                                    />
                                </div>
                                <div className="max-w-2xl">
                                    <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-brand-inactive-text">
                                        Só se você quiser
                                    </span>
                                    <h2 className="mb-2 text-2xl font-bold text-brand-dark dark:text-dark-heading">
                                        Precisa também de um sistema pra organizar o negócio?
                                    </h2>
                                    <p className="text-sm leading-relaxed text-brand-inactive-text md:text-base">
                                        Pra anunciar aqui você não precisa de nada disso. Mas se um dia quiser organizar caixa, estoque, agenda, orçamentos ou ordem de serviço, a Dudit também tem o Sistema de Gestão pronto pra lojas e prestadores de serviço.
                                    </p>
                                </div>
                            </div>

                            <Button asChild variant="outline" className="shrink-0">
                                <Link
                                    href="/institucional/sistema"
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "vender_system_bridge", target: "sistema", ...getAcquisitionContext() })}
                                >
                                    Conhecer o Sistema <ArrowRightIcon className="h-4 w-4" />
                                </Link>
                            </Button>
                        </div>
                    </div>
                </section>

                <FaqSection
                    title="Dúvidas sobre anunciar na Dudit"
                    description="Direto ao ponto, sem letras miúdas."
                    items={VENDER_FAQ}
                />

                <CTA
                    title="Bora colocar seus anúncios no ar?"
                    description="Crie sua vitrine de graça em poucos minutos, venda na sua cidade ou pro Brasil inteiro e fique com 100% do valor da venda."
                    buttonLabel="Criar minha vitrine grátis"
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
