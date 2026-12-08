"use client";

import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    ArrowRightIcon,
    StoreIcon,
    BriefcaseIcon,
    PackageIcon,
    QRCodeIcon,
    MoneyBagIcon,
    ClockIcon,
    FileTextIcon,
    FileVerifiedIcon,
    ShoppingBagIcon,
    SettingsIcon,
} from '@/lib/icons';
import { Button } from '@/components/reusable/Button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/reusable/Tabs';
import { GridLines, SectionHeader, Navbar, Footer, FaqSection, CTA, CompactBanner } from '@/components/InstitucionalShared';
import { SISTEMA_FAQ } from '@/lib/constants/institutional-faq';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const lojaCards = [
    {
        title: "Estoque real, sem vender o que já acabou",
        description:
            "Controle tamanhos, cores e variações num lugar só. Passou no balcão ou saiu online, a quantidade atualiza na hora.",
        icon: PackageIcon,
    },
    {
        title: "Caixa rápido direto no celular",
        description:
            "Leia o código de barras com a câmera do celular, feche a venda em segundos e imprima etiquetas quando precisar.",
        icon: QRCodeIcon,
    },
    {
        title: "Saiba quanto realmente sobrou no mês",
        description:
            "Acompanhe o que entrou, o que saiu, contas a pagar e o resultado do mês sem precisar montar planilha.",
        icon: MoneyBagIcon,
    },
];

const servicoCards = [
    {
        title: "Agenda online que evita mensagem meia-noite",
        description:
            "O cliente vê seus horários livres e agenda sozinho. Menos furo, menos troca de mensagem e sua semana organizada no celular.",
        icon: ClockIcon,
    },
    {
        title: "Orçamento em PDF que passa confiança",
        description:
            "Monte o orçamento com itens, valores e condições, gere o PDF com a sua marca e mande pelo WhatsApp pro cliente aprovar.",
        icon: FileTextIcon,
    },
    {
        title: "Ordem de serviço (OS) com tudo registrado",
        description:
            "Salve fotos da entrada, peças usadas, histórico do cliente e prazo de garantia — fácil de achar quando ele voltar.",
        icon: FileVerifiedIcon,
    },
];

const segments = [
    {
        title: "Lojas de Roupas e Calçados",
        description: "Grade de cor e tamanho, etiquetas com código de barras e caixa no celular.",
        href: "/segmentos/lojas-de-roupas-e-calcados",
        slug: "fashion",
        icon: ShoppingBagIcon,
    },
    {
        title: "Salões de Beleza e Barbearias",
        description: "Agenda online 24h pro cliente marcar sozinho, venda de produtos e comissão da equipe.",
        href: "/segmentos/saloes-e-barbearias",
        slug: "beauty",
        icon: ClockIcon,
    },
    {
        title: "Oficinas Mecânicas e Auto Centers",
        description: "Orçamento no WhatsApp, ordem de serviço com fotos e baixa de peças no estoque.",
        href: "/segmentos/oficinas-e-tecnicos",
        slug: "technical",
        icon: SettingsIcon,
    },
    {
        title: "Assistência Técnica e Celulares",
        description: "Ficha de entrada com fotos do aparelho, status do conserto e controle de garantia.",
        href: "/segmentos/assistencia-tecnica-celulares",
        slug: "assistance",
        icon: FileVerifiedIcon,
    },
    {
        title: "Confeitarias, Docerias e Marmitas",
        description: "Cardápio organizado com sabores e adicionais, encomendas sem bagunça no WhatsApp.",
        href: "/segmentos/confeitarias-e-alimentacao",
        slug: "confectionery",
        icon: StoreIcon,
    },
    {
        title: "Autônomos e Prestadores de Serviço",
        description: "Orçamentos em PDF pelo WhatsApp, agenda de atendimentos e histórico de clientes.",
        href: "/segmentos/autonomos-e-prestadores-de-servicos",
        slug: "freelance",
        icon: BriefcaseIcon,
    },
];

export default function InstitucionalSistemaPage() {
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
                                Sistema de Gestão Dudit · Lojas e Serviços
                            </span>

                            <h1 className="mb-6 text-4xl font-bold leading-tight text-brand-dark dark:text-dark-heading md:text-5xl">
                                Chega de tocar o negócio no caderninho e{" "}
                                <span className="text-brand-green">no improviso.</span>
                            </h1>

                            <p className="mb-8 max-w-xl text-lg leading-relaxed text-brand-inactive-text">
                                Um sistema simples que funciona no celular e no computador pra organizar sua loja ou seus serviços — sem precisar de treinamento, sem complicação e sem mensalidade absurda.
                            </p>

                            <div className="mb-4 flex flex-wrap gap-3">
                                <Button asChild size="lg">
                                    <Link
                                        href="/auth/login?mode=partner"
                                        prefetch={false}
                                        onClick={() => trackEvent("cta_clicked", { source: "sistema_hero", target: "start_selling", ...getAcquisitionContext() })}
                                    >
                                        Testar grátis <ArrowRightIcon className="h-4 w-4" />
                                    </Link>
                                </Button>
                                <Button asChild variant="outline" size="lg">
                                    <Link
                                        href="#segmentos"
                                        onClick={() => trackEvent("cta_clicked", { source: "sistema_hero", target: "segments", ...getAcquisitionContext() })}
                                    >
                                        Ver pro meu ramo
                                    </Link>
                                </Button>
                            </div>

                            <p className="text-xs leading-relaxed text-brand-inactive-text">
                                Comece grátis no celular ou PC, sem cartão e sem fidelidade.{" "}
                                <Link href="/institucional/planos" prefetch={false} className="underline underline-offset-2 hover:text-brand-green">
                                    Ver planos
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
                                    src="/images/mascots/GestaoCompleta.png"
                                    alt="Sistema de gestão Dudit para lojas e prestadores de serviço"
                                    width={720}
                                    height={720}
                                    className="aspect-square h-auto w-full object-contain"
                                    fetchPriority="high"
                                />
                            </div>
                        </motion.div>
                    </div>
                </section>

                {/* Loja vs Serviço com Tabs nativas da Dudit */}
                <section className="relative border-t border-brand-border bg-white py-24 dark:border-dark-border dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4">
                        <SectionHeader
                            subtitle="Feito pra sua rotina"
                            title="Escolha o que mais parece com o seu dia a dia"
                        />

                        <Tabs defaultValue="loja" className="w-full">
                            <TabsList className="mb-8 px-0">
                                <TabsTrigger value="loja" icon={StoreIcon}>
                                    Tenho uma Loja
                                </TabsTrigger>
                                <TabsTrigger value="servico" icon={BriefcaseIcon}>
                                    Presto Serviço
                                </TabsTrigger>
                            </TabsList>

                            <TabsContent value="loja" className="mt-0">
                                <p className="mb-8 max-w-2xl text-base leading-relaxed text-brand-inactive-text">
                                    Pra quem vende no balcão, no Instagram ou online — e quer parar de perder venda ou dinheiro por falta de controle.
                                </p>
                                <div className="grid gap-6 md:grid-cols-3">
                                    {lojaCards.map(({ title, description, icon: Icon }) => (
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

                            <TabsContent value="servico" className="mt-0">
                                <p className="mb-8 max-w-2xl text-base leading-relaxed text-brand-inactive-text">
                                    Pra salões, barbearias, oficinas, assistências técnicas e autônomos — que precisam organizar agenda, clientes e orçamentos.
                                </p>
                                <div className="grid gap-6 md:grid-cols-3">
                                    {servicoCards.map(({ title, description, icon: Icon }) => (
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

                        <p className="mt-8 text-sm text-brand-inactive-text">
                            Vende produtos <strong className="text-brand-dark dark:text-dark-heading">e</strong> presta serviço no mesmo negócio? Os dois funcionam juntos na mesma conta.
                        </p>
                    </div>
                </section>

                {/* Bônus natural da vitrine */}
                <section className="relative border-t border-brand-border bg-white py-20 dark:border-dark-border dark:bg-dark-surface">
                    <div className="mx-auto w-full max-w-[1400px] px-4">
                        <div className="relative flex flex-col items-center gap-10 overflow-hidden rounded-3xl bg-brand-dark p-8 md:p-12 lg:flex-row">
                            <div className="relative z-10 flex-1 text-white">
                                <span className="mb-3 block text-xs font-bold uppercase tracking-widest text-brand-green">
                                    Sem retrabalho
                                </span>
                                <h2 className="mb-4 text-3xl font-bold leading-tight md:text-4xl">
                                    Cadastrou no sistema? Já pode vender online também.
                                </h2>
                                <p className="mb-6 max-w-xl text-base leading-relaxed text-gray-300 md:text-lg">
                                    Você não precisa cadastrar tudo duas vezes. Quando quiser, ativa sua vitrine no marketplace local e nacional da Dudit — pra vender com retirada, delivery na cidade ou envio pelos Correios e transportadoras, com 0% de comissão. E se preferir usar só internamente, é só deixar no privado.
                                </p>
                                <Link
                                    href="/institucional/vender"
                                    prefetch={false}
                                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green hover:underline"
                                >
                                    Ver como funciona anunciar no marketplace
                                    <ArrowRightIcon className="h-4 w-4" />
                                </Link>
                            </div>

                            <div className="relative z-10 flex w-full max-w-[260px] shrink-0 justify-center">
                                <img
                                    src="/images/mascots/Estoque.png"
                                    alt="Sistema integrado com vitrine online"
                                    className="h-auto w-full object-contain"
                                    loading="lazy"
                                />
                            </div>
                        </div>
                    </div>
                </section>

                {/* Segmentos */}
                <section id="segmentos" className="relative scroll-mt-20 border-t border-brand-border bg-white py-24 dark:border-dark-border dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4">
                        <SectionHeader
                            subtitle="Por tipo de negócio"
                            title="Veja como fica na rotina do seu ramo"
                        />

                        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                            {segments.map(({ title, description, href, slug, icon: Icon }) => (
                                <Link
                                    key={href}
                                    href={href}
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "sistema_segment_card", target: "segment", segment: slug, ...getAcquisitionContext() })}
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
                                        Ver solução <ArrowRightIcon className="h-4 w-4" />
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Ponte discreta pra quem já tem sistema */}
                <CompactBanner
                    text="Já usa outro sistema e só quer anunciar pra vender mais?"
                    buttonLabel="Quero só anunciar"
                    href="/institucional/vender"
                />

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
