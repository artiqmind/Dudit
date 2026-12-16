# Perfil econômico de memória (Railway)

O Next.js não tem `X_ENABLED=false` como o Evolution API: não existe feature
plugável para desligar em runtime. O que dá para controlar é **quanto entra no
processo** — teto de heap, browser headless, caches locais e SDKs.

Todas as flags abaixo são **opt-in**: sem a env definida, o comportamento é
exatamente o de antes.

| Env | Default | Efeito |
| --- | --- | --- |
| `DUDIT_MAX_OLD_SPACE_MB` | desligado | Teto do old space do `next start` (`scripts/start.mjs`). A maior alavanca. |
| `DUDIT_MAX_SEMI_SPACE_MB` | desligado | Tamanho do young gen. `16` reduz pico sem custo perceptível. |
| `DUDIT_PDF_BROWSER_IDLE_MS` | `0` (nunca fecha) | Fecha o Chromium depois de N ms sem gerar PDF. |
| `DUDIT_SEARCH_CACHE_ENTRIES` | `500` | Entradas do cache de busca em memória. |
| `DUDIT_MEMORY_DIAGNOSTICS` | `false` | Log `[DUDIT_MEMORY]` com RSS/heap/external, `pid`, réplica e uptime. |
| `DUDIT_MEMORY_DIAGNOSTICS_INTERVAL_MS` | `10000` | Intervalo entre amostras (mínimo 1000). |
| `SENTRY_TRACES_SAMPLE_RATE` | `0` | Fração de requests rastreada pelo Sentry (APM). `0` = sem traces. |
| `SENTRY_DISABLED` | `false` | Para o envio ao Sentry (o SDK continua carregado). |

## Por que o teto de heap é o principal

Em container, o `totalmem()` que o Node lê é o do host, não o limite do plano.
Num container de 512 MB o V8 assume que pode crescer até ~2 GB e só coleta
quando o RSS já estourou — aí o Railway mata por OOM antes de o JS reclamar.

Por isso o teto **não pode ir em `NODE_OPTIONS`**: essa env também roda no
`next build` e o webpack precisa de muito mais heap. `scripts/start.mjs` aplica
a flag só no processo do `next start`. O `npm run start:next` continua sendo o
start puro, para debug e comparação.

> **Se o serviço usa um Start Command customizado no Railway, `npm start` não
> roda.** O wrapper só é acionado por `npm start`. Nesse caso, ou troque o final
> do comando por `node scripts/start.mjs`, ou passe as flags direto:
> `node --max-old-space-size=320 --max-semi-space-size=16 node_modules/next/dist/bin/next start`
> (essa segunda forma evita o processo extra do npm/npx). Para confirmar que o
> teto valeu, olhe `heapLimitMiB` no log `[DUDIT_MEMORY]`.

Regra prática: `DUDIT_MAX_OLD_SPACE_MB` ≈ 60–70% da RAM do container.

| RAM do container | `DUDIT_MAX_OLD_SPACE_MB` | `DUDIT_SEARCH_CACHE_ENTRIES` |
| --- | --- | --- |
| 512 MB | `320` | `50` |
| 1 GB | `640` | `150` |
| 2 GB | `1280` | `500` (default) |

## O Chromium é o segundo maior

`lib/pdf/generator.ts` reaproveita um único browser entre requisições. Sem
`DUDIT_PDF_BROWSER_IDLE_MS`, depois do **primeiro** PDF ele fica residente para
sempre (100–200 MB) mesmo que ninguém gere outro no dia. Com a env definida, o
browser é fechado quando a última requisição termina e o timer expira; a próxima
geração abre um novo (custo de ~1 s).

`60000` é um bom começo. Use `0` para voltar ao comportamento antigo.

## Rollout

1. `DUDIT_MEMORY_DIAGNOSTICS=true` — subir e observar `[DUDIT_MEMORY]` por ~30 min
   com tráfego, para ter a linha de base do RSS. Se aparecerem amostras com `pid`
   diferentes intercaladas, são processos distintos (réplicas ou deploy drenando),
   não um processo oscilando.
2. `DUDIT_MAX_OLD_SPACE_MB` — reduz o piso; é aqui que o OOM normalmente some.
3. `DUDIT_PDF_BROWSER_IDLE_MS` — reduz o pico depois de gerar PDF.
4. `DUDIT_SEARCH_CACHE_ENTRIES` — só se o RSS continuar subindo ao longo do dia
   (crescimento lento = cache, não vazamento).

Se o RSS **crescer sem parar** em vez de estabilizar, o problema não é config:
liga o diagnóstico e compara `heapUsed` com `rss`. `rss` subindo com `heapUsed`
estável é memória nativa (Chromium, buffers), não vazamento de JS.

## O que não ajuda

- `DISABLE_PWA`, service worker, `optimizeCss`, `SERVER_DISABLE_DOCS`: nada disso
  roda no server em produção.
- `output: 'standalone'`: economiza disco/imagem, não RSS.
- Remover `chromium` do `railpack.json`: economiza ~300 MB de imagem, mas quebra
  a geração de PDF; não muda o RSS em repouso.
- `reactStrictMode`: é só desenvolvimento.

## Sentry: erro sim, trace não

`tracesSampleRate` era `0.1` fixo. Agora é `0` por padrão e configurável por
`SENTRY_TRACES_SAMPLE_RATE`, porque o uso real é exceção + rota — e rota vem do
`onRequestError`, não de tracing.

O que `0` não afeta: captura de exceção (`sampleRate` de erro é outro parâmetro,
continua 100%), breadcrumbs, stacktrace, `tunnelRoute` (`/monitoring`) e o
agrupamento por rota. O que some é só a aba de trace/waterfall e as métricas de
latência por rota.

Para voltar a ter APM pontual, basta `SENTRY_TRACES_SAMPLE_RATE=0.05` no serviço,
sem deploy. `beforeSendTransaction`/`beforeSendSpan` continuam no código e passam
a valer sozinhos quando o rate for maior que zero.
