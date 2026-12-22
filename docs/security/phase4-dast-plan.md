# Plano de Execução da Fase 4 — DAST Passivo e Integrações Externas (Dudit)

Este documento prepara a infraestrutura segura para testes dinâmicos (DAST) e validação de integrações externas em ambiente local ou de homologação. **Nenhum Active Scan destrutivo é executado nesta etapa e nenhuma credencial é embutida no repositório.**

---

## 1. Infraestrutura de DAST Passivo (OWASP ZAP via Docker)

- **Ambiente verificado:** Docker `29.4.3` disponível localmente.
- **Imagem oficial:** `ghcr.io/zaproxy/zaproxy:stable` executando exclusivamente `zap-baseline.py` (spider passivo + regras passivas de headers, cookies, CSP, CORS, vazamento de dados).
- **Arquivos criados:**
  - `.zap/rules.tsv` — regras passivas calibradas para Next.js 16.
  - `scripts/dast/zap-baseline.ps1` — runner seguro que bloqueia domínios de produção e salva relatórios HTML/JSON/Markdown em `reports/dast/`.

### Como executar localmente (Passivo)
1. Subir a aplicação apontando para o banco de homologação/teste (`npm run dev` ou `npm run start` em `http://localhost:3000`).
2. Executar:
   ```powershell
   .\scripts\dast\zap-baseline.ps1 -TargetUrl "http://host.docker.internal:3000"
   ```
3. Revisar os relatórios gerados em `reports/dast/` antes de evoluir para qualquer teste autenticado.

---

## 2. Inventário de Endpoints da API (85 rotas mapeadas)

| Grupo | Rotas | Autenticação / Controle | Candidato OpenAPI |
| :--- | :--- | :--- | :--- |
| **Públicos / Utilitários** | `/api/health`, `/api/csrf-token`, `/api/system/announcement`, `/api/cep`, `/api/cnpj`, `/api/mercadopago/zip-code`, `/api/assets/qr-dino`, `/api/marketplace/view`, `/api/marketplace/customer-reviews`, `/api/marketplace/recommendations`, `/api/log-error` | Rate limit / Público controlado | Sim (parcial: `health`, `cep`, `cnpj`, `announcement`, `recommendations`) |
| **Auth / Sessão** | `/api/auth/create-profile`, `/api/auth/logout-audit` | Supabase Session JWT | Não (interno de sessão) |
| **Pagamentos & Billing (Sensíveis)** | `/api/mercadopago/process-payment`, `/api/mercadopago/process-erp-payment`, `/api/mercadopago/create-preference`, `/api/mercadopago/get-payment`, `/api/mercadopago/subscription-payment/[paymentId]`, `/api/billing/subscriptions/[id]/manual-payment`, `/api/checkout/recover-payment`, `/api/orders/cancel-deposit`, `/api/orders/confirm-deposit`, `/api/orders/retry-payment`, `/api/orders/sync-payment-status`, `/api/orders/sync-payment-status-batch` | `requireActiveApiUser` + CSRF + RBAC/Ownership + Rate Limit | Sim (documentação interna de contratos JSON) |
| **ERP & PDFs** | `/api/erp/appointments`, `/api/erp/customers/[customerId]/reviews`, `/api/erp/label-installments`, `/api/erp/label-variants`, `/api/pdf/[type]/[id]`, `/api/pdf/dre`, `/api/pdf/labels`, `/api/pdf/recibo-assinatura/[id]`, `/api/dossie/[orderId]`, `/api/emails/send` | `requireActiveApiUser` + `requirePartnerAccess` / `requireStorePermission` | Sim (`erp/*`, `pdf/*`) |
| **IA & Moderação** | `/api/ai/generate-product-details`, `/api/ai/extract-menu`, `/api/ai/suggest-cest`, `/api/ai/suggest-ncm`, `/api/moderation/check-image`, `/api/moderation/process` | `requireActiveApiUser` + CSRF + Cota Atômica Redis | Sim (`ai/*`) |
| **Uploads R2 & Mídia** | `/api/upload-image`, `/api/r2/presigned-url`, `/api/r2/get-signed-url`, `/api/r2/delete-file`, `/api/r2/video-upload`, `/api/r2/community-video-upload`, `/api/r2/returns-evidence`, `/api/r2/billing-refund-evidence`, `/api/video/metadata` | `requireActiveApiUser` + Magic Bytes + SHA-256 + Ownership | Sim (`r2/*`) |
| **OAuth Integrações** | `/api/mercadopago/oauth/{start,callback}`, `/api/integrations/bling/oauth/{start,callback}`, `/api/integrations/melhor-envio/oauth/{start,callback}` | Sessão ativa + `state` HMAC em cookie `HttpOnly` | Não (fluxo redirect OAuth2) |
| **Webhooks Externos** | `/api/mercadopago/webhook`, `/api/mercadopago/webhook/subscription`, `/api/integrations/bling/webhook`, `/api/integrations/tiny/webhook`, `/api/shipping/melhor-envio/webhook`, `/api/shipping/superfrete/webhook`, `/api/webhooks/supabase`, `/api/whatsapp/webhook/*` | Assinatura HMAC / Bearer dedicada + Fail-Closed | Sim (especificação de webhooks) |
| **Crons & Jobs Internos** | `/api/cron/*` (10 rotas), `/api/internal/jobs/*` (8 rotas) | Header `Authorization: Bearer <CRON_SECRET>` / QStash Signature | Não (interno) |

---

## 3. Mapeamento de Fluxos de Autenticação e Procedimento para Testes Autenticados

1. **Autenticação de Usuário (Marketplace / ERP):**
   - Login via Supabase Auth (`sb-<project-ref>-auth-token` em cookie `HttpOnly` + `SameSite=Lax`).
   - Mutação em APIs financeiras/IA exige adicionalmente cookie + header `X-CSRF-Token` obtido em `GET /api/csrf-token`.
2. **Autenticação Administrativa (`/ddt-admin/*`):**
   - Requer registro ativo em `admin_users` + verificação de escopo (`requireAdmin` / `requireAdminScope` / `requireSuperAdmin`).
   - Operações críticas exigem token single-use de reautenticação (`admin_step_up_tokens` via `requestStepUpToken`).
3. **Procedimento Seguro para Scan Autenticado na Fase 4:**
   - Criar 2 tenants sintéticos dedicados em homologação (`tenant-a@test`, `tenant-b@test`, além de um `employee-store-a@test` e um `banned@test`).
   - Exportar apenas os cookies de sessão da conta de teste de homologação via variável local temporária (nunca versionar) para injeção no ZAP Replacer / script de contexto.
   - Validar passivamente: ausência de PII de `tenant-b`, `Cache-Control: private, no-store` em respostas autenticadas, rejeição `403` para `banned@test` e rejeição `403` sem `X-CSRF-Token`.

---

## 4. Variáveis de Ambiente Necessárias para Sandbox do Mercado Pago

Para validar fluxos reais de checkout, PIX, assinatura e reembolso em **sandbox** na Fase 4, configurar manualmente no ambiente de homologação (apenas credenciais `TEST-*`, nunca produção):

- `MERCADOPAGO_ACCESS_TOKEN` (token de teste `TEST-...` da conta de plataforma sandbox)
- `NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY` (chave pública `TEST-...` correspondente)
- `MERCADOPAGO_CLIENT_ID` e `MERCADOPAGO_CLIENT_SECRET` (app sandbox para fluxo OAuth de vendedores)
- `MERCADOPAGO_WEBHOOK_SECRET` (segredo de assinatura HMAC dos webhooks de pagamento sandbox)
- `MERCADOPAGO_SUBSCRIPTION_WEBHOOK_SECRET` (segredo HMAC para webhooks de assinatura, se separado)
- `APP_URL` (URL HTTPS pública de homologação/tunnel para entrega de webhooks sandbox)
- Contas de teste compradora e vendedora geradas no painel Mercado Pago Developers (sandbox).

---

## 5. Plano de Verificação de Cache da Cloudflare

Antes e durante a Fase 4, auditar as regras de Cache / WAF na Cloudflare para garantir zero cache compartilhado de dados privados entre tenants:

1. **Regras de Bypass Obrigatórias:**
   - `/api/*` → **Bypass Cache** (exceto assets públicos explicitamente versionados como `/api/assets/qr-dino`).
   - `/erp/*`, `/ddt-admin/*`, `/conta/*`, `/checkout/*`, `/entregador/*` → **Bypass Cache**.
2. **Validação por `curl -I` em Homologação:**
   - Confirmar `CF-Cache-Status: DYNAMIC` ou `BYPASS` em `/api/pdf/*`, `/api/orders/*`, `/api/mercadopago/*`, `/erp/*` e `/ddt-admin/*`.
   - Confirmar presença de `Cache-Control: private, no-store` (ou `no-store`) em todas as respostas autenticadas.
   - Confirmar que cabeçalhos `Set-Cookie` nunca são cacheados na borda e que `X-Frame-Options`, `X-Content-Type-Options`, `Strict-Transport-Security` e `Content-Security-Policy` permanecem íntegros após o proxy Cloudflare.
3. **Bucket R2:**
   - Confirmar que arquivos privados (evidências de devolução, documentos fiscais, recibos) não são servidos em domínio público sem URL assinada de curta duração e que uploads XML/HTML/SVG não executam scripts inline (`Content-Disposition: attachment` / bloqueio de extensão).

---

## 6. Limitações Conhecidas e Aceitas de Plano

- **Supabase Leaked Password Protection (HaveIBeenPwned):** Recurso exclusivo de planos pagos do Supabase. Como o projeto utiliza o plano gratuito, **esta proteção não será habilitada** e permanece registrada como limitação conhecida e aceita.
- **Controles compensatórios ativos:** política de senha forte na aplicação, rate limiting distribuído (Upstash Redis) em login/recuperação/alteração de senha, step-up re-authentication em ações críticas de admin, revogação imediata de sessões GoTrue + bloqueio de JWT ativo em contas banidas ou em exclusão (`requireActiveApiUser` + `requireUser`).
