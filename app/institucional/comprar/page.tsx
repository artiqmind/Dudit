"use client";

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    ArrowRightIcon,
    ChevronDownIcon,
    MoneyBagIcon,
    MapPinIcon,
    ClockIcon,
    ShieldIcon,
    ShoppingBagIcon,
    TruckIcon,
    GlobeIcon,
    FileTextIcon,
    WhatsappIcon,
} from '@/lib/icons';
import { Button } from '@/components/reusable/Button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/reusable/Tabs';
import { GridLines, SectionHeader, Navbar, Footer, FaqSection, CTA, CompactBanner } from '@/components/InstitucionalShared';
import { COMPRAR_FAQ } from '@/lib/constants/institutional-faq';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const pains = [
    {
        title: "Sem pagar mais caro por causa de taxa escondida",
        description:
            "Nos apps grandes, o mesmo produto custa bem mais caro porque a plataforma pega uma fatia de cada venda. Na Dudit a comissão pro lojista é 0% — sobra preço mais justo pra você.",
        icon: MoneyBagIcon,
    },
    {
        title: "Pra que esperar 7 dias se tem perto de você?",
        description:
            "Às vezes o que você precisa hoje tá a poucos minutos de casa. A Dudit mostra primeiro quem tem na sua cidade (pra retirar ou receber por delivery) — e também lojas do Brasil todo.",
        icon: MapPinIcon,
    },
    {
        title: "Chega de mandar \"qual o valor?\" e ficar no vácuo",
        description:
            "Nada de mandar mensagem pra 5 lugares esperando resposta. Aqui você já vê foto, preço, tamanho disponível e horário livre na hora — até de madrugada.",
        icon: ClockIcon,
    },
    {
        title: "Contato direto com quem vende, sem robô no meio",
        description:
            "Veja avaliações reais, confira de onde é a loja e fale direto com o dono ou a equipe no WhatsApp quando precisar tirar alguma dúvida.",
        icon: ShieldIcon,
    },
];

const buyCards = [
    {
        title: "Achou na sua cidade? Receba hoje mesmo",
        description:
            "Compre de lojas perto de casa com retirada no balcão ou delivery/entrega local, sem pagar frete caro nem esperar uma semana.",
        icon: TruckIcon,
    },
    {
        title: "Não tem por perto? Compre do Brasil inteiro",
        description:
            "Explore lojas de outros estados com frete calculado na hora pelos Correios e transportadoras e acompanhe o envio direto na conta.",
        icon: GlobeIcon,
    },
    {
        title: "Feche no site ou mande pronto no WhatsApp",
        description:
            "Você escolhe o produto, a cor, o tamanho e a entrega. Paga online com segurança ou já manda o pedido montado direto pra loja.",
        icon: WhatsappIcon,
    },
];

const serviceCards = [
    {
        title: "Agende seu horário sem trocar 10 mensagens",
        description:
            "Barbearias, salões, estética e profissionais da sua região com agenda aberta: você olha os horários livres e já garante o seu em segundos.",
        icon: ClockIcon,
    },
    {
        title: "Peça orçamento claro antes de fechar",
        description:
            "Precisa de oficina, assistência técnica, eletricista ou serviço sob medida? Peça o orçamento e receba tudo certinho, sem surpresa no final.",
        icon: FileTextIcon,
    },
    {
        title: "Tudo salvo, sem caçar conversa antiga",
        description:
            "Seus agendamentos, orçamentos, pedidos e avaliações ficam organizados na sua conta pra consultar quando quiser.",
        icon: ShieldIcon,
    },
];

const steps = [
    {
        title: "Procure o que você precisa hoje",
        description:
            "Digite o produto, o serviço ou o nome da loja. A Dudit já organiza o que tem perto de você e o que entrega pro Brasil inteiro.",
    },
    {
        title: "Compare sem perder tempo",
        description:
            "Veja preço real, fotos, opções de cor ou tamanho, avaliações de outros clientes e se dá pra retirar, pedir delivery ou agendar horário.",
    },
    {
        title: "Compre, agende ou chame direto a loja",
        description:
            "Finalize em poucos cliques ou envie o pedido pronto no WhatsApp. Simples, direto e 100% grátis pra quem compra.",
    },
];

export default function InstitucionalComprarPage() {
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
                            <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-brand-inactive-text">
                                Para quem compra e agenda
                            </span>

                            <h1 className="mb-6 text-4xl font-bold leading-tight text-brand-dark dark:text-dark-heading md:text-5xl">
                                Compre de quem tá perto ou do Brasil todo —{" "}
                                <span className="text-brand-green">sem pagar preço inflado.</span>
                            </h1>

                            <p className="mb-8 max-w-xl text-lg leading-relaxed text-brand-inactive-text">
                                Descubra lojas, produtos e prestadores de serviço na sua cidade e no Brasil inteiro. Compre com preço direto da loja, peça delivery ou agende horários sem ficar esperando resposta no WhatsApp.
                            </p>

                            <div className="mb-4 flex flex-wrap gap-3">
                                <Button asChild size="lg">
                                    <Link
                                        href="/explorar"
                                        prefetch={false}
                                        onClick={() => trackEvent("cta_clicked", { source: "comprar_hero", target: "explore_local", ...getAcquisitionContext() })}
                                    >
                                        Explorar perto de mim <ArrowRightIcon className="h-4 w-4" />
                                    </Link>
                                </Button>
                                <Button asChild variant="outline" size="lg">
                                    <Link
                                        href="/explorar/brasil"
                                        prefetch={false}
                                        onClick={() => trackEvent("cta_clicked", { source: "comprar_hero", target: "explore_brasil", ...getAcquisitionContext() })}
                                    >
                                        Ver lojas do Brasil todo
                                    </Link>
                                </Button>
                            </div>

                            <p className="text-xs leading-relaxed text-brand-inactive-text">
                                100% grátis pra quem compra. Tem um negócio?{" "}
                                <Link href="/institucional/vender" prefetch={false} className="underline underline-offset-2 hover:text-brand-green">
                                    Anuncie com 0% de comissão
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
                                    src="/images/mascots/Entregas.png"
                                    alt="Compre produtos perto de você ou do Brasil inteiro na Dudit"
                                    width={720}
                                    height={720}
                                    className="aspect-square h-auto w-full object-contain"
                                    fetchPriority="high"
                                />
                            </div>
                        </motion.div>
                    </div>
                </section>

                {/* Dores reais do comprador */}
                <section className="relative border-t border-brand-border bg-white py-24 dark:border-dark-border dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4">
                        <SectionHeader
                            subtitle="Por que usar a Dudit"
                            title="Menos enrolação pra comprar e resolver seu dia"
                        />
                        <div className="grid gap-6 md:grid-cols-2">
                            {pains.map(({ title, description, icon: Icon }) => (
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
                                    <p className="text-sm leading-relaxed text-brand-inactive-text">{description}</p>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Comprar produtos vs Agendar serviços (Tabs nativas) */}
                <section className="relative border-t border-brand-border bg-white py-24 dark:border-dark-border dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4">
                        <SectionHeader
                            subtitle="Tudo num lugar só"
                            title="O que você resolve por aqui"
                        />

                        <Tabs defaultValue="produtos" className="w-full">
                            <TabsList className="mb-8 px-0">
                                <TabsTrigger value="produtos" icon={ShoppingBagIcon}>
                                    Comprar produtos
                                </TabsTrigger>
                                <TabsTrigger value="servicos" icon={ClockIcon}>
                                    Agendar e contratar serviços
                                </TabsTrigger>
                            </TabsList>

                            <TabsContent value="produtos" className="mt-0">
                                <p className="mb-8 max-w-2xl text-base leading-relaxed text-brand-inactive-text">
                                    De roupas, calçados e eletrônicos a comida caseira e presentes — perto de você ou com entrega pro Brasil inteiro.
                                </p>
                                <div className="grid gap-6 md:grid-cols-3">
                                    {buyCards.map(({ title, description, icon: Icon }) => (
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
                                            <p className="text-sm leading-relaxed text-brand-inactive-text">{description}</p>
                                        </article>
                                    ))}
                                </div>
                            </TabsContent>

                            <TabsContent value="servicos" className="mt-0">
                                <p className="mb-8 max-w-2xl text-base leading-relaxed text-brand-inactive-text">
                                    De cortar o cabelo a consertar o celular ou o carro — ache profissionais da sua cidade e resolva sem dor de cabeça.
                                </p>
                                <div className="grid gap-6 md:grid-cols-3">
                                    {serviceCards.map(({ title, description, icon: Icon }) => (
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
                                            <p className="text-sm leading-relaxed text-brand-inactive-text">{description}</p>
                                        </article>
                                    ))}
                                </div>
                            </TabsContent>
                        </Tabs>
                    </div>
                </section>

                {/* Como funciona em 2 colunas com acordeão */}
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
                                        src="/images/mascots/Agendamentos.png"
                                        alt="Compre produtos e agende serviços direto na Dudit"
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
                                Simples assim
                            </span>
                            <h2 className="mb-6 text-4xl font-bold tracking-tight text-brand-dark dark:text-dark-heading md:text-5xl">
                                Comprou, agendou, resolveu.
                            </h2>
                            <p className="mb-6 text-lg leading-relaxed text-brand-inactive-text">
                                Sem precisar baixar nada pesado nem ficar pulando de site em site. Você resolve tudo direto do navegador ou do celular.
                            </p>

                            <div className="space-y-0">
                                {steps.map((item, idx) => {
                                    const isOpen = openIndex === idx;
                                    return (
                                        <div
                                            key={item.title}
                                            className={`border-t border-gray-200 dark:border-dark-border ${idx === steps.length - 1 ? "border-b" : ""}`}
                                        >
                                            <button
                                                type="button"
                                                aria-expanded={isOpen}
                                                aria-controls={`comprar-step-panel-${idx}`}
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
                                                id={`comprar-step-panel-${idx}`}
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

                <CompactBanner
                    text="Tem uma loja ou presta serviço? Anuncie na Dudit com 0% de comissão."
                    buttonLabel="Anunciar grátis"
                    href="/institucional/vender"
                />

                <FaqSection
                    title="Dúvidas de quem compra na Dudit"
                    description="Respostas diretas pra você comprar e agendar tranquilo."
                    items={COMPRAR_FAQ}
                />

                <CTA
                    title="Bora ver o que tem perto de você?"
                    description="Descubra lojas, produtos e prestadores de serviço na sua cidade ou com entrega pra todo o Brasil."
                    buttonLabel="Explorar agora"
                    buttonHref="/explorar"
                />
            </main>
            <Footer />
        </div>
    );
}
