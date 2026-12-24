import crypto from "node:crypto"

export const NS = "dudit-marketplace-seed-v1"

export function sid(key) {
  const h = crypto.createHash("sha1").update(NS + ":" + key).digest("hex")
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}

export function j(v) {
  return v === undefined ? null : JSON.stringify(v)
}

export const DUDIT = {
  partner: "1834ac23-2b97-438f-8f9d-061b2f0defd8",
  store: "efd46f2c-9da8-4f99-b43b-e469e3573855",
  user: "b0edac1c-3417-41ae-a1f9-1087da42f976",
  subscription: "018dc562-716f-4222-8060-b25cf7dd84ca",
}
export const JONAS = {
  partner: "0c63cd12-e24e-4b0d-8cd7-c452c3d5fdce",
  store: "3323090e-758d-4145-b8ba-6f23ab8bfda8",
  user: "ef687660-2391-49a1-8ffe-4460653cd0ec",
}
export const ADRIAN_USER = "05d192a3-7f5f-4c7d-8e02-2bb1ba93cd0e"
export const ESCALAR_PLAN_ID = "222d4d50-3567-4dd3-b373-68102ec5d0ef"

export const MP = {
  alimentacao: "91ed7d7d-4a8c-49a1-b6f0-a21c0bed7aa0",
  automotivo: "be8466e6-fb29-461b-98b7-47839b409b23",
  beleza: "72b6f68b-c3e9-4f50-834b-45a2a64e703a",
  casa: "456d2608-ef75-47ec-a14d-698abd9823d9",
  construcao: "de6ed4f8-d1d2-43bb-a138-e22c8af3e699",
  esporte: "218eea2d-31a5-4187-983c-f80b04dd288a",
  moda: "d09a66c3-62ce-4f1a-a831-7e309c1c9686",
  outros: "3bc3573f-ae62-49d6-8d02-fb0fefa532be",
  pets: "7b28b1c9-70f3-4724-be79-c9715b073a18",
  saude: "ffca5d18-c567-4cb6-bb0e-3f11e7e354ef",
  tech: "1eac0c53-fd86-448d-a26a-cbe269066d6d",
}

export const MS = {
  assistencia: "9899a06f-b8ba-4394-ad91-887be5210812",
  aulas: "ce027d1b-1643-4fe9-ba4a-62be36958251",
  automotivo: "3d1870a5-133e-4422-991e-f86b4835302c",
  beleza: "326cbbb5-b21e-44b8-8ec3-b0279170aada",
  fretes: "9f6a2447-1af7-48a6-a216-1006a81a7dcf",
  outros: "d92aaad7-f01a-4b05-bc85-b14053e96095",
  pets: "b14bf5e8-57a9-474a-a249-ae8ce9a210c9",
  reformas: "1a63e34c-b0e3-42d8-92a8-e47108dff4d6",
  saude: "5fc6b2ff-dbe3-4e83-8010-538db3c904f0",
}

export const PCAT = {
  casa: "bc6529de-f1dd-4401-ac24-8c6a780e7b98",
  tech: "650a2d54-0117-494a-8539-b9f00fbfebf7",
  auto: "b6529fd1-9afe-46d3-956f-49e4611b3f55",
  estetica: "46d8401f-32c6-482d-8f65-84c74abd11c9",
  saude: "1a166838-dbfe-411e-9822-3737feb7de31",
  moda: "8398c4e1-82fd-4207-b02c-2e4c8ff89b14",
  outros: "ea209465-e274-4e06-88b2-c305136ae4ad",
}

export const IMG = {
  produto: (file) => `/images/categories/products/${file}.png`,
  servico: (file) => `/images/categories/services/${file}.png`,
}

export const USERS = [
  {
    key: "aroma",
    email: "aroma.vida@exemplo-dudit.com.br",
    name: "Marina Azevedo",
    partner: true,
    plan: "escalar",
  },
  {
    key: "techfix",
    email: "techfix.pro@exemplo-dudit.com.br",
    name: "Rafael Nogueira",
    partner: true,
    plan: "escalar",
  },
  {
    key: "atelier",
    email: "atelier.bella@exemplo-dudit.com.br",
    name: "Bella Martins",
    partner: true,
    plan: "escalar",
  },
  { key: "ana", email: "ana.souza@exemplo-dudit.com.br", name: "Ana Souza", buyer: true },
  { key: "elisa", email: "elisa.prado@exemplo-dudit.com.br", name: "Elisa Prado", buyer: true },
  { key: "bruno", email: "bruno.lima@exemplo-dudit.com.br", name: "Bruno Lima", buyer: true },
  { key: "carla", email: "carla.mendes@exemplo-dudit.com.br", name: "Carla Mendes", buyer: true },
  { key: "diego", email: "diego.rocha@exemplo-dudit.com.br", name: "Diego Rocha", buyer: true },
]

export const BUYERS = [
  { key: "adrian", user: ADRIAN_USER, name: "Adrian Murilo", email: "adrian.murilo83@gmail.com" },
  { key: "ana", email: "ana.souza@exemplo-dudit.com.br", name: "Ana Souza" },
  { key: "elisa", email: "elisa.prado@exemplo-dudit.com.br", name: "Elisa Prado" },
  { key: "bruno", email: "bruno.lima@exemplo-dudit.com.br", name: "Bruno Lima" },
  { key: "carla", email: "carla.mendes@exemplo-dudit.com.br", name: "Carla Mendes" },
  { key: "diego", email: "diego.rocha@exemplo-dudit.com.br", name: "Diego Rocha" },
]

export const PARTNERS = [
  {
    key: "dudit",
    partnerId: DUDIT.partner,
    userId: DUDIT.user,
    ownerName: "Dudit",
    email: "usedudit@gmail.com",
    deposit: { enabled: true, percent: 20 },
    stores: [
      {
        key: "dudit",
        id: DUDIT.store,
        slug: "dudit",
        name: "Dudit",
        phone: "+5518996229347",
        category: PCAT.casa,
        address: {
          zip_code: "17783-124",
          street: "Rua José Canuto Barbosa",
          number: "286",
          neighborhood: "Lado Sul",
          city: "Lucélia",
          state: "SP",
        },
      },
      {
        key: "dudit-outlet",
        slug: "dudit-outlet",
        name: "Dudit Outlet",
        phone: "+5518996229348",
        category: PCAT.casa,
        description: "Outlet Dudit com ofertas em casa, moda e eletrônicos.",
        address: {
          zip_code: "17800-000",
          street: "Rua Campos Salles",
          number: "450",
          neighborhood: "Centro",
          city: "Adamantina",
          state: "SP",
        },
      },
    ],
  },
  {
    key: "jonas",
    partnerId: JONAS.partner,
    userId: JONAS.user,
    ownerName: "Jonas João Oliveira Borges da Silva",
    email: "jonas@exemplo-dudit.com.br",
    deposit: { enabled: true, percent: 30 },
    stores: [
      {
        key: "jonas",
        id: JONAS.store,
        slug: "jonas-jo-o-oliveira-borges-da-silva",
        name: "Jonas João Oliveira Borges da Silva",
        phone: "+5511957606077",
        category: PCAT.tech,
        description: "Tecnologia, eletrônicos e assistência técnica.",
        address: {
          zip_code: "01310-100",
          street: "Avenida Paulista",
          number: "1578",
          neighborhood: "Bela Vista",
          city: "São Paulo",
          state: "SP",
        },
      },
      {
        key: "jonas-auto",
        slug: "jonas-auto-center",
        name: "Jonas Auto Center",
        phone: "+5511957606078",
        category: PCAT.auto,
        description: "Acessórios e serviços automotivos em São Paulo.",
        address: {
          zip_code: "05422-000",
          street: "Rua dos Pinheiros",
          number: "500",
          neighborhood: "Pinheiros",
          city: "São Paulo",
          state: "SP",
        },
      },
    ],
  },
  {
    key: "aroma",
    partnerId: sid("partner:aroma"),
    userIdEmail: "aroma.vida@exemplo-dudit.com.br",
    ownerName: "Marina Azevedo",
    email: "aroma.vida@exemplo-dudit.com.br",
    deposit: { enabled: true, percent: 50 },
    stores: [
      {
        key: "aroma",
        slug: "aroma-e-vida",
        name: "Aroma & Vida",
        phone: "+5519988881001",
        category: PCAT.saude,
        description: "Aromaterapia, cosméticos naturais e terapias integrativas.",
        address: {
          zip_code: "13025-070",
          street: "Rua Bento Quirino",
          number: "800",
          neighborhood: "Cambuí",
          city: "Campinas",
          state: "SP",
        },
      },
    ],
  },
  {
    key: "techfix",
    partnerId: sid("partner:techfix"),
    userIdEmail: "techfix.pro@exemplo-dudit.com.br",
    ownerName: "Rafael Nogueira",
    email: "techfix.pro@exemplo-dudit.com.br",
    deposit: { enabled: true, percent: 10 },
    stores: [
      {
        key: "techfix",
        slug: "techfix-pro",
        name: "TechFix Pro",
        phone: "+5541988882002",
        category: PCAT.tech,
        description: "Assistência técnica, acessórios e periféricos em Curitiba.",
        address: {
          zip_code: "80060-000",
          street: "Rua XV de Novembro",
          number: "1200",
          neighborhood: "Centro",
          city: "Curitiba",
          state: "PR",
        },
      },
    ],
  },
  {
    key: "atelier",
    partnerId: sid("partner:atelier"),
    userIdEmail: "atelier.bella@exemplo-dudit.com.br",
    ownerName: "Bella Martins",
    email: "atelier.bella@exemplo-dudit.com.br",
    deposit: { enabled: true, percent: 30 },
    stores: [
      {
        key: "atelier",
        slug: "atelier-bella",
        name: "Atelier Bella",
        phone: "+5531988883003",
        category: PCAT.moda,
        description: "Moda autoral, acessórios artesanais e ajustes sob medida.",
        address: {
          zip_code: "30160-010",
          street: "Rua da Bahia",
          number: "1500",
          neighborhood: "Lourdes",
          city: "Belo Horizonte",
          state: "MG",
        },
      },
    ],
  },
]

export const VIDEOS_YOUTUBE = [
  { id: "dQw4w9WgXcQ", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
  { id: "M7lc1UVf-VE", url: "https://www.youtube.com/watch?v=M7lc1UVf-VE" },
  { id: "ysz5S6PUM-U", url: "https://www.youtube.com/watch?v=ysz5S6PUM-U" },
  { id: "jNQXAC9IVRw", url: "https://www.youtube.com/watch?v=jNQXAC9IVRw" },
  { id: "aqz-KE-bpKQ", url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ" },
]
export const VIDEOS_VIMEO = [
  { id: "76979871", url: "https://vimeo.com/76979871" },
  { id: "22439234", url: "https://vimeo.com/22439234" },
  { id: "108650530", url: "https://vimeo.com/108650530" },
]

export function videoPick(seed, provider = "youtube", duration = 30) {
  const list = provider === "vimeo" ? VIDEOS_VIMEO : VIDEOS_YOUTUBE
  const n = Math.abs([...seed].reduce((a, c) => a + c.charCodeAt(0), 0))
  const v = list[n % list.length]
  return {
    video_url: v.url,
    video_type: provider,
    video_provider_id: v.id,
    video_duration: duration,
  }
}
