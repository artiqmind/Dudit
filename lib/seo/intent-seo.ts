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
}

/** Principais intenções locais exibidas na malha de links internos SSR das páginas de cidade */
export const LOCAL_EXPLORE_FEATURED_INTENTS: SeoIntentEntry[] = [
  { slug: "comida", label: "Comida" },
  { slug: "delivery", label: "Delivery" },
  { slug: "restaurante", label: "Restaurantes" },
  { slug: "lanchonete", label: "Lanchonetes" },
  { slug: "pizzaria", label: "Pizzarias" },
  { slug: "marmitaria", label: "Marmitarias" },
  { slug: "padaria", label: "Padarias" },
  { slug: "mercado", label: "Mercados" },
  { slug: "oficina-mecanica", label: "Oficinas Mecânicas" },
  { slug: "mecanico", label: "Mecânicos" },
  { slug: "borracharia", label: "Borracharias" },
  { slug: "pet-shop", label: "Pet Shops" },
  { slug: "barbearia", label: "Barbearias" },
  { slug: "salao-de-beleza", label: "Salões de Beleza" },
  { slug: "loja-de-roupas", label: "Lojas de Roupas" },
  { slug: "eletricista", label: "Eletricistas" },
  { slug: "encanador", label: "Encanadores" },
  { slug: "assistencia-tecnica", label: "Assistência Técnica" },
  { slug: "farmacia", label: "Farmácias" },
  { slug: "materiais-de-construcao", label: "Materiais de Construção" },
]

/**
 * Tokens/termos encontrados em nomes, descrições, tags ou categorias ->
 * slugs de intenção local amplos que fazem sentido para SEO/GEO.
 */
const TOKEN_TO_INTENT_SLUGS: Record<string, string[]> = {
  // Automotivo / Mecânica / Oficina
  oleo: ["oficina-mecanica", "mecanica", "mecanico", "oficina", "auto-center"],
  motor: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  freio: ["oficina-mecanica", "mecanica", "mecanico", "oficina", "auto-center"],
  pastilha: ["oficina-mecanica", "mecanica", "oficina", "autopecas"],
  amortecedor: ["oficina-mecanica", "mecanica", "oficina", "auto-center"],
  suspensao: ["oficina-mecanica", "mecanica", "oficina", "auto-center"],
  embreagem: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  alinhamento: ["oficina-mecanica", "auto-center", "mecanica", "oficina"],
  balanceamento: ["oficina-mecanica", "auto-center", "borracharia"],
  revisao: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  injecao: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  mecanico: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  mecanica: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  oficina: ["oficina-mecanica", "mecanica", "mecanico", "oficina"],
  automotivo: ["oficina-mecanica", "mecanica", "oficina", "autopecas"],
  pneu: ["borracharia", "auto-center", "oficina-mecanica"],
  pneus: ["borracharia", "auto-center", "oficina-mecanica"],
  borracharia: ["borracharia", "auto-center"],
  bateria: ["autoeletrica", "auto-center", "oficina-mecanica"],
  alternador: ["autoeletrica", "oficina-mecanica"],
  funilaria: ["funilaria", "oficina"],
  martelinho: ["funilaria", "oficina"],

  // Casa, Elétrica, Hidráulica e Reformas
  chuveiro: ["eletricista"],
  tomada: ["eletricista"],
  disjuntor: ["eletricista"],
  eletricista: ["eletricista"],
  eletrica: ["eletricista"],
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
  celular: ["assistencia-tecnica", "informatica"],
  smartphone: ["assistencia-tecnica", "informatica"],
  iphone: ["assistencia-tecnica", "informatica"],
  tela: ["assistencia-tecnica"],
  notebook: ["informatica", "assistencia-tecnica"],
  computador: ["informatica", "assistencia-tecnica"],
  formatacao: ["informatica", "assistencia-tecnica"],

  // Beleza e Estética
  barba: ["barbearia"],
  barbeiro: ["barbearia"],
  barbearia: ["barbearia"],
  degrade: ["barbearia", "salao-de-beleza"],
  corte: ["barbearia", "salao-de-beleza"],
  cabelo: ["salao-de-beleza", "barbearia"],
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
  racao: ["pet-shop"],
  pet: ["pet-shop"],
  cachorro: ["pet-shop", "veterinario", "banho-e-tosa"],
  gato: ["pet-shop", "veterinario"],
  tosa: ["banho-e-tosa", "pet-shop"],
  veterinario: ["veterinario", "pet-shop"],

  // Moda e Vestuário
  camisa: ["loja-de-roupas", "moda"],
  camiseta: ["loja-de-roupas", "moda"],
  calca: ["loja-de-roupas", "moda"],
  vestido: ["loja-de-roupas", "moda"],
  shorts: ["loja-de-roupas", "moda"],
  jaqueta: ["loja-de-roupas", "moda"],
  roupa: ["loja-de-roupas", "moda"],
  tenis: ["calcados", "moda"],
  sapato: ["calcados", "moda"],
  sandalia: ["calcados", "moda"],
  oculos: ["otica", "moda"],

  // Saúde
  remedio: ["farmacia"],
  medicamento: ["farmacia"],
  vitamina: ["farmacia"],
  suplemento: ["farmacia", "academia"],
  dentista: ["dentista", "clinica"],
  fisioterapia: ["clinica"],
  psicologo: ["clinica"],
  nutricionista: ["clinica"],
  personal: ["academia"],

  // Outros varejos locais
  flor: ["floricultura"],
  buque: ["floricultura"],
  caderno: ["papelaria"],
  papelaria: ["papelaria"],
}

/** Frases compostas que ativam intenções locais mesmo quando palavras isoladas são genéricas */
const PHRASE_TO_INTENT_SLUGS: { pattern: RegExp; slugs: string[] }[] = [
  { pattern: /\btroca\s+de\s+oleo\b/, slugs: ["oficina-mecanica", "mecanica", "mecanico", "oficina", "auto-center"] },
  { pattern: /\bar\s+condicionado\b/, slugs: ["ar-condicionado", "refrigeracao"] },
  { pattern: /\bbanho\s+e\s+tosa\b/, slugs: ["banho-e-tosa", "pet-shop"] },
  { pattern: /\bpet\s*shop\b/, slugs: ["pet-shop"] },
  { pattern: /\bauto\s*center\b/, slugs: ["auto-center", "oficina-mecanica", "mecanica"] },
  { pattern: /\bauto\s*eletrica\b/, slugs: ["autoeletrica", "oficina-mecanica"] },
  { pattern: /\bmaterial\s+de\s+construcao\b/, slugs: ["materiais-de-construcao"] },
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
