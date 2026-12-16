-- ============================================================================
-- Fix: community_videos.linked_item_id precisa aceitar short_id de coleções
-- ============================================================================
-- Produtos/serviços usam UUID, mas coleções são referenciadas pelo short_id
-- (token textual base64url). A coluna era UUID, então salvar um vídeo vinculado
-- a uma coleção falhava com "invalid input syntax for type uuid".
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'community_videos'
      AND column_name = 'linked_item_id'
      AND data_type = 'uuid'
  ) THEN
    ALTER TABLE public.community_videos
      ALTER COLUMN linked_item_id TYPE TEXT USING linked_item_id::text;
  END IF;
END $$;

COMMENT ON COLUMN public.community_videos.linked_item_id IS
  'ID do item vinculado: UUID para product/service, short_id (ou UUID) para collection';
