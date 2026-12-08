"use client";

import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    MapPin,
    Globe2,
    Percent,
    Instagram,
    Layers,
    ArrowRight,
    CheckCircle2,
    MessageCircle,
    Sparkles,
} from 'lucide-react';
import { Button } from '@/components/reusable/Button';
import { Badge } from '@/components/reusable/Badge';
import { GridLines, SectionHeader, Navbar, Footer, FaqSection, CTA } from '@/components/InstitucionalShared';
import { VENDER_FAQ } from '@/lib/constants/institutional-faq';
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
                            Marketplace Dudit · 0% de comissão
                        </Badge>

                        <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mb-6 leading-tight">
                            Anuncie na sua cidade e pro Brasil todo{" "}
                            <span className="text-brand-green">sem dividir sua venda.</span>
                        </h1>

                        <p className="text-brand-inactive-text text-lg md:text-xl mb-8 max-w-xl leading-relaxed">
                            Já tem seu sistema — ou nem quer usar um? Sem problema. Use a Dudit só como vitrine no marketplace pra ser encontrado por novos clientes e vender com 0% de comissão.
                        </p>

                        <div className="flex flex-wrap gap-4 mb-6">
                            <Button asChild size="lg">
                                <Link
                                    href="/auth/login?mode=partner"
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "vender_hero", target: "start_selling", ...getAcquisitionContext() })}
                                >
                                    Anunciar grátis
                                </Link>
                            </Button>
                            <Button asChild size="lg" variant="outline">
                                <Link
                                    href="/institucional/planos"
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "vender_hero", target: "pricing", ...getAcquisitionContext() })}
                                >
                                    Ver planos
                                </Link>
                            </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-brand-inactive-text">
                            <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
                                Comece grátis, sem cartão
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
                                Não precisa trocar de sistema
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
                                Produtos e serviços
                            </span>
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, x: 40 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.7, delay: 0.15 }}
                        className="relative"
                    >
                        <div className="bg-[#eaf7f0] dark:bg-dark-border/30 rounded-3xl p-6 md:p-10 border border-brand-green/15 relative overflow-hidden">
                            <div className="mx-auto w-full max-w-[380px]">
                                <img
                                    src="/images/mascots/MaisUmaVitrine.png"
                                    alt="Anuncie sua loja ou serviço na Dudit"
                                    className="w-full h-auto object-contain"
                                />
                            </div>

                            <div className="grid grid-cols-3 gap-3 mt-4">
                                <div className="bg-white dark:bg-dark-surface rounded-xl p-3 border border-brand-border dark:border-dark-border text-center shadow-xs">
                                    <div className="text-lg md:text-xl font-black text-brand-green">0%</div>
                                    <div className="text-[11px] text-brand-inactive-text leading-tight mt-0.5">de comissão</div>
                                </div>
                                <div className="bg-white dark:bg-dark-surface rounded-xl p-3 border border-brand-border dark:border-dark-border text-center shadow-xs">
                                    <div className="text-lg md:text-xl font-black text-brand-dark dark:text-dark-heading">Local</div>
                                    <div className="text-[11px] text-brand-inactive-text leading-tight mt-0.5">na sua cidade</div>
                                </div>
                                <div className="bg-white dark:bg-dark-surface rounded-xl p-3 border border-brand-border dark:border-dark-border text-center shadow-xs">
                                    <div className="text-lg md:text-xl font-black text-brand-dark dark:text-dark-heading">Brasil</div>
                                    <div className="text-[11px] text-brand-inactive-text leading-tight mt-0.5">envio nacional</div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
};

const DoresESolucoes = () => {
    const items = [
        {
            icon: <Percent className="w-5 h-5 text-brand-green" />,
            pain: "COMISSÃO COMENDO SEU LUCRO",
            title: "Você trabalha, e outro leva a fatia",
            description:
                "Nos marketplaces grandes, taxa fixa + percentual derrubam sua margem ou te obrigam a encarecer o preço. Na Dudit é 0% de comissão — o valor do produto fica inteiro com você.",
        },
        {
            icon: <Instagram className="w-5 h-5 text-brand-green" />,
            pain: "REFÉM DO ALGORITMO",
            title: "Postar todo dia e quase ninguém ver",
            description:
                "Rede social é ótima pra relacionamento, mas não dá pra depender só dela. Aqui você ganha um catálogo limpo pra bio e ainda aparece pra quem já entrou procurando o que você vende.",
        },
        {
            icon: <Layers className="w-5 h-5 text-brand-green" />,
            pain: "SEM TROCAR O QUE JÁ FUNCIONA",
            title: "Já usa outro sistema? Continua nele",
            description:
                "Não quer aprender um ERP novo nem migrar sua operação? Relaxa. Use a Dudit apenas como vitrine pra atrair vendas — e se usa Tiny ou Bling, ainda dá pra conectar.",
        },
        {
            icon: <Globe2 className="w-5 h-5 text-brand-green" />,
            pain: "PERTO OU LONGE, VOCÊ ESCOLHE",
            title: "Venda pro bairro ou pro país inteiro",
            description:
                "Atenda por retirada no local, entregue na sua cidade ou despache pelos Correios e transportadoras pro Brasil todo. Você ativa só o que faz sentido pro seu negócio.",
        },
    ];

    return (
        <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-brand-border dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="POR QUE ANUNCIAR NA DUDIT"
                    title="Mais um canal pra vender, sem dor de cabeça"
                />
                <p className="text-brand-inactive-text max-w-2xl mb-14 text-lg -mt-8 leading-relaxed">
                    Sem contrato, sem comissão por pedido e sem te forçar a mudar a forma como você trabalha hoje.
                </p>

                <div className="grid md:grid-cols-2 gap-6">
                    {items.map((item, idx) => (
                        <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 18 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.08 }}
                            viewport={{ once: true }}
                            className="bg-brand-slate/60 dark:bg-dark-border/20 border border-brand-border dark:border-dark-border rounded-2xl p-7 hover:border-brand-green/40 transition-colors"
                        >
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-10 h-10 rounded-xl bg-brand-green/10 flex items-center justify-center shrink-0">
                                    {item.icon}
                                </div>
                                <span className="text-xs font-bold tracking-wider uppercase text-brand-green">
                                    {item.pain}
                                </span>
                            </div>
                            <h3 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-2">
                                {item.title}
                            </h3>
                            <p className="text-brand-inactive-text text-sm md:text-base leading-relaxed">
                                {item.description}
                            </p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
};

const ComoClienteTeEncontra = () => {
    const channels = [
        {
            icon: <MapPin className="w-5 h-5 text-brand-green" />,
            title: "Quem procura perto de casa",
            desc: "Pessoas da sua cidade buscando produtos ou serviços na Dudit encontram sua vitrine, veem preço, fotos e já chamam ou fecham pedido.",
        },
        {
            icon: <Globe2 className="w-5 h-5 text-brand-green" />,
            title: "Quem compra de qualquer lugar do Brasil",
            desc: "Se você envia pelos Correios ou transportadoras, seus produtos também aparecem nas buscas nacionais da Dudit.",
        },
        {
            icon: <MessageCircle className="w-5 h-5 text-brand-green" />,
            title: "Quem vem do seu Instagram ou WhatsApp",
            desc: "Coloque dudit.com.br/sualoja na bio. Em vez de responder 20 vezes \"tem tamanho M? quanto custa?\", o cliente escolhe tudo e o pedido já chega montado.",
        },
    ];

    return (
        <section className="py-24 bg-brand-slate/40 dark:bg-dark-border/15 relative border-t border-brand-border dark:border-dark-border">
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="grid lg:grid-cols-2 gap-14 items-center">
                    <motion.div
                        initial={{ opacity: 0, x: -24 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.5 }}
                        className="order-2 lg:order-1"
                    >
                        <span className="text-sm font-medium tracking-wider uppercase mb-3 block text-brand-inactive-text">
                            COMO AS VENDAS CHEGAM
                        </span>
                        <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-brand-dark dark:text-dark-heading mb-4 leading-tight">
                            Sua vitrine trabalhando por você em três frentes
                        </h2>
                        <p className="text-brand-inactive-text text-base md:text-lg leading-relaxed mb-8">
                            Você cadastra seus produtos ou serviços uma única vez — e o cliente compra direto na vitrine ou te chama no WhatsApp sem intermediários.
                        </p>

                        <div className="space-y-4">
                            {channels.map((ch, idx) => (
                                <div
                                    key={idx}
                                    className="flex items-start gap-4 bg-white dark:bg-dark-surface p-5 rounded-2xl border border-brand-border dark:border-dark-border"
                                >
                                    <div className="w-10 h-10 rounded-xl bg-brand-green/10 flex items-center justify-center shrink-0 mt-0.5">
                                        {ch.icon}
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-brand-dark dark:text-dark-heading text-base mb-1">
                                            {ch.title}
                                        </h3>
                                        <p className="text-sm text-brand-inactive-text leading-relaxed">
                                            {ch.desc}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, x: 24 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.5 }}
                        className="order-1 lg:order-2 flex justify-center"
                    >
                        <div className="bg-white dark:bg-dark-surface rounded-3xl p-8 border border-brand-border dark:border-dark-border max-w-[460px] w-full flex flex-col items-center">
                            <img
                                src="/images/mascots/OndeVoceEsta.png"
                                alt="Alcance na sua cidade e em todo o Brasil"
                                className="w-full max-w-[340px] h-auto object-contain"
                                loading="lazy"
                            />
                            <div className="mt-4 text-center">
                                <span className="inline-block text-xs font-mono bg-brand-slate dark:bg-dark-border/40 text-brand-dark dark:text-dark-heading px-3 py-1.5 rounded-full border border-brand-border dark:border-dark-border">
                                    dudit.com.br/sualoja
                                </span>
                            </div>
                        </div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
};

const ComparativoMargem = () => {
    return (
        <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-brand-border dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="flex flex-col lg:flex-row min-h-[560px] rounded-3xl overflow-hidden shadow-xl">
                    <div className="flex-1 bg-brand-dark p-10 lg:p-16 flex flex-col justify-center relative z-10">
                        <div className="relative z-10 text-white">
                            <span className="text-brand-green text-xs uppercase tracking-widest font-bold mb-4 block">
                                SUA VENDA, SEU DINHEIRO
                            </span>
                            <h2 className="text-3xl md:text-5xl font-bold mb-6 leading-tight">
                                Você vende. <br />Você recebe. <br />0% de comissão.
                            </h2>
                            <p className="text-gray-300 text-base md:text-lg mb-6 max-w-md leading-relaxed">
                                Em vez de deixar 14% a 20% + taxa fixa em cada pedido, na Dudit você começa no plano grátis ou paga só uma mensalidade fixa pequena. O lucro continua sendo seu.
                            </p>

                            <div className="mb-8">
                                <Link
                                    href="/ferramentas/calculadora-taxas-marketplace"
                                    prefetch={false}
                                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green hover:underline"
                                >
                                    Faça as contas na Calculadora de Taxas
                                    <ArrowRight className="w-4 h-4" />
                                </Link>
                            </div>

                            <div className="flex gap-10 pt-2">
                                <div>
                                    <div className="text-3xl font-bold text-brand-green mb-1">0%</div>
                                    <div className="text-gray-300 text-xs">comissão por venda</div>
                                </div>
                                <div>
                                    <div className="text-3xl font-bold text-brand-green mb-1">R$ 0</div>
                                    <div className="text-gray-300 text-xs">pra começar agora</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 bg-brand-green relative overflow-hidden flex items-center justify-center p-6 sm:p-10 lg:p-12">
                        <div className="absolute inset-0 pointer-events-none">
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] border border-white/20 rounded-full opacity-30"></div>
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] border border-white/20 rounded-full opacity-30"></div>
                        </div>

                        <div className="relative z-10 w-full max-w-xl mx-auto">
                            <div className="mb-6 text-center">
                                <h3 className="text-xl font-black leading-tight tracking-tight text-brand-dark sm:text-[22px]">
                                    Mesmo produto. <span className="text-brand-dark/55">Margem completamente diferente.</span>
                                </h3>
                                <span className="mx-auto mt-2 block h-0.5 w-10 rounded-full bg-brand-dark/25" />
                            </div>

                            <div className="relative">
                                <img
                                    src="/images/landing/Marketplace-Comparision-Cards.png"
                                    alt="Comparação de margens: Marketplace tradicional vs Dudit"
                                    className="w-full max-w-[720px] mx-auto object-contain"
                                    loading="lazy"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};

const PonteParaSistema = () => {
    return (
        <section className="py-16 bg-white dark:bg-dark-surface relative border-t border-brand-border dark:border-dark-border">
            <div className="max-w-[1400px] w-full mx-auto px-4">
                <div className="bg-brand-slate/70 dark:bg-dark-border/25 border border-brand-border dark:border-dark-border rounded-3xl p-8 md:p-10 flex flex-col lg:flex-row items-center justify-between gap-8">
                    <div className="flex items-center gap-6 flex-col sm:flex-row text-center sm:text-left">
                        <div className="w-24 h-24 shrink-0 rounded-2xl bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border p-2 flex items-center justify-center">
                            <img
                                src="/images/mascots/Gestao.png"
                                alt="Sistema de Gestão Dudit"
                                className="w-full h-full object-contain"
                                loading="lazy"
                            />
                        </div>
                        <div className="max-w-2xl">
                            <span className="text-xs font-bold uppercase tracking-wider text-brand-green block mb-1.5">
                                SÓ SE VOCÊ QUISER
                            </span>
                            <h2 className="text-2xl md:text-3xl font-bold text-brand-dark dark:text-dark-heading mb-2">
                                Precisa também de um sistema pra organizar o negócio?
                            </h2>
                            <p className="text-brand-inactive-text text-sm md:text-base leading-relaxed">
                                Pra anunciar aqui você não precisa de nada disso. Mas se um dia quiser aposentar o caderninho e organizar caixa, estoque, agenda, orçamentos ou ordem de serviço, a Dudit também tem um Sistema de Gestão pronto pra lojas e prestadores de serviço.
                            </p>
                        </div>
                    </div>

                    <Button asChild variant="outline" className="shrink-0">
                        <Link
                            href="/institucional/sistema"
                            prefetch={false}
                            onClick={() => trackEvent("cta_clicked", { source: "vender_system_bridge", target: "sistema", ...getAcquisitionContext() })}
                        >
                            Conhecer o Sistema
                            <ArrowRight className="w-4 h-4 ml-1.5" />
                        </Link>
                    </Button>
                </div>
            </div>
        </section>
    );
};

export default function InstitucionalVenderPage() {
    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main>
                <Hero />
                <DoresESolucoes />
                <ComoClienteTeEncontra />
                <ComparativoMargem />
                <PonteParaSistema />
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
