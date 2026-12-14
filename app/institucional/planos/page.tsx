"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/reusable/Button';
import {
   CheckCircleIcon,
   XIcon,
   ChevronDownIcon,
   MoneyIcon,
   ArrowRightIcon,
   GlobeIcon,
   StoreManagementIcon,
   MoneyBagIcon
} from '@/lib/icons';
import { GridLines, SectionHeader, Navbar, Footer, CTA } from '../../../components/InstitucionalShared';
import { PLANOS_FAQ } from '@/lib/constants/institutional-faq';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/reusable/Badge';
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
               <Badge icon={<MoneyIcon />} variant="green">
                  Nossos Planos
               </Badge>

               <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading leading-tight mb-6">
                  Mensalidade justa e <span className="text-brand-green">0% de comissão.</span>
               </h1>

               <p className="text-brand-inactive-text text-lg max-w-2xl mx-auto leading-relaxed">
                  Use só como vitrine pra anunciar ou com o sistema de gestão completo - o preço é o mesmo. Comece grátis, sem cartão e sem fidelidade.
               </p>
            </motion.div>
         </div>
      </section>
   )
}

const PricingCards = () => {
   const plans = [
      {
         slug: "free",
         name: "Grátis",
         ctaLabel: "Criar conta grátis",
         price: "0",
         highlight: false,
         objective: "Pra colocar sua vitrine no ar e testar sem pagar nada",
         features: [
            "Vitrine no marketplace com 0% de comissão",
            "Link pra bio com pedidos e agendamentos no WhatsApp",
            "Caixa básico, agenda online e orçamentos em PDF",
            "Controle simples de estoque e clientes",
         ],
         limits: [
            "Até 15 itens no catálogo · 5 imagens/item",
            "Até 25 pedidos/mês · 30 agendamentos/mês",
            "1 usuário"
         ],
         variant: "outline" as const,
         popular: false,
         isDark: false
      },
      {
         slug: "crescer",
         name: "Crescer",
         ctaLabel: "Escolher Crescer",
         price: "29,90",
         highlight: false,
         popular: true,
         objective: "Pra quem vende todo dia na cidade e quer organizar a rotina",
         features: [
            "Tudo do Grátis +",
            "Pedidos pelo site com pagamento online (Mercado Pago)",
            "Entregas locais configuradas, cupons e variações (cor/tamanho)",
            "Integração com Tiny e Bling pra quem já tem ERP",
            "Financeiro com visão do lucro, trocas e ordens de serviço (OS)",
         ],
         limits: [
            "Até 200 itens no catálogo · 8 imagens/item",
            "Até 150 pedidos/mês · 150 agendamentos/mês",
            "3 usuários"
         ],
         variant: "outline" as const,
         isDark: false
      },
      {
         slug: "escalar",
         name: "Escalar",
         ctaLabel: "Escolher Escalar",
         price: "49,90",
         highlight: true,
         popular: false,
         objective: "Pra vender pro Brasil inteiro e rodar sem limites",
         features: [
            "Tudo do Crescer +",
            "Frete nacional automático (Correios e transportadoras)",
            "Controle de expedição e envios",
            "Fluxo de caixa, DRE, metas de equipe e importação de XML",
            "Lembretes via WhatsApp, campanhas e planos recorrentes",
            "Todos os aplicativos inclusos (Sacola, Order Bump, Recall e Aniversário)",
         ],
         limits: [
            "Itens, pedidos, OS e agendamentos ilimitados",
            "Até 15 imagens por item",
            "10 usuários",
         ],
         variant: "default" as const,
         isDark: true
      }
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
                     className={`rounded-3xl p-8 flex flex-col h-full relative border overflow-hidden transition-all duration-300 ${plan.isDark
                        ? 'bg-brand-dark border-brand-dark md:-translate-y-4 shadow-xl'
                        : plan.popular
                           ? 'bg-white dark:bg-dark-surface border-2 border-brand-green md:-translate-y-2 shadow-lg'
                           : 'bg-white dark:bg-dark-surface border-brand-border hover:border-brand-green/30'
                        }`}
                  >
                     {plan.popular && (
                        <div className="absolute top-6 -right-12 bg-brand-green text-white text-xs font-bold py-1 w-40 text-center transform rotate-45">
                           Mais Popular
                        </div>
                     )}

                     {/* Header */}
                     <div className="mb-8">
                        <h3 className={`text-xl font-bold mb-1 ${plan.isDark ? 'text-white' : 'text-brand-dark dark:text-dark-heading'}`}>
                           {plan.name}
                        </h3>
                        <p className="text-[11px] font-bold mb-6 text-brand-green">
                           {plan.objective}
                        </p>
                        <div className="flex items-baseline gap-1">
                           <span className={`text-sm ${plan.isDark ? 'text-brand-inactive-text/80' : 'text-gray-300'}`}>R$</span>
                           <span className={`text-5xl font-bold ${plan.isDark ? 'text-white' : 'text-brand-dark dark:text-dark-heading'}`}>{plan.price}</span>
                           <span className={`text-sm ${plan.isDark ? 'text-brand-inactive-text/80' : 'text-gray-300'}`}>/mês</span>
                        </div>
                     </div>

                     {/* Features & Limits */}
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
               0% de comissão da Dudit em todos os planos. Cancele quando quiser sem multas ou contratos.
            </p>
         </div>
      </section>
   );
};

const AddonsSection = () => {
   const addons = [
      {
         title: "Venda Online & Frete Nacional",
         price: "R$ 19,90/mês",
         tag: "Pra quem tá no Grátis ou já tem sistema",
         description:
            "Já usa outro sistema e não quer trocar nada? Fique no Grátis e assine só este add-on: libera Mercado Pago, frete nacional com SuperFrete, gestão de envios e sobe o limite pra 30 itens e 50 pedidos/mês — com 0% de comissão.",
         icon: GlobeIcon,
      },
      {
         title: "Frete Nacional (SuperFrete)",
         price: "R$ 9,90/mês",
         tag: "Pra quem já está no Crescer",
         description:
            "O plano Crescer já inclui Mercado Pago e delivery próprio na cidade. Some só o SuperFrete para cotar e gerar etiquetas pelos Correios, JadLog, Loggi e J&T sem precisar mudar de plano.",
         icon: StoreManagementIcon,
      },
      {
         title: "Aceleradores de Vendas",
         price: "R$ 4,99/mês cada",
         tag: "Inclusos grátis no Escalar",
         description:
            "Lembrete de Sacola, Order Bump, Lembrete de Retorno (Recall) e Cupom de Aniversário rodando no automático para recuperar vendas e aumentar seu ticket médio.",
         icon: MoneyBagIcon,
      },
   ];

   return (
      <section className="relative border-t border-brand-border bg-white py-24 dark:border-dark-border dark:bg-dark-surface">
         <GridLines />
         <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4">
            <SectionHeader
               subtitle="Sem precisar trocar de sistema"
               title="Já tem sistema ou só quer vender online?"
            />
            <p className="-mt-8 mb-10 max-w-2xl text-base leading-relaxed text-brand-inactive-text">
               Você não precisa abandonar o sistema que já usa. Comece no Grátis e ative só o add-on que precisa — ou libere tudo incluso no Escalar.
            </p>

            <div className="grid gap-6 md:grid-cols-3">
               {addons.map(({ title, price, tag, description, icon: Icon }) => (
                  <article
                     key={title}
                     className="flex flex-col rounded-xl border border-brand-border bg-white p-6 transition-colors hover:border-brand-green dark:border-dark-border dark:bg-dark-surface"
                  >
                     <div className="mb-4 flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                           <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-green-light dark:bg-dark-border/50">
                              <Icon className="h-[18px] w-[18px] text-brand-dark dark:text-dark-heading" />
                           </div>
                           <div className="min-w-0">
                              <h3 className="text-lg font-bold leading-tight text-brand-dark dark:text-dark-heading">
                                 {title}
                              </h3>
                              <p className="text-xs font-medium text-brand-green mt-0.5">{tag}</p>
                           </div>
                        </div>
                     </div>

                     <p className="text-sm leading-relaxed text-brand-inactive-text flex-1">
                        {description}
                     </p>

                     <div className="mt-5 pt-4 border-t border-brand-border dark:border-dark-border flex items-center justify-between gap-3">
                        <span className="text-base font-bold text-brand-dark dark:text-dark-heading">
                           {price}
                        </span>
                        <Link
                           href="/auth/login?mode=partner"
                           prefetch={false}
                           onClick={() => trackEvent("cta_clicked", {
                              source: "planos_addons_card",
                              target: "start_selling",
                              addon: title,
                              ...getAcquisitionContext(),
                           })}
                           className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green hover:underline"
                        >
                           Começar agora <ArrowRightIcon size={14} />
                        </Link>
                     </div>
                  </article>
               ))}
            </div>

            <p className="mt-8 text-sm text-brand-inactive-text">
               Precisa configurar <strong className="text-brand-dark dark:text-dark-heading">delivery próprio na cidade</strong> (taxas locais e atendimento a domicílio)? Está incluso a partir do plano <strong className="text-brand-dark dark:text-dark-heading">Crescer (R$ 29,90/mês)</strong>, com cobrança por km adicional e regras por horário no Escalar.
            </p>
         </div>
      </section>
   );
};

const ComparisonTable = () => {
   const categories = [
      {
         title: "Vendas",
         items: [
            { name: "Vitrine online", g: "check", v: "check", c: "check" },
            { name: "Pedidos via WhatsApp", g: "check", v: "check", c: "check" },
            { name: "Pedidos pelo sistema", g: "x", v: "check", c: "check" },
            { name: "Checkout online (Mercado Pago)", g: "Add-on", v: "check", c: "check" },
            { name: "Caixa para vendas no balcão", g: "Básico", v: "Completo", c: "Completo" },
            { name: "Pedidos/mês", g: "25 (50 c/ add-on)", v: "150", c: "Ilimitado" },
         ]
      },
      {
         title: "Produtos",
         items: [
            { name: "Cadastro de produtos", g: "check", v: "check", c: "check" },
            { name: "Variações (tamanho, cor, etc.)", g: "x", v: "check", c: "check" },
            { name: "Complementos e adicionais", g: "x", v: "check", c: "check" },
            { name: "Itens no catálogo", g: "15 (30 c/ add-on)", v: "200", c: "Ilimitado" },
            { name: "Imagens por item", g: "5", v: "8", c: "Até 15" },
         ]
      },
      {
         title: "Serviços",
         items: [
            { name: "Agendamentos online", g: "check", v: "check", c: "check" },
            { name: "Ordens de serviço", g: "x", v: "check", c: "check" },
            { name: "Agendamentos/mês", g: "30", v: "150", c: "Ilimitado" },
         ]
      },
      {
         title: "Entrega",
         items: [
            { name: "Configuração de entregas locais", g: "x", v: "check", c: "check" },
            { name: "Frete nacional automático (Correios e transportadoras)", g: "Add-on", v: "Add-on", c: "check" },
            { name: "Controle de expedição", g: "x", v: "x", c: "check" },
         ]
      },
      {
         title: "Financeiro",
         items: [
            { name: "Controle financeiro", g: "x", v: "check", c: "check" },
            { name: "Relatórios do negócio", g: "x", v: "check", c: "check" },
            { name: "Fluxo de caixa + DRE (resultado do mês)", g: "x", v: "x", c: "check" },
         ]
      },
      {
         title: "Marketing, Integrações e Gestão",
         items: [
            { name: "Integração com Tiny e Bling", g: "x", v: "check", c: "check" },
            { name: "Cupons de desconto", g: "x", v: "check", c: "check" },
            { name: "Campanhas promocionais", g: "x", v: "x", c: "check" },
            { name: "Metas e desempenho", g: "x", v: "x", c: "check" },
            { name: "Trocas e devoluções", g: "x", v: "check", c: "check" },
            { name: "Fornecedores", g: "x", v: "check", c: "check" },
            { name: "Lembretes via WhatsApp", g: "x", v: "x", c: "check" },
            { name: "Importação de nota fiscal (XML)", g: "x", v: "20/mês", c: "Ilimitado" },
            { name: "Aplicativos de vendas (Sacola, Order Bump, Recall, Aniversário)", g: "Add-on", v: "Add-on", c: "check" },
         ]
      },
      {
         title: "Equipe e Suporte",
         items: [
            { name: "Usuários", g: "1", v: "3", c: "10" },
            { name: "Suporte", g: "Central de ajuda", v: "Prioritário", c: "Prioritário" },
         ]
      }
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
      <section className="py-24 bg-brand-gray/30 dark:bg-dark-border/20 relative">
         <div className="max-w-[1400px] w-full mx-auto px-4">
            <motion.div
               initial={{ opacity: 0, y: 20 }}
               whileInView={{ opacity: 1, y: 0 }}
               viewport={{ once: true }}
               className="text-center mb-16"
            >
               <h2 className="text-4xl font-bold text-brand-dark dark:text-dark-heading mb-4">Compare os Planos</h2>
               <p className="text-brand-inactive-text">Escolha o nível de controle que seu negócio precisa hoje.</p>
            </motion.div>

            <div className="overflow-x-auto">
               <table className="w-full border-collapse">
                  <thead>
                     <tr className="border-b border-brand-border">
                        <th className="py-6 px-4 text-left bg-transparent w-1/3">
                           <span className="text-xs font-bold uppercase tracking-wider text-brand-inactive-text">Recurso</span>
                        </th>
                        <th className="py-6 px-4 text-center bg-white/50 dark:bg-dark-border/50 rounded-t-2xl">
                           <span className="text-base font-bold text-brand-dark dark:text-dark-heading">Grátis</span>
                        </th>
                        <th className="py-6 px-4 text-center bg-white/50 dark:bg-dark-border/50 rounded-t-2xl">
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
                           <tr className="bg-brand-gray/50 dark:bg-dark-border/30">
                              <td colSpan={4} className="py-3 px-4 text-xs font-bold text-brand-green uppercase tracking-widest">
                                 {cat.title}
                              </td>
                           </tr>
                           {cat.items.map((item, i) => (
                              <tr key={i} className="border-b border-brand-border hover:bg-white/40 dark:hover:bg-dark-border/40 transition-colors">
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

const FAQ = () => {
   const [openIndex, setOpenIndex] = useState<number | null>(0);

   const questions = PLANOS_FAQ;

   const toggle = (i: number) => {
      setOpenIndex(openIndex === i ? null : i);
   };

   return (
      <section className="bg-white dark:bg-dark-surface py-24 relative border-t border-brand-border">
         <GridLines />
         <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
            <motion.div
               initial={{ opacity: 0 }}
               whileInView={{ opacity: 1 }}
               viewport={{ once: true }}
               className="text-center mb-16"
            >
               <h2 className="text-4xl font-bold text-brand-dark dark:text-dark-heading mb-4">Dúvidas Frequentes</h2>
               <p className="text-brand-inactive-text">Tudo o que você precisa saber para começar a vender com a Dudit.</p>
            </motion.div>

            <div className="space-y-4 max-w-4xl mx-auto">
               {questions.map((item, i) => (
                  <motion.div
                     key={i}
                     initial={{ opacity: 0, y: 10 }}
                     whileInView={{ opacity: 1, y: 0 }}
                     viewport={{ once: true }}
                     transition={{ delay: i * 0.1 }}
                     className="border border-brand-border rounded-2xl overflow-hidden bg-white dark:bg-dark-surface hover:border-brand-green/30 transition-colors"
                  >
                     <button
                        type="button"
                        aria-expanded={openIndex === i}
                        aria-controls={`planos-faq-panel-${i}`}
                        onClick={() => toggle(i)}
                        className="w-full flex items-center justify-between p-6 text-left hover:bg-brand-gray dark:hover:bg-dark-border/40 transition-colors cursor-pointer"
                     >
                        <h3 className="font-semibold text-brand-dark dark:text-dark-heading text-lg">{item.question}</h3>
                        <div className={`shrink-0 transition-transform duration-200 ${openIndex === i ? 'rotate-180' : ''}`}>
                           <ChevronDownIcon size={20} className="text-brand-inactive-text" />
                        </div>
                     </button>
                     <div
                        id={`planos-faq-panel-${i}`}
                        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${openIndex === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                     >
                        <div className="overflow-hidden">
                           <div className="px-6 pb-6 text-brand-inactive-text leading-relaxed">
                              {item.answer}
                           </div>
                        </div>
                     </div>
                  </motion.div>
               ))}
            </div>

            <div className="mt-12 text-center">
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
         </div>
      </section>
   )
}

export default function PricingPage() {
   const router = useRouter();

   useEffect(() => {
      trackEvent("pricing_viewed", { ...getAcquisitionContext() });
   }, []);

   const onNavigate = (page: string) => {
      if (page === 'home') router.push('/institucional/inicio');
      else if (page === 'start-selling') router.push('/auth/login?mode=partner');
      else if (page === 'explore') router.push('/explorar');
      else if (page === 'segments') router.push('/institucional/segmentos');
      else if (page === 'pricing') router.push('/institucional/planos');
      else if (page === 'terms') router.push('/institucional/termos');
      else if (page === 'privacidade') router.push('/institucional/privacidade');
      else if (page === 'about') router.push('/institucional/sobre');
      else router.push('/institucional/inicio');
   };

   return (
      <div className="min-h-screen bg-white dark:bg-dark-surface">
         <Navbar onNavigate={onNavigate} />
         <main>
            <PricingHero />
            <PricingCards />
            <AddonsSection />
            <ComparisonTable />
            <FAQ />
            <CTA onNavigate={onNavigate} />
         </main>
         <Footer onNavigate={onNavigate} />
      </div>
   )
}
