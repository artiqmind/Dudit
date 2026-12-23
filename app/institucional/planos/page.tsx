"use client";

import React, { useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button } from '@/components/reusable/Button';
import {
   CheckCircleIcon,
   XIcon,
   ArrowRightIcon,
   TruckIcon,
   ShoppingBagIcon,
   ClockIcon,
   GiftIcon,
   StoreIcon,
   GlobeIcon,
} from '@/lib/icons';
import { GridLines, SectionHeader, Navbar, Footer, CTA, FaqSection, CompactBanner } from '@/components/InstitucionalShared';
import { PLANOS_FAQ } from '@/lib/constants/institutional-faq';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const PricingHero = () => {
   return (
      <section className="relative bg-white dark:bg-dark-surface pt-32 pb-16 overflow-hidden flex flex-col justify-center text-center">
         <GridLines />
         <div className="flex-1 flex flex-col max-w-[1400px] w-full mx-auto px-4">
            <motion.div
               initial={{ opacity: 0, y: 30 }}
               animate={{ opacity: 1, y: 0 }}
               transition={{ duration: 0.6 }}
            >
               <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-brand-inactive-text">
                  Planos e aplicativos · 0% de comissão
               </span>

               <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading leading-tight mb-6">
                  Mensalidade justa e <span className="text-brand-green">0% de comissão.</span>
               </h1>

               <p className="text-brand-inactive-text text-lg max-w-2xl mx-auto leading-relaxed">
                  Use só como vitrine pra anunciar na sua cidade e no Brasil ou com o sistema de gestão completo. Comece grátis, sem cartão e sem fidelidade.
               </p>
            </motion.div>
         </div>
      </section>
   );
};

const PricingCards = () => {
   const plans = [
      {
         slug: "free",
         name: "Começar",
         ctaLabel: "Criar conta grátis",
         price: "0",
         objective: "Pra colocar sua vitrine no ar, receber pedidos no WhatsApp e testar sem pagar nada",
         features: [
            "Vitrine no marketplace com 0% de comissão",
            "Pedidos e agendamentos enviados prontos no WhatsApp",
            "Link da loja pra bio do Instagram e WhatsApp",
            "PDV para vendas presenciais, agenda online e orçamentos em PDF",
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
         objective: "Pra receber pedidos direto no sistema, vender todo dia na cidade e organizar a rotina",
         features: [
            "Tudo do plano Começar +",
            "Receba pedidos direto no sistema (não só no WhatsApp), com status e baixa automática de estoque",
            "Pagamento online com Mercado Pago (Pix, cartão e boleto)",
            "Delivery local configurado na cidade, cupons, variações e adicionais",
            "Integração com Tiny e Bling pra quem já tem ERP",
            "Financeiro com visão do lucro, trocas, fornecedores, OS e importação de XML",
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
         objective: "Pra vender pro Brasil inteiro, rodar sem limites e ter todos os aplicativos inclusos",
         features: [
            "Tudo do plano Crescer +",
            "Frete nacional automático (Correios e transportadoras) e controle de expedição",
            "Todos os aplicativos de vendas e logística inclusos sem custo extra",
            "Fluxo de caixa, DRE (resultado do mês) e metas da equipe",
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

   return (
      <section className="bg-white dark:bg-dark-surface pb-24 relative">
         <div className="max-w-[1400px] w-full mx-auto px-4">
            <div className="grid md:grid-cols-3 gap-8 items-stretch pt-8">
               {plans.map((plan, index) => (
                  <motion.div
                     key={plan.name}
                     initial={{ opacity: 0, y: 20 }}
                     whileInView={{ opacity: 1, y: 0 }}
                     viewport={{ once: true }}
                     transition={{ delay: index * 0.1 }}
                     className={`rounded-3xl p-8 flex flex-col h-full relative border overflow-hidden transition-colors ${plan.isDark
                        ? 'bg-brand-dark border-brand-dark md:-translate-y-4'
                        : plan.popular
                           ? 'bg-white dark:bg-dark-surface border-2 border-brand-green md:-translate-y-2'
                           : 'bg-white dark:bg-dark-surface border-brand-border hover:border-brand-green/40'
                        }`}
                  >
                     {plan.popular && (
                        <div className="absolute top-6 -right-12 bg-brand-green text-white text-xs font-bold py-1 w-40 text-center transform rotate-45">
                           Mais Popular
                        </div>
                     )}

                     <div className="mb-8">
                        <h3 className={`text-xl font-bold mb-1 ${plan.isDark ? 'text-white' : 'text-brand-dark dark:text-dark-heading'}`}>
                           {plan.name}
                        </h3>
                        <p className="text-xs font-semibold mb-6 text-brand-green leading-relaxed">
                           {plan.objective}
                        </p>
                        <div className="flex items-baseline gap-1">
                           <span className={`text-sm ${plan.isDark ? 'text-brand-inactive-text/80' : 'text-gray-400'}`}>R$</span>
                           <span className={`text-5xl font-bold ${plan.isDark ? 'text-white' : 'text-brand-dark dark:text-dark-heading'}`}>{plan.price}</span>
                           <span className={`text-sm ${plan.isDark ? 'text-brand-inactive-text/80' : 'text-gray-400'}`}>/mês</span>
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
                                    <span className={plan.isDark ? 'text-gray-300' : 'text-gray-600 dark:text-dark-body'}>
                                       {feature}
                                    </span>
                                 </li>
                              ))}
                           </ul>
                        </div>

                        <div className={`pt-5 border-t ${plan.isDark ? 'border-white/10' : 'border-brand-border'}`}>
                           <p className={`text-xs font-bold uppercase mb-3 ${plan.isDark ? 'text-gray-400' : 'text-brand-inactive-text'}`}>
                              Limites do plano:
                           </p>
                           <ul className="space-y-2">
                              {plan.limits.map((limit, i) => (
                                 <li key={i} className="flex items-center gap-2 text-xs">
                                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${plan.isDark ? 'bg-brand-green' : 'bg-brand-green/60'}`} />
                                    <span className={plan.isDark ? 'text-gray-300' : 'text-brand-inactive-text'}>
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
                        className={`w-full mt-10 h-11 ${plan.isDark ? 'bg-brand-green text-white hover:bg-brand-green/90 border-0' : ''}`}
                     >
                        <Link
                           href={`/auth/login?mode=partner&plan=${plan.slug}`}
                           prefetch={false}
                           onClick={() => trackEvent("cta_clicked", {
                              source: "planos_card",
                              target: "start_selling",
                              plan: plan.slug,
                              ...getAcquisitionContext(),
                           })}
                        >
                           {plan.ctaLabel}
                        </Link>
                     </Button>
                     <p className={`text-[11px] text-center mt-3 ${plan.isDark ? 'text-gray-400' : 'text-brand-inactive-text'}`}>
                        Sem fidelidade · Cancele quando quiser
                     </p>
                  </motion.div>
               ))}
            </div>
            <p className="text-xs text-brand-inactive-text text-center mt-8 max-w-2xl mx-auto leading-relaxed">
               0% de comissão da Dudit em todos os planos. Em pagamentos online integrados via Mercado Pago, valem apenas as taxas normais do meio de pagamento.
            </p>
         </div>
      </section>
   );
};

const AddonsSection = () => {
   const addons = [
      {
         name: "Pacote Venda Online",
         price: "R$ 19,90/mês",
         availability: "No plano Começar",
         description:
            "Perfeito pra quem já tem sistema ou só quer anunciar na Dudit: libera recebimento de pedidos no sistema, Mercado Pago, delivery local, envio pro Brasil com SuperFrete, variações de produto, trocas/devoluções e sobe pra 30 itens e 50 pedidos/mês.",
         icon: StoreIcon,
      },
      {
         name: "Frete Nacional (SuperFrete)",
         price: "R$ 9,90/mês",
         availability: "No plano Crescer",
         description:
            "Ative cotação automática de frete e etiquetas com desconto pelos Correios, JadLog, Loggi e J&T no checkout sem precisar trocar de plano.",
         icon: GlobeIcon,
      },
      {
         name: "Lembrete de Sacola",
         price: "R$ 4,90/mês",
         availability: "Começar e Crescer",
         description:
            "Lembra clientes que colocaram produtos na sacola e não finalizaram, trazendo vendas perdidas de volta em 1 clique.",
         icon: ShoppingBagIcon,
      },
      {
         name: "Aproveite e Leve Junto",
         price: "R$ 4,90/mês",
         availability: "Começar e Crescer",
         description:
            "Mostra um produto complementar com 1 toque na tela de pagamento pra aumentar o valor médio de cada pedido.",
         icon: TruckIcon,
      },
      {
         name: "Lembrete de Retorno (Recall)",
         price: "R$ 4,90/mês",
         availability: "Começar e Crescer",
         description:
            "Avisa seus clientes de serviço na data certa de voltar — ideal pra barbearias, salões, estética, oficinas e manutenção.",
         icon: ClockIcon,
      },
      {
         name: "Aniversário com Cupom",
         price: "R$ 4,90/mês",
         availability: "Começar e Crescer",
         description:
            "Identifica aniversariantes do dia e envia parabéns com um cupom exclusivo pra fidelizar e gerar novas compras.",
         icon: GiftIcon,
      },
   ];

   return (
      <section id="aplicativos" className="py-24 bg-white dark:bg-dark-surface relative overflow-x-clip border-t border-brand-border dark:border-dark-border scroll-mt-20">
         <GridLines />
         <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
            <SectionHeader
               subtitle="Monte do seu jeito"
               title="Aplicativos extras sem precisar mudar de plano"
            />
            <p className="text-brand-inactive-text max-w-2xl mb-12 text-base md:text-lg -mt-8 leading-relaxed">
               Quer só ativar vendas online no plano Começar, liberar frete nacional no Crescer ou recuperar clientes no automático? Você assina só o aplicativo que precisar — e no <strong className="text-brand-dark dark:text-dark-heading">plano Escalar todos já vêm inclusos</strong>.
            </p>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
               {addons.map(({ name, price, availability, description, icon: Icon }) => (
                  <article
                     key={name}
                     className="flex flex-col justify-between rounded-[24px] border border-brand-border bg-white p-6 transition-colors hover:border-brand-green/40 dark:border-dark-border dark:bg-dark-surface"
                  >
                     <div>
                        <div className="mb-4 flex items-center gap-3">
                           <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-green-light dark:bg-dark-border/40">
                              <Icon className="h-[18px] w-[18px] text-brand-dark dark:text-dark-heading" />
                           </div>
                           <h3 className="text-lg font-bold leading-tight text-brand-dark dark:text-dark-heading">
                              {name}
                           </h3>
                        </div>
                        <p className="text-sm leading-relaxed text-brand-inactive-text mb-5">
                           {description}
                        </p>
                     </div>

                     <div className="pt-4 border-t border-brand-border dark:border-dark-border flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-brand-dark dark:text-dark-heading">{price}</span>
                        <span className="text-brand-inactive-text">{availability} · Grátis no Escalar</span>
                     </div>
                  </article>
               ))}
            </div>
         </div>
      </section>
   );
};

const ComparisonTable = () => {
   const categories = [
      {
         title: "Vendas e Pedidos",
         items: [
            { name: "Vitrine no marketplace (0% de comissão)", g: "check", v: "check", c: "check" },
            { name: "Pedidos enviados prontos no WhatsApp", g: "check", v: "check", c: "check" },
            { name: "Receber pedidos direto no sistema (status e estoque)", g: "App opcional", v: "check", c: "check" },
            { name: "Pagamento online (Mercado Pago)", g: "App opcional", v: "check", c: "check" },
            { name: "Caixa (PDV) para vendas no balcão", g: "Básico", v: "Completo", c: "Completo" },
            { name: "Pedidos/mês", g: "25 (50 c/ app)", v: "150", c: "Ilimitado" },
         ],
      },
      {
         title: "Produtos e Catálogo",
         items: [
            { name: "Cadastro de produtos e serviços", g: "check", v: "check", c: "check" },
            { name: "Variações (tamanho, cor, etc.)", g: "App opcional", v: "check", c: "check" },
            { name: "Complementos e adicionais", g: "x", v: "check", c: "check" },
            { name: "Itens no catálogo", g: "15 (30 c/ app)", v: "200", c: "Ilimitado" },
            { name: "Fotos por item", g: "5", v: "8", c: "Até 15" },
         ],
      },
      {
         title: "Serviços",
         items: [
            { name: "Agendamentos online", g: "check", v: "check", c: "check" },
            { name: "Orçamentos em PDF", g: "check", v: "check", c: "check" },
            { name: "Ordens de serviço (OS)", g: "x", v: "check", c: "check" },
            { name: "Agendamentos/mês", g: "30", v: "150", c: "Ilimitado" },
         ],
      },
      {
         title: "Entrega e Envio",
         items: [
            { name: "Delivery e entregas locais configuradas", g: "App opcional", v: "check", c: "check" },
            { name: "Frete nacional automático (Correios e transportadoras)", g: "App opcional", v: "App opcional", c: "check" },
            { name: "Controle de expedição", g: "App opcional", v: "App opcional", c: "check" },
         ],
      },
      {
         title: "Financeiro, Integrações e Aplicativos",
         items: [
            { name: "Integração com Tiny e Bling", g: "x", v: "check", c: "check" },
            { name: "Controle financeiro e relatórios", g: "x", v: "check", c: "check" },
            { name: "Fluxo de caixa + DRE (resultado do mês)", g: "x", v: "x", c: "check" },
            { name: "Importação de nota fiscal (XML/NF-e)", g: "x", v: "20/mês", c: "Ilimitado" },
            { name: "Trocas e devoluções", g: "App opcional", v: "check", c: "check" },
            { name: "Cupons e fornecedores", g: "x", v: "check", c: "check" },
            { name: "Apps de vendas e retenção (Sacola, Order Bump, Recall, Aniversário)", g: "R$ 4,90/app", v: "R$ 4,90/app", c: "Todos inclusos" },
            { name: "Campanhas, metas e planos recorrentes", g: "x", v: "x", c: "check" },
         ],
      },
      {
         title: "Equipe e Suporte",
         items: [
            { name: "Usuários", g: "1", v: "3", c: "10" },
            { name: "Suporte", g: "Central de ajuda", v: "Prioritário", c: "Prioritário" },
         ],
      },
   ];

   const renderValue = (val: string) => {
      if (val === "check") {
         return (
            <span className="inline-flex items-center justify-center">
               <CheckCircleIcon size={20} className="text-brand-green mx-auto" aria-hidden="true" />
               <span className="sr-only">Incluído</span>
            </span>
         );
      }
      if (val === "x") {
         return (
            <span className="inline-flex items-center justify-center">
               <XIcon size={20} className="text-brand-inactive-text/30 mx-auto" aria-hidden="true" />
               <span className="sr-only">Não incluído</span>
            </span>
         );
      }
      return <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading">{val}</span>;
   };

   return (
      <section className="py-24 bg-white dark:bg-dark-surface relative overflow-x-clip border-t border-brand-border dark:border-dark-border">
         <div className="max-w-[1400px] w-full mx-auto px-4">
            <motion.div
               initial={{ opacity: 0, y: 20 }}
               whileInView={{ opacity: 1, y: 0 }}
               viewport={{ once: true }}
               className="text-center mb-16"
            >
               <h2 className="text-4xl font-bold text-brand-dark dark:text-dark-heading mb-4">Compare os Planos</h2>
               <p className="text-brand-inactive-text">Tudo transparente, sem letras miúdas.</p>
            </motion.div>

            {/* Mobile & Tablet: sem coluna "Recurso" — nome do recurso ocupa a linha inteira acima dos 3 planos */}
            <div className="lg:hidden">
               <table className="w-full table-fixed border-collapse">
                  <thead>
                     <tr className="border-b border-brand-border">
                        <th className="py-4 px-2 text-center w-1/3">
                           <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">Começar</span>
                        </th>
                        <th className="py-4 px-2 text-center w-1/3">
                           <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">Crescer</span>
                        </th>
                        <th className="py-4 px-2 text-center w-1/3 bg-brand-dark rounded-t-xl">
                           <span className="text-sm font-bold text-white">Escalar</span>
                        </th>
                     </tr>
                  </thead>
                  <tbody>
                     {categories.map((cat, idx) => (
                        <React.Fragment key={idx}>
                           <tr className="bg-brand-gray/70 dark:bg-dark-border/40">
                              <td colSpan={3} className="py-2.5 px-3 text-[11px] font-bold text-brand-green uppercase tracking-widest">
                                 {cat.title}
                              </td>
                           </tr>
                           {cat.items.map((item, i) => (
                              <React.Fragment key={i}>
                                 <tr className="bg-brand-gray/20 dark:bg-dark-border/15">
                                    <td colSpan={3} className="pt-3 pb-1 px-3 text-xs font-semibold text-brand-dark dark:text-dark-heading leading-snug">
                                       {item.name}
                                    </td>
                                 </tr>
                                 <tr className="border-b border-brand-border">
                                    <td className="py-2.5 px-2 text-center align-middle break-words">
                                       {renderValue(item.g)}
                                    </td>
                                    <td className="py-2.5 px-2 text-center align-middle break-words">
                                       {renderValue(item.v)}
                                    </td>
                                    <td className="py-2.5 px-2 text-center align-middle break-words bg-brand-dark/5 dark:bg-white/5">
                                       {renderValue(item.c)}
                                    </td>
                                 </tr>
                              </React.Fragment>
                           ))}
                        </React.Fragment>
                     ))}
                  </tbody>
               </table>
            </div>

            {/* Desktop: tabela completa de 4 colunas */}
            <div className="hidden lg:block overflow-x-auto">
               <table className="w-full border-collapse">
                  <thead>
                     <tr className="border-b border-brand-border">
                        <th className="py-6 px-4 text-left bg-transparent w-2/5">
                           <span className="text-xs font-bold uppercase tracking-wider text-brand-inactive-text">Recurso</span>
                        </th>
                        <th className="py-6 px-4 text-center rounded-t-2xl">
                           <span className="text-base font-bold text-brand-dark dark:text-dark-heading">Começar</span>
                        </th>
                        <th className="py-6 px-4 text-center rounded-t-2xl">
                           <span className="text-base font-bold text-brand-dark dark:text-dark-heading">Crescer</span>
                        </th>
                        <th className="py-6 px-4 text-center bg-brand-dark rounded-t-2xl">
                           <span className="text-base font-bold text-white">Escalar</span>
                        </th>
                     </tr>
                  </thead>
                  <tbody>
                     {categories.map((cat, idx) => (
                        <React.Fragment key={idx}>
                           <tr className="bg-brand-gray/60 dark:bg-dark-border/30">
                              <td colSpan={4} className="py-3 px-4 text-xs font-bold text-brand-green uppercase tracking-widest">
                                 {cat.title}
                              </td>
                           </tr>
                           {cat.items.map((item, i) => (
                              <tr key={i} className="border-b border-brand-border transition-colors">
                                 <td className="py-4 px-4 text-sm font-medium text-gray-600 dark:text-dark-body">
                                    {item.name}
                                 </td>
                                 <td className="py-4 px-4 text-center">
                                    {renderValue(item.g)}
                                 </td>
                                 <td className="py-4 px-4 text-center">
                                    {renderValue(item.v)}
                                 </td>
                                 <td className="py-4 px-4 text-center bg-brand-dark/5 dark:bg-white/5">
                                    {renderValue(item.c)}
                                 </td>
                              </tr>
                           ))}
                        </React.Fragment>
                     ))}
                  </tbody>
               </table>
            </div>
         </div>
      </section>
   );
};

export default function PricingPage() {
   useEffect(() => {
      trackEvent("pricing_viewed", { ...getAcquisitionContext() });
   }, []);

   return (
      <div className="min-h-screen bg-white dark:bg-dark-surface overflow-x-clip">
         <Navbar />
         <main>
            <PricingHero />
            <PricingCards />
            <AddonsSection />
            <ComparisonTable />
            <CompactBanner
               text="Quer ver quanto você economiza saindo das comissões?"
               buttonLabel="Simular na Calculadora"
               href="/ferramentas/calculadora-taxas-marketplace"
            />
            <FaqSection
               title="Dúvidas sobre planos e aplicativos"
               description="Tudo o que você precisa saber antes de começar."
               items={PLANOS_FAQ}
            />
            <div className="pb-12 text-center bg-white dark:bg-dark-surface">
               <Button asChild variant="outline" className="text-brand-dark dark:text-dark-heading hover:text-brand-green border-brand-border">
                  <Link
                     href="/ajuda"
                     prefetch={false}
                     onClick={() => trackEvent("cta_clicked", { source: "planos_faq", target: "help", ...getAcquisitionContext() })}
                  >
                     Ver todas as dúvidas <ArrowRightIcon size={16} />
                  </Link>
               </Button>
            </div>
            <CTA
               title="Comece grátis hoje mesmo"
               description="Coloque sua vitrine no ar em minutos, com 0% de comissão e liberdade pra crescer no seu ritmo."
               buttonLabel="Criar conta grátis"
            />
         </main>
         <Footer />
      </div>
   );
}
