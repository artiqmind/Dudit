-- Migration: Update plan limits (images_per_item & Crescer catalog limit)
-- Aligns DB limits with the updated pricing structure and logistics add-ons:
--   free    -> images_per_item: 5 (up from 2; items stays 15, bumped to 30 via national_selling_pack add-on)
--   crescer -> items: 200 (up from 100), images_per_item: 8 (up from 5)
--   escalar -> images_per_item: 15 (aligned with UI & plan-tier.ts, up from 10)

BEGIN;

UPDATE public.plans
SET limits_json = COALESCE(limits_json, '{}'::jsonb) || '{"images_per_item": 5}'::jsonb,
    updated_at = NOW()
WHERE slug = 'free';

UPDATE public.plans
SET limits_json = COALESCE(limits_json, '{}'::jsonb) || '{"items": 200, "images_per_item": 8}'::jsonb,
    updated_at = NOW()
WHERE slug = 'crescer';

UPDATE public.plans
SET limits_json = COALESCE(limits_json, '{}'::jsonb) || '{"images_per_item": 15}'::jsonb,
    updated_at = NOW()
WHERE slug = 'escalar';

COMMIT;
