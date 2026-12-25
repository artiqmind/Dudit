import { withSentryConfig } from '@sentry/nextjs/config';
import withSerwistInit from "@serwist/next"

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const gitHash = spawnSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf-8",
}).stdout?.trim()

const revision =
  gitHash ||
  process.env.RAILWAY_GIT_COMMIT_SHA ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  "v1"

// Identificador único por deploy para proteção contra version skew no Next.js.
// Quando o cliente navega após um deploy novo, o Next detecta a diferença entre
// `x-deployment-id` e `x-nextjs-deployment-id` e faz um hard reload automático.
const rawDeploymentId =
  process.env.NEXT_DEPLOYMENT_ID ||
  process.env.RAILWAY_DEPLOYMENT_ID ||
  process.env.RAILWAY_GIT_COMMIT_SHA ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  gitHash ||
  ""
const deploymentId = rawDeploymentId.replace(/[^a-zA-Z0-9_-]/g, "")

/**
 * Revisão de precache baseada no conteúdo do arquivo.
 *
 * Precisa mudar quando o asset muda, senão o service worker continua servindo
 * a versão antiga do cache. Se o arquivo não existir, cai na revisão do build.
 */
function assetRevision(relativePath) {
  try {
    const file = fs.readFileSync(path.join(__dirname, "public", relativePath))
    return createHash("sha256").update(file).digest("hex").slice(0, 12)
  } catch {
    return revision
  }
}

// A build do Railway (Railpack) não define CI, então a checagem abaixo
// precisa de um marcador próprio pra pular a geração/envio de source maps.
const isRailwayBuild = Boolean(process.env.RAILWAY_ENVIRONMENT)

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  additionalPrecacheEntries: [
    { url: "/~offline", revision },
    // Assets usados pela página offline: precisam estar no precache para que
    // a tela renderize corretamente mesmo no primeiro acesso sem rede.
    { url: "/images/Logo.png", revision: assetRevision("images/Logo.png") },
    { url: "/images/mascots/Ops.png", revision: assetRevision("images/mascots/Ops.png") },
  ],
  disable: Boolean(process.env.NODE_ENV === "development" || process.env.DISABLE_PWA === "true" || process.env.BUILD_FOR_RENDER),
  register: false,
  exclude: [
    /\.js$/,
    /\.css$/,
    /\.map$/,
    /^manifest.*\.js$/,
    /\.json$/,
  ],
})

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.NODE_ENV === "production" && deploymentId ? { deploymentId } : {}),
  reactStrictMode: false,
  serverExternalPackages: [
    "puppeteer-core",
    "@trigger.dev/sdk",
    "@sparticuz/chromium",
  ],
  // Os textos legais são lidos do disco em runtime pelas páginas
  // /institucional/termos, /privacidade e /dpa. Inclui esses arquivos no trace
  // de deploy para que estejam disponíveis também em builds serverless/standalone.
  outputFileTracingIncludes: {
    "/institucional/termos": ["./content/legal/**/*"],
    "/institucional/privacidade": ["./content/legal/**/*"],
    "/institucional/dpa": ["./content/legal/**/*"],
  },
  typescript: {
    // No build de produção (Railway/Render), pula type-check pra economizar
    // tempo. Rode `tsc --noEmit` localmente/CI pra validar tipos.
    ignoreBuildErrors: Boolean(process.env.BUILD_FOR_RENDER),
  },
  images: {
    unoptimized: true,
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 dias
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
      {
        protocol: 'https',
        hostname: '*.r2.cloudflarestorage.com',
      },
      {
        protocol: 'https',
        hostname: process.env.NEXT_PUBLIC_R2_CDN_URL
          ? new URL(process.env.NEXT_PUBLIC_R2_CDN_URL.startsWith('http')
            ? process.env.NEXT_PUBLIC_R2_CDN_URL
            : `https://${process.env.NEXT_PUBLIC_R2_CDN_URL}`
          ).hostname
          : '*.r2.cloudflarestorage.com',
      },
      {
        protocol: 'https',
        hostname: 'maps.googleapis.com',
      },
      {
        protocol: 'https',
        hostname: 'api.mapbox.com',
      },
    ],
  },
  compress: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // Reativa o cache do webpack em produção. O cache filesystem nativo
  // da versão anterior acumulava mais de 10 GB entre server/client.
  // Aqui configuramos com expiração (7 dias) e geração de memória limitada
  // para invalidação automática quando o código muda.
  webpack(config, { dev, isServer, webpack }) {
    if (isServer) {
      // `isomorphic-dompurify` pulls in jsdom on the server (~100 MB RSS).
      // This alias keeps the browser build untouched while swapping only the
      // server instance for DOMPurify + happy-dom (same sanitizer engine).
      config.resolve = config.resolve || {}
      config.resolve.alias = config.resolve.alias || {}
      config.resolve.alias["isomorphic-dompurify"] = path.resolve(
        __dirname,
        "lib/security/dompurify-server.ts"
      )
    }

    if (!dev) {
      config.cache = {
        type: "filesystem",
        cacheDirectory: path.resolve(__dirname, ".next/cache/webpack"),
        buildDependencies: {
          config: [path.resolve(__dirname, "next.config.mjs")],
        },
        maxAge: 1000 * 60 * 60 * 24 * 7, // 7 dias
        maxMemoryGenerations: 5,
        version: "1.0.0",
      }
    }

    // 8GB RAM cap (Render free/starter | Railway). Limita webpack a 1 job
    // pra reduzir o pico de memória no `next build` e evitar OOM.
    // Override: defina WEBPACK_PARALLELISM=N no Railway pra tentar build
    // mais rápido (ex: 2 ou 4). Se der OOM, remova a var.
    const forcedParallelism = Number(process.env.WEBPACK_PARALLELISM || 0)
    if (forcedParallelism > 0) {
      config.parallelism = forcedParallelism
      config.cache = { ...config.cache, memoryCacheUnaffected: true }
    } else if (process.env.RENDER || process.env.CI || process.env.BUILD_FOR_RENDER) {
      config.parallelism = 1
      config.cache = { ...config.cache, memoryCacheUnaffected: true }
    }
    return config
  },
  experimental: {
    agentUpgrade: "security",
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
    cpus: process.env.BUILD_FOR_RENDER || process.env.RENDER || process.env.CI ? 1 : undefined,
    optimizePackageImports: [
      '@/components',
      '@/components/reusable',
      '@/components/ui',
      '@/lib',
      '@/lib/icons',
      '@hugeicons/react',
      '@hugeicons/core-free-icons',
      'lucide-react',
      'recharts',
      'date-fns',
      'framer-motion',
      '@radix-ui/react-dialog',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-select',
      '@radix-ui/react-tooltip',
      '@radix-ui/react-popover',
    ],
    optimizeCss: true,
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  async headers() {
    // Em desenvolvimento o Next.js serve os chunks com o mesmo nome de arquivo
    // (sem hash de conteúdo). Marcar /_next/static como "immutable" por 1 ano
    // faz o browser guardar o bundle antigo e o hot reload não aparecer - o
    // dev server inclusive avisa que esse header quebra o comportamento de dev.
    const isDev = process.env.NODE_ENV === "development"

    return [
      {
        // Regra genérica de imagens. Fica antes das regras específicas de
        // ícones porque, no Next.js, a última regra que casa sobrescreve o
        // header - e ícones não podem ser `immutable` por 1 ano (senão um
        // WebAPK Android continua usando o ícone antigo).
        source: '/:all*(svg|jpg|jpeg|png|gif|ico|webp|avif)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        // Assets de UI versionados pelo nome (public/images). Como os nomes
        // são estáveis, 7 dias + SWR evita que um logo atualizado fique
        // preso no cache do navegador por um ano.
        source: '/images/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=604800, stale-while-revalidate=86400',
          },
        ],
      },
      {
        source: '/icons/:all*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400',
          },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
          {
            key: 'Service-Worker-Allowed',
            value: '/',
          },
        ],
      },
      {
        source: '/favicon.ico',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400',
          },
        ],
      },
      ...(isDev
        ? []
        : [
          {
            source: '/_next/static/:path*',
            headers: [
              {
                key: 'Cache-Control',
                value: 'public, max-age=31536000, immutable',
              },
            ],
          },
        ]),
      {
        source: '/_next/image(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: isDev
              ? 'public, max-age=0, must-revalidate'
              : 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/api/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, must-revalidate',
          },
        ],
      },
      {
        // Public static/content pages (no server-side auth): edge-cacheable
        // Exclui requests com ?ref= para nunca cachear links de indicação na CDN
        // (senão a Cloudflare remove/ignora o Set-Cookie: dudit_ref do proxy.ts).
        source: '/(institucional|segmentos|ferramentas|blog|ajuda|mapa-do-site)(.*)',
        missing: [
          {
            type: 'query',
            key: 'ref',
          },
        ],
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=3600, stale-while-revalidate=86400',
          },
          {
            key: 'CDN-Cache-Control',
            value: 'public, max-age=3600, stale-while-revalidate=86400',
          },
        ],
      },
      {
        // Links de indicação (?ref=CODIGO): nunca cachear na CDN para preservar Set-Cookie
        source: '/(institucional|segmentos|ferramentas|blog|ajuda|mapa-do-site)(.*)',
        has: [
          {
            type: 'query',
            key: 'ref',
          },
        ],
        headers: [
          {
            key: 'Cache-Control',
            value: 'private, no-store, no-cache, must-revalidate',
          },
          {
            key: 'CDN-Cache-Control',
            value: 'no-store',
          },
          {
            key: 'Cloudflare-CDN-Cache-Control',
            value: 'no-store',
          },
        ],
      },
      {
        // Agent Readiness: Link headers (RFC 8288) on homepage for AI/search discovery
        source: '/',
        headers: [
          {
            key: 'Link',
            value:
              '<https://dudit.com.br/llms.txt>; rel="describedby"; type="text/markdown", <https://dudit.com.br/sitemap.xml>; rel="sitemap"; type="application/xml", <https://dudit.com.br/ajuda>; rel="help"; type="text/html"',
          },
        ],
      },
      {
        source: '/(llms|llms-full).txt',
        headers: [
          {
            key: 'Content-Type',
            value: 'text/markdown; charset=utf-8',
          },
          {
            key: 'Cache-Control',
            value: 'public, max-age=14400, must-revalidate',
          },
        ],
      },
      {
        // Private pages: never cached by browser or Cloudflare CDN
        source: '/(erp|account|conta|auth|cart|sacola|profile|perfil|pedidos|dashboard|payment|checkout|ddt-admin|entregadores|favoritos|print|select-erp|invite|quote|os|reembolso)(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'private, no-store, no-cache, must-revalidate',
          },
          {
            key: 'CDN-Cache-Control',
            value: 'no-store',
          },
          {
            key: 'Cloudflare-CDN-Cache-Control',
            value: 'no-store',
          },
        ],
      },
      {
        // Dedicated referral capture route (/r/CODIGO): never cached
        source: '/r/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'private, no-store, no-cache, must-revalidate',
          },
          {
            key: 'CDN-Cache-Control',
            value: 'no-store',
          },
          {
            key: 'Cloudflare-CDN-Cache-Control',
            value: 'no-store',
          },
        ],
      },
      {
        // Baseline MIME-sniffing & Permissions-Policy protection on static/excluded routes
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Permissions-Policy',
            value: 'geolocation=(self), microphone=(), camera=(self), payment=()',
          },
        ],
      },
      {
        // Offline PWA fallback page (excluded from proxy.ts matcher)
        source: '/~offline',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; object-src 'none';",
          },
        ],
      },
    ]
  },
  async redirects() {
    return [
      {
        source: '/institucional/inicio',
        destination: '/institucional/vender',
        permanent: true,
      },
      {
        source: '/produto/:slug/:cidadeUf/p/:id',
        destination: '/:cidadeUf/:slug/p/:id',
        permanent: true,
      },
      {
        source: '/vitrine/:slug/:cidadeUf/v/:id',
        destination: '/:cidadeUf/:slug/v/:id',
        permanent: true,
      },
    ]
  },
}

const sentryConfig = withSentryConfig(withSerwist(nextConfig), {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: "dudit-p3",

  project: "dudit",

  // Only print logs for uploading source maps in CI
  silent: !(process.env.CI || isRailwayBuild),

  // Skip source map *generation* (not just upload) on the Railway build.
  // Desabilitando geração, o @sentry/nextjs não força o webpack
  // (devtool = source-map/hidden-source-map) e o compile fica bem mais rápido.
  // O Sentry continua capturando erros em runtime via SENTRY_DSN; as stack
  // traces ficam minificadas nesse ambiente.
  sourcemaps: {
    disable: Boolean(isRailwayBuild || process.env.CI || process.env.BUILD_FOR_RENDER),
  },

  authToken:
    process.env.CI || process.env.BUILD_FOR_RENDER ? undefined : process.env.SENTRY_AUTH_TOKEN,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Keep source-map upload bounded for the MVP build while preserving stack traces.
  widenClientFileUpload: false,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers and CORS issues.
  // This can increase your server load as well as your hosting bill.
  // Note: The configured route is excluded from Next.js middleware to avoid interfering with client-side error reporting.
  tunnelRoute: "/monitoring",

  webpack: {
    // Keep automatic capture enabled for App Router pages, route handlers and server actions.
    autoInstrumentServerFunctions: true,

    // Dudit runs on Railway/Render + cron-job.org, not Vercel Crons.
    automaticVercelMonitors: false,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
});

// Remove tags <meta name="sentry-trace"> e <meta name="baggage"> injetadas
// automaticamente pelo @sentry/nextjs no <head> do HTML (evita trace_id em HTML cacheado).
function stripSentryClientTraceMetadata(config) {
  if (Array.isArray(config?.experimental?.clientTraceMetadata)) {
    config.experimental.clientTraceMetadata =
      config.experimental.clientTraceMetadata.filter(
        (key) => key !== "baggage" && key !== "sentry-trace"
      );
  }
  return config;
}

export default typeof sentryConfig === "function"
  ? async (...args) => stripSentryClientTraceMetadata(await sentryConfig(...args))
  : stripSentryClientTraceMetadata(sentryConfig);
