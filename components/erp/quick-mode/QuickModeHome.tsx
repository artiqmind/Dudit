'use client';

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
    ChevronRightIcon,
    CheckIcon,
    RocketIcon,
    HelpCircleIcon,
    MailIcon,
    LinkIcon,
    CopyIcon,
    SparklesIcon,
    WhatsappIcon,
    EyeIcon,
    Package,
    WrenchIcon,
    Store,
    BriefcaseIcon,
    QRCodeIcon,
} from "@/lib/icons";
import { Button, ListItem, FormSection, DefaultModal, InfoCard, RadioButton } from "@/components/reusable";
import { useToast } from "@/hooks/use-toast";
import { deleteProductAction } from "@/app/actions/erp/products";
import { deleteServiceAction } from "@/app/actions/erp/servicos";
import AlertModal from "@/components/reusable/AlertModal";
import { ERPPageHeader } from "@/components/erp/page-header-state";
import { DashboardAlert, DashboardLayout } from "@/lib/dashboard-engine/types";
import { usePlanUpgrade } from "@/components/erp/subscription/PlanUpgradeModal";
import { ERPOnboardingFeedbackModal } from "@/components/erp/ERPOnboardingFeedbackModal";
import { ERPOnboardingWizard } from "@/components/erp/onboarding/ERPOnboardingWizard";
import { StorePlaqueModal } from "@/components/erp/shared/StorePlaqueModal";
import { usePermissions } from "@/lib/permission-context";
import { ReferralHomeBanner } from "./ReferralHomeBanner";
import { ShowcaseSuspendedBanner } from "./ShowcaseSuspendedBanner";
import { ModeUpgradeModal, type UpgradeTargetMode } from "@/components/erp/quick-mode/ModeUpgradeModal";
import { MessageSquare } from "lucide-react";

interface QuickModeHomeProps {
    data: DashboardLayout;
    partnerId: string;
}

interface ImportOption {
    label: string;
    description: string;
    icon: string;
    href: string;
    variant: "default" | "outline" | "filled";
}

interface DashboardChecklistItem {
    id: string;
    title: string;
    description: string;
    completed: boolean;
    href?: string;
    tabTarget?: string;
    importOptions?: {
        sellsProducts: boolean;
        sellsServices: boolean;
        isQuickMode: boolean;
        isErpMode: boolean;
    };
}

// ============================================
// SUB-COMPONENTS
// ============================================

function QRCodePoster({ profileUrl, storeName }: { profileUrl: string; storeName: string }) {
    const [showModal, setShowModal] = useState(false);

    return (
        <>
            <Button
                variant="outline"
                className="w-full"
                onClick={() => setShowModal(true)}
                leftIcon={<SparklesIcon size={16} />}
            >
                Materiais com QR Code
            </Button>

            {showModal && (
                <StorePlaqueModal
                    isOpen={showModal}
                    onClose={() => setShowModal(false)}
                    profileUrl={profileUrl}
                    storeName={storeName}
                />
            )}
        </>
    );
}

function VitrineHeroCard({ partnerUrl, storeName }: { partnerUrl: string; storeName: string }) {
    const [qrCodeUrl, setQrCodeUrl] = useState<string>("");
    const [copied, setCopied] = useState(false);
    const [showOptionsModal, setShowOptionsModal] = useState(false);
    const { toast } = useToast();

    const origin = typeof window !== "undefined" ? window.location.origin : "https://dudit.com.br";
    const profileUrl = `${origin}${partnerUrl}`;

    React.useEffect(() => {
        setQrCodeUrl(`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(profileUrl)}`);
    }, [profileUrl]);

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(profileUrl);
            setCopied(true);
            toast({ title: "Link copiado! 📋", description: "O link da sua vitrine foi copiado para a área de transferência." });
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast({ title: "Erro ao copiar", variant: "destructive" });
        }
    };

    const openWhatsAppShare = () => {
        const message = `Olá! Conheça nossa vitrine e faça seu pedido online: ${profileUrl}`;
        const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
        window.open(whatsappUrl, "_blank", "noopener,noreferrer");
    };

    const openStore = () => {
        window.open(profileUrl, "_blank", "noopener,noreferrer");
    };

    return (
        <div className="bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-[24px] p-5 sm:p-6 h-full flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
                        <Store size={20} />
                    </span>
                    <div className="min-w-0">
                        <h3 className="text-base sm:text-lg font-bold text-brand-dark dark:text-dark-heading leading-tight">
                            Sua Vitrine &amp; Catálogo Online
                        </h3>
                        <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-snug mt-0.5">
                            Compartilhe o link para seus clientes navegarem e pedirem pelo WhatsApp.
                        </p>
                    </div>
                </div>
                <Button
                    variant="link"
                    size="sm"
                    onClick={() => setShowOptionsModal(true)}
                    className="text-xs p-0 h-auto hover:underline shrink-0"
                >
                    Opções da Vitrine
                </Button>
            </div>

            {/* Link + ações rápidas */}
            <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex flex-1 min-w-0 items-center gap-2 rounded-xl border border-brand-border dark:border-dark-border bg-brand-gray/40 dark:bg-dark-background/40 pl-3 pr-1.5 py-1">
                    <LinkIcon size={14} className="text-brand-inactive-text shrink-0" />
                    <span
                        className="flex-1 min-w-0 truncate text-sm font-medium text-brand-dark dark:text-dark-heading"
                        title={profileUrl}
                    >
                        {profileUrl}
                    </span>
                    <Button
                        variant="outline"
                        onClick={copyLink}
                        className="gap-1.5 shrink-0 h-8 px-3 text-xs rounded-lg"
                        leftIcon={copied ? <CheckIcon size={14} className="text-brand-green" /> : <CopyIcon size={14} />}
                    >
                        {copied ? "Copiado!" : "Copiar"}
                    </Button>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <Button
                        variant="outline"
                        onClick={openStore}
                        className="flex-1 sm:flex-none h-10 px-3 text-xs gap-1.5"
                        leftIcon={<EyeIcon size={15} />}
                    >
                        Abrir vitrine
                    </Button>
                    <Button
                        variant="outline"
                        onClick={openWhatsAppShare}
                        className="flex-1 sm:flex-none h-10 px-3 text-xs gap-1.5"
                        leftIcon={<WhatsappIcon size={15} />}
                    >
                        WhatsApp
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => setShowOptionsModal(true)}
                        className="h-10 w-10 p-0 shrink-0"
                        aria-label="QR Code e materiais da vitrine"
                    >
                        <QRCodeIcon size={16} />
                    </Button>
                </div>
            </div>

            {/* Modal de Opções da Vitrine & QR Code */}
            {showOptionsModal && (
                <DefaultModal
                    isOpen={showOptionsModal}
                    onClose={() => setShowOptionsModal(false)}
                    title="Opções da Vitrine Online"
                    description="Compartilhe seu link, divulgue no WhatsApp ou baixe a placa para o balcão"
                    maxWidth="xl"
                >
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center py-2">
                        {/* QR Code e Link */}
                        <div className="md:col-span-6 flex flex-col items-center gap-3">
                            <div className="p-4 bg-white rounded-2xl border border-brand-border">
                                {qrCodeUrl ? (
                                    <img
                                        src={qrCodeUrl}
                                        alt="QR Code da Loja"
                                        className="w-44 h-44 object-contain rounded-lg"
                                    />
                                ) : (
                                    <div className="w-44 h-44 bg-brand-gray animate-pulse rounded-lg" />
                                )}
                            </div>
                            <p className="text-xs text-center text-brand-inactive-text dark:text-dark-body max-w-xs font-mono break-all">
                                {profileUrl}
                            </p>
                        </div>

                        {/* Botões de Ação */}
                        <div className="md:col-span-6 flex flex-col gap-3">
                            <Button
                                className="w-full"
                                onClick={openWhatsAppShare}
                                leftIcon={<WhatsappIcon size={16} />}
                            >
                                Testar no WhatsApp
                            </Button>

                            <Button
                                variant="outline"
                                className="w-full"
                                onClick={openStore}
                                leftIcon={<EyeIcon size={16} />}
                            >
                                Abrir Vitrine
                            </Button>

                            <div className="w-full pt-1">
                                <QRCodePoster profileUrl={profileUrl} storeName={storeName} />
                            </div>
                        </div>
                    </div>
                </DefaultModal>
            )}
        </div>
    );
}

const DUDIT_SUPPORT_WHATSAPP = "5518996229347";

function getCatalogAssistWhatsAppUrl(storeName?: string) {
    const text = storeName
        ? `Olá! Quero ajuda para cadastrar o catálogo da minha loja (${storeName}) na Dudit.`
        : "Olá! Quero ajuda para cadastrar meu catálogo na Dudit.";
    return `https://wa.me/${DUDIT_SUPPORT_WHATSAPP}?text=${encodeURIComponent(text)}`;
}

const helpItems: { label: string; href: string; icon: React.ComponentType<any> }[] = [
    { label: "Central de Ajuda", href: "/ajuda", icon: HelpCircleIcon },
    { label: "Fale Conosco", href: "/institucional/contato", icon: MailIcon },
];

function HelpCard({ storeName }: { storeName?: string }) {
    const router = useRouter();

    return (
        <div className="bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-[20px] p-4 h-full flex flex-col gap-3">
            <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
                    <HelpCircleIcon size={18} />
                </span>
                <div className="min-w-0">
                    <p className="text-sm font-bold text-brand-dark dark:text-dark-heading leading-tight">
                        Ajuda e Suporte
                    </p>
                    <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-snug mt-0.5">
                        Estamos aqui para ajudar você a vender mais.
                    </p>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {helpItems.map((item) => {
                    const Icon = item.icon;
                    return (
                        <button
                            key={item.label}
                            type="button"
                            onClick={() => router.push(item.href)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-dark dark:text-dark-heading hover:text-brand-green transition-colors cursor-pointer"
                        >
                            <Icon size={15} className="text-brand-green shrink-0" />
                            {item.label}
                        </button>
                    );
                })}
            </div>

            <a
                href={getCatalogAssistWhatsAppUrl(storeName)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-auto flex items-center justify-between gap-2 rounded-xl border border-brand-green/25 bg-brand-green/5 px-3 py-2 hover:bg-brand-green/10 transition-colors"
            >
                <span className="flex items-center gap-2 min-w-0 text-xs font-semibold text-brand-dark dark:text-dark-heading">
                    <WhatsappIcon size={14} className="text-brand-green shrink-0" />
                    <span className="truncate">A gente cadastra seu catálogo pra você</span>
                </span>
                <ChevronRightIcon size={14} className="text-brand-green shrink-0" />
            </a>
        </div>
    );
}

function ProgressCard({
    checklist,
    onItemClick,
    onOpenGuide,
    showGuideButton,
}: {
    checklist: DashboardLayout["checklist"];
    onItemClick: (item: DashboardChecklistItem) => void;
    onOpenGuide: () => void;
    showGuideButton: boolean;
}) {
    if (!checklist || checklist.items.length === 0) return null;

    const totalItems = checklist.items.length;
    const completedItems = checklist.items.filter((i) => i.completed).length;
    const pendingItems = checklist.items.filter((i) => !i.completed);
    const progressPercent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

    if (pendingItems.length === 0) return null;

    return (
        <div className="bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-[24px] p-5 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="text-base font-bold text-brand-dark dark:text-dark-heading leading-tight">
                        Próximos passos para o seu negócio 🚀
                    </h3>
                    <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-snug mt-0.5">
                        {pendingItems.length === 1
                            ? "Falta só 1 passo para sua vitrine ficar pronta para vender."
                            : `Faltam ${pendingItems.length} passos para sua vitrine ficar pronta para vender.`}
                    </p>
                </div>
                {showGuideButton && (
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onOpenGuide}
                        className="gap-1.5 border-brand-green/30 text-brand-green hover:bg-brand-green/10 shrink-0 text-xs"
                    >
                        <SparklesIcon size={14} />
                        Guia de Configuração
                    </Button>
                )}
            </div>

            <div className="flex items-center gap-3">
                <div className="flex-1 h-1.5 bg-brand-border dark:bg-dark-border rounded-full overflow-hidden">
                    <div
                        className="h-full bg-brand-green rounded-full transition-all duration-500"
                        style={{ width: `${progressPercent}%` }}
                    />
                </div>
                <span className="text-xs font-bold text-brand-green shrink-0">
                    {completedItems}/{totalItems}
                </span>
            </div>

            <div className="flex flex-col gap-1.5">
                {pendingItems.map((item, idx) => (
                    <ListItem
                        key={item.id}
                        onClick={() => onItemClick(item)}
                        title={item.title}
                        description={item.description}
                        titleClassName="text-sm"
                        descriptionClassName="text-xs leading-snug"
                        left={
                            <span className="text-xs font-bold w-5 text-center shrink-0 text-brand-inactive-text dark:text-dark-body">
                                {String(idx + 1).padStart(2, "0")}
                            </span>
                        }
                        right={
                            <ChevronRightIcon size={16} className="text-brand-inactive-text shrink-0" />
                        }
                        className="border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface hover:border-brand-green/50 rounded-xl transition-all cursor-pointer px-3 py-2.5 gap-3"
                    />
                ))}
            </div>
        </div>
    );
}

function ImportOptionsModal({
    isOpen,
    onClose,
    sellsProducts,
    sellsServices,
    isQuickMode,
    isErpMode,
    storeName,
}: {
    isOpen: boolean;
    onClose: () => void;
    sellsProducts: boolean;
    sellsServices: boolean;
    isQuickMode: boolean;
    isErpMode: boolean;
    storeName?: string;
}) {
    const router = useRouter();

    const productOptions: ImportOption[] = [
        {
            label: "Cadastrar manualmente",
            description: "Crie um novo produto preenchendo os dados",
            icon: "PlusIcon",
            href: "/erp/produtos?create=true",
            variant: "default",
        },
        {
            label: "Importar via planilha",
            description: "Faça upload de uma planilha Excel/CSV com seus produtos",
            icon: "UploadSheetIcon",
            href: "/erp/produtos/importar",
            variant: "outline",
        },
    ];

    if (isErpMode && sellsProducts) {
        productOptions.splice(1, 0, {
            label: "Importar XML (NF-e)",
            description: "Importe produtos direto da nota fiscal de entrada",
            icon: "DownloadIcon",
            href: "/erp/importacao-xml",
            variant: "outline",
        });
    }

    const serviceOptions: ImportOption[] = [
        {
            label: "Cadastrar manualmente",
            description: "Crie um novo serviço preenchendo os dados",
            icon: "PlusIcon",
            href: "/erp/servicos?create=true",
            variant: "default",
        },
        {
            label: "Importar via planilha",
            description: "Faça upload de uma planilha Excel/CSV com seus serviços",
            icon: "UploadSheetIcon",
            href: "/erp/servicos/importar",
            variant: "outline",
        },
    ];

    const handleNavigate = (href: string) => {
        onClose();
        router.push(href);
    };

    if (!isOpen) return null;

    return (
        <DefaultModal
            isOpen={isOpen}
            onClose={onClose}
            title="Adicionar ao Catálogo"
            description={sellsProducts && sellsServices
                ? "Escolha como deseja adicionar itens ao seu catálogo"
                : sellsServices
                    ? "Escolha como deseja adicionar serviços"
                    : "Escolha como deseja adicionar produtos"}
            maxWidth="lg"
            hideHeader={false}
        >
            <div className="space-y-6">
                {sellsProducts && (
                    <FormSection title="Produtos">
                        <div className="space-y-3">
                            {productOptions.map((opt, idx) => (
                                <ListItem
                                    key={idx}
                                    title={opt.label}
                                    description={opt.description}
                                    right={<ChevronRightIcon className="text-brand-inactive-text w-5 h-5 shrink-0" />}
                                    onClick={() => handleNavigate(opt.href)}
                                    className="px-4 py-3 gap-4"
                                />
                            ))}
                        </div>
                    </FormSection>
                )}

                {sellsServices && (
                    <FormSection title="Serviços" hasSeparator={sellsProducts}>
                        <div className="space-y-3">
                            {serviceOptions.map((opt, idx) => (
                                <ListItem
                                    key={idx}
                                    title={opt.label}
                                    description={opt.description}
                                    right={<ChevronRightIcon className="text-brand-inactive-text w-5 h-5 shrink-0" />}
                                    onClick={() => handleNavigate(opt.href)}
                                    className="px-4 py-3 gap-4"
                                />
                            ))}
                        </div>
                    </FormSection>
                )}

                <a
                    href={getCatalogAssistWhatsAppUrl(storeName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onClose}
                    className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-brand-green/30 bg-brand-green/5 hover:bg-brand-green/10 transition-colors"
                >
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-brand-green/15 text-brand-green flex items-center justify-center shrink-0">
                            <WhatsappIcon size={20} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-bold text-brand-dark dark:text-dark-heading leading-tight">
                                A gente cadastra pra você de graça
                            </p>
                            <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-0.5">
                                Tem catálogo no Instagram, PDF ou planilha? Manda no WhatsApp que a gente sobe tudo.
                            </p>
                        </div>
                    </div>
                    <ChevronRightIcon size={18} className="text-brand-green shrink-0" />
                </a>
            </div>
        </DefaultModal>
    );
}

// ============================================
// UPGRADE BANNER (alerta de limite + teste grátis)
// ============================================

function UpgradeBanner({
    planSlug,
    limitAlert,
    onUpgrade,
}: {
    planSlug: string;
    limitAlert?: DashboardAlert;
    onUpgrade: (target: "crescer" | "escalar") => void;
}) {
    const nextSlug = planSlug === "free" ? "crescer" : planSlug === "crescer" ? "escalar" : null;

    const descriptions: Record<string, string> = {
        crescer: "Aumente seu limite de catálogo para 100 itens, receba pagamentos via Mercado Pago e ative cupons promocionais.",
        escalar: "Tenha itens e pedidos ilimitados, financeiro avançado com fluxo de caixa e DRE simplificado.",
    };

    if (!nextSlug) return null;

    const isLimit = Boolean(limitAlert);
    const title = isLimit && limitAlert ? limitAlert.title : "Teste grátis";
    const description = isLimit && limitAlert ? limitAlert.description : descriptions[nextSlug];

    return (
        <div
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${isLimit
                ? "border-orange-200 bg-[#fff7ed] dark:border-orange-900/30 dark:bg-orange-900/20"
                : "border-brand-border bg-white dark:border-dark-border dark:bg-dark-surface"
                }`}
        >
            <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isLimit
                ? "bg-orange-500/10 text-orange-600 dark:text-orange-300"
                : "bg-brand-green/10 text-brand-green"
                }`}>
                <SparklesIcon size={18} />
            </span>
            <div className="min-w-0 flex-1">
                <p className={`text-sm font-bold leading-tight ${isLimit
                    ? "text-orange-700 dark:text-orange-300"
                    : "text-brand-dark dark:text-dark-heading"
                    }`}>
                    {title}
                </p>
                <p className={`text-xs mt-0.5 leading-snug ${isLimit
                    ? "text-orange-700/90 dark:text-orange-300/80"
                    : "text-brand-inactive-text dark:text-dark-body"
                    }`}>
                    {description}
                </p>
            </div>
            <Button
                onClick={() => onUpgrade(nextSlug)}
                className="shrink-0 h-9 px-4 text-xs"
            >
                {isLimit ? "Fazer Upgrade" : "Ativar plano"}
            </Button>
        </div>
    );
}

function ModeCard({
    partnerId,
    isDesapego,
    onSuccess
}: {
    partnerId: string;
    isDesapego?: boolean;
    onSuccess: () => void;
}) {
    const [selectorOpen, setSelectorOpen] = useState(false);
    const [selectedMode, setSelectedMode] = useState<UpgradeTargetMode>("quick");
    const [knowMoreMode, setKnowMoreMode] = useState<UpgradeTargetMode | null>(null);
    const [loading, setLoading] = useState(false);
    const { toast } = useToast();

    const handleUpgrade = async (modeToSet: UpgradeTargetMode) => {
        setLoading(true);
        try {
            const { switchBusinessModeAction } = await import("@/app/actions/erp/quick-mode");
            const res = await switchBusinessModeAction(partnerId, modeToSet);
            if (res.success) {
                toast({
                    title: modeToSet === "erp" ? "Gestão completa ativada!" : "Vitrine Online ativada!",
                    description: modeToSet === "erp" ? "Bem-vindo ao modo Gestão completa." : "Sua vitrine online e catálogo comercial estão prontos."
                });
                setSelectorOpen(false);
                setKnowMoreMode(null);
                if (typeof window !== "undefined") {
                    window.location.reload();
                } else {
                    onSuccess();
                }
            } else {
                toast({ title: "Erro", description: res.error, variant: "destructive" });
            }
        } catch {
            toast({ title: "Erro", description: "Não foi possível alterar o modo", variant: "destructive" });
        }
        setLoading(false);
    };

    if (isDesapego) {
        return (
            <>
                <ListItem
                    title="Evoluir negócio"
                    description="Ative a Vitrine Online ou o Gestor para vender e gerir seu negócio."
                    icon={<RocketIcon className="text-brand-green w-5 h-5 shrink-0" />}
                    iconContainerClassName="w-9 h-9 rounded-xl border-0 bg-brand-green/10 group-hover:bg-brand-green/15"
                    className="px-4 py-4 h-full gap-3"
                    titleClassName="text-sm"
                    descriptionClassName="text-xs leading-snug"
                    right={
                        <Button
                            size="sm"
                            onClick={() => setSelectorOpen(true)}
                            className="h-9 px-3 text-xs"
                        >
                            Evoluir
                        </Button>
                    }
                />

                <DefaultModal
                    isOpen={selectorOpen}
                    onClose={() => setSelectorOpen(false)}
                    title="Escolha como deseja evoluir"
                    description="Selecione o modo ideal para o seu negócio para ver o que muda antes de confirmar."
                    maxWidth="md"
                    footer={
                        <div className="flex w-full items-center gap-3 sm:justify-end">
                            <Button variant="outline" onClick={() => setSelectorOpen(false)} className="h-11 flex-1 sm:flex-none">
                                Cancelar
                            </Button>
                            <Button
                                onClick={() => {
                                    setSelectorOpen(false);
                                    setKnowMoreMode(selectedMode);
                                }} className="h-11 flex-1 sm:flex-none"
                            >
                                Continuar
                            </Button>
                        </div>
                    }
                >
                    <div className="space-y-4">
                        <ListItem
                            title="Vitrine Online"
                            description="Crie uma vitrine com sua marca para divulgar e vender seus produtos"
                            icon={<Store />}
                            onClick={() => setSelectedMode("quick")}
                            right={
                                <RadioButton
                                    name="evolveMode"
                                    value="quick"
                                    checked={selectedMode === "quick"}
                                    onChange={() => setSelectedMode("quick")}
                                />
                            }
                            className="px-4 py-3"
                        />

                        <ListItem
                            title="Gerenciar meu negócio"
                            description="Controle completo do seu negócio, financeiro, equipe e relatórios."
                            icon={<RocketIcon />}
                            onClick={() => setSelectedMode("erp")}
                            right={
                                <RadioButton
                                    name="evolveMode"
                                    value="erp"
                                    checked={selectedMode === "erp"}
                                    onChange={() => setSelectedMode("erp")}
                                />
                            }
                            className="px-4 py-3"
                        />
                    </div>
                </DefaultModal>

                <ModeUpgradeModal
                    isOpen={knowMoreMode !== null}
                    targetMode={knowMoreMode || selectedMode}
                    loading={loading}
                    onClose={() => setKnowMoreMode(null)}
                    onBackToSelector={() => {
                        setKnowMoreMode(null);
                        setSelectorOpen(true);
                    }}
                    onConfirm={handleUpgrade}
                />
            </>
        );
    }

    return (
        <>
            <ListItem
                title="Gestão completa"
                description="Financeiro, equipe e relatórios em um só lugar."
                icon={<BriefcaseIcon className="text-brand-green w-5 h-5 shrink-0" />}
                iconContainerClassName="w-9 h-9 rounded-xl border-0 bg-brand-green/10 group-hover:bg-brand-green/15"
                className="px-4 py-4 h-full gap-3"
                titleClassName="text-sm"
                descriptionClassName="text-xs leading-snug"
                right={
                    <Button
                        size="sm"
                        onClick={() => setKnowMoreMode("erp")}
                        className="h-9 px-3 text-xs"
                    >
                        Ativar
                    </Button>
                }
            />

            <ModeUpgradeModal
                isOpen={knowMoreMode === "erp"}
                targetMode="erp"
                loading={loading}
                onClose={() => setKnowMoreMode(null)}
                onConfirm={handleUpgrade}
            />
        </>
    );
}

// ============================================
// TIPS CARD
// ============================================

const MODE_TIPS: Record<string, string[]> = {
    desapego: [
        "Tire fotos nítidas com boa iluminação para destacar o estado real do seu item.",
        "Descreva com sinceridade o estado de conservação, tempo de uso e detalhes do produto.",
        "Responda rapidamente aos interessados no WhatsApp para fechar negócio mais rápido.",
        "Pesquise itens semelhantes para definir um preço atrativo e desapegar sem demora.",
        "Para segurança de ambos, prefira combinar a entrega ou retirada em locais públicos e movimentados.",
        "Compartilhe o link do seu anúncio em grupos e redes sociais para alcançar mais compradores.",
        "Mantenha o anúncio atualizado ou pause-o assim que o item for vendido.",
        "Inclua fotos de diferentes ângulos mostrando os principais detalhes do item.",
    ],
    quick: [
        "Compartilhe o link da sua Vitrine no Instagram, TikTok e status do WhatsApp.",
        "Personalize sua logo e banner para transmitir muito mais credibilidade aos clientes.",
        "Organize seus produtos e serviços em categorias para facilitar a navegação no catálogo.",
        "Baixe e imprima o poster com QR Code da sua vitrine para colocar no balcão da loja.",
        "Crie cupons de desconto sazonais para atrair novos clientes e incentivar a recompra.",
        "Adicione descrições detalhadas e benefícios de cada item no seu catálogo online.",
        "Conecte seu WhatsApp para receber os pedidos formatados diretamente na sua conversa.",
        "Divulgue promoções e novidades da semana nos seus canais de atendimento.",
    ],
    erp: [
        "Acompanhe o DRE e o fluxo de caixa semanalmente para manter as finanças sob controle.",
        "Mantenha seu estoque sempre conciliado para evitar rupturas e vendas de itens indisponíveis.",
        "Importe notas fiscais de entrada direto via XML de NF-e para abastecer seu estoque em segundos.",
        "Defina metas de vendas para engajar sua equipe e acompanhar resultados em tempo real.",
        "Utilize o PDV frente de caixa para agilizar o atendimento balcão e registrar vendas presenciais.",
        "Cadastre os dados completos de clientes para criar um histórico de compras e pós-venda.",
        "Monitore as comissões e produtividade dos vendedores direto pelo painel de desempenho.",
        "Configure políticas de trocas e recibos térmicos personalizados para sua operação.",
    ],
};

function TipsCard({ mode }: { mode?: string }) {
    const tipsList = React.useMemo(() => {
        const normalized = String(mode || "quick").toLowerCase();
        if (normalized === "desapego") return MODE_TIPS.desapego;
        if (normalized === "erp") return MODE_TIPS.erp;
        return MODE_TIPS.quick;
    }, [mode]);

    const [tipIdx, setTipIdx] = useState(0);

    useEffect(() => {
        setTipIdx(Math.floor(Math.random() * tipsList.length));
    }, [tipsList]);

    useEffect(() => {
        const interval = setInterval(() => {
            setTipIdx((prev) => {
                let next = prev;
                while (next === prev && tipsList.length > 1) {
                    next = Math.floor(Math.random() * tipsList.length);
                }
                return next;
            });
        }, 15000);
        return () => clearInterval(interval);
    }, [tipsList]);

    const currentTip = tipsList[tipIdx] || tipsList[0];

    return (
        <div className="bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-[20px] p-4 h-full flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
                <SparklesIcon size={18} />
            </span>
            <div className="min-w-0">
                <p className="text-sm font-bold text-brand-dark dark:text-dark-heading leading-tight">
                    Dica
                </p>
                <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-snug mt-0.5">
                    {currentTip}
                </p>
            </div>
        </div>
    );
}

// ============================================
// FEEDBACK CARD
// ============================================

function FeedbackCard({ onOpen }: { onOpen: () => void }) {
    return (
        <button
            type="button"
            onClick={onOpen}
            className="group bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-[20px] p-4 h-full w-full flex items-start gap-3 text-left hover:border-brand-green/60 transition-colors cursor-pointer"
        >
            <span className="w-9 h-9 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
                <MessageSquare size={18} />
            </span>
            <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-brand-dark dark:text-dark-heading leading-tight">
                    Feedback
                </p>
                <p className="text-xs text-brand-inactive-text dark:text-dark-body leading-snug mt-0.5">
                    Conte como está sendo sua experiência na Dudit.
                </p>
            </div>
            <ChevronRightIcon className="text-brand-inactive-text group-hover:text-brand-green w-5 h-5 shrink-0 transition-colors" />
        </button>
    );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function QuickModeHome({ data, partnerId }: QuickModeHomeProps) {
    const router = useRouter();
    const { toast } = useToast();
    const { partnerId: permPartnerId, planSlug: permPlanSlug, role: permRole } = usePermissions();
    const { openPlanUpgrade } = usePlanUpgrade();

    const [isDeleting, setIsDeleting] = useState<string | null>(null);
    const [showDeleteModal, setShowDeleteModal] = useState<{ id: string; itemType: 'product' | 'service'; name: string } | null>(null);
    const [showImportModal, setShowImportModal] = useState(false);
    const [showFeedbackModal, setShowFeedbackModal] = useState(false);
    const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(() => {
        return Boolean(data.onboardingCompleted || data.businessInfo?.onboardingCompleted);
    });
    const [showOnboardingWizard, setShowOnboardingWizard] = useState<boolean>(() => {
        const isDone = Boolean(data.onboardingCompleted || data.businessInfo?.onboardingCompleted);
        return !isDone && Boolean(data.needsOnboarding);
    });
    const [currentImportOptions, setCurrentImportOptions] = useState<DashboardChecklistItem["importOptions"] | null>(null);

    const handleDelete = async () => {
        if (!showDeleteModal) return;
        const { id, itemType } = showDeleteModal;
        setIsDeleting(id);

        const res = itemType === 'product'
            ? await deleteProductAction(id)
            : await deleteServiceAction(id);

        if (res.success) {
            toast({ title: "Item excluído com sucesso" });
            router.refresh();
        } else {
            toast({ title: "Erro ao excluir", description: (res as any).error, variant: "destructive" });
        }
        setIsDeleting(null);
        setShowDeleteModal(null);
    }

    const getStepAction = (item: DashboardChecklistItem) => {
        if (item.href) {
            router.push(item.href);
        } else if (item.tabTarget) {
            router.push(`/erp/configuracoes?tab=${item.tabTarget}`);
        }
    };

    const handleChecklistItemClick = (item: DashboardChecklistItem) => {
        if (item.importOptions && !item.completed) {
            setCurrentImportOptions(item.importOptions);
            setShowImportModal(true);
        } else {
            getStepAction(item);
        }
    };

    const limitAlert = data.alerts.find(
        (alert) => alert.id === "alert-product-limit" || alert.id === "alert-orders-limit"
    );
    const otherAlerts = data.alerts.filter(
        (alert) => alert.id !== "alert-product-limit" && alert.id !== "alert-orders-limit"
    );
    const showModeCard = Boolean(data.isQuickMode || data.isDesapego);
    const tipsMode = data.businessMode || (data.isDesapego ? "desapego" : data.isQuickMode ? "quick" : "erp");

    return (
        <>
            <ERPPageHeader title={data.storeName || "Início"} />
            <div className="mx-auto w-full pt-4 flex flex-col gap-4 pb-20 px-4 md:px-8">
                {/* Header com Saudação */}
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div className="min-w-0">
                        <h1 className="text-2xl md:text-[28px] font-bold text-brand-dark dark:text-dark-heading tracking-tight leading-tight">
                            {data.greeting.title}
                        </h1>
                        <p className="text-brand-inactive-text dark:text-dark-body text-sm font-medium mt-1">
                            {data.greeting.subtitle}
                        </p>
                    </div>
                </header>

                {/* Aviso amigável de vitrine pausada (ex: SLA de devoluções vencido) */}
                <ShowcaseSuspendedBanner />

                {/* Alertas Críticos (os de limite de plano viram o banner de upgrade) */}
                {otherAlerts.length > 0 && (
                    <div className="flex flex-col gap-3">
                        {otherAlerts.map((alert) => (
                            <InfoCard
                                key={alert.id ?? alert.title}
                                title={alert.title}
                                message={alert.description}
                                color={
                                    alert.type === "danger"
                                        ? "orange"
                                        : alert.type === "warning"
                                            ? "red"
                                            : undefined
                                }
                                bottomElement={
                                    alert.actionLabel &&
                                    alert.actionHref && (
                                        <Button
                                            variant="link"
                                            onClick={() => router.push(alert.actionHref!)}
                                        >
                                            {alert.actionLabel}
                                        </Button>
                                    )
                                }
                            />
                        ))}
                    </div>
                )}

                {/* Modo Desapego: atalhos rápidos para anunciar */}
                {data.isDesapego && (
                    <div className={`grid grid-cols-1 ${(!data.sellsProducts && !data.sellsServices) || (data.sellsProducts && data.sellsServices) ? "md:grid-cols-2" : "md:grid-cols-1"} gap-4`}>
                        {(data.sellsProducts || (!data.sellsProducts && !data.sellsServices)) && (
                            <ListItem
                                icon={<Package className="text-brand-green w-5 h-5" />}
                                title="Anunciar Produto ou Desapego"
                                description="Venda itens novos, usados, eletrônicos, roupas ou produtos da sua loja"
                                onClick={() => router.push("/erp/produtos?create=true")}
                                showChevron
                                className="p-5 gap-4 cursor-pointer border border-brand-border dark:border-dark-border hover:border-brand-green/60 rounded-2xl transition-all"
                            />
                        )}
                        {(data.sellsServices || (!data.sellsProducts && !data.sellsServices)) && (
                            <ListItem
                                icon={<WrenchIcon className="text-brand-green w-5 h-5" />}
                                title="Anunciar Serviço ou Atendimento"
                                description="Divulgue seus serviços, agendamentos, consultoria, manutenções ou procedimentos"
                                onClick={() => router.push("/erp/servicos?create=true")}
                                showChevron
                                className="p-5 gap-4 cursor-pointer border border-brand-border dark:border-dark-border hover:border-brand-green/60 rounded-2xl transition-all"
                            />
                        )}
                    </div>
                )}

                {/* Hero: Vitrine (+ próximos passos) à esquerda; indicação + upgrade à direita */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div className="lg:col-span-8 flex flex-col gap-4 min-w-0">
                        <VitrineHeroCard partnerUrl={data.partnerUrl} storeName={data.storeName || "Sua Loja"} />
                        {!data.isDesapego && data.checklist && (
                            <ProgressCard
                                checklist={data.checklist}
                                onItemClick={handleChecklistItemClick}
                                onOpenGuide={() => setShowOnboardingWizard(true)}
                                showGuideButton={!onboardingCompleted}
                            />
                        )}
                    </div>
                    <div className="lg:col-span-4 flex flex-col gap-4 min-w-0">
                        <ReferralHomeBanner />
                        <UpgradeBanner
                            planSlug={data.planSlug}
                            limitAlert={limitAlert}
                            onUpgrade={openPlanUpgrade}
                        />
                    </div>
                </div>

                {/* Faixa de utilitários */}
                <div className={`grid grid-cols-1 md:grid-cols-2 ${showModeCard ? "lg:grid-cols-4" : "lg:grid-cols-3"} gap-3 items-stretch`}>
                    <HelpCard storeName={data.storeName || undefined} />
                    {showModeCard && (
                        <ModeCard partnerId={partnerId} isDesapego={data.isDesapego} onSuccess={() => router.refresh()} />
                    )}
                    <TipsCard mode={tipsMode} />
                    <FeedbackCard onOpen={() => setShowFeedbackModal(true)} />
                </div>

                {/* Import Modal */}
                <ImportOptionsModal
                    isOpen={showImportModal}
                    onClose={() => { setShowImportModal(false); setCurrentImportOptions(null); }}
                    sellsProducts={currentImportOptions?.sellsProducts ?? false}
                    sellsServices={currentImportOptions?.sellsServices ?? false}
                    isQuickMode={currentImportOptions?.isQuickMode ?? false}
                    isErpMode={currentImportOptions?.isErpMode ?? false}
                    storeName={data.storeName || undefined}
                />

                <AlertModal
                    isOpen={!!showDeleteModal}
                    onClose={() => setShowDeleteModal(null)}
                    onConfirm={handleDelete}
                    title="Excluir item?"
                    description={`Tem certeza que deseja excluir "${showDeleteModal?.name}"? Esta ação removerá o item do marketplace permanentemente.`}
                    confirmText={isDeleting ? "Excluindo..." : "Sim, excluir"}
                    cancelText="Cancelar"
                    variant="danger"
                />

                <ERPOnboardingFeedbackModal
                    isOpen={showFeedbackModal}
                    onClose={() => setShowFeedbackModal(false)}
                    partnerId={permPartnerId}
                    partnerPlan={permPlanSlug}
                    userRole={permRole}
                />

                <ERPOnboardingWizard
                    isOpen={showOnboardingWizard}
                    onClose={() => setShowOnboardingWizard(false)}
                    partnerId={partnerId}
                    storeName={data.storeName || "Sua Loja"}
                    partnerUrl={data.partnerUrl || "/"}
                    businessMode={data.businessMode || (data.isDesapego ? "desapego" : data.isQuickMode ? "quick" : "erp")}
                    sellsProducts={data.sellsProducts}
                    sellsServices={data.sellsServices}
                    initialActiveResources={
                        data.activeResources ??
                        (Array.isArray(data.businessInfo?.activeResources)
                            ? data.businessInfo.activeResources
                            : undefined)
                    }
                    initialPaymentMethodsActive={data.hasActivePaymentMethods}
                    onSuccess={() => {
                        setOnboardingCompleted(true);
                        setShowOnboardingWizard(false);
                        router.refresh();
                    }}
                />
            </div>
        </>
    );
}

export default QuickModeHome;
