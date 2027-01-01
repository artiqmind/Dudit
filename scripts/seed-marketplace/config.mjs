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
  partner: "9bbe8343-2080-4ce0-9cb9-eecf013f96df",
  store: "b34edb47-f3cb-464b-b69d-029409d01df7",
  user: "f35e1466-5e49-4e41-afcd-beb8a11a476a",
  subscription: "ba39ed46-3134-4834-9394-7ad6e5d56c05",
}
export const JONAS = {
  partner: sid("partner:jonas"),
  store: sid("store:jonas"),
}
export const ESCALAR_PLAN_ID = "2c8f1b5d-f473-44d5-8128-14e267ec2e7c"

export const DEFAULT_COMMUNITY_VIDEO = {
  video_url: "https://img.dudit.com.br/users/b0edac1c-3417-41ae-a1f9-1087da42f976/community-videos/221c48c2-1ff7-47ba-a324-eaa229371295.mp4",
  video_thumbnail: "https://img.dudit.com.br/users/b0edac1c-3417-41ae-a1f9-1087da42f976/community-videos/221c48c2-1ff7-47ba-a324-eaa229371295-thumbnail.jpg",
  duration: 20,
}

export const MP = {
  alimentacao: "d1e2506c-1073-4a1e-8e90-30978a489b35",
  automotivo: "0846c8a9-1cd2-424d-bd90-2cd38b8340af",
  beleza: "6967bd78-636a-4ee4-9a5d-f1aa0d5a1680",
  casa: "d300b81b-417f-457d-b6a5-fa57cbf5e3d9",
  construcao: "e3cea9d7-c8ca-4e2d-ae56-c359cda883b5",
  esporte: "9a8b60eb-0e96-4cf6-acbf-16f16eae3e7a",
  moda: "61548072-dbae-447c-9c19-96d373a78204",
  outros: "a47d8bd2-8207-4d9c-aa47-725387b1e12e",
  pets: "27206867-2a8c-444c-9c68-a51fa98c65e9",
  saude: "83b46a9a-0418-44d0-bffb-7e7ad106774f",
  tech: "c6207d5c-8169-4708-bcf6-acbbca19edf9",
}

export const MS = {
  assistencia: "7dce0381-01de-4c7c-bd3e-ce98d5b0c370",
  aulas: "f3776c7d-6f90-43c4-9a49-e11bcc0be359",
  automotivo: "762ec964-2335-4c76-80d5-a23660335433",
  beleza: "cf8bdba3-0d29-4c21-8a8a-d7a46b2f4c60",
  fretes: "5172ee90-d9c3-4dd0-a005-7829279a0f02",
  outros: "34a1f109-4eaa-488f-b8c1-b7a2702d2f37",
  pets: "72a359f5-5498-4157-a0ec-4b12ab3b110d",
  reformas: "6191f996-7d2a-4ea4-a3c8-b2dbae879949",
  saude: "7a035839-eea2-4523-9f95-8096c34e0c68",
}

export const PCAT = {
  casa: "e585887a-8f11-4bff-9ddd-bba85fe65b13",
  tech: "eed908ac-a2d4-4fc6-99d4-d408df5d2a45",
  auto: "f997a9aa-0d83-477e-a312-5457ed63a294",
  estetica: "675c0ab6-e3c3-45d4-9a9b-fe68591ae8a2",
  saude: "995e53d7-5143-420f-a242-29f4db86baf9",
  moda: "3d55c980-037d-45a5-a8f0-a6bcbc61ac9f",
  outros: "d03d6ce7-8b08-4058-925c-a753aa44639b",
}

export const IMG = {
  produto: (file) => `/images/categories/products/${file}.png`,
  servico: (file) => `/images/categories/services/${file}.png`,
}

export const USERS = [
  {
    key: "jonas",
    email: "jonas@exemplo-dudit.com.br",
    name: "Jonas João Oliveira Borges da Silva",
    partner: true,
    plan: "escalar",
  },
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
  { key: "adrian", email: "adrian.murilo83@gmail.com", name: "Adrian Murilo", buyer: true },
  { key: "ana", email: "ana.souza@exemplo-dudit.com.br", name: "Ana Souza", buyer: true },
  { key: "elisa", email: "elisa.prado@exemplo-dudit.com.br", name: "Elisa Prado", buyer: true },
  { key: "bruno", email: "bruno.lima@exemplo-dudit.com.br", name: "Bruno Lima", buyer: true },
  { key: "carla", email: "carla.mendes@exemplo-dudit.com.br", name: "Carla Mendes", buyer: true },
  { key: "diego", email: "diego.rocha@exemplo-dudit.com.br", name: "Diego Rocha", buyer: true },
]

export const BUYERS = [
  { key: "adrian", name: "Adrian Murilo", email: "adrian.murilo83@gmail.com" },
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
    orderFlow: "dudit",
    deposit: { enabled: true, percent: 20 },
    cashback: { enabled: true, percent: 5, validityDays: 60, minOrder: 100 },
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
          latitude: -21.7236155,
          longitude: -51.0236244,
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
          latitude: -21.6853,
          longitude: -51.0736,
        },
      },
    ],
  },
  {
    key: "jonas",
    partnerId: JONAS.partner,
    ownerName: "Jonas João Oliveira Borges da Silva",
    email: "jonas@exemplo-dudit.com.br",
    orderFlow: "dudit",
    deposit: { enabled: true, percent: 30 },
    cashback: { enabled: false, percent: 0, validityDays: 30, minOrder: 0 },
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
          latitude: -23.5614,
          longitude: -46.6559,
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
          latitude: -23.5674,
          longitude: -46.6825,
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
    orderFlow: "dudit",
    deposit: { enabled: true, percent: 50 },
    cashback: { enabled: true, percent: 3, validityDays: 45, minOrder: 80 },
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
          latitude: -22.8999,
          longitude: -47.0537,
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
    orderFlow: "dudit",
    deposit: { enabled: false, percent: 20 },
    cashback: { enabled: false, percent: 0, validityDays: 30, minOrder: 0 },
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
          latitude: -25.4284,
          longitude: -49.2733,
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
    orderFlow: "whatsapp",
    deposit: { enabled: false, percent: 30 },
    cashback: { enabled: false, percent: 0, validityDays: 30, minOrder: 0 },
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
          latitude: -19.9271,
          longitude: -43.9386,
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
