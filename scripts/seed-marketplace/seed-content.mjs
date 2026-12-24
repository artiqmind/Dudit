import { sid, j } from "./config.mjs"
import { upsert } from "./db.mjs"

const COLLECTIONS = [
  {
    key: "casa-conforto", name: "Casa & Conforto", author: "dudit", banner_color: "bg-orange-700", cover_url: "/images/banners/default/Orange.png",
    description: "Seleção especial para deixar a casa mais prática, bonita e aconchegante.",
    items: [["product", "CSA-003"], ["product", "CSA-004"], ["product", "DUD-KIT-001"], ["service", "SRV-DUD-001"], ["service", "SRV-DUD-004"]],
  },
  {
    key: "tech-essencial", name: "Tecnologia Essencial", author: "jonas", banner_color: "bg-indigo-700", cover_url: "/images/banners/default/Purple.png",
    description: "Notebooks, smartphones e assistência técnica para o dia a dia.",
    items: [["product", "JNS-TECH-001"], ["product", "JNS-TECH-002"], ["product", "JNS-TECH-003"], ["product", "JNS-AUTO-001"], ["service", "SRV-JNS-001"], ["service", "SRV-JNS-002"]],
  },
  {
    key: "ritual-bem-estar", name: "Ritual de Bem-estar", author: "aroma", banner_color: "bg-green-700", cover_url: "/images/banners/default/Green.png",
    description: "Aromaterapia, cosméticos naturais e massagens para um ritual completo de autocuidado.",
    items: [["product", "ARO-001"], ["product", "ARO-002"], ["product", "ARO-003"], ["service", "SRV-ARO-001"], ["service", "SRV-ARO-002"], ["service", "SRV-ARO-003"]],
  },
  {
    key: "moda-sustentavel", name: "Moda Sustentável", author: "atelier", banner_color: "bg-pink-700", cover_url: "/images/banners/default/Pink.png",
    description: "Peças autorais, tecidos naturais e ajustes sob medida do Atelier Bella.",
    items: [["product", "ATL-001"], ["product", "ATL-002"], ["product", "ATL-003"], ["product", "ATL-004"], ["service", "SRV-ATL-001"], ["service", "SRV-ATL-002"]],
  },
  {
    key: "tech-care", name: "TechCare Pro", author: "techfix", banner_color: "bg-blue-700", cover_url: "/images/banners/default/Blue.png",
    description: "Periféricos, componentes e assistência técnica especializada em um só lugar.",
    items: [["product", "TFX-001"], ["product", "TFX-002"], ["product", "TFX-003"], ["product", "TFX-004"], ["service", "SRV-TFX-001"], ["service", "SRV-TFX-002"], ["service", "SRV-TFX-003"]],
  },
  {
    key: "achados-dudit", name: "Achados Dudit", author: "ana", banner_color: "bg-purple-700", cover_url: "/images/banners/default/Purple.png",
    description: "Curadoria da cliente Ana com os achados favoritos da Dudit.",
    items: [["product", "DUD-MODA-001"], ["product", "DUD-MODA-002"], ["product", "DUD-TECH-001"], ["product", "DUD-BEL-001"], ["product", "DUD-PET-001"], ["product", "DUD-ALIM-001"]],
  },
]

const VIDEOS = [
  { key: "dudit-kit-churrasco", partner: "dudit", store: "dudit", title: "Kit Churrasco na prática", description: "Veja como o Kit Churrasco Inox 7 Peças facilita o seu churrasco.", itemType: "product", sku: "DUD-KIT-001", views: 128, clicks: 14, status: "approved" },
  { key: "dudit-panelas", partner: "dudit", store: "dudit", title: "Jogo de Panelas Antiaderente 5 Peças", description: "Conheça o acabamento e o dia a dia das panelas antiaderentes.", itemType: "product", sku: "CSA-003", views: 245, clicks: 31, status: "approved" },
  { key: "dudit-reforma", partner: "dudit", store: "dudit", title: "Reforma de Cozinha Express", description: "Como funciona a visita técnica e o planejamento da reforma.", itemType: "service", sku: "SRV-DUD-001", views: 97, clicks: 12, status: "approved" },
  { key: "dudit-colecao", partner: "dudit", store: "dudit", title: "Tour pela coleção Casa & Conforto", description: "Os favoritos da coleção Casa & Conforto.", itemType: "collection", collection: "casa-conforto", views: 63, clicks: 7, status: "approved" },
  { key: "jonas-notebook", partner: "jonas", store: "jonas", title: "Notebook Ultra 14 em detalhes", description: "Desempenho, tela e portabilidade do Notebook Ultra 14.", itemType: "product", sku: "JNS-TECH-001", views: 412, clicks: 58, status: "approved" },
  { key: "jonas-revisao", partner: "jonas", store: "jonas-auto", title: "Revisão Automotiva Completa", description: "Veja os 30 itens verificados na revisão do Auto Center.", itemType: "service", sku: "SRV-JNS-003", views: 156, clicks: 21, status: "approved" },
  { key: "aroma-massagem", partner: "aroma", store: "aroma", title: "Massagem Relaxante no Aroma & Vida", description: "Um pouco do ambiente e do ritual da massagem relaxante.", itemType: "service", sku: "SRV-ARO-001", views: 203, clicks: 26, status: "approved" },
  { key: "techfix-placa", partner: "techfix", store: "techfix", title: "Conserto de Placa-Mãe de Notebook", description: "Bastidores do laboratório da TechFix Pro.", itemType: "service", sku: "SRV-TFX-001", views: 178, clicks: 19, status: "approved" },
  { key: "atelier-vestido", partner: "atelier", store: "atelier", title: "Vestido Midi Linho Natural", description: "Detalhes do caimento e do tecido do Vestido Midi Linho.", itemType: "product", sku: "ATL-001", views: 143, clicks: 17, status: "approved" },
  { key: "atelier-colecao", partner: "atelier", store: "atelier", title: "Coleção Verão Bella (em análise)", description: "Prévia da nova coleção de verão do Atelier Bella.", itemType: "collection", collection: "moda-sustentavel", views: 0, clicks: 0, status: "pending_moderation" },
]

export async function seedContent(client, ctx) {
  const { partnerIds, storeIds, userIds, productIdBySku, serviceIdBySku } = ctx

  // ── Coleções ──
  const collectionIds = {}
  for (const c of COLLECTIONS) {
    const id = sid(`collection:${c.key}`)
    collectionIds[c.key] = id
    const authorId = userIds[c.author]
    if (!authorId) throw new Error(`Autor não resolvido para coleção ${c.key}`)
    await upsert(
      client,
      "collections",
      {
        id,
        name: c.name,
        description: c.description,
        author_id: authorId,
        cover_url: c.cover_url,
        banner_color: c.banner_color,
        views_count: 0,
      },
      ["id"]
    )
    for (let i = 0; i < c.items.length; i++) {
      const [type, sku] = c.items[i]
      const itemId = type === "product" ? productIdBySku[sku] : serviceIdBySku[sku]
      if (!itemId) throw new Error(`Item ${type}:${sku} não encontrado para coleção ${c.key}`)
      await upsert(
        client,
        "collection_items",
        {
          id: sid(`collection_item:${c.key}:${i}`),
          collection_id: id,
          item_type: type,
          item_id: itemId,
          sort_order: i,
        },
        ["collection_id", "item_type", "item_id"]
      )
    }
  }

  // ── Vídeos da comunidade (reutilizando o MP4/thumbnail existentes no R2) ──
  const baseVideoRes = await client.query(
    "select video_url, video_thumbnail, duration from community_videos where id = $1",
    ["c1bef020-5802-44cd-8fcc-ebe89bc3549b"]
  )
  const baseVideo = baseVideoRes.rows[0]
  if (!baseVideo) throw new Error("Vídeo base da comunidade não encontrado para reutilizar URL")

  const buyerKeys = ["adrian", "ana", "bruno", "carla", "diego"]
  const videoIds = []
  for (let idx = 0; idx < VIDEOS.length; idx++) {
    const v = VIDEOS[idx]
    const id = sid(`community_video:${v.key}`)
    videoIds.push(id)
    const linkedId = v.itemType === "product" ? productIdBySku[v.sku] : v.itemType === "service" ? serviceIdBySku[v.sku] : collectionIds[v.collection]
    if (!linkedId) throw new Error(`Item linkado não encontrado para vídeo ${v.key}`)

    await upsert(
      client,
      "community_videos",
      {
        id,
        partner_id: partnerIds[v.partner],
        store_id: storeIds[v.store],
        title: v.title,
        description: v.description,
        video_url: baseVideo.video_url,
        video_thumbnail: baseVideo.video_thumbnail,
        duration: baseVideo.duration || 20,
        linked_item_type: v.itemType,
        linked_item_id: linkedId,
        moderation_status: v.status,
        moderation_reason: v.status === "pending_moderation" ? "Aguardando revisão de moderação." : null,
        views_count: v.views,
        views_last_30_days: v.views,
        clicks_count: v.clicks,
        clicks_last_30_days: v.clicks,
        orders_origin_count: Math.floor(v.clicks / 7),
        published_at: v.status === "approved" ? "2026-12-20T12:00:00Z" : null,
        likes_count: 0,
      },
      ["id"]
    )

    if (v.status === "approved") {
      const likers = buyerKeys.filter((_, i) => (idx + i) % 3 !== 0 || i === 1)
      for (const bk of likers) {
        const uid = userIds[bk]
        if (!uid) continue
        await client.query(
          "INSERT INTO public.community_video_likes (video_id, user_id) VALUES ($1, $2) ON CONFLICT (video_id, user_id) DO NOTHING",
          [id, uid]
        )
      }
    }
    await client.query(
      "UPDATE public.community_videos SET likes_count = (SELECT COUNT(*) FROM public.community_video_likes WHERE video_id = $1) WHERE id = $1",
      [id]
    )
  }

  return { collectionIds, videoIds }
}
