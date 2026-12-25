-- ============================================================================
-- Dudit Public API v1: Per-partner API keys & outbound webhooks
--
--   partner_api_keys  - hashed bearer tokens (ddt_live_...) scoped per partner
--   partner_webhooks  - outbound webhook endpoints with encrypted HMAC secrets
--
-- Security & RLS:
--   - Raw API keys are NEVER stored; only SHA-256 hex digest + display prefix.
--   - Webhook signing secrets are encrypted via cryptoService (public_api_webhook).
--   - All writes go through service-role admin client; RLS grants SELECT to
--     partner members only as defense in depth, using (SELECT auth.uid()).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.partner_api_keys (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id   UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  name         TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  key_prefix   TEXT NOT NULL,
  key_hash     TEXT NOT NULL UNIQUE,
  scopes       TEXT[] NOT NULL DEFAULT ARRAY['inventory:write', 'products:read', 'orders:read']::text[],
  is_active    BOOLEAN NOT NULL DEFAULT true,
  last_used_at TIMESTAMPTZ,
  revoked_at   TIMESTAMPTZ,
  created_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partner_api_keys_partner_active
  ON public.partner_api_keys (partner_id, is_active, created_at DESC);

COMMENT ON TABLE public.partner_api_keys IS
  'Per-partner API keys for Dudit Public API v1. Only SHA-256 hash and safe prefix are persisted.';

-- ─── Outbound partner webhooks ──────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.partner_webhooks (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id           UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  url                  TEXT NOT NULL CHECK (char_length(trim(url)) BETWEEN 8 AND 500),
  events               TEXT[] NOT NULL DEFAULT ARRAY['order.created', 'order.status_updated', 'order.cancelled']::text[],
  secret_encrypted     TEXT NOT NULL,
  is_active            BOOLEAN NOT NULL DEFAULT true,
  last_triggered_at    TIMESTAMPTZ,
  last_status_code     INTEGER,
  last_error           TEXT,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partner_webhooks_partner_active
  ON public.partner_webhooks (partner_id)
  WHERE is_active = true;

COMMENT ON TABLE public.partner_webhooks IS
  'Outbound webhook subscriptions per partner. Payloads are signed with HMAC-SHA256 using secret_encrypted.';

-- ─── updated_at triggers ────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS trg_partner_api_keys_updated_at ON public.partner_api_keys;
CREATE TRIGGER trg_partner_api_keys_updated_at
  BEFORE UPDATE ON public.partner_api_keys
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_partner_webhooks_updated_at ON public.partner_webhooks;
CREATE TRIGGER trg_partner_webhooks_updated_at
  BEFORE UPDATE ON public.partner_webhooks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ─── Row Level Security ─────────────────────────────────────────────────────

ALTER TABLE public.partner_api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_webhooks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "partner_api_keys_select_member" ON public.partner_api_keys;
CREATE POLICY "partner_api_keys_select_member" ON public.partner_api_keys
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.partner_users pu
      WHERE pu.partner_id = partner_api_keys.partner_id
        AND pu.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "partner_webhooks_select_member" ON public.partner_webhooks;
CREATE POLICY "partner_webhooks_select_member" ON public.partner_webhooks
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.partner_users pu
      WHERE pu.partner_id = partner_webhooks.partner_id
        AND pu.user_id = (SELECT auth.uid())
    )
  );
