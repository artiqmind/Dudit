import { describe, it, expect } from "vitest"
import { normalizeCatalogSpecs, normalizeCatalogTags, normalizeValidGtin, buildProductSeo, buildServiceSeo } from "../catalog-seo"
import { extractRelatedSeoIntents, resolveSchemaBusinessType, buildLocalSeoFaq } from "../intent-seo"

describe("catalog-seo", () => {
  it("normalizes array specs", () => {
    const raw = [
      { name: "Cor", value: "Azul" },
      { label: "Tamanho", value: "M" },
      { name: "Vazio", value: "" },
    ]
    const result = normalizeCatalogSpecs(raw)
    expect(result).toEqual([
      { name: "Cor", value: "Azul" },
      { name: "Tamanho", value: "M" },
    ])
  })

  it("normalizes object specs and ignores system keys", () => {
    const raw = {
      armazenamento: "128GB",
      ram: "8GB",
      addon_groups: [{ id: 1 }],
      condition: "new",
    }
    const result = normalizeCatalogSpecs(raw)
    expect(result).toEqual([
      { name: "Armazenamento", value: "128GB" },
      { name: "Ram", value: "8GB" },
    ])
  })

  it("normalizes ERP technical_specs wrapper with attributes array", () => {
    const raw = {
      attributes: [
        { id: 1, name: "Marca", value: "Coca-Cola" },
        { id: 2, name: "Volume", value: "2 Litros" },
      ],
      addon_groups: [],
      accepts_offers: false,
      accepts_trades: false,
    }
    expect(normalizeCatalogSpecs(raw)).toEqual([
      { name: "Marca", value: "Coca-Cola" },
      { name: "Volume", value: "2 Litros" },
    ])
    expect(normalizeCatalogSpecs({ attributes: [], addon_groups: [], accepts_offers: false })).toEqual([])
  })

  it("normalizes tags from array and string", () => {
    expect(normalizeCatalogTags(["Celular", " Apple "])).toEqual(["celular", "apple"])
    expect(normalizeCatalogTags("smartphone, android, 5g")).toEqual(["smartphone", "android", "5g"])
    expect(normalizeCatalogTags(null)).toEqual([])
  })

  it("builds product SEO with keywords, specs and schema", () => {
    const product = {
      id: "prod-123",
      short_id: "abc",
      name: "iPhone 13 128GB",
      price: 3999,
      tags: ["celular", "apple", "ios"],
      technical_specs: [{ name: "Memória", value: "128 GB" }],
      images: ["https://img.dudit.com.br/iphone.jpg"],
      brand: "Apple",
    }

    const { metadata, schemaJsonLd, keywords } = buildProductSeo({
      product,
      city: "São Paulo",
      productUrl: "https://dudit.com.br/saopaulo-sp/iphone-13/p/abc",
    })

    expect(metadata.title).toContain("iPhone 13 128GB")
    expect(metadata.description).toContain("Apple")
    expect(keywords).toContain("apple")
    expect(keywords).toContain("Memória: 128 GB")
    expect(schemaJsonLd["@type"]).toBe("Product")
    expect(schemaJsonLd.additionalProperty).toEqual([{ "@type": "PropertyValue", name: "Memória", value: "128 GB" }])
    expect(schemaJsonLd.brand.name).toBe("Apple")
  })

  it("builds service SEO with details and provider", () => {
    const service = {
      id: "srv-123",
      short_id: "xyz",
      name: "Corte Masculino Degradê",
      price: 50,
      tags: ["barbearia", "corte"],
      technical_details: [{ name: "Duração", value: "45 min" }],
      images: ["https://img.dudit.com.br/corte.jpg"],
    }

    const { metadata, schemaJsonLd, keywords } = buildServiceSeo({
      service,
      city: "Curitiba",
      serviceUrl: "https://dudit.com.br/curitiba-pr/corte-masculino/s/xyz",
    })

    expect(metadata.title).toContain("Corte Masculino Degradê")
    expect(keywords).toContain("barbearia")
    expect(schemaJsonLd["@type"]).toBe("Service")
    expect(schemaJsonLd.additionalProperty).toEqual([{ "@type": "PropertyValue", name: "Duração", value: "45 min" }])
  })

  it("exposes national shipping vs local-only fulfillment in Product JSON-LD", () => {
    const national = buildProductSeo({
      product: {
        id: "p-nat",
        name: "Pneu Aro 15",
        price: 350,
        fulfillment_modes: ["pickup", "delivery", "shipping"],
      },
      city: "Franca",
      productUrl: "https://dudit.com.br/franca-sp/pneu-aro-15/p/nat",
    })
    expect(national.schemaJsonLd.offers.areaServed).toEqual({ "@type": "Country", name: "Brasil" })
    expect(national.schemaJsonLd.offers.shippingDetails).toBeDefined()
    expect(national.schemaJsonLd.offers.availableDeliveryMethod).toContain("http://purl.org/goodrelations/v1#ParcelService")
    expect(national.keywords).toContain("envio para todo o Brasil")

    const localOnly = buildProductSeo({
      product: {
        id: "p-loc",
        name: "Bolo Caseiro",
        price: 60,
        fulfillment_modes: ["pickup", "delivery"],
      },
      city: "Franca",
      productUrl: "https://dudit.com.br/franca-sp/bolo-caseiro/p/loc",
    })
    expect(localOnly.schemaJsonLd.offers.areaServed).toEqual({ "@type": "City", name: "Franca" })
    expect(localOnly.schemaJsonLd.offers.shippingDetails).toBeUndefined()
  })

  it("exposes GeoCircle areaServed for home-visit services with max radius", () => {
    const { schemaJsonLd, keywords } = buildServiceSeo({
      service: {
        id: "s-elec",
        name: "Eletricista Residencial",
        price: 120,
        fulfillment_modes: ["customer_location"],
        service_max_km: 25,
        partners: {
          store_name: "Silva Elétrica",
          addresses: [{ city: "Franca", state: "SP", latitude: -20.538, longitude: -47.401 }],
        },
      },
      city: "Franca",
      serviceUrl: "https://dudit.com.br/franca-sp/eletricista/s/elec",
    })
    expect(keywords).toContain("atendimento a domicílio")
    expect(schemaJsonLd.areaServed).toEqual({
      "@type": "GeoCircle",
      geoMidpoint: { "@type": "GeoCoordinates", latitude: -20.538, longitude: -47.401 },
      geoRadius: 25000,
    })
  })

  it("includes Tiny ERP integration article in help-data and institutional FAQ", async () => {
    const { getArticleBySlug } = await import("@/lib/help-data")
    const { INSTITUTIONAL_FAQ } = await import("@/lib/constants/institutional-faq")

    const article = getArticleBySlug("como-integrar-tiny-erp-dudit")
    expect(article).toBeDefined()
    expect(article?.title).toContain("Tiny ERP")
    expect(article?.category).toBe("integracoes")

    const faqEntry = INSTITUTIONAL_FAQ.find((item) => item.question.includes("Tiny ERP"))
    expect(faqEntry).toBeDefined()
    expect(faqEntry?.answer).toContain("integração nativa com o Tiny ERP")
  })

  it("marks product InStock when variants have stock even if parent stock_quantity is 0", () => {
    const { metadata, schemaJsonLd } = buildProductSeo({
      product: {
        id: "p-var",
        name: "Camiseta Básica",
        price: 59.9,
        stock_quantity: 0,
        stock_available: 0,
      },
      variants: [
        { id: "v1", price: 59.9, stock_quantity: 0, stock_available: 0 },
        { id: "v2", price: 59.9, stock_quantity: 5, stock_available: 5 },
      ],
      city: "Lucélia",
      productUrl: "https://dudit.com.br/lucelia-sp/camiseta-basica/p/var",
    })
    expect(schemaJsonLd.offers.availability).toBe("https://schema.org/InStock")
    expect((metadata.other as Record<string, string>)["product:availability"]).toBe("in stock")
  })

  it("marks product InStock when stock_available is stale 0 but stock_quantity > 0", () => {
    const { schemaJsonLd } = buildProductSeo({
      product: {
        id: "p-stale",
        name: "Café Pilão 500g",
        price: 16.9,
        stock_available: 0,
        stock_quantity: 12,
      },
      city: "Lucélia",
      productUrl: "https://dudit.com.br/lucelia-sp/cafe-pilao/p/stale",
    })
    expect(schemaJsonLd.offers.availability).toBe("https://schema.org/InStock")
  })

  it("marks product OutOfStock only when parent and variants truly have 0 stock", () => {
    const { metadata, schemaJsonLd } = buildProductSeo({
      product: {
        id: "p-zero",
        name: "Produto Esgotado",
        price: 20,
        stock_available: 0,
        stock_quantity: 0,
      },
      variants: [],
      city: "Lucélia",
      productUrl: "https://dudit.com.br/lucelia-sp/produto-esgotado/p/zero",
    })
    expect(schemaJsonLd.offers.availability).toBe("https://schema.org/OutOfStock")
    expect((metadata.other as Record<string, string>)["product:availability"]).toBe("out of stock")
  })

  it("enriches service SEO with broad local intent keywords (e.g. troca de óleo -> mecânica/oficina)", () => {
    const { keywords, schemaJsonLd } = buildServiceSeo({
      service: {
        id: "s-oleo",
        name: "Troca de Óleo Completa",
        price: 180,
      },
      city: "Lucélia",
      serviceUrl: "https://dudit.com.br/lucelia-sp/troca-de-oleo/s/oleo",
    })
    expect(keywords).toContain("mecânica em Lucélia")
    expect(keywords).toContain("mecânico em Lucélia")
    expect(keywords).toContain("oficina em Lucélia")
    expect(keywords).toContain("oficina mecânica em Lucélia")
    expect(schemaJsonLd.keywords).toContain("oficina mecânica em Lucélia")
  })

  it("validates GS1 GTIN strictly and omits invalid GTINs from Product JSON-LD", () => {
    // EAN-13 válido (Coca-Cola 7894900011517)
    expect(normalizeValidGtin("7894900011517")).toBe("7894900011517")
    expect(normalizeValidGtin("789-4900-011517")).toBe("7894900011517")
    // Dígito verificador inválido
    expect(normalizeValidGtin("7894900011518")).toBeNull()
    // Valores comuns de NF-e / SKU interno / prefixo restrito
    expect(normalizeValidGtin("SEM GTIN")).toBeNull()
    expect(normalizeValidGtin("0000000000000")).toBeNull()
    expect(normalizeValidGtin("2000000000015")).toBeNull()
    expect(normalizeValidGtin("12345")).toBeNull()

    const invalid = buildProductSeo({
      product: { id: "p-bad-gtin", name: "Teste", price: 10, gtin: "SEM GTIN" },
      city: "Lucélia",
      productUrl: "https://dudit.com.br/lucelia-sp/teste/p/bad",
    })
    expect(invalid.schemaJsonLd.gtin).toBeUndefined()

    const valid = buildProductSeo({
      product: { id: "p-ok-gtin", name: "Coca-Cola", price: 10, gtin: "7894900011517" },
      city: "Lucélia",
      productUrl: "https://dudit.com.br/lucelia-sp/coca/p/ok",
    })
    expect(valid.schemaJsonLd.gtin).toBe("7894900011517")
  })

  it("marks product InStock when allow_sell_without_stock is true even with 0 stock", () => {
    const { schemaJsonLd } = buildProductSeo({
      product: {
        id: "p-mto",
        name: "Bolo Sob Encomenda",
        price: 85,
        stock_quantity: 0,
        stock_available: 0,
        allow_sell_without_stock: true,
      },
      city: "Lucélia",
      productUrl: "https://dudit.com.br/lucelia-sp/bolo/p/mto",
    })
    expect(schemaJsonLd.offers.availability).toBe("https://schema.org/InStock")
  })

  it("resolves specific Schema.org LocalBusiness types and direct service/product intents", () => {
    expect(resolveSchemaBusinessType("Eletricista Residencial 24h", "Instalação de chuveiro")).toBe("Electrician")
    expect(resolveSchemaBusinessType("Troca de Óleo Completa", "Oficina Mecânica")).toBe("AutoRepair")
    expect(resolveSchemaBusinessType("Corte de Cabelo Masculino", "Barbearia")).toBe("HairSalon")
    expect(resolveSchemaBusinessType("Camisa Polo Algodão", "Moda")).toBe("ClothingStore")
    expect(resolveSchemaBusinessType("Item Genérico Sem Match")).toBe("LocalBusiness")

    const intents = extractRelatedSeoIntents("Corte de Cabelo Degradê", "Barbearia").map((i) => i.slug)
    expect(intents).toContain("corte-de-cabelo")
    expect(intents).toContain("barbearia")

    const faq = buildLocalSeoFaq({ term: "Eletricista", locationLabel: "Maringá, PR", itemCount: 5 })
    expect(faq).toHaveLength(3)
    expect(faq[0].question).toContain("eletricista")
    expect(faq[0].answer).toContain("5 opções disponíveis")
  })

  it("enriches Product seller with LocalBusiness address when store has address", () => {
    const { schemaJsonLd } = buildProductSeo({
      product: {
        id: "p-camisa",
        name: "Camisa Social Slim",
        price: 129.9,
        stores: {
          name: "Moda Lucélia",
          addresses: [{ city: "Lucélia", state: "SP", street: "Av. Brasil, 100", latitude: -21.72, longitude: -51.01 }],
        },
      },
      city: "Lucélia",
      productUrl: "https://dudit.com.br/lucelia-sp/camisa-social-slim/p/cam",
    })
    expect(schemaJsonLd.offers.seller["@type"]).toBe("ClothingStore")
    expect(schemaJsonLd.offers.seller.address.addressLocality).toBe("Lucélia")
    expect(schemaJsonLd.offers.seller.geo.latitude).toBe(-21.72)
  })
})
