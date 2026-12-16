/**
 * Mapeamento semântico de SEO/GEO local:
 * Conecta produtos, serviços e lojas específicos (ex: "Troca de Óleo", "Bolo Caseiro",
 * "Corte Masculino", "Pneu Aro 15") a termos amplos de intenção local buscados no Google
 * (ex: "mecânica em Lucélia", "mecânico em Lucélia", "oficina em Lucélia",
 * "confeitaria em Lucélia", "barbearia em Lucélia", "borracharia em Lucélia").
 */

export interface SeoIntentEntry {
  slug: string
  label: string
}

/** Rótulos acentuados em PT-BR para slugs de intenção local (/{cidadeUf}/{slug}) */
export const SEO_INTENT_LABELS: Record<string, string> = {
  "oficina-mecanica": "Oficina Mecânica",
  "mecanica": "Mecânica",
  "mecanico": "Mecânico",
  "oficina": "Oficina",
  "auto-center": "Auto Center",
  "borracharia": "Borracharia",
  "autoeletrica": "Autoelétrica",
  "autopecas": "Autopeças",
  "funilaria": "Funilaria e Pintura",
  "eletricista": "Eletricista",
  "encanador": "Encanador",
  "desentupidora": "Desentupidora",
  "chaveiro": "Chaveiro",
  "ar-condicionado": "Ar-Condicionado",
  "refrigeracao": "Refrigeração",
  "assistencia-tecnica": "Assistência Técnica",
  "informatica": "Informática",
  "barbearia": "Barbearia",
  "salao-de-beleza": "Salão de Beleza",
  "estetica": "Estética",
  "manicure": "Manicure",
  "confeitaria": "Confeitaria",
  "padaria": "Padaria",
  "doceria": "Doceria",
  "comida": "Comida",
  "delivery": "Delivery",
  "delivery-de-comida": "Delivery de Comida",
  "restaurante": "Restaurante",
  "lanchonete": "Lanchonete",
  "hamburgueria": "Hamburgueria",
  "pizzaria": "Pizzaria",
  "marmitaria": "Marmitaria",
  "acaiteria": "Açaiteria",
  "sorveteria": "Sorveteria",
  "cafeteria": "Cafeteria",
  "salgaderia": "Salgaderia",
  "distribuidora-de-bebidas": "Distribuidora de Bebidas",
  "mercado": "Mercado",
  "supermercado": "Supermercado",
  "acougue": "Açougue",
  "pet-shop": "Pet Shop",
  "clinica-veterinaria": "Clínica Veterinária",
  "veterinario": "Veterinário",
  "banho-e-tosa": "Banho e Tosa",
  "lava-rapido": "Lava-Rápido",
  "estetica-automotiva": "Estética Automotiva",
  "farmacia": "Farmácia",
  "clinica": "Clínica",
  "dentista": "Dentista",
  "fisioterapia": "Fisioterapia",
  "psicologo": "Psicólogo",
  "nutricionista": "Nutricionista",
  "academia": "Academia",
  "loja-de-roupas": "Loja de Roupas",
  "moda": "Moda",
  "calcados": "Calçados",
  "loja-de-celulares": "Loja de Celulares",
  "loja-de-moveis": "Loja de Móveis",
  "loja-de-presentes": "Loja de Presentes",
  "materiais-de-construcao": "Materiais de Construção",
  "marcenaria": "Marcenaria",
  "serralheria": "Serralheria",
  "vidracaria": "Vidraçaria",
  "pintor": "Pintor",
  "pedreiro": "Pedreiro",
  "jardinagem": "Jardinagem",
  "dedetizacao": "Dedetização",
  "frete": "Frete e Mudança",
  "advogado": "Advogado",
  "contador": "Contador",
  "fotografo": "Fotógrafo",
  "buffet": "Buffet",
  "papelaria": "Papelaria",
  "floricultura": "Floricultura",
  "otica": "Ótica",
  // Serviços e produtos buscados diretamente (alta conversão local/nacional)
  "troca-de-oleo": "Troca de Óleo",
  "alinhamento-e-balanceamento": "Alinhamento e Balanceamento",
  "guincho": "Guincho",
  "corte-de-cabelo": "Corte de Cabelo",
  "conserto-de-celular": "Conserto de Celular",
  "instalacao-de-ar-condicionado": "Instalação de Ar-Condicionado",
  "manutencao-eletrica": "Manutenção Elétrica",
  "diarista": "Diarista e Limpeza",
  "limpeza-residencial": "Limpeza Residencial",
  "aulas-particulares": "Aulas Particulares",
  "personal-trainer": "Personal Trainer",
  "agua-e-gas": "Água e Gás",
  "camisa": "Camisas",
  "camiseta": "Camisetas",
  "tenis": "Tênis",
  "vestido": "Vestidos",
  "celular": "Celulares",
  "notebook": "Notebooks",
  "perfume": "Perfumes",
  "suplemento": "Suplementos",
  "racao": "Ração",
  "pneu": "Pneus",
  "moveis": "Móveis",
}

/** Principais intenções locais exibidas na malha de links internos SSR das páginas de cidade */
export const LOCAL_EXPLORE_FEATURED_INTENTS: SeoIntentEntry[] = [
  { slug: "eletricista", label: "Eletricistas" },
  { slug: "encanador", label: "Encanadores" },
  { slug: "oficina-mecanica", label: "Oficinas Mecânicas" },
  { slug: "troca-de-oleo", label: "Troca de Óleo" },
  { slug: "barbearia", label: "Barbearias" },
  { slug: "corte-de-cabelo", label: "Corte de Cabelo" },
  { slug: "salao-de-beleza", label: "Salões de Beleza" },
  { slug: "restaurante", label: "Restaurantes" },
  { slug: "delivery", label: "Delivery" },
  { slug: "pizzaria", label: "Pizzarias" },
  { slug: "lanchonete", label: "Lanchonetes" },
  { slug: "marmitaria", label: "Marmitarias" },
  { slug: "padaria", label: "Padarias" },
  { slug: "mercado", label: "Mercados" },
  { slug: "pet-shop", label: "Pet Shops" },
  { slug: "banho-e-tosa", label: "Banho e Tosa" },
  { slug: "assistencia-tecnica", label: "Assistência Técnica" },
  { slug: "conserto-de-celular", label: "Conserto de Celular" },
  { slug: "ar-condicionado", label: "Ar-Condicionado" },
  { slug: "borracharia", label: "Borracharias" },
  { slug: "loja-de-roupas", label: "Lojas de Roupas" },
  { slug: "farmacia", label: "Farmácias" },
  { slug: "materiais-de-construcao", label: "Materiais de Construção" },
  { slug: "frete", label: "Fretes e Mudanças" },
]

/**
 * Tokens/termos encontrados em nomes, descrições, tags ou categorias ->
 * slugs de intenção local amplos que fazem sentido para SEO/GEO.
 */
const TOKEN_TO_INTENT_SLUGS: Record<string, string[]> = {
  // Automotivo / Mecânica / Oficina
  oleo: ["troca-de-oleo", "oficina-mecanica", "mecanica", "mecanico", "oficina", "auto-center"],
  motor: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  freio: ["oficina-mecanica", "mecanica", "mecanico", "oficina", "auto-center"],
  pastilha: ["oficina-mecanica", "mecanica", "oficina", "autopecas"],
  amortecedor: ["oficina-mecanica", "mecanica", "oficina", "auto-center"],
  suspensao: ["oficina-mecanica", "mecanica", "oficina", "auto-center"],
  embreagem: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  alinhamento: ["alinhamento-e-balanceamento", "oficina-mecanica", "auto-center", "mecanica", "oficina"],
  balanceamento: ["alinhamento-e-balanceamento", "oficina-mecanica", "auto-center", "borracharia"],
  revisao: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  injecao: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  mecanico: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  mecanica: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  oficina: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  automotivo: ["oficina-mecanica", "mecanica", "oficina", "autopecas"],
  pneu: ["pneu", "borracharia", "auto-center", "oficina-mecanica"],
  pneus: ["pneu", "borracharia", "auto-center", "oficina-mecanica"],
  borracharia: ["borracharia", "auto-center"],
  bateria: ["autoeletrica", "auto-center", "oficina-mecanica"],
  alternador: ["autoeletrica", "oficina-mecanica"],
  funilaria: ["funilaria", "oficina"],
  martelinho: ["funilaria", "oficina"],
  guincho: ["guincho", "oficina-mecanica"],

  // Casa, Elétrica, Hidráulica e Reformas
  chuveiro: ["eletricista", "manutencao-eletrica"],
  tomada: ["eletricista", "manutencao-eletrica"],
  disjuntor: ["eletricista", "manutencao-eletrica"],
  eletricista: ["eletricista", "manutencao-eletrica"],
  eletrica: ["eletricista", "manutencao-eletrica"],
  fios: ["eletricista", "materiais-de-construcao"],
  iluminacao: ["eletricista", "manutencao-eletrica"],
  diarista: ["diarista", "limpeza-residencial"],
  faxina: ["diarista", "limpeza-residencial"],
  limpeza: ["limpeza-residencial", "diarista"],
  vazamento: ["encanador", "desentupidora"],
  torneira: ["encanador", "materiais-de-construcao"],
  cano: ["encanador", "materiais-de-construcao"],
  encanador: ["encanador"],
  hidraulica: ["encanador"],
  desentupimento: ["desentupidora", "encanador"],
  fechadura: ["chaveiro"],
  chave: ["chaveiro"],
  chaveiro: ["chaveiro"],
  climatizacao: ["ar-condicionado", "refrigeracao"],
  geladeira: ["refrigeracao", "assistencia-tecnica"],
  freezer: ["refrigeracao", "assistencia-tecnica"],
  pintura: ["pintor"],
  pintor: ["pintor"],
  pedreiro: ["pedreiro", "materiais-de-construcao"],
  alvenaria: ["pedreiro"],
  marcenaria: ["marcenaria"],
  serralheria: ["serralheria"],
  vidracaria: ["vidracaria"],
  jardim: ["jardinagem"],
  jardineiro: ["jardinagem"],
  dedetizacao: ["dedetizacao"],
  frete: ["frete"],
  carreto: ["frete"],
  mudanca: ["frete"],

  // Tecnologia e Assistência Técnica
  celular: ["celular", "conserto-de-celular", "assistencia-tecnica", "informatica"],
  smartphone: ["celular", "conserto-de-celular", "assistencia-tecnica", "informatica"],
  iphone: ["celular", "conserto-de-celular", "assistencia-tecnica", "informatica"],
  tela: ["conserto-de-celular", "assistencia-tecnica"],
  notebook: ["notebook", "informatica", "assistencia-tecnica"],
  computador: ["informatica", "assistencia-tecnica"],
  formatacao: ["informatica", "assistencia-tecnica"],

  // Beleza e Estética
  barba: ["barbearia", "corte-de-cabelo"],
  barbeiro: ["barbearia", "corte-de-cabelo"],
  barbearia: ["barbearia", "corte-de-cabelo"],
  degrade: ["corte-de-cabelo", "barbearia", "salao-de-beleza"],
  corte: ["corte-de-cabelo", "barbearia", "salao-de-beleza"],
  cabelo: ["corte-de-cabelo", "salao-de-beleza", "barbearia"],
  perfume: ["perfume"],
  cosmetico: ["perfume"],
  escova: ["salao-de-beleza"],
  manicure: ["manicure", "salao-de-beleza"],
  pedicure: ["manicure", "salao-de-beleza"],
  unha: ["manicure", "salao-de-beleza"],
  sobrancelha: ["estetica", "salao-de-beleza"],
  cilios: ["estetica", "salao-de-beleza"],
  depilacao: ["estetica", "salao-de-beleza"],
  massagem: ["estetica", "clinica"],

  // Alimentação
  alimentacao: ["comida", "delivery", "restaurante", "lanchonete", "mercado"],
  comida: ["comida", "delivery", "delivery-de-comida", "restaurante"],
  delivery: ["delivery", "delivery-de-comida", "comida"],
  bolo: ["confeitaria", "doceria", "padaria", "comida", "delivery"],
  doce: ["doceria", "confeitaria", "comida"],
  docinho: ["doceria", "confeitaria"],
  torta: ["confeitaria", "padaria", "comida"],
  salgado: ["salgaderia", "lanchonete", "restaurante", "comida", "delivery"],
  lanche: ["lanchonete", "hamburgueria", "comida", "delivery", "delivery-de-comida"],
  hamburguer: ["hamburgueria", "lanchonete", "comida", "delivery", "delivery-de-comida"],
  pizza: ["pizzaria", "restaurante", "comida", "delivery", "delivery-de-comida"],
  marmita: ["marmitaria", "restaurante", "comida", "delivery", "delivery-de-comida"],
  marmitex: ["marmitaria", "restaurante", "comida", "delivery", "delivery-de-comida"],
  almoco: ["restaurante", "marmitaria", "comida", "delivery"],
  jantar: ["restaurante", "comida", "delivery"],
  sushi: ["restaurante", "comida", "delivery", "delivery-de-comida"],
  acai: ["acaiteria", "lanchonete", "comida", "delivery"],
  sorvete: ["sorveteria", "comida", "delivery"],
  pao: ["padaria", "comida"],
  cafe: ["cafeteria", "padaria", "mercado"],
  arroz: ["mercado", "supermercado"],
  feijao: ["mercado", "supermercado"],
  macarrao: ["mercado", "supermercado"],
  cerveja: ["distribuidora-de-bebidas", "mercado", "supermercado", "delivery"],
  bebida: ["distribuidora-de-bebidas", "mercado", "delivery"],
  refrigerante: ["distribuidora-de-bebidas", "mercado", "supermercado"],
  carne: ["acougue", "mercado"],
  churrasco: ["acougue", "restaurante", "comida"],
  lavagem: ["lava-rapido", "estetica-automotiva"],
  polimento: ["estetica-automotiva", "lava-rapido"],
  moveis: ["loja-de-moveis"],
  sofa: ["loja-de-moveis"],
  presente: ["loja-de-presentes"],
  fisioterapia: ["fisioterapia", "clinica"],
  psicologo: ["psicologo", "clinica"],
  nutricionista: ["nutricionista", "clinica"],
  advogado: ["advogado"],
  contador: ["contador"],
  contabilidade: ["contador"],
  fotografo: ["fotografo"],
  buffet: ["buffet"],

  // Pets
  racao: ["racao", "pet-shop"],
  pet: ["pet-shop"],
  cachorro: ["pet-shop", "veterinario", "banho-e-tosa"],
  gato: ["pet-shop", "veterinario"],
  tosa: ["banho-e-tosa", "pet-shop"],
  veterinario: ["veterinario", "pet-shop"],

  // Moda e Vestuário
  camisa: ["camisa", "loja-de-roupas", "moda"],
  camiseta: ["camiseta", "camisa", "loja-de-roupas", "moda"],
  calca: ["loja-de-roupas", "moda"],
  vestido: ["vestido", "loja-de-roupas", "moda"],
  shorts: ["loja-de-roupas", "moda"],
  jaqueta: ["loja-de-roupas", "moda"],
  roupa: ["loja-de-roupas", "moda"],
  tenis: ["tenis", "calcados", "moda"],
  sapato: ["calcados", "moda"],
  sandalia: ["calcados", "moda"],
  oculos: ["otica", "moda"],

  // Saúde
  remedio: ["farmacia"],
  medicamento: ["farmacia"],
  vitamina: ["suplemento", "farmacia"],
  suplemento: ["suplemento", "farmacia", "academia"],
  dentista: ["dentista", "clinica"],
  personal: ["personal-trainer", "academia"],
  aula: ["aulas-particulares"],
  gas: ["agua-e-gas"],
  moveis: ["moveis", "loja-de-moveis"],

  // Outros varejos locais
  flor: ["floricultura"],
  buque: ["floricultura"],
  caderno: ["papelaria"],
  papelaria: ["papelaria"],
}

/** Frases compostas que ativam intenções locais mesmo quando palavras isoladas são genéricas */
const PHRASE_TO_INTENT_SLUGS: { pattern: RegExp; slugs: string[] }[] = [
  { pattern: /\btroca\s+de\s+oleo\b/, slugs: ["troca-de-oleo", "oficina-mecanica", "mecanica", "mecanico", "oficina", "auto-center"] },
  { pattern: /\bcorte\s+de\s+cabelo\b/, slugs: ["corte-de-cabelo", "barbearia", "salao-de-beleza"] },
  { pattern: /\bconserto\s+de\s+celular\b/, slugs: ["conserto-de-celular", "assistencia-tecnica"] },
  { pattern: /\bar\s+condicionado\b/, slugs: ["ar-condicionado", "instalacao-de-ar-condicionado", "refrigeracao"] },
  { pattern: /\bbanho\s+e\s+tosa\b/, slugs: ["banho-e-tosa", "pet-shop"] },
  { pattern: /\bpet\s*shop\b/, slugs: ["pet-shop"] },
  { pattern: /\bauto\s*center\b/, slugs: ["auto-center", "oficina-mecanica", "mecanica"] },
  { pattern: /\bauto\s*eletrica\b/, slugs: ["autoeletrica", "oficina-mecanica"] },
  { pattern: /\bmaterial\s+de\s+construcao\b/, slugs: ["materiais-de-construcao"] },
  { pattern: /\bagua\s+e\s+gas\b/, slugs: ["agua-e-gas"] },
  { pattern: /\bpersonal\s+trainer\b/, slugs: ["personal-trainer", "academia"] },
  { pattern: /\baula[s]?\s+particular(es)?\b/, slugs: ["aulas-particulares"] },
]

function normalizeForIntentMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Extrai intenções amplas de SEO/GEO local a partir de textos do catálogo
 * (nome, descrição, categoria, tags). Ex: "Troca de Óleo" -> Oficina Mecânica,
 * Mecânica, Mecânico, Oficina, Auto Center.
 */
export function extractRelatedSeoIntents(
  ...sources: Array<string | string[] | null | undefined>
): SeoIntentEntry[] {
  const combined = sources
    .flatMap((s) => (Array.isArray(s) ? s : [s]))
    .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    .join(" ")

  if (!combined) return []

  const normalized = normalizeForIntentMatch(combined)
  if (!normalized) return []

  const foundSlugs = new Set<string>()

  for (const { pattern, slugs } of PHRASE_TO_INTENT_SLUGS) {
    if (pattern.test(normalized)) {
      for (const slug of slugs) foundSlugs.add(slug)
    }
  }

  const tokens = normalized.split(" ")
  for (const token of tokens) {
    if (token.length < 3) continue
    const direct = TOKEN_TO_INTENT_SLUGS[token]
    if (direct) {
      for (const slug of direct) foundSlugs.add(slug)
      continue
    }
    // Plural simples em PT-BR (ex: freios -> freio, bolos -> bolo, camisas -> camisa)
    if (token.endsWith("s") && token.length > 4) {
      const singular = token.slice(0, -1)
      const fromSingular = TOKEN_TO_INTENT_SLUGS[singular]
      if (fromSingular) {
        for (const slug of fromSingular) foundSlugs.add(slug)
      }
    }
  }

  const entries: SeoIntentEntry[] = []
  for (const slug of foundSlugs) {
    const label = SEO_INTENT_LABELS[slug]
    if (label) entries.push({ slug, label })
  }
  return entries
}

/**
 * Mapeamento de intenções / categorias para subtipos Schema.org de LocalBusiness.
 * Aumenta a precisão de entidade local no Google e em mecanismos de IA (GEO).
 */
const INTENT_TO_SCHEMA_BUSINESS_TYPE: Record<string, string> = {
  "eletricista": "Electrician",
  "manutencao-eletrica": "Electrician",
  "encanador": "Plumber",
  "desentupidora": "Plumber",
  "chaveiro": "Locksmith",
  "ar-condicionado": "HVACBusiness",
  "instalacao-de-ar-condicionado": "HVACBusiness",
  "refrigeracao": "HVACBusiness",
  "pintor": "HousePainter",
  "pedreiro": "GeneralContractor",
  "oficina-mecanica": "AutoRepair",
  "mecanica": "AutoRepair",
  "mecanico": "AutoRepair",
  "oficina": "AutoRepair",
  "auto-center": "AutoRepair",
  "troca-de-oleo": "AutoRepair",
  "alinhamento-e-balanceamento": "AutoRepair",
  "borracharia": "TireShop",
  "autoeletrica": "AutoRepair",
  "autopecas": "AutoPartsStore",
  "funilaria": "AutoBodyShop",
  "lava-rapido": "AutoWash",
  "estetica-automotiva": "AutoWash",
  "barbearia": "BarberShop",
  "corte-de-cabelo": "HairSalon",
  "salao-de-beleza": "HairSalon",
  "estetica": "BeautySalon",
  "manicure": "NailSalon",
  "restaurante": "Restaurant",
  "pizzaria": "Restaurant",
  "hamburgueria": "FastFoodRestaurant",
  "lanchonete": "FastFoodRestaurant",
  "marmitaria": "Restaurant",
  "padaria": "Bakery",
  "confeitaria": "Bakery",
  "doceria": "Bakery",
  "cafeteria": "CafeOrCoffeeShop",
  "sorveteria": "IceCreamShop",
  "acaiteria": "IceCreamShop",
  "mercado": "GroceryStore",
  "supermercado": "GroceryStore",
  "distribuidora-de-bebidas": "LiquorStore",
  "farmacia": "Pharmacy",
  "dentista": "Dentist",
  "clinica": "MedicalClinic",
  "fisioterapia": "Physiotherapy",
  "academia": "HealthClub",
  "pet-shop": "PetStore",
  "banho-e-tosa": "PetStore",
  "veterinario": "VeterinaryCare",
  "clinica-veterinaria": "VeterinaryCare",
  "loja-de-roupas": "ClothingStore",
  "moda": "ClothingStore",
  "camisa": "ClothingStore",
  "camiseta": "ClothingStore",
  "vestido": "ClothingStore",
  "calcados": "ShoeStore",
  "tenis": "ShoeStore",
  "loja-de-moveis": "FurnitureStore",
  "moveis": "FurnitureStore",
  "materiais-de-construcao": "HardwareStore",
  "loja-de-celulares": "MobilePhoneStore",
  "celular": "MobilePhoneStore",
  "assistencia-tecnica": "ElectronicsStore",
  "conserto-de-celular": "MobilePhoneStore",
  "informatica": "ComputerStore",
  "floricultura": "Florist",
  "advogado": "LegalService",
  "contador": "AccountingService",
}

export function resolveSchemaBusinessType(
  ...sources: Array<string | string[] | null | undefined>
): string {
  const intents = extractRelatedSeoIntents(...sources)
  for (const intent of intents) {
    const schemaType = INTENT_TO_SCHEMA_BUSINESS_TYPE[intent.slug]
    if (schemaType) return schemaType
  }
  return "LocalBusiness"
}

export interface LocalSeoFaqItem {
  question: string
  answer: string
}

/**
 * Gera FAQs estruturadas para páginas locais/nacionais de exploração e intenção.
 * Melhora Rich Snippets (FAQPage) e citações diretas em buscas generativas (GEO).
 */
export function buildLocalSeoFaq({
  term,
  locationLabel,
  isNational = false,
  itemCount = 0,
}: {
  term: string
  locationLabel: string
  isNational?: boolean
  itemCount?: number
}): LocalSeoFaqItem[] {
  const scopeText = isNational ? "em todo o Brasil" : `em ${locationLabel}`
  const countText = itemCount > 0
    ? `Atualmente você encontra ${itemCount} ${itemCount === 1 ? "opção disponível" : "opções disponíveis"}`
    : "Você encontra lojas, profissionais e ofertas atualizadas"

  return [
    {
      question: `Onde encontrar ${term.toLowerCase()} ${scopeText}?`,
      answer: `${countText} de ${term.toLowerCase()} ${scopeText} na Dudit. Compare preços, avaliações, distância e compre ou agende diretamente com o vendedor ou prestador.`,
    },
    {
      question: `Como contratar ou comprar ${term.toLowerCase()} perto de mim pela Dudit?`,
      answer: `Basta escolher a loja, produto ou serviço desejado ${scopeText}, conferir se há retirada local, entrega rápida ou atendimento a domicílio, e finalizar direto pelo catálogo ou WhatsApp com 0% de comissão de marketplace.`,
    },
    {
      question: `Sou vendedor ou prestador de ${term.toLowerCase()} ${scopeText}, como aparecer aqui?`,
      answer: `Você pode criar sua vitrine gratuita na Dudit, cadastrar seus produtos ou serviços com endereço e área de atendimento, e passar a aparecer nas buscas locais ${scopeText} sem pagar comissão por venda.`,
    },
  ]
}
