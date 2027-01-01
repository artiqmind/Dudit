"use client"

import React, { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import Link from "next/link"
import Portal from "@/components/Portal"
import {
  CalendarIcon,
  WhatsappIcon,
  ShoppingBagIcon,
  WrenchIcon,
  CashierIcon,
  MoneyIcon,
  CopyIcon,
  CameraIcon,
  PinIcon,
  PackageIcon,
  Package,
  MegaphoneIcon,
  Users,
  ChartIcon,
} from "@/lib/icons"
import { ListItem } from "@/components/reusable/ListItem"
import { Checkbox } from "@/components/reusable/Checkbox"
import { RadioButton } from "@/components/reusable/RadioButton"
import { Button } from "@/components/reusable/Button"
import Input from "@/components/reusable/Input"
import { Spinner } from "@/components/reusable/Spinner"
import { ERPOnboardingVisuals } from "./ERPOnboardingVisuals"
import { completeERPOnboardingWizardAction } from "@/app/actions/erp/onboarding"
import { useToast } from "@/hooks/use-toast"
import { useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { FormTextarea, MoneyInput } from "@/components/reusable"
import { useModalLayer } from "@/lib/modal-stack"
import { isOnboardingGoalActiveFromResources } from "@/lib/erp/onboarding-goals"

export interface ERPOnboardingWizardProps {
  isOpen: boolean
  onClose: () => void
  partnerId: string
  storeName: string
  partnerUrl: string
  businessMode?: "desapego" | "quick" | "showcase" | "erp"
  sellsProducts?: boolean
  sellsServices?: boolean
  /** Recursos ativos atuais do parceiro (para pré-marcar os objetivos). */
  initialActiveResources?: string[]
  /** Indica se o parceiro já possui alguma forma de pagamento ativa. */
  initialPaymentMethodsActive?: boolean
  onSuccess?: () => void
}

const variants = {
  enter: (d: number) => ({ x: d > 0 ? 20 : -20, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (d: number) => ({ x: d < 0 ? 20 : -20, opacity: 0 }),
}

export function ERPOnboardingWizard({
  isOpen,
  onClose,
  partnerId,
  storeName,
  partnerUrl,
  businessMode = "quick",
  sellsProducts = true,
  sellsServices = false,
  initialActiveResources,
  initialPaymentMethodsActive,
  onSuccess,
}: ERPOnboardingWizardProps) {
  const router = useRouter()
  const { toast } = useToast()

  const [step, setStep] = useState(1)
  const [direction, setDirection] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const isDesapego = businessMode === "desapego"
  const isERP = businessMode === "erp"
  const isVitrine = !isDesapego && !isERP

  // z-index dinâmico: este modal abre acima de tudo que já estava aberto.
  const zIndex = useModalLayer(isOpen)

  // Opções de objetivos por modo de negócio
  const availableGoalOptions = React.useMemo(() => {
    if (isDesapego) {
      return [
        {
          id: "products",
          icon: Package,
          title: "Anunciar produtos ou desapegos",
          description: "Venda itens novos, usados, eletrônicos, roupas ou produtos da sua loja",
        },
        {
          id: "services",
          icon: WrenchIcon,
          title: "Anunciar serviço ou atendimento",
          description: "Divulgue seus serviços, agendamentos, consultoria, manutenções ou procedimentos",
        },
      ]
    }
    if (isERP) {
      const opts = [
        {
          id: "pos",
          icon: CashierIcon,
          title: "Frente de Caixa (PDV) e vendas no balcão",
          description: "Registrar vendas rápidas no computador e imprimir recibos na hora.",
        },
      ]
      if (sellsProducts) {
        opts.push({
          id: "stock_control",
          icon: PackageIcon,
          title: "Controle de estoque e reposição",
          description: "Acompanhar entradas, saídas e estoque mínimo para evitar falta de mercadorias.",
        })
      }
      opts.push({
        id: "financial_control",
        icon: MoneyIcon,
        title: "Fluxo de caixa e gestão financeira",
        description: "Controlar entradas, despesas, faturamento do mês e demonstrativo (DRE).",
      })
      if (sellsServices) {
        opts.push({
          id: "appointments_team",
          icon: CalendarIcon,
          title: "Agenda da equipe e profissionais",
          description: "Gerenciar horários dos profissionais, comissões e fila de atendimento.",
        })
      }
      opts.push({
        id: "performance_reports",
        icon: ChartIcon,
        title: "Desempenho e relatórios",
        description: "Acompanhar visão geral, metas, comissões e estatísticas da equipe.",
      })
      return opts
    }
    // Vitrine (quick / showcase)
    const opts = [
      {
        id: "dudit_orders",
        icon: ShoppingBagIcon,
        title: "Receber pedidos pela Dudit",
        description: "Ativar fluxo de pedidos direto pela plataforma, sem precisar repassar no WhatsApp.",
      },
      {
        id: "payment_methods",
        icon: MoneyIcon,
        title: "Configurar formas de pagamento",
        description: "Mostrar aos clientes seus meios de pagamento aceitos (Pix, cartão, dinheiro).",
      },
      {
        id: "coupons_promotions",
        icon: MegaphoneIcon,
        title: "Gerenciar cupons e promoções",
        description: "Criar cupons de desconto e campanhas para atrair mais clientes.",
      },
      {
        id: "customers_management",
        icon: Users,
        title: "Gerenciar clientes",
        description: "Acompanhar cadastros, histórico de compras e fidelizar seu público.",
      },
    ]
    if (sellsServices) {
      opts.push({
        id: "appointments",
        icon: CalendarIcon,
        title: "Organizar agendamentos e horários",
        description: "Clientes escolhem data e hora pelo link, evitando desencontros no WhatsApp.",
      })
    }
    return opts
  }, [isDesapego, isERP, sellsProducts, sellsServices])

  const defaultGoalIds = React.useMemo(() => {
    const active = Array.isArray(initialActiveResources) && initialActiveResources.length > 0
      ? initialActiveResources
      : null

    if (isDesapego) {
      const g: string[] = []
      if (sellsProducts) g.push("products")
      if (sellsServices) g.push("services")
      return g.length > 0 ? g : ["products"]
    }

    if (active) {
      return availableGoalOptions
        .filter((opt) => {
          if (opt.id === "payment_methods") return initialPaymentMethodsActive !== false
          return isOnboardingGoalActiveFromResources({
            mode: businessMode,
            goalId: opt.id,
            activeResources: active,
          })
        })
        .map((opt) => opt.id)
    }

    return availableGoalOptions.map((o) => o.id)
  }, [
    isDesapego,
    sellsProducts,
    sellsServices,
    availableGoalOptions,
    initialActiveResources,
    initialPaymentMethodsActive,
    businessMode,
  ])

  const [selectedGoals, setSelectedGoals] = useState<string[]>(defaultGoalIds)

  React.useEffect(() => {
    if (isOpen) {
      setSelectedGoals(defaultGoalIds)
    }
  }, [isOpen, defaultGoalIds])

  const toggleGoal = (goalId: string) => {
    setSelectedGoals((prev) =>
      prev.includes(goalId) ? prev.filter((id) => id !== goalId) : [...prev, goalId]
    )
  }

  // Step 2: Primeiro item (adaptado)
  const hasProducts = isDesapego ? selectedGoals.includes("products") : sellsProducts
  const hasServices = isDesapego ? selectedGoals.includes("services") : sellsServices
  const isHybrid = hasProducts && hasServices

  const [itemType, setItemType] = useState<"service" | "product">(() => {
    if (isDesapego) {
      if (sellsServices && !sellsProducts) return "service"
      return "product"
    }
    return sellsServices ? "service" : "product"
  })
  const [itemName, setItemName] = useState("")
  const [itemPrice, setItemPrice] = useState(0)
  const [itemBrand, setItemBrand] = useState("")
  const [itemDescription, setItemDescription] = useState("")
  const [serviceDuration, setServiceDuration] = useState<number>(45)

  // Link copiado
  const [copied, setCopied] = useState(false)

  // Travar o scroll da página enquanto o wrapper estiver aberto
  React.useEffect(() => {
    if (!isOpen) return
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = originalOverflow
    }
  }, [isOpen])

  const origin = typeof window !== "undefined" ? window.location.origin : "https://dudit.com.br"
  const publicStoreUrl = partnerUrl.startsWith("http") ? partnerUrl : `${origin}${partnerUrl}`
  const totalSteps = 3

  const prevStep = () => {
    setDirection(-1)
    if (step > 1) {
      setStep((s) => s - 1)
    } else {
      onClose()
    }
  }

  const handleNextFromGoals = () => {
    if (selectedGoals.length === 0) {
      toast({
        title: "Selecione ao menos uma opção",
        description: "Escolha pelo menos um objetivo para continuar.",
        variant: "destructive",
      })
      return
    }
    if (isDesapego) {
      const pickedProducts = selectedGoals.includes("products")
      const pickedServices = selectedGoals.includes("services")
      if (pickedServices && !pickedProducts) {
        setItemType("service")
      } else if (pickedProducts && !pickedServices) {
        setItemType("product")
      }
    }
    setDirection(1)
    setStep(2)
  }

  const handleFinish = async (skipItem = false) => {
    setIsSubmitting(true)
    try {
      const hasValidItem = !skipItem && itemName.trim().length > 0 && itemPrice > 0

      const res = await completeERPOnboardingWizardAction({
        partnerId,
        goals: selectedGoals,
        availableGoals: availableGoalOptions.map((option) => option.id),
        firstItem: hasValidItem
          ? {
            name: itemName.trim(),
            price: itemPrice,
            itemType,
            durationMinutes: itemType === "service" ? (Number(serviceDuration) || 45) : undefined,
            brand: itemType === "product" ? (itemBrand.trim() || undefined) : undefined,
            description: itemDescription.trim() || undefined,
          }
          : null,
      })

      if (!res.success) {
        toast({
          title: "Erro ao salvar",
          description: res.error || "Não foi possível concluir as configurações.",
          variant: "destructive",
        })
        setIsSubmitting(false)
        return
      }

      setDirection(1)
      setStep(3)
    } catch (err: any) {
      toast({
        title: "Erro inesperado",
        description: err.message || "Tente novamente.",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicStoreUrl)
      setCopied(true)
      toast({
        title: "Link copiado! 📋",
        description: "O link da sua vitrine foi copiado para a área de transferência.",
      })
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast({ title: "Erro ao copiar", variant: "destructive" })
    }
  }

  const handleShareWhatsApp = () => {
    const text = isDesapego
      ? `Olá! Dá uma olhada nos meus desapegos e itens à venda: ${publicStoreUrl}`
      : `Olá! Conheça nossa vitrine online e faça seu pedido/agendamento: ${publicStoreUrl}`
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer")
  }

  const handleCloseAndGoToDashboard = () => {
    onClose()
    if (onSuccess) {
      onSuccess()
    } else {
      router.refresh()
    }
  }

  const getStepTitle = () => {
    if (step === 1) {
      if (isDesapego) return "O que você deseja anunciar?"
      if (isERP) return "O que você mais precisa gerenciar hoje?"
      return "O que você quer resolver hoje?"
    }
    if (step === 2) {
      if (isDesapego) {
        return itemType === "service" ? "Cadastre seu primeiro serviço" : "Cadastre seu primeiro produto ou desapego"
      }
      if (itemType === "service") return "Cadastre seu principal serviço"
      return "Cadastre seu primeiro produto"
    }
    if (isDesapego) return `Tudo pronto, ${storeName || "seu perfil"}!`
    return `Tudo pronto, ${storeName || "sua loja"}!`
  }

  const getStepSubtitle = () => {
    if (step === 1) {
      if (isDesapego) return "Escolha o que deseja divulgar no seu perfil para começar a vender."
      if (isERP) return "Selecione as ferramentas essenciais para deixarmos seu painel organizado."
      return "Selecione os objetivos principais para deixarmos seu catálogo pronto."
    }
    if (step === 2) {
      if (isDesapego) {
        return itemType === "service"
          ? "Informe nome, valor, duração estimada e descrição para começar a divulgar."
          : "Informe nome, valor de desapego, marca e descrição para começar a divulgar."
      }
      if (itemType === "service") return "Apenas o nome, valor e duração estimada para deixar sua agenda pronta."
      return "Informe o nome e o valor de venda para começar a divulgar."
    }
    if (isDesapego) return "Sua página de desapegos já está pronta para receber compradores."
    return "Sua vitrine já está pronta para receber pedidos e clientes."
  }

  return (
    <Portal>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Guia de configuração"
            data-state="open"
            data-onboarding-wizard="open"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[130] flex h-screen w-screen bg-brand-dark p-3 md:p-6 items-stretch overflow-hidden font-sans"
            style={{ zIndex }}
          >
            <div className="absolute inset-0 opacity-5 pointer-events-none" />

            {/* Esquerda: Formulário / Wizard (Exatamente igual ao padrão do cadastro de parceiro) */}
            <div className="w-full lg:w-[45%] xl:w-[40%] bg-white dark:bg-dark-surface rounded-2xl flex flex-col p-6 overflow-hidden z-20 shadow-2xl relative h-full">
              <div className="flex justify-between items-center mb-4 px-2 shrink-0">
                <Link href="/erp/inicio" onClick={(e) => { e.preventDefault(); onClose() }}>
                  <img
                    src="/images/Logo.png"
                    alt="Dudit"
                    width={140}
                    height={40}
                    className="h-10 w-auto"
                  />
                </Link>
                <button
                  onClick={onClose}
                  className="text-xs font-semibold text-gray-900 dark:text-gray-100 hover:text-brand-green transition-colors cursor-pointer"
                >
                  Fazer mais tarde
                </button>
              </div>

              <div className="flex-1 flex flex-col justify-between overflow-y-auto custom-scrollbar px-2">
                <div className="w-full max-w-md mx-auto my-auto py-2">
                  {/* Barra de Progresso Fina */}
                  <div className="flex gap-2 mb-6">
                    {Array.from({ length: totalSteps }).map((_, i) => (
                      <motion.div
                        key={i}
                        layout
                        className={cn(
                          "h-1 flex-1 rounded-full transition-colors duration-500",
                          i + 1 <= step ? "bg-brand-green" : "bg-gray-100 dark:bg-dark-border"
                        )}
                      />
                    ))}
                  </div>

                  <AnimatePresence mode="wait" custom={direction}>
                    <motion.div
                      key={step}
                      custom={direction}
                      variants={variants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ type: "tween", duration: 0.2 }}
                      className="w-full"
                    >
                      <div className="mb-6">
                        <h1 className="text-2xl font-bold text-brand-dark dark:text-dark-heading">
                          {getStepTitle()}
                        </h1>
                        <p className="text-md text-brand-inactive-text dark:text-dark-body mt-1">
                          {getStepSubtitle()}
                        </p>
                      </div>

                      {/* STEP 1: OBJETIVOS PRINCIPAIS SELECIONÁVEIS */}
                      {step === 1 && (
                        <div className="space-y-3">
                          {availableGoalOptions.map((option) => {
                            const isChecked = selectedGoals.includes(option.id)
                            return (
                              <ListItem
                                key={option.id}
                                icon={option.icon}
                                title={option.title}
                                description={option.description}
                                onClick={() => toggleGoal(option.id)}
                                right={
                                  <div onClick={(e) => e.stopPropagation()}>
                                    <Checkbox
                                      id={`onboarding-goal-${option.id}`}
                                      checked={isChecked}
                                      onChange={() => toggleGoal(option.id)}
                                    />
                                  </div>
                                }
                                className="px-4 py-3"
                              />
                            )
                          })}

                          <div className="pt-4 flex gap-3">
                            <Button
                              onClick={handleNextFromGoals}
                              disabled={selectedGoals.length === 0}
                              className="w-full"
                            >
                              Continuar
                            </Button>
                          </div>
                        </div>
                      )}

                      {/* STEP 2: PRIMEIRO CADASTRO */}
                      {step === 2 && (
                        <div className="space-y-4">
                          {isHybrid && (
                            <div className="space-y-2 mb-2">
                              <span className="text-xs font-semibold text-brand-inactive-text dark:text-dark-body">
                                O que você quer cadastrar primeiro?
                              </span>
                              <div className="grid gap-2">
                                <ListItem
                                  icon={Package}
                                  title={isDesapego ? "Produto / Desapego" : "Produto"}
                                  className="px-4 py-3"
                                  onClick={() => setItemType("product")}
                                  right={
                                    <RadioButton
                                      name="firstItemType"
                                      value="product"
                                      checked={itemType === "product"}
                                      onChange={() => setItemType("product")}
                                    />
                                  }
                                />
                                <ListItem
                                  icon={WrenchIcon}
                                  title={isDesapego ? "Serviço / Atendimento" : "Serviço"}
                                  className="px-4 py-3"
                                  onClick={() => setItemType("service")}
                                  right={
                                    <RadioButton
                                      name="firstItemType"
                                      value="service"
                                      checked={itemType === "service"}
                                      onChange={() => setItemType("service")}
                                    />
                                  }
                                />
                              </div>
                            </div>
                          )}

                          <div className="space-y-4">
                            <Input
                              label={
                                isDesapego
                                  ? (itemType === "service" ? "Nome do Serviço ou Atendimento" : "Nome do item ou desapego")
                                  : itemType === "service"
                                    ? "Nome do Serviço"
                                    : "Nome do Produto"
                              }
                              placeholder={
                                isDesapego
                                  ? (itemType === "service" ? "Ex: Consultoria, Manutenção, Procedimento..." : "Ex: Tênis Nike Tam 40, Sofá 3 Lugares, iPhone 12...")
                                  : itemType === "service"
                                    ? "Ex: Corte Masculino, Manicure Completa, Consulta..."
                                    : "Ex: Bolo de Pote, Camiseta Básica, Trufa de Chocolate..."
                              }
                              value={itemName}
                              onChange={(e) => setItemName(e.target.value)}
                              autoFocus
                            />

                            <MoneyInput
                              label={
                                isDesapego
                                  ? (itemType === "service" ? "Valor cobrado (R$)" : "Valor de desapego (R$)")
                                  : itemType === "service"
                                    ? "Valor cobrado (R$)"
                                    : "Preço de venda (R$)"
                              }
                              value={itemPrice}
                              onChange={(value) => setItemPrice(value)}
                            />

                            {isDesapego && itemType === "product" && (
                              <Input
                                label="Marca (opcional)"
                                placeholder="Ex: Nike, Samsung, Natura..."
                                value={itemBrand}
                                onChange={(e) => setItemBrand(e.target.value)}
                              />
                            )}

                            {isDesapego && (
                              <FormTextarea
                                label="Descrição (opcional)"
                                placeholder={
                                  itemType === "service"
                                    ? "Descreva o serviço, o que está incluso, diferenciais..."
                                    : "Descreva o produto, estado de conservação, detalhes..."
                                }
                                value={itemDescription}
                                onChange={(e) => setItemDescription(e.target.value)}
                                rows={3}
                              />
                            )}

                            {itemType === "service" && (
                              <div className="space-y-1.5">
                                <Input
                                  label="Tempo do serviço (minutos)"
                                  type="number"
                                  min={1}
                                  max={1440}
                                  value={serviceDuration || ""}
                                  onChange={(e) => setServiceDuration(Math.max(1, parseInt(e.target.value) || 0))}
                                  placeholder="Ex: 45"
                                />
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                  {[15, 30, 45, 60, 90, 120].map((mins) => (
                                    <button
                                      key={mins}
                                      type="button"
                                      onClick={() => setServiceDuration(mins)}
                                      className={cn(
                                        "px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer border",
                                        serviceDuration === mins
                                          ? "bg-brand-green text-white border-brand-green"
                                          : "bg-white dark:bg-dark-surface text-brand-dark dark:text-dark-body border-brand-border dark:border-dark-border hover:border-brand-green/50"
                                      )}
                                    >
                                      {mins >= 60 && mins % 60 === 0 ? `${mins / 60}h` : `${mins} min`}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="flex gap-3 pt-4">
                            <Button
                              variant="outline"
                              onClick={prevStep}
                              disabled={isSubmitting}
                              className="flex-1"
                            >
                              Voltar
                            </Button>
                            <Button
                              onClick={() => handleFinish(false)}
                              disabled={isSubmitting}
                              className="flex-1"
                            >
                              {isSubmitting ? <Spinner size={20} /> : "Concluir Cadastro"}
                            </Button>
                          </div>

                          <div className="text-center pt-2">
                            <Button
                              variant="link"
                              onClick={() => handleFinish(true)}
                              disabled={isSubmitting}
                              className="text-xs"
                            >
                              Pular cadastro por enquanto
                            </Button>
                          </div>
                        </div>
                      )}

                      {/* STEP 3: CELEBRAÇÃO & SUCESSO */}
                      {step === 3 && (
                        <div className="space-y-5">
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-brand-inactive-text dark:text-dark-body">
                                Link da sua vitrine:
                              </span>
                              <button
                                onClick={handleCopyLink}
                                className="text-xs font-bold text-brand-green hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <CopyIcon size={13} />
                                {copied ? "Copiado!" : "Copiar"}
                              </button>
                            </div>

                            <Input
                              variant="full-rounded"
                              readOnly
                              value={publicStoreUrl}
                              className="flex-1 h-10 truncate"
                            />

                            <Button
                              onClick={handleShareWhatsApp}
                              className="w-full"
                              leftIcon={<WhatsappIcon size={16} />}
                            >
                              Enviar no WhatsApp
                            </Button>
                          </div>

                          <div className="pt-2">
                            <Button
                              variant="link"
                              onClick={handleCloseAndGoToDashboard}
                              className="w-full"
                            >
                              Ir para meu Painel
                            </Button>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>

              {/* Footer Mobile */}
              <div className="lg:hidden mt-4 text-center text-xs text-gray-400">
                © {new Date().getFullYear()} Dudit
              </div>
            </div>

            {/* Direita: Visuais Decorativos (Idêntico ao cadastro de parceiro) */}
            <ERPOnboardingVisuals currentStep={step} totalSteps={totalSteps} businessMode={businessMode} />
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  )
}

export { ERPOnboardingWizard as ERPOnboardingWrapper }
