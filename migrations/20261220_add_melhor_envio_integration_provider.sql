-- ============================================================================
-- Seed Melhor Envio (API v2) into integration_providers catalog
-- ============================================================================

INSERT INTO public.integration_providers (slug, category, name, is_active, docs_url)
VALUES (
  'melhor_envio',
  'shipping',
  'Melhor Envio',
  true,
  'https://docs.melhorenvio.com.br'
)
ON CONFLICT (slug) DO UPDATE SET
  category = EXCLUDED.category,
  name = EXCLUDED.name,
  is_active = true,
  docs_url = EXCLUDED.docs_url,
  updated_at = now();
