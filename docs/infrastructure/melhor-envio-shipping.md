# Melhor Envio - Integração OAuth 2.0, Cotação Multi-Transportadora e Webhooks

## Visão geral

O Melhor Envio funciona em paralelo com a SuperFrete na Dudit:

- **Conexão OAuth 2.0:** `/api/integrations/melhor-envio/oauth/start` e `/api/integrations/melhor-envio/oauth/callback`
- **Renovação automática de token:** `getValidMelhorEnvioClient` renova `access_token` (30 dias) e `refresh_token` (45 dias) com lock in-process por parceiro para evitar dupla rotação concorrente.
- **Cotação paralela no checkout:** [carrier-checkout.ts](../../lib/services/shipping/carrier-checkout.ts) consulta SuperFrete e Melhor Envio em paralelo (`Promise.allSettled`), com circuit breakers independentes, cache unificado (memória 3 min + Redis 15 min) e deduplicação automática de serviços equivalentes (ex.: Correios PAC) mantendo sempre a **menor tarifa** para o comprador.
- **Webhook em tempo real:** `POST /api/shipping/melhor-envio/webhook` (valida `X-ME-Signature` via HMAC-SHA256 usando o `client_secret` do aplicativo).
- **Reconciliação automática:** o cron existente `GET /api/cron/superfrete-reconcile` já reconcilia etiquetas abertas tanto de `superfrete` quanto de `melhor_envio` (não precisa criar um novo cron).

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `MELHOR_ENVIO_CLIENT_ID` | Client ID do aplicativo parceiro de produção na Área Dev do Melhor Envio |
| `MELHOR_ENVIO_CLIENT_SECRET` | Client Secret do aplicativo de produção (também valida `X-ME-Signature` no webhook) |
| `MELHOR_ENVIO_SANDBOX_CLIENT_ID` | *(Opcional)* Client ID do aplicativo no ambiente Sandbox (`sandbox.melhorenvio.com.br`) |
| `MELHOR_ENVIO_SANDBOX_CLIENT_SECRET` | *(Opcional)* Client Secret do aplicativo Sandbox |
| `MELHOR_ENVIO_CONTACT_EMAIL` | *(Opcional)* E-mail usado no header `User-Agent` obrigatório (padrão: `suporte@dudit.com.br`) |
| `OAUTH_STATE_SECRET` | Segredo HMAC já usado para assinar `state` do OAuth2 |

> **Credenciais por loja (fallback):** se as envs globais não estiverem configuradas, o lojista pode informar seu próprio Client ID e Client Secret diretamente no modal de configuração em **Configurações → Integrações → Melhor Envio** (salvos criptografados em `partner_integrations.credentials`).

## URLs para cadastrar na Área Dev do Melhor Envio

- **Redirect URI (Callback OAuth):** `https://SEU_DOMINIO/api/integrations/melhor-envio/oauth/callback`
- **Webhook URL:** `https://SEU_DOMINIO/api/shipping/melhor-envio/webhook`

## Migration

Execute `migrations/20261220_add_melhor_envio_integration_provider.sql` no Supabase para registrar `melhor_envio` em `public.integration_providers` (o callback OAuth também faz `upsert` defensivo como segurança extra).
