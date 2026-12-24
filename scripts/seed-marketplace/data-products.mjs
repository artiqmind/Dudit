import { MP, IMG, videoPick } from "./config.mjs"

const cs = IMG.produto("Casa-e-utilidades")
const ct = IMG.produto("Construcao-e-ferramentas")
const cm = IMG.produto("Moda-e-beleza")
const ctec = IMG.produto("Tecnologia-e-eletronicos")
const cauto = IMG.produto("Auto-e-moto")
const calim = IMG.produto("Alimentacao")
const cpets = IMG.produto("Pets")
const csaude = IMG.produto("Saude-e-bem-estar")
const cesp = IMG.produto("Construcao-e-ferramentas")

export const ERP_PRODUCT_CATS = {
  dudit: ["Casa e Construção", "Moda e Acessórios", "Beleza e Cuidados", "Tecnologia", "Pets", "Alimentação"],
  jonas: ["Tecnologia", "Acessórios", "Automotivo", "Casa Inteligente"],
  aroma: ["Aromaterapia e Bem-estar", "Cosméticos Naturais", "Casa e Decoração"],
  techfix: ["Periféricos e Acessórios", "Componentes", "Acessórios para Celular"],
  atelier: ["Vestuário Feminino", "Acessórios Artesanais", "Calçados"],
}

export const ERP_SERVICE_CATS = {
  dudit: ["Reformas e Manutenção", "Assistência Técnica", "Aulas e Consultorias", "Consultoria de Ambientes"],
  jonas: ["Assistência Técnica", "Aulas e Consultorias", "Automotivo"],
  aroma: ["Massoterapia e Estética", "Consultorias de Bem-estar"],
  techfix: ["Assistência Técnica", "Instalação e Configuração"],
  atelier: ["Costura e Ajustes", "Consultoria de Moda"],
}

export const BRANDS = {
  dudit: ["Dudit Wear", "Sprint Runner", "Casa & Cia", "Lumina"],
  jonas: ["TechOne", "VoltMax", "CasaSmart", "GameOn"],
  aroma: ["Essência Pura", "Botânica Viva"],
  techfix: ["FixParts", "PowerLink"],
  atelier: ["Bella Atelier", "Fio Nobre"],
}

export const SUPPLIERS = [
  { key: "dudit:distribuidora-central", partner: "dudit", name: "Distribuidora Central SP Ltda", email: "contato@central-distribuidora.com.br", phone: "+551733221100", cnpj: "12345678000199", store: "dudit" },
  { key: "dudit:importadora-lumina", partner: "dudit", name: "Importadora Lumina Ltda", email: "vendas@importadora-lumina.com.br", phone: "+551133445566", cnpj: "98765432000188", store: "dudit-outlet" },
  { key: "jonas:techone", partner: "jonas", name: "TechOne Distribuição de Eletrônicos", email: "pedidos@techone-distribuidora.com.br", phone: "+551133557799", cnpj: "23456789000177", store: "jonas" },
  { key: "jonas:autoparts", partner: "jonas", name: "AutoParts Brasil Ltda", email: "comercial@autoparts-brasil.com.br", phone: "+551144668800", cnpj: "34567890000166", store: "jonas-auto" },
  { key: "aroma:essencias", partner: "aroma", name: "Casa das Essências Ltda", email: "atendimento@casadasessencias.com.br", phone: "+551933224455", cnpj: "45678901000155", store: "aroma" },
  { key: "techfix:fixparts", partner: "techfix", name: "FixParts Distribuidora", email: "vendas@fixparts.com.br", phone: "+554132214400", cnpj: "56789012000144", store: "techfix" },
  { key: "atelier:fionobre", partner: "atelier", name: "Fio Nobre Tecidos Naturais", email: "pedidos@fionobre.com.br", phone: "+553132215511", cnpj: "67890123000133", store: "atelier" },
]

/** Produtos: existentes (CSA-*) entram por SKU e novos têm id determinístico. */
export const PRODUCTS = [
  // ── Produtos já existentes da Dudit (atualizados) ──
  {
    sku: "CSA-001", partner: "dudit", store: "dudit", pcat: "Casa e Construção", mcat: MP.construcao, brand: "Casa & Cia",
    name: "Cimento CP-II 50kg", price: 39.9, cost: 27.5, stock: 100, min_stock: 20, unit: "SC", promo: null,
    tags: ["construção", "cimento", "obra"], images: [ct],
    desc: "Cimento Portland CP-II classe de resistência 32. Ideal para obras residenciais e comerciais.",
    dims: { weight_gross: 50.5, weight_net: 50, width: 40, height: 14, length: 60, preparation_days: 1 },
    specs: { Marca: "Casa & Cia", Peso: "50 kg", Classe: "CP-II 32" },
  },
  {
    sku: "CSA-002", partner: "dudit", store: "dudit", pcat: "Casa e Construção", mcat: MP.construcao, brand: "Casa & Cia",
    name: "Tinta Acrílica Branca Fosca 18L", price: 289.9, cost: 210, stock: 18, min_stock: 5, unit: "L", promo: 269.9,
    tags: ["pintura", "tinta", "acabamento"], images: [ct], video: { provider: "youtube", duration: 28 },
    desc: "Tinta acrílica premium para paredes internas e externas, alto poder de cobertura e baixo odor.",
    dims: { weight_gross: 21, weight_net: 20, width: 30, height: 38, length: 30, preparation_days: 1 },
    specs: { Marca: "Casa & Cia", Rendimento: "até 220 m²", Acabamento: "Fosco", Volume: "18 L" },
  },
  {
    sku: "CSA-003", partner: "dudit", store: "dudit", pcat: "Casa e Construção", mcat: MP.casa, brand: "Casa & Cia",
    name: "Jogo de Panelas Antiaderente 5 Peças", price: 299.9, cost: 180, stock: 15, min_stock: 4, unit: "UN", promo: null,
    tags: ["cozinha", "panelas", "casa"], images: [cs], video: { provider: "youtube", duration: 32 },
    desc: "Conjunto de panelas com revestimento antiaderente e cabos de baquelite.",
    dims: { weight_gross: 4.8, weight_net: 4.3, width: 35, height: 22, length: 45, preparation_days: 2 },
    variants: [
      { name: "5 peças - Preta", type: "Cor", value: "Preta", sku: "CSA-003-V1", adj: 0, stock: 10, options: { Cor: "Preta", Peças: "5" } },
      { name: "5 peças - Vermelha", type: "Cor", value: "Vermelha", sku: "CSA-003-V2", adj: 20, stock: 5, options: { Cor: "Vermelha", Peças: "5" } },
    ],
    addons: [{ id: "panelas-embalagem", name: "Embalagem para presente", required: false, min_quantity: 0, max_quantity: 1, options: [{ id: "embalagem-g", name: "Embalagem com laço", price: 12.9 }] }],
    specs: { Marca: "Casa & Cia", Peças: "5", Material: "Alumínio com revestimento antiaderente" },
  },
  {
    sku: "CSA-004", partner: "dudit", store: "dudit", pcat: "Casa e Construção", mcat: MP.casa, brand: "Casa & Cia",
    name: "Prateleira de Madeira 80cm", price: 89.9, cost: 52, stock: 25, min_stock: 6, unit: "UN", promo: null,
    tags: ["prateleira", "organização", "madeira"], images: [cs],
    desc: "Prateleira em MDF com acabamento amadeirado e suportes inclusos.",
    dims: { weight_gross: 3.2, weight_net: 3, width: 82, height: 5, length: 20, preparation_days: 2 },
    variants: [
      { name: "80cm - Madeira", type: "Cor", value: "Madeira", sku: "CSA-004-V1", adj: 0, stock: 15, options: { Cor: "Madeira", Tamanho: "80cm" } },
      { name: "80cm - Branca", type: "Cor", value: "Branca", sku: "CSA-004-V2", adj: 15, stock: 10, options: { Cor: "Branca", Tamanho: "80cm" } },
    ],
    specs: { Marca: "Casa & Cia", Largura: "80 cm", Material: "MDF" },
  },
  {
    sku: "CSA-005", partner: "dudit", store: "dudit", pcat: "Tecnologia", mcat: MP.tech, brand: "Lumina",
    name: "Lâmpada LED 9W Branca (E27)", price: 12.9, cost: 6.5, stock: 120, min_stock: 20, unit: "UN", promo: 9.9,
    tags: ["led", "iluminação", "economia"], images: [ctec],
    desc: "Lâmpada LED bivolt de baixo consumo, soquete E27, luz branca 6500K.",
    dims: { weight_gross: 0.12, weight_net: 0.1, width: 6, height: 12, length: 6, preparation_days: 1 },
    specs: { Marca: "Lumina", Potência: "9W", Soquete: "E27", Temperatura: "6500K" },
  },
  {
    sku: "CSA-006", partner: "dudit", store: "dudit", pcat: "Casa e Construção", mcat: MP.construcao, brand: "Casa & Cia",
    name: "Torneira de Cozinha com Filtro", price: 179.9, cost: 110, stock: 15, min_stock: 4, unit: "UN", promo: null,
    tags: ["torneira", "cozinha", "filtro"], images: [cs], video: { provider: "vimeo", duration: 24 },
    desc: "Torneira em aço inox com filtro integrado e bica móvel.",
    dims: { weight_gross: 1.9, weight_net: 1.7, width: 22, height: 8, length: 36, preparation_days: 2 },
    specs: { Marca: "Casa & Cia", Material: "Aço inox", Torneira: "Bica móvel" },
  },

  // ── Novos produtos Dudit / Dudit Outlet ──
  {
    sku: "DUD-KIT-001", partner: "dudit", store: "dudit", pcat: "Casa e Construção", mcat: MP.casa, brand: "Casa & Cia",
    name: "Kit Churrasco Inox 7 Peças", price: 189.9, cost: 112, stock: 20, min_stock: 5, unit: "KIT", promo: 159.9,
    tags: ["churrasco", "kit", "inox"], images: [cs], video: { provider: "youtube", duration: 36 },
    desc: "Kit completo de churrasco em aço inox com faca, garfo, pegador, escova e tábua.",
    dims: { weight_gross: 2.4, weight_net: 2.1, width: 28, height: 8, length: 46, preparation_days: 2 },
    addons: [{ id: "churrasco-avental", name: "Avental personalizado", required: false, min_quantity: 0, max_quantity: 1, options: [{ id: "avental-preto", name: "Avental preto", price: 39.9 }, { id: "avental-bordo", name: "Avental bordô", price: 39.9 }] }],
    specs: { Marca: "Casa & Cia", Peças: "7", Material: "Aço inox" },
  },
  {
    sku: "DUD-MODA-001", partner: "dudit", store: "dudit", pcat: "Moda e Acessórios", mcat: MP.moda, brand: "Dudit Wear",
    name: "Camiseta Dudit Dry Fit", price: 79.9, cost: 38, stock: 42, min_stock: 8, unit: "UN", promo: null,
    tags: ["camiseta", "dry fit", "esporte"], images: [cm], video: { provider: "youtube", duration: 22 },
    desc: "Camiseta esportiva Dry Fit com proteção UV e tecido respirável.",
    dims: { weight_gross: 0.22, weight_net: 0.18, width: 24, height: 3, length: 32, preparation_days: 1 },
    variants: [
      { name: "P - Preta", type: "Tamanho", value: "P", sku: "DUD-MODA-001-P", adj: 0, stock: 10, options: { Tamanho: "P", Cor: "Preta" } },
      { name: "M - Preta", type: "Tamanho", value: "M", sku: "DUD-MODA-001-M", adj: 0, stock: 12, options: { Tamanho: "M", Cor: "Preta" } },
      { name: "G - Preta", type: "Tamanho", value: "G", sku: "DUD-MODA-001-G", adj: 0, stock: 10, options: { Tamanho: "G", Cor: "Preta" } },
      { name: "GG - Preta", type: "Tamanho", value: "GG", sku: "DUD-MODA-001-GG", adj: 5, stock: 10, options: { Tamanho: "GG", Cor: "Preta" } },
    ],
    addons: [{ id: "camiseta-nome", name: "Personalização de nome", required: false, min_quantity: 0, max_quantity: 1, options: [{ id: "nome-frente", name: "Nome na frente", price: 15 }, { id: "nome-costas", name: "Nome nas costas", price: 20 }] }],
    specs: { Marca: "Dudit Wear", Tecido: "Poliéster Dry Fit", Proteção: "UV 50+" },
  },
  {
    sku: "DUD-MODA-002", partner: "dudit", store: "dudit-outlet", pcat: "Moda e Acessórios", mcat: MP.esporte, brand: "Sprint Runner",
    name: "Tênis Sprint Runner Corrida", price: 349.9, cost: 205, stock: 26, min_stock: 6, unit: "PAR", promo: 299.9,
    tags: ["tênis", "corrida", "sprint"], images: [cm], video: { provider: "vimeo", duration: 41 },
    desc: "Tênis de corrida com amortecimento em EVA e cabedal respirável.",
    dims: { weight_gross: 0.85, weight_net: 0.72, width: 22, height: 12, length: 34, preparation_days: 2 },
    variants: [
      { name: "38", type: "Tamanho", value: "38", sku: "DUD-MODA-002-38", adj: 0, stock: 5, options: { Tamanho: "38" } },
      { name: "39", type: "Tamanho", value: "39", sku: "DUD-MODA-002-39", adj: 0, stock: 6, options: { Tamanho: "39" } },
      { name: "40", type: "Tamanho", value: "40", sku: "DUD-MODA-002-40", adj: 0, stock: 6, options: { Tamanho: "40" } },
      { name: "41", type: "Tamanho", value: "41", sku: "DUD-MODA-002-41", adj: 0, stock: 5, options: { Tamanho: "41" } },
      { name: "42", type: "Tamanho", value: "42", sku: "DUD-MODA-002-42", adj: 10, stock: 4, options: { Tamanho: "42" } },
    ],
    specs: { Marca: "Sprint Runner", Amortecimento: "EVA", Gênero: "Unissex" },
  },
  {
    sku: "DUD-BEL-001", partner: "dudit", store: "dudit", pcat: "Beleza e Cuidados", mcat: MP.beleza, brand: "Lumina",
    name: "Kit Skincare Facial Vitamina C", price: 129.9, cost: 72, stock: 30, min_stock: 6, unit: "KIT", promo: null,
    tags: ["skincare", "vitamina c", "facial"], images: [cm], video: { provider: "vimeo", duration: 18 },
    desc: "Kit com sérum de vitamina C, hidratante facial e protetor solar FPS 50.",
    dims: { weight_gross: 0.55, weight_net: 0.48, width: 18, height: 8, length: 22, preparation_days: 1 },
    addons: [{ id: "skincare-necessaire", name: "Necessaire exclusiva", required: false, min_quantity: 0, max_quantity: 1, options: [{ id: "necessaire-bege", name: "Necessaire bege", price: 19.9 }] }],
    specs: { Marca: "Lumina", Itens: "3", "Tipo de pele": "Todas" },
  },
  {
    sku: "DUD-PET-001", partner: "dudit", store: "dudit", pcat: "Pets", mcat: MP.pets, brand: "Casa & Cia",
    name: "Cama Pet Acolchoada M", price: 99.9, cost: 58, stock: 22, min_stock: 5, unit: "UN", promo: null,
    tags: ["pet", "cama", "conforto"], images: [cpets],
    desc: "Cama pet acolchoada com tecido macio e base antiderrapante.",
    dims: { weight_gross: 1.1, weight_net: 0.95, width: 50, height: 15, length: 60, preparation_days: 2 },
    variants: [
      { name: "M - Cinza", type: "Tamanho", value: "M", sku: "DUD-PET-001-M", adj: 0, stock: 12, options: { Tamanho: "M", Cor: "Cinza" } },
      { name: "G - Bege", type: "Tamanho", value: "G", sku: "DUD-PET-001-G", adj: 35, stock: 10, options: { Tamanho: "G", Cor: "Bege" } },
    ],
    specs: { Marca: "Casa & Cia", Tamanho: "M (60x50cm)", Lavável: "Sim" },
  },
  {
    sku: "DUD-ALIM-001", partner: "dudit", store: "dudit-outlet", pcat: "Alimentação", mcat: MP.alimentacao, brand: "Lumina",
    name: "Cesta de Cafés Especiais 3 Unidades", price: 119.9, cost: 68, stock: 18, min_stock: 4, unit: "KIT", promo: 109.9,
    tags: ["café", "cesta", "presente"], images: [calim], video: { provider: "youtube", duration: 27 },
    desc: "Cesta com três cafés especiais torrados em grãos (250g cada) de origens brasileiras.",
    dims: { weight_gross: 1.2, weight_net: 1.1, width: 25, height: 14, length: 34, preparation_days: 3 },
    specs: { Conteúdo: "3 x 250g", Torra: "Média", Origem: "Cerrado, Mantiqueira e Caparaó" },
  },
  {
    sku: "DUD-TECH-001", partner: "dudit", store: "dudit", pcat: "Tecnologia", mcat: MP.tech, brand: "Lumina",
    name: "Fone Bluetooth Dudit Sound", price: 159.9, cost: 88, stock: 35, min_stock: 8, unit: "UN", promo: 139.9,
    tags: ["fone", "bluetooth", "áudio"], images: [ctec], video: { provider: "youtube", duration: 34 },
    desc: "Fone de ouvido Bluetooth 5.3 com cancelamento de ruído e 30h de bateria.",
    dims: { weight_gross: 0.32, weight_net: 0.25, width: 18, height: 8, length: 20, preparation_days: 1 },
    variants: [
      { name: "Preto", type: "Cor", value: "Preto", sku: "DUD-TECH-001-PR", adj: 0, stock: 20, options: { Cor: "Preto" } },
      { name: "Branco", type: "Cor", value: "Branco", sku: "DUD-TECH-001-BR", adj: 0, stock: 15, options: { Cor: "Branco" } },
    ],
    specs: { Marca: "Lumina", Bluetooth: "5.3", Bateria: "30 horas", ANC: "Sim" },
  },

  // ── Jonas ──
  {
    sku: "JNS-TECH-001", partner: "jonas", store: "jonas", pcat: "Tecnologia", mcat: MP.tech, brand: "TechOne",
    name: "Notebook Ultra 14 16GB SSD 512GB", price: 3899.9, cost: 3150, stock: 6, min_stock: 2, unit: "UN", promo: 3599.9,
    tags: ["notebook", "ultra", "ssd"], images: [ctec], video: { provider: "youtube", duration: 48 },
    desc: "Notebook ultrafino com processador de última geração, 16GB de RAM e SSD NVMe de 512GB.",
    dims: { weight_gross: 2.1, weight_net: 1.6, width: 33, height: 5, length: 24, preparation_days: 2 },
    addons: [
      { id: "notebook-garantia", name: "Garantia estendida", required: false, min_quantity: 0, max_quantity: 1, options: [{ id: "garantia-12", name: "+12 meses", price: 249.9 }] },
      { id: "notebook-mouse", name: "Acessórios", required: false, min_quantity: 0, max_quantity: 2, options: [{ id: "mouse-sem-fio", name: "Mouse sem fio", price: 89.9 }, { id: "mochila", name: "Mochila para notebook", price: 129.9 }] },
    ],
    specs: { Marca: "TechOne", Memória: "16GB", Armazenamento: "SSD 512GB", Tela: "14 polegadas Full HD" },
  },
  {
    sku: "JNS-TECH-002", partner: "jonas", store: "jonas", pcat: "Tecnologia", mcat: MP.tech, brand: "VoltMax",
    name: "Smartphone X Pro 128GB", price: 2199.9, cost: 1750, stock: 12, min_stock: 3, unit: "UN", promo: null,
    tags: ["smartphone", "celular", "x pro"], images: [ctec], video: { provider: "vimeo", duration: 38 },
    desc: "Smartphone com tela AMOLED 6.7\", câmera tripla 108MP e bateria de 5000mAh.",
    dims: { weight_gross: 0.45, weight_net: 0.3, width: 12, height: 8, length: 19, preparation_days: 1 },
    variants: [
      { name: "128GB Azul", type: "Armazenamento", value: "128GB", sku: "JNS-TECH-002-128A", adj: 0, stock: 6, options: { Armazenamento: "128GB", Cor: "Azul" } },
      { name: "256GB Preto", type: "Armazenamento", value: "256GB", sku: "JNS-TECH-002-256P", adj: 300, stock: 6, options: { Armazenamento: "256GB", Cor: "Preto" } },
    ],
    specs: { Marca: "VoltMax", Tela: "6.7 AMOLED", Câmera: "108MP", Bateria: "5000mAh" },
  },
  {
    sku: "JNS-TECH-003", partner: "jonas", store: "jonas-auto", pcat: "Acessórios", mcat: MP.tech, brand: "GameOn",
    name: "Mouse Gamer RGB 7200DPI", price: 129.9, cost: 70, stock: 40, min_stock: 8, unit: "UN", promo: 99.9,
    tags: ["mouse", "gamer", "rgb"], images: [ctec],
    desc: "Mouse gamer com sensor óptico de 7200 DPI, iluminação RGB e 6 botões programáveis.",
    dims: { weight_gross: 0.18, weight_net: 0.14, width: 12, height: 7, length: 16, preparation_days: 1 },
    specs: { Marca: "GameOn", DPI: "7200", Iluminação: "RGB", Conexão: "USB" },
  },
  {
    sku: "JNS-AUTO-001", partner: "jonas", store: "jonas-auto", pcat: "Automotivo", mcat: MP.automotivo, brand: "VoltMax",
    name: "Central Multimídia Android 9\"", price: 899.9, cost: 610, stock: 14, min_stock: 3, unit: "UN", promo: 849.9,
    tags: ["central multimídia", "automotivo", "android"], images: [cauto], video: { provider: "youtube", duration: 44 },
    desc: "Central multimídia Android com tela de 9 polegadas, GPS, Bluetooth e espelhamento sem fio.",
    dims: { weight_gross: 1.35, weight_net: 1.05, width: 26, height: 12, length: 30, preparation_days: 2 },
    variants: [
      { name: "16GB", type: "Armazenamento", value: "16GB", sku: "JNS-AUTO-001-16", adj: 0, stock: 7, options: { Armazenamento: "16GB" } },
      { name: "32GB", type: "Armazenamento", value: "32GB", sku: "JNS-AUTO-001-32", adj: 150, stock: 7, options: { Armazenamento: "32GB" } },
    ],
    addons: [{ id: "central-camera", name: "Câmera de ré", required: false, min_quantity: 0, max_quantity: 1, options: [{ id: "camera-re", name: "Câmera de ré full HD", price: 149.9 }] }],
    specs: { Marca: "VoltMax", Tela: "9 polegadas", Sistema: "Android", GPS: "Integrado" },
  },
  {
    sku: "JNS-AUTO-002", partner: "jonas", store: "jonas-auto", pcat: "Automotivo", mcat: MP.automotivo, brand: "TechOne",
    name: "Kit Ferramentas Automotivas 120 Peças", price: 459.9, cost: 295, stock: 16, min_stock: 4, unit: "KIT", promo: null,
    tags: ["ferramentas", "automotivo", "kit"], images: [cauto],
    desc: "Maleta completa com 120 ferramentas cromadas para manutenção automotiva.",
    dims: { weight_gross: 3.6, weight_net: 3.2, width: 42, height: 10, length: 52, preparation_days: 2 },
    addons: [{ id: "ferramentas-maleta", name: "Maleta reforçada", required: false, min_quantity: 0, max_quantity: 1, options: [{ id: "maleta-metal", name: "Maleta em alumínio", price: 59.9 }] }],
    specs: { Marca: "TechOne", Peças: "120", Material: "Aço cromo-vanádio" },
  },
  {
    sku: "JNS-CASA-001", partner: "jonas", store: "jonas", pcat: "Casa Inteligente", mcat: MP.casa, brand: "CasaSmart",
    name: "Luminária Inteligente Wi-Fi RGB", price: 149.9, cost: 82, stock: 28, min_stock: 6, unit: "UN", promo: 129.9,
    tags: ["luminária", "smart home", "wifi"], images: [cs], video: { provider: "vimeo", duration: 26 },
    desc: "Luminária LED inteligente com controle por aplicativo, 16 milhões de cores e cenas programáveis.",
    dims: { weight_gross: 0.65, weight_net: 0.5, width: 16, height: 16, length: 26, preparation_days: 1 },
    specs: { Marca: "CasaSmart", Conexão: "Wi-Fi 2.4GHz", Cores: "16 milhões", Compatível: "Alexa e Google Home" },
  },

  // ── Aroma & Vida ──
  {
    sku: "ARO-001", partner: "aroma", store: "aroma", pcat: "Aromaterapia e Bem-estar", mcat: MP.beleza, brand: "Essência Pura",
    name: "Difusor de Aromas Ultrassônico 300ml", price: 189.9, cost: 108, stock: 24, min_stock: 5, unit: "UN", promo: 159.9,
    tags: ["difusor", "aromaterapia", "ultrassônico"], images: [csaude], video: { provider: "youtube", duration: 30 },
    desc: "Difusor ultrassônico de 300ml com 7 opções de luz ambiente e desligamento automático.",
    dims: { weight_gross: 0.62, weight_net: 0.48, width: 14, height: 18, length: 14, preparation_days: 2 },
    variants: [
      { name: "Madeira Clara", type: "Acabamento", value: "Madeira Clara", sku: "ARO-001-MC", adj: 0, stock: 14, options: { Acabamento: "Madeira Clara" } },
      { name: "Branco", type: "Acabamento", value: "Branco", sku: "ARO-001-BR", adj: 0, stock: 10, options: { Acabamento: "Branco" } },
    ],
    addons: [{ id: "difusor-oleo", name: "Óleo essencial para acompanhar", required: false, min_quantity: 0, max_quantity: 2, options: [{ id: "oleo-lavanda", name: "Lavanda 10ml", price: 39.9 }, { id: "oleo-eucalipto", name: "Eucalipto 10ml", price: 39.9 }, { id: "oleo-laranja", name: "Laranja doce 10ml", price: 34.9 }] }],
    specs: { Marca: "Essência Pura", Capacidade: "300ml", Cobertura: "até 30 m²", Luz: "7 cores" },
  },
  {
    sku: "ARO-002", partner: "aroma", store: "aroma", pcat: "Aromaterapia e Bem-estar", mcat: MP.saude, brand: "Botânica Viva",
    name: "Kit Óleos Essenciais Relax 3x10ml", price: 89.9, cost: 46, stock: 35, min_stock: 8, unit: "KIT", promo: null,
    tags: ["óleos essenciais", "relax", "kit"], images: [csaude],
    desc: "Trio de óleos essenciais puros: lavanda, camomila e gerânio para momentos de relaxamento.",
    dims: { weight_gross: 0.28, weight_net: 0.2, width: 12, height: 8, length: 16, preparation_days: 1 },
    specs: { Marca: "Botânica Viva", Conteúdo: "3 x 10ml", Origem: "100% natural" },
  },
  {
    sku: "ARO-003", partner: "aroma", store: "aroma", pcat: "Cosméticos Naturais", mcat: MP.beleza, brand: "Botânica Viva",
    name: "Vela Aromática Artesanal 200g", price: 59.9, cost: 28, stock: 48, min_stock: 10, unit: "UN", promo: null,
    tags: ["vela", "aromática", "artesanal"], images: [csaude], video: { provider: "youtube", duration: 20 },
    desc: "Vela de cera de soja com pavio de algodão e essência natural, queima por até 40 horas.",
    dims: { weight_gross: 0.36, weight_net: 0.3, width: 8, height: 10, length: 8, preparation_days: 1 },
    variants: [
      { name: "Lavanda", type: "Aroma", value: "Lavanda", sku: "ARO-003-LAV", adj: 0, stock: 16, options: { Aroma: "Lavanda" } },
      { name: "Capim Limão", type: "Aroma", value: "Capim Limão", sku: "ARO-003-CAP", adj: 0, stock: 16, options: { Aroma: "Capim Limão" } },
      { name: "Baunilha", type: "Aroma", value: "Baunilha", sku: "ARO-003-BAU", adj: 0, stock: 16, options: { Aroma: "Baunilha" } },
    ],
    specs: { Marca: "Botânica Viva", Peso: "200g", Cera: "Cera de soja", Queima: "até 40h" },
  },
  {
    sku: "ARO-004", partner: "aroma", store: "aroma", pcat: "Cosméticos Naturais", mcat: MP.beleza, brand: "Botânica Viva",
    name: "Sabonete Facial Argila Verde 120g", price: 42.9, cost: 19, stock: 50, min_stock: 10, unit: "UN", promo: 37.9,
    tags: ["sabonete", "argila verde", "facial"], images: [cm],
    desc: "Sabonete facial em barra com argila verde e óleos vegetais para pele oleosa.",
    dims: { weight_gross: 0.14, weight_net: 0.12, width: 7, height: 3, length: 9, preparation_days: 1 },
    specs: { Marca: "Botânica Viva", Peso: "120g", Indicado: "Pele oleosa" },
  },

  // ── TechFix Pro ──
  {
    sku: "TFX-001", partner: "techfix", store: "techfix", pcat: "Acessórios para Celular", mcat: MP.tech, brand: "FixParts",
    name: "Película 3D Vidro Temperado (combo 2un)", price: 39.9, cost: 12, stock: 80, min_stock: 15, unit: "KIT", promo: null,
    tags: ["película", "vidro temperado", "celular"], images: [ctec],
    desc: "Combo com duas películas de vidro temperado 3D com borda preta e aplicador incluso.",
    dims: { weight_gross: 0.08, weight_net: 0.05, width: 10, height: 2, length: 18, preparation_days: 1 },
    variants: [
      { name: "iPhone 14", type: "Modelo", value: "iPhone 14", sku: "TFX-001-IP14", adj: 0, stock: 20, options: { Modelo: "iPhone 14" } },
      { name: "iPhone 15", type: "Modelo", value: "iPhone 15", sku: "TFX-001-IP15", adj: 5, stock: 20, options: { Modelo: "iPhone 15" } },
      { name: "Galaxy S23", type: "Modelo", value: "Galaxy S23", sku: "TFX-001-S23", adj: 0, stock: 20, options: { Modelo: "Galaxy S23" } },
      { name: "Moto G84", type: "Modelo", value: "Moto G84", sku: "TFX-001-G84", adj: 0, stock: 20, options: { Modelo: "Moto G84" } },
    ],
    specs: { Marca: "FixParts", Material: "Vidro temperado", Unidades: "2" },
  },
  {
    sku: "TFX-002", partner: "techfix", store: "techfix", pcat: "Componentes", mcat: MP.tech, brand: "PowerLink",
    name: "Carregador Turbo GaN 65W USB-C", price: 129.9, cost: 68, stock: 42, min_stock: 8, unit: "UN", promo: 109.9,
    tags: ["carregador", "gan", "usb-c"], images: [ctec], video: { provider: "youtube", duration: 25 },
    desc: "Carregador GaN de 65W com duas portas USB-C e uma USB-A, compacto e bivolt.",
    dims: { weight_gross: 0.2, weight_net: 0.16, width: 7, height: 4, length: 11, preparation_days: 1 },
    addons: [{ id: "carregador-cabo", name: "Cabo extra", required: false, min_quantity: 0, max_quantity: 2, options: [{ id: "cabo-usbc-2m", name: "Cabo USB-C 2m trançado", price: 39.9 }, { id: "cabo-lightning", name: "Cabo Lightning 1m", price: 49.9 }] }],
    specs: { Marca: "PowerLink", Potência: "65W", Tecnologia: "GaN", Portas: "2x USB-C + 1x USB-A" },
  },
  {
    sku: "TFX-003", partner: "techfix", store: "techfix", pcat: "Componentes", mcat: MP.tech, brand: "FixParts",
    name: "SSD NVMe 1TB 3500MB/s", price: 449.9, cost: 310, stock: 18, min_stock: 4, unit: "UN", promo: 419.9,
    tags: ["ssd", "nvme", "1tb"], images: [ctec], video: { provider: "vimeo", duration: 33 },
    desc: "SSD NVMe PCIe Gen3 de 1TB com leitura sequencial de até 3500MB/s.",
    dims: { weight_gross: 0.06, weight_net: 0.04, width: 3, height: 1, length: 9, preparation_days: 1 },
    specs: { Marca: "FixParts", Capacidade: "1TB", Interface: "PCIe Gen3 x4", Leitura: "3500MB/s" },
  },
  {
    sku: "TFX-004", partner: "techfix", store: "techfix", pcat: "Periféricos e Acessórios", mcat: MP.tech, brand: "PowerLink",
    name: "Suporte Notebook Alumínio Articulado", price: 99.9, cost: 52, stock: 30, min_stock: 6, unit: "UN", promo: null,
    tags: ["suporte", "notebook", "ergonômico"], images: [ctec],
    desc: "Suporte articulado em alumínio para notebook de 11 a 17 polegadas, com ajuste de altura.",
    dims: { weight_gross: 0.95, weight_net: 0.82, width: 26, height: 6, length: 32, preparation_days: 1 },
    specs: { Marca: "PowerLink", Material: "Alumínio", Compatibilidade: "11 a 17 polegadas" },
  },

  // ── Atelier Bella ──
  {
    sku: "ATL-001", partner: "atelier", store: "atelier", pcat: "Vestuário Feminino", mcat: MP.moda, brand: "Bella Atelier",
    name: "Vestido Midi Linho Natural", price: 289.9, cost: 138, stock: 21, min_stock: 4, unit: "UN", promo: 249.9,
    tags: ["vestido", "linho", "midi"], images: [cm], video: { provider: "vimeo", duration: 29 },
    desc: "Vestido midi em linho natural com alças reguláveis e forro leve.",
    dims: { weight_gross: 0.34, weight_net: 0.28, width: 26, height: 5, length: 36, preparation_days: 3 },
    variants: [
      { name: "P - Natural", type: "Tamanho", value: "P", sku: "ATL-001-P", adj: 0, stock: 7, options: { Tamanho: "P", Cor: "Natural" } },
      { name: "M - Natural", type: "Tamanho", value: "M", sku: "ATL-001-M", adj: 0, stock: 7, options: { Tamanho: "M", Cor: "Natural" } },
      { name: "G - Natural", type: "Tamanho", value: "G", sku: "ATL-001-G", adj: 0, stock: 7, options: { Tamanho: "G", Cor: "Natural" } },
    ],
    addons: [{ id: "vestido-ajuste", name: "Ajuste sob medida", required: false, min_quantity: 0, max_quantity: 1, options: [{ id: "ajuste-barra", name: "Ajuste de barra", price: 30 }, { id: "ajuste-cintura", name: "Ajuste de cintura", price: 45 }] }],
    specs: { Marca: "Bella Atelier", Tecido: "Linho natural", Comprimento: "Midi" },
  },
  {
    sku: "ATL-002", partner: "atelier", store: "atelier", pcat: "Acessórios Artesanais", mcat: MP.moda, brand: "Fio Nobre",
    name: "Bolsa Artesanal Couro Ecológico", price: 199.9, cost: 92, stock: 15, min_stock: 3, unit: "UN", promo: null,
    tags: ["bolsa", "artesanal", "couro ecológico"], images: [cm],
    desc: "Bolsa artesanal em couro ecológico com alça ajustável e bolso interno.",
    dims: { weight_gross: 0.72, weight_net: 0.6, width: 30, height: 10, length: 24, preparation_days: 4 },
    variants: [
      { name: "Caramelo", type: "Cor", value: "Caramelo", sku: "ATL-002-CAR", adj: 0, stock: 5, options: { Cor: "Caramelo" } },
      { name: "Preto", type: "Cor", value: "Preto", sku: "ATL-002-PRE", adj: 0, stock: 5, options: { Cor: "Preto" } },
      { name: "Vinho", type: "Cor", value: "Vinho", sku: "ATL-002-VIN", adj: 10, stock: 5, options: { Cor: "Vinho" } },
    ],
    specs: { Marca: "Fio Nobre", Material: "Couro ecológico", Produção: "Artesanal" },
  },
  {
    sku: "ATL-003", partner: "atelier", store: "atelier", pcat: "Acessórios Artesanais", mcat: MP.moda, brand: "Fio Nobre",
    name: "Lenço Seda Estampado", price: 79.9, cost: 32, stock: 32, min_stock: 6, unit: "UN", promo: 69.9,
    tags: ["lenço", "seda", "estampado"], images: [cm],
    desc: "Lenço em seda com estampa exclusiva em aquarela, 90x90cm.",
    dims: { weight_gross: 0.12, weight_net: 0.09, width: 15, height: 3, length: 20, preparation_days: 2 },
    specs: { Marca: "Fio Nobre", Material: "Seda", Medida: "90x90cm" },
  },
  {
    sku: "ATL-004", partner: "atelier", store: "atelier", pcat: "Calçados", mcat: MP.moda, brand: "Bella Atelier",
    name: "Sandália Salto Bloco Conforto", price: 179.9, cost: 88, stock: 20, min_stock: 4, unit: "PAR", promo: null,
    tags: ["sandália", "salto bloco", "conforto"], images: [cm], video: { provider: "youtube", duration: 21 },
    desc: "Sandália com salto bloco de 6cm e palmilha acolchoada para uso prolongado.",
    dims: { weight_gross: 0.58, weight_net: 0.48, width: 20, height: 10, length: 28, preparation_days: 3 },
    variants: [
      { name: "34", type: "Tamanho", value: "34", sku: "ATL-004-34", adj: 0, stock: 4, options: { Tamanho: "34" } },
      { name: "35", type: "Tamanho", value: "35", sku: "ATL-004-35", adj: 0, stock: 4, options: { Tamanho: "35" } },
      { name: "36", type: "Tamanho", value: "36", sku: "ATL-004-36", adj: 0, stock: 4, options: { Tamanho: "36" } },
      { name: "37", type: "Tamanho", value: "37", sku: "ATL-004-37", adj: 0, stock: 4, options: { Tamanho: "37" } },
      { name: "38", type: "Tamanho", value: "38", sku: "ATL-004-38", adj: 0, stock: 4, options: { Tamanho: "38" } },
    ],
    specs: { Marca: "Bella Atelier", Salto: "6cm bloco", Palmilha: "Acolchoada" },
  },
]

export function videoForProduct(p, idx) {
  if (!p.video) return { video_url: null, video_type: null, video_provider_id: null, video_duration: null, video_thumbnail: null }
  const v = videoPick(p.sku + idx, p.video.provider, p.video.duration)
  return { ...v, video_thumbnail: p.images[0] }
}
