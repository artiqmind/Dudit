"use client"

import React, { useState } from "react"
import {
    RocketIcon,
    SettingsIcon,
    PackageIcon,
    TruckIcon,
    UserIcon,
    ShoppingBagIcon,
    ServiceIcon,
    MoneyIcon,
    MegaphoneIcon,
    StoreIcon,
    KeyIcon,
    InfoIcon,
    StarIcon,
    AnalyticsIcon,
    RepeatIcon,
    CreditCardIcon,
    ChevronRightIcon,
    LinkIcon,
} from "@/lib/icons"
import Link from "next/link"
import { Button, Badge, InfoCard, ListItem, FormSection } from "@/components/reusable"
import { SupportModal } from "@/components/support/SupportModal"
import { trackEvent, getAcquisitionContext } from "@/lib/analytics"
import { helpTracks, helpAreas, getAreaCategories, getUncoveredCategories } from "@/lib/help-taxonomy"
import type { HelpCategorySummary } from "@/lib/help-types"

const WavesBackground = React.memo(() => (
    <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <img
            src="/images/banners/WavesPattern.png"
            alt=""
            className="w-full h-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-white/50 to-white dark:via-dark-surface/50 dark:to-dark-surface" />
    </div>
))
WavesBackground.displayName = "WavesBackground"

/** Ícone por categoria na vitrine de módulos da home. */
function CategoryIcon({ id }: { id: string }) {
    const cls = "text-brand-green"
    switch (id) {
        case "vendas":
            return <ShoppingBagIcon className={cls} />
        case "produtos-estoque":
            return <PackageIcon className={cls} />
        case "vitrine-online":
            return <StoreIcon className={cls} />
        case "servicos":
            return <ServiceIcon className={cls} />
        case "clientes":
            return <UserIcon className={cls} />
        case "financeiro":
            return <MoneyIcon className={cls} />
        case "marketing":
            return <MegaphoneIcon className={cls} />
        case "entregas":
            return <TruckIcon className={cls} />
        case "desempenho":
            return <AnalyticsIcon className={cls} />
        case "assinaturas":
            return <RepeatIcon className={cls} />
        case "integracoes":
            return <LinkIcon className={cls} />
        case "configuracoes":
            return <SettingsIcon className={cls} />
        case "planos":
            return <CreditCardIcon className={cls} />
        case "marketplace":
            return <StoreIcon className={cls} />
        case "boas-vindas":
            return <RocketIcon className={cls} />
        case "login-registro":
            return <KeyIcon className={cls} />
        default:
            return <InfoIcon className={cls} />
    }
}

export default function HelpHome({ categories }: { categories: HelpCategorySummary[] }) {
    const [isSupportOpen, setIsSupportOpen] = useState(false)

    const areaBlocks = helpAreas.map(area => ({ area, categories: getAreaCategories(area, categories) }))
    const uncoveredCategories = getUncoveredCategories(categories)

    return (
        <>
            <div className="flex-1 w-full max-w-[1000px] mx-auto px-6 lg:px-12 py-12 lg:py-20 animate-fade-in flex flex-col gap-24">

                {/* HERO SECTION - REFINED */}
                <header className="relative py-16 -mt-12 rounded-[40px] overflow-hidden border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                    <WavesBackground />

                    <div className="relative z-10 flex flex-col items-center text-center px-8">
                        <Badge variant="green" className="mb-8" icon={<RocketIcon />}>
                            Central de ajuda Dudit
                        </Badge>

                        <h1 className="text-4xl lg:text-6xl font-black text-brand-dark dark:text-dark-heading mb-6 leading-tight tracking-tight">
                            Como podemos ajudar?
                        </h1>

                        <p className="text-lg lg:text-xl text-brand-inactive-text dark:text-dark-body leading-relaxed max-w-2xl mb-12">
                            Encontre tutoriais passo a passo para vender no balcão, na sua cidade e em todo o Brasil, configurar integrações e organizar seu negócio sem complicação.
                        </p>

                        <div className="flex flex-wrap items-center justify-center gap-4">
                            <Button className="h-12" asChild>
                                <Link href="/ajuda/login-registro/acessando-conta">
                                    Começar Agora
                                </Link>
                            </Button>
                            <Button variant="outline" className="h-12" onClick={() => setIsSupportOpen(true)}>
                                Falar com Suporte
                            </Button>
                        </div>
                    </div>
                </header>

                {/* QUICK START SECTION */}
                <FormSection title="Primeiros Passos" description="Guia essencial para configurar sua presença na Dudit">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Link href="/ajuda/login-registro/acessando-conta" className="block">
                            <ListItem
                                icon={<UserIcon className="text-brand-green" />}
                                title="Acessando sua conta"
                                description="Veja como entrar na plataforma e configurar seu acesso inicial."
                                className="px-6 py-5"
                                showChevron
                            />
                        </Link>
                        <Link href="/ajuda/login-registro/cadastro-parceiro" className="block">
                            <ListItem
                                icon={<SettingsIcon className="text-brand-orange" />}
                                title="Configurando sua empresa"
                                description="Complete seu perfil e deixe sua vitrine pronta para o público."
                                className="px-6 py-5"
                                showChevron
                            />
                        </Link>
                        <Link href="/ajuda/produtos-estoque/como-cadastrar-produto" className="block">
                            <ListItem
                                icon={<PackageIcon className="text-blue-500" />}
                                title="Criando seus primeiros anúncios"
                                description="Adicione produtos ou serviços com fotos e descrições atraentes."
                                className="px-6 py-5"
                                showChevron
                            />
                        </Link>
                        <Link href="/ajuda/entregas/configurando-entregas-loja" className="block">
                            <ListItem
                                icon={<TruckIcon className="text-purple-500" />}
                                title="Configurando delivery e envios"
                                description="Defina taxas de entrega local, frete nacional e horários de funcionamento."
                                className="px-6 py-5"
                                showChevron
                            />
                        </Link>
                    </div>
                </FormSection>

                {/* TRILHAS GUIADAS */}
                <FormSection title="Trilhas guiadas" description="Siga uma sequência lógica e domine cada parte da plataforma, passo a passo.">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {helpTracks.map(track => (
                            <div
                                key={track.id}
                                className="rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 flex flex-col"
                            >
                                <div className="flex items-start gap-3 mb-4">
                                    <span className="text-2xl leading-none">{track.emoji}</span>
                                    <div className="min-w-0">
                                        <h3 className="text-sm font-bold text-brand-dark dark:text-dark-heading">{track.title}</h3>
                                        <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-snug mt-0.5">{track.description}</p>
                                    </div>
                                </div>
                                <ol className="space-y-1.5 mt-auto">
                                    {track.steps.map((step, index) => (
                                        <li key={`${track.id}-${step.slug}`}>
                                            <Link
                                                href={`/ajuda/${step.categoryId}/${step.slug}`}
                                                className="flex items-center gap-3 rounded-lg px-2 py-1.5 -mx-2 group transition-colors hover:bg-brand-gray dark:hover:bg-dark-border/40"
                                            >
                                                <span className="w-5 h-5 rounded-full bg-brand-green/10 text-brand-green text-[11px] font-bold flex items-center justify-center shrink-0">
                                                    {index + 1}
                                                </span>
                                                <span className="flex-1 min-w-0 text-[13px] font-medium text-brand-dark dark:text-dark-heading truncate">
                                                    {step.label}
                                                </span>
                                                <ChevronRightIcon
                                                    size={14}
                                                    className="shrink-0 text-brand-inactive-text dark:text-dark-body opacity-0 group-hover:opacity-100 transition-opacity"
                                                />
                                            </Link>
                                        </li>
                                    ))}
                                </ol>
                            </div>
                        ))}
                    </div>
                </FormSection>

                {/* EXPLORE POR ÁREA: ERP / MARKETPLACE / GERAL */}
                {areaBlocks.map(({ area, categories }) => (
                    <FormSection
                        key={area.id}
                        title={
                            <span className="flex items-center gap-2">
                                <span>{area.emoji}</span>
                                {area.title}
                            </span>
                        }
                        description={area.description}
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {categories.map(category => (
                                <Link key={category.id} href={`/ajuda/${category.id}`} className="block h-full">
                                    <ListItem
                                        className="px-4 py-3 h-full"
                                        icon={<CategoryIcon id={category.id} />}
                                        title={category.title}
                                        description={`${category.articles.length} ${category.articles.length === 1 ? "artigo" : "artigos"}`}
                                        showChevron
                                    />
                                </Link>
                            ))}
                        </div>
                    </FormSection>
                ))}

                {uncoveredCategories.length > 0 && (
                    <FormSection title="Outros" description="Mais tópicos da Central de Ajuda">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {uncoveredCategories.map(category => (
                                <Link key={category.id} href={`/ajuda/${category.id}`} className="block h-full">
                                    <ListItem
                                        className="px-4 py-3 h-full"
                                        icon={<CategoryIcon id={category.id} />}
                                        title={category.title}
                                        description={`${category.articles.length} ${category.articles.length === 1 ? "artigo" : "artigos"}`}
                                        showChevron
                                    />
                                </Link>
                            ))}
                        </div>
                    </FormSection>
                )}

                {/* STRATEGY SECTION - TIPS & CARDS */}
                <FormSection title="Dicas de Sucesso" description="Confira nossas dicas para aproveitar ao máximo a plataforma">
                    <div className="space-y-6">
                        <InfoCard
                            color="green"
                            title="Venda local, resolve rápido"
                            message="A Dudit prioriza o que está perto. Certifique-se de que seu endereço está correto para aparecer nos resultados locais."
                            className="p-6"
                        />
                        <InfoCard
                            color="blue"
                            title="Fotos que convertem"
                            message="Anúncios com fotos claras e bem iluminadas costumam vender muito mais. Use nosso editor simples para ajustar suas imagens."
                            className="p-6"
                        />
                        <InfoCard
                            color="purple"
                            title="Atendimento via WhatsApp"
                            message="Conecte seu número para receber pedidos direto no seu celular. Agilidade é a chave para fechar vendas."
                            className="p-6"
                        />
                    </div>

                    <div className="bg-brand-gray dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-xl p-6 flex flex-col gap-6">
                        <h3 className="text-xl font-black text-brand-dark dark:text-dark-heading">Ainda com dúvidas?</h3>
                        <p className="text-brand-inactive-text dark:text-dark-body leading-relaxed">
                            Nossa equipe está pronta para te ajudar a mostrar seu negócio na Dudit e resolver qualquer problema técnico ou de uso.
                        </p>

                        <div className="space-y-3">
                            <Link
                                href="/auth/login?mode=partner"
                                className="block"
                                onClick={() => trackEvent("cta_clicked", { source: "ajuda_home", target: "start_selling", ...getAcquisitionContext() })}
                            >
                                <ListItem
                                    title="Anunciar grátis"
                                    left={<StarIcon className="text-brand-green" />}
                                    className="px-4 py-3 border-x-0 border-t-0 border-b-1 rounded-none"
                                />
                            </Link>
                            <ListItem
                                title="Falar com suporte"
                                left={<InfoIcon className="text-brand-blue" />}
                                className="px-4 py-3 border-x-0 border-t-0 border-b-1 rounded-none"
                                onClick={() => setIsSupportOpen(true)}
                            />
                            <Link href="/auth/login?mode=forgot-password" className="block">
                                <ListItem
                                    title="Recuperar minha senha"
                                    left={<KeyIcon className="text-brand-orange" />}
                                    className="px-4 py-3 border-x-0 border-b-0 rounded-none"
                                />
                            </Link>
                        </div>
                    </div>
                </FormSection>

                {/* FOOTER */}
                <footer className="pt-12 border-t border-brand-border dark:border-dark-border flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="flex items-center gap-4">
                        <p className="text-sm text-brand-inactive-text dark:text-dark-body font-medium">
                            © 2026 Dudit. Todos os direitos reservados.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-6 text-sm font-medium text-brand-inactive-text dark:text-dark-body">
                        <Link href="/institucional/inicio" prefetch={false} className="hover:text-brand-dark dark:hover:text-dark-heading transition-colors">Início</Link>
                        <Link href="/institucional/planos" prefetch={false} className="hover:text-brand-dark dark:hover:text-dark-heading transition-colors">Planos</Link>
                        <Link href="/blog" prefetch={false} className="hover:text-brand-dark dark:hover:text-dark-heading transition-colors">Blog</Link>
                        <Link href="/ferramentas" prefetch={false} className="hover:text-brand-dark dark:hover:text-dark-heading transition-colors">Ferramentas</Link>
                        <Link href="/institucional/termos" prefetch={false} className="hover:text-brand-dark dark:hover:text-dark-heading transition-colors">Termos</Link>
                        <Link href="/institucional/privacidade" prefetch={false} className="hover:text-brand-dark dark:hover:text-dark-heading transition-colors">Privacidade</Link>
                    </div>
                </footer>
            </div>

            <SupportModal
                isOpen={isSupportOpen}
                onClose={() => setIsSupportOpen(false)}
            />
        </>
    )
}