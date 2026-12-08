import type { MetadataRoute } from "next"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/erp/",
          "/ddt-admin/",
          "/auth/",
          "/checkout/",
          "/sacola/",
          "/perfil/",
          "/pedidos/",
          "/favoritos/",
          "/assinaturas/",
          "/payment/",
          "/reembolso/",
          "/print/",
          "/os/",
          "/quote/",
          "/banned",
        ],
      },
    ],
    sitemap: "https://dudit.com.br/sitemap.xml",
    host: "https://dudit.com.br",
  }
}
