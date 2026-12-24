import { MS, IMG, videoPick } from "./config.mjs"

const sAssist = IMG.servico("Assitencia-tecnica")
const sAulas = IMG.servico("Aulas-e-treinamentos")
const sAuto = IMG.servico("Automotivo")
const sBeleza = IMG.servico("Beleza-e-estetica")
const sProf = IMG.servico("Profissionais")
const sGeral = IMG.servico("Servicos-gerais")
const sTec = IMG.servico("Tecnologia")

export const SERVICES = [
  // ── Dudit ──
  {
    sku: "SRV-DUD-001", partner: "dudit", store: "dudit", scat: "Reformas e Manutenção", mcat: MS.reformas,
    name: "Reforma de Cozinha Express", price: 1500, promo: 1350, cost: 900, duration: 240, buffer: 30,
    price_type: "starting_at", billing_unit: "per_service", modes: ["customer_location"], payment: "deposit_only",
    travel: { max_km: 30, mode: "per_km", free_km: 5, flat: 0, per_km: 2.5, enforce: true },
    tags: ["reforma", "cozinha", "planejamento"], images: [sGeral], video: { provider: "youtube", duration: 45 },
    desc: "Planejamento e execução de reforma de cozinha com equipe própria, incluindo medição e orçamento detalhado.",
    specs: { Prazo: "7 a 12 dias úteis", Visita: "Técnica inclusa", Garantia: "6 meses" },
  },
  {
    sku: "SRV-DUD-002", partner: "dudit", store: "dudit", scat: "Reformas e Manutenção", mcat: MS.reformas,
    name: "Instalação Elétrica Residencial", price: 350, promo: null, cost: 180, duration: 180, buffer: 20,
    price_type: "starting_at", billing_unit: "per_service", modes: ["customer_location"], payment: "pay_on_service",
    travel: { max_km: 25, mode: "flat", free_km: 0, flat: 40, per_km: 0, enforce: false },
    tags: ["elétrica", "instalação", "residencial"], images: [sGeral],
    desc: "Instalação de tomadas, interruptores e luminárias com materiais certificados.",
    specs: { Atendimento: "Seg a Sáb", Garantia: "3 meses" },
  },
  {
    sku: "SRV-DUD-003", partner: "dudit", store: "dudit", scat: "Aulas e Consultorias", mcat: MS.aulas,
    name: "Aula de Pintura em Tecido", price: 120, promo: null, cost: 55, duration: 60, buffer: 10,
    price_type: "fixed", billing_unit: "per_hour", modes: ["on_site"], payment: "full_payment",
    travel: { max_km: null, mode: "free", free_km: 0, flat: 0, per_km: 0, enforce: false },
    recurrence: { value: 1, unit: "Semanas" },
    tags: ["aula", "pintura", "arte"], images: [sAulas], video: { provider: "vimeo", duration: 31 },
    desc: "Aulas semanais de pintura em tecido para iniciantes, com material básico incluso.",
    specs: { Turma: "Até 6 alunos", Material: "Incluso", Frequência: "Semanal" },
  },
  {
    sku: "SRV-DUD-004", partner: "dudit", store: "dudit", scat: "Reformas e Manutenção", mcat: MS.reformas,
    name: "Montagem de Móveis Planejados", price: 280, promo: null, cost: 150, duration: 120, buffer: 15,
    price_type: "starting_at", billing_unit: "per_service", modes: ["customer_location"], payment: "pay_on_service",
    travel: { max_km: 40, mode: "per_km", free_km: 8, flat: 0, per_km: 3, enforce: true },
    tags: ["montagem", "móveis", "planejados"], images: [sGeral], video: { provider: "vimeo", duration: 38 },
    desc: "Montagem de armários, estantes e móveis planejados com ferramentas adequadas.",
    specs: { Profissionais: "2 montadores", Garantia: "3 meses" },
  },
  {
    sku: "SRV-DUD-005", partner: "dudit", store: "dudit", scat: "Assistência Técnica", mcat: MS.assistencia,
    name: "Assistência Técnica em Eletrodomésticos", price: 180, promo: 160, cost: 90, duration: 90, buffer: 15,
    price_type: "starting_at", billing_unit: "per_service", modes: ["customer_location", "on_site"], payment: "deposit_only",
    travel: { max_km: 20, mode: "flat", free_km: 0, flat: 35, per_km: 0, enforce: true },
    tags: ["assistência", "eletrodomésticos", "conserto"], images: [sAssist],
    desc: "Diagnóstico e reparo de geladeiras, máquinas de lavar e fornos elétricos.",
    specs: { Diagnóstico: "No local", Peças: "Sob consulta", Garantia: "90 dias" },
  },
  {
    sku: "SRV-DUD-006", partner: "dudit", store: "dudit-outlet", scat: "Consultoria de Ambientes", mcat: MS.aulas,
    name: "Consultoria de Organização de Ambientes", price: 200, promo: null, cost: 85, duration: 60, buffer: 10,
    price_type: "fixed", billing_unit: "per_hour", modes: ["on_site", "customer_location"], payment: "full_payment",
    travel: { max_km: 25, mode: "flat", free_km: 0, flat: 25, per_km: 0, enforce: false },
    recurrence: { value: 1, unit: "Meses" },
    tags: ["consultoria", "organização", "ambientes"], images: [sGeral],
    desc: "Consultoria personalizada para organização de closets, home offices e ambientes integrados.",
    specs: { Formato: "Presencial ou remoto", Duração: "60 min" },
  },

  // ── Jonas ──
  {
    sku: "SRV-JNS-001", partner: "jonas", store: "jonas", scat: "Assistência Técnica", mcat: MS.assistencia,
    name: "Formatação e Limpeza de Notebook", price: 149.9, promo: null, cost: 45, duration: 90, buffer: 15,
    price_type: "fixed", billing_unit: "per_service", modes: ["on_site"], payment: "full_payment",
    travel: { max_km: null, mode: "free", free_km: 0, flat: 0, per_km: 0, enforce: false },
    tags: ["formatação", "notebook", "limpeza"], images: [sTec], video: { provider: "youtube", duration: 35 },
    desc: "Formatação com instalação de sistema, drivers e limpeza interna completa do notebook.",
    specs: { Sistema: "Windows ou Linux", Prazo: "Até 24h", Garantia: "30 dias" },
  },
  {
    sku: "SRV-JNS-002", partner: "jonas", store: "jonas", scat: "Assistência Técnica", mcat: MS.assistencia,
    name: "Troca de Tela de Smartphone", price: 299.9, promo: 259.9, cost: 140, duration: 60, buffer: 10,
    price_type: "starting_at", billing_unit: "per_service", modes: ["on_site"], payment: "deposit_only",
    travel: { max_km: null, mode: "free", free_km: 0, flat: 0, per_km: 0, enforce: false },
    tags: ["celular", "tela", "reparo"], images: [sTec], video: { provider: "youtube", duration: 26 },
    desc: "Substituição de tela de smartphone com peças de qualidade e teste completo pós-reparo.",
    specs: { Prazo: "60 min", Peça: "Sob consulta", Garantia: "90 dias" },
  },
  {
    sku: "SRV-JNS-003", partner: "jonas", store: "jonas-auto", scat: "Automotivo", mcat: MS.automotivo,
    name: "Revisão Automotiva Completa", price: 249.9, promo: null, cost: 120, duration: 120, buffer: 20,
    price_type: "starting_at", billing_unit: "per_service", modes: ["on_site"], payment: "deposit_only",
    travel: { max_km: 30, mode: "flat", free_km: 0, flat: 50, per_km: 0, enforce: false },
    tags: ["revisão", "automotivo", "carro"], images: [sAuto], video: { provider: "vimeo", duration: 42 },
    desc: "Revisão de 30 itens: freios, suspensão, fluidos, bateria e sistema de injeção.",
    specs: { Itens: "30 pontos", Relatório: "Digital", Garantia: "30 dias" },
  },
  {
    sku: "SRV-JNS-004", partner: "jonas", store: "jonas-auto", scat: "Automotivo", mcat: MS.automotivo,
    name: "Instalação de Central Multimídia", price: 220, promo: null, cost: 95, duration: 90, buffer: 15,
    price_type: "fixed", billing_unit: "per_service", modes: ["customer_location", "on_site"], payment: "pay_on_service",
    travel: { max_km: 35, mode: "per_km", free_km: 5, flat: 0, per_km: 2, enforce: true },
    tags: ["central multimídia", "instalação", "carro"], images: [sAuto],
    desc: "Instalação e configuração de central multimídia com câmera de ré e pareamento Bluetooth.",
    specs: { Duração: "90 min", Local: "Oficina ou domicílio" },
  },
  {
    sku: "SRV-JNS-005", partner: "jonas", store: "jonas", scat: "Aulas e Consultorias", mcat: MS.aulas,
    name: "Aula de Informática Básica", price: 80, promo: null, cost: 30, duration: 60, buffer: 10,
    price_type: "fixed", billing_unit: "per_hour", modes: ["on_site"], payment: "full_payment",
    travel: { max_km: null, mode: "free", free_km: 0, flat: 0, per_km: 0, enforce: false },
    recurrence: { value: 1, unit: "Semanas" },
    tags: ["informática", "aula", "inclusão digital"], images: [sAulas], video: { provider: "youtube", duration: 23 },
    desc: "Aulas semanais de informática básica: Windows, internet, e-mail e segurança digital.",
    specs: { Nível: "Iniciante", Frequência: "Semanal" },
  },

  // ── Aroma & Vida ──
  {
    sku: "SRV-ARO-001", partner: "aroma", store: "aroma", scat: "Massoterapia e Estética", mcat: MS.beleza,
    name: "Massagem Relaxante 60min", price: 180, promo: 160, cost: 70, duration: 60, buffer: 15,
    price_type: "fixed", billing_unit: "per_service", modes: ["on_site"], payment: "full_payment",
    travel: { max_km: null, mode: "free", free_km: 0, flat: 0, per_km: 0, enforce: false },
    tags: ["massagem", "relaxante", "bem-estar"], images: [sBeleza], video: { provider: "youtube", duration: 29 },
    desc: "Massagem relaxante com óleos essenciais e ambiente climatizado no estúdio Aroma & Vida.",
    specs: { Duração: "60 min", Óleos: "Essenciais inclusos" },
  },
  {
    sku: "SRV-ARO-002", partner: "aroma", store: "aroma", scat: "Massoterapia e Estética", mcat: MS.beleza,
    name: "Massagem Terapêutica no Local", price: 220, promo: null, cost: 90, duration: 60, buffer: 15,
    price_type: "fixed", billing_unit: "per_service", modes: ["customer_location"], payment: "deposit_only",
    travel: { max_km: 20, mode: "per_km", free_km: 5, flat: 0, per_km: 2, enforce: true },
    recurrence: { value: 15, unit: "Dias" },
    tags: ["massagem", "terapêutica", "domicílio"], images: [sBeleza],
    desc: "Massagem terapêutica para alívio de tensões, realizada no conforto do cliente.",
    specs: { Duração: "60 min", Atendimento: "Domicílio ou empresa" },
  },
  {
    sku: "SRV-ARO-003", partner: "aroma", store: "aroma", scat: "Consultorias de Bem-estar", mcat: MS.saude,
    name: "Consultoria de Aromaterapia", price: 150, promo: null, cost: 50, duration: 45, buffer: 10,
    price_type: "fixed", billing_unit: "per_service", modes: ["on_site", "customer_location"], payment: "pay_on_service",
    travel: { max_km: 20, mode: "flat", free_km: 0, flat: 25, per_km: 0, enforce: false },
    tags: ["aromaterapia", "consultoria", "saúde"], images: [sBeleza], video: { provider: "vimeo", duration: 32 },
    desc: "Consulta individual para montar um plano de aromaterapia personalizado.",
    specs: { Duração: "45 min", Plano: "Personalizado" },
  },

  // ── TechFix Pro ──
  {
    sku: "SRV-TFX-001", partner: "techfix", store: "techfix", scat: "Assistência Técnica", mcat: MS.assistencia,
    name: "Conserto de Placa-Mãe de Notebook", price: 450, promo: null, cost: 180, duration: 180, buffer: 30,
    price_type: "starting_at", billing_unit: "per_service", modes: ["on_site"], payment: "deposit_only",
    travel: { max_km: null, mode: "free", free_km: 0, flat: 0, per_km: 0, enforce: false },
    tags: ["placa-mãe", "notebook", "reparo"], images: [sTec], video: { provider: "youtube", duration: 47 },
    desc: "Diagnóstico e reparo de placas-mãe de notebooks com laboratório especializado.",
    specs: { Laboratório: "Próprio", Garantia: "90 dias", Prazo: "3 a 7 dias" },
  },
  {
    sku: "SRV-TFX-002", partner: "techfix", store: "techfix", scat: "Instalação e Configuração", mcat: MS.assistencia,
    name: "Instalação de Rede Wi-Fi Mesh", price: 250, promo: null, cost: 95, duration: 120, buffer: 20,
    price_type: "starting_at", billing_unit: "per_service", modes: ["customer_location"], payment: "pay_on_service",
    travel: { max_km: 25, mode: "per_km", free_km: 6, flat: 0, per_km: 2.5, enforce: true },
    tags: ["wi-fi", "rede mesh", "instalação"], images: [sTec],
    desc: "Instalação e configuração de rede Wi-Fi mesh com otimização de sinal e segurança.",
    specs: { Cobertura: "Até 300 m²", Equipamentos: "Cliente ou sob consulta" },
  },
  {
    sku: "SRV-TFX-003", partner: "techfix", store: "techfix", scat: "Assistência Técnica", mcat: MS.assistencia,
    name: "Recuperação de Dados", price: 380, promo: null, cost: 150, duration: 240, buffer: 30,
    price_type: "starting_at", billing_unit: "per_service", modes: ["on_site"], payment: "deposit_only",
    travel: { max_km: null, mode: "free", free_km: 0, flat: 0, per_km: 0, enforce: false },
    tags: ["recuperação", "dados", "hd"], images: [sTec], video: { provider: "vimeo", duration: 40 },
    desc: "Recuperação de dados de HDs, SSDs e cartões de memória com avaliação prévia.",
    specs: { Avaliação: "Gratuita", Sigilo: "Termo de confidencialidade" },
  },

  // ── Atelier Bella ──
  {
    sku: "SRV-ATL-001", partner: "atelier", store: "atelier", scat: "Costura e Ajustes", mcat: MS.outros,
    name: "Ajuste de Roupas Sob Medida", price: 60, promo: null, cost: 20, duration: 45, buffer: 10,
    price_type: "starting_at", billing_unit: "per_service", modes: ["on_site"], payment: "pay_on_service",
    travel: { max_km: null, mode: "free", free_km: 0, flat: 0, per_km: 0, enforce: false },
    tags: ["ajuste", "costura", "roupas"], images: [sProf], video: { provider: "youtube", duration: 24 },
    desc: "Ajustes de barra, cintura, mangas e reformas criativas em peças do guarda-roupa.",
    specs: { Prazo: "2 a 5 dias", Prova: "Inclusa" },
  },
  {
    sku: "SRV-ATL-002", partner: "atelier", store: "atelier", scat: "Consultoria de Moda", mcat: MS.aulas,
    name: "Consultoria de Estilo Pessoal", price: 250, promo: null, cost: 100, duration: 90, buffer: 15,
    price_type: "fixed", billing_unit: "per_service", modes: ["on_site", "customer_location"], payment: "full_payment",
    travel: { max_km: 20, mode: "flat", free_km: 0, flat: 30, per_km: 0, enforce: true },
    recurrence: { value: 1, unit: "Meses" },
    tags: ["consultoria", "moda", "estilo"], images: [sAulas], video: { provider: "vimeo", duration: 37 },
    desc: "Consultoria de estilo com análise de guarda-roupa, paleta de cores e montagem de looks.",
    specs: { Duração: "90 min", Encontro: "Presencial ou domicílio" },
  },
  {
    sku: "SRV-ATL-003", partner: "atelier", store: "atelier", scat: "Costura e Ajustes", mcat: MS.outros,
    name: "Personalização de Peças Bordadas", price: 90, promo: null, cost: 35, duration: 60, buffer: 10,
    price_type: "starting_at", billing_unit: "per_service", modes: ["on_site"], payment: "full_payment",
    travel: { max_km: null, mode: "free", free_km: 0, flat: 0, per_km: 0, enforce: false },
    tags: ["bordado", "personalização", "artesanal"], images: [sProf],
    desc: "Bordado à mão ou informatizado para personalizar peças com iniciais, flores ou frases.",
    specs: { Técnica: "Mão livre ou informatizado", Prazo: "3 a 7 dias" },
  },
]

export function videoForService(s, idx) {
  if (!s.video) return { video_url: null, video_type: null, video_provider_id: null, video_duration: null, video_thumbnail: null }
  const v = videoPick(s.sku + idx, s.video.provider, s.video.duration)
  return { ...v, video_thumbnail: s.images[0] }
}
