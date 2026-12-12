import type { MetadataRoute } from 'next'

import { versionedIconUrl } from '@/lib/pwa-icons'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Dudit | Descubra. Anuncie. Organize.',
    short_name: 'Dudit',
    description:
      'Sistema completo de gestão comercial e vendas com 0% de comissão: venda no balcão (PDV), online na sua cidade ou envie para todo o Brasil via transportadoras e Correios.',
    start_url: '/',
    display: 'standalone',
    background_color: '#09211b',
    theme_color: '#09211b',
    orientation: 'any',
    categories: ['business', 'shopping', 'productivity', 'local'],
    lang: 'pt-BR',
    dir: 'ltr',
    icons: [
      { src: versionedIconUrl('/icons/icon-72x72.png'), sizes: '72x72', type: 'image/png', purpose: 'any' },
      { src: versionedIconUrl('/icons/icon-96x96.png'), sizes: '96x96', type: 'image/png', purpose: 'any' },
      { src: versionedIconUrl('/icons/icon-128x128.png'), sizes: '128x128', type: 'image/png', purpose: 'any' },
      { src: versionedIconUrl('/icons/icon-144x144.png'), sizes: '144x144', type: 'image/png', purpose: 'any' },
      { src: versionedIconUrl('/icons/icon-152x152.png'), sizes: '152x152', type: 'image/png', purpose: 'any' },
      { src: versionedIconUrl('/icons/icon-192x192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: versionedIconUrl('/icons/icon-384x384.png'), sizes: '384x384', type: 'image/png', purpose: 'any' },
      { src: versionedIconUrl('/icons/icon-512x512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: versionedIconUrl('/icons/icon-maskable-192x192.png'),
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: versionedIconUrl('/icons/icon-maskable-512x512.png'),
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
