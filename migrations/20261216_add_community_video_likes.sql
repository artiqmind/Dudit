-- ============================================================================
-- Migration: Community Video Likes & Discovery Index
-- ============================================================================
-- Adiciona curtidas leves em community_videos (com RPC atômica) e índice
-- parcial para consultas rápidas de vídeos aprovados no feed do marketplace.
-- ============================================================================

ALTER TABLE public.community_videos
  ADD COLUMN IF NOT EXISTS likes_count INTEGER NOT NULL DEFAULT 0 CHECK (likes_count >= 0);

CREATE TABLE IF NOT EXISTS public.community_video_likes (
  video_id UUID NOT NULL REFERENCES public.community_videos(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (video_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_community_video_likes_user_id
  ON public.community_video_likes(user_id);

CREATE INDEX IF NOT EXISTS idx_community_videos_approved_published
  ON public.community_videos(published_at DESC NULLS LAST)
  WHERE moderation_status = 'approved';

ALTER TABLE public.community_video_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "community_video_likes_select_own" ON public.community_video_likes;
CREATE POLICY "community_video_likes_select_own"
  ON public.community_video_likes FOR SELECT
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "community_video_likes_insert_own" ON public.community_video_likes;
CREATE POLICY "community_video_likes_insert_own"
  ON public.community_video_likes FOR INSERT
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "community_video_likes_delete_own" ON public.community_video_likes;
CREATE POLICY "community_video_likes_delete_own"
  ON public.community_video_likes FOR DELETE
  USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.toggle_community_video_like(
  p_video_id UUID,
  p_user_id UUID
)
RETURNS TABLE (liked BOOLEAN, likes_count INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_deleted INTEGER;
  v_new_count INTEGER;
BEGIN
  -- Garante que o vídeo existe e está aprovado
  IF NOT EXISTS (
    SELECT 1 FROM public.community_videos cv
    WHERE cv.id = p_video_id AND cv.moderation_status = 'approved'
  ) THEN
    RETURN;
  END IF;

  DELETE FROM public.community_video_likes cvl
  WHERE cvl.video_id = p_video_id AND cvl.user_id = p_user_id;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted > 0 THEN
    UPDATE public.community_videos cv
    SET likes_count = GREATEST(0, cv.likes_count - 1)
    WHERE cv.id = p_video_id
    RETURNING cv.likes_count INTO v_new_count;

    RETURN QUERY SELECT false, COALESCE(v_new_count, 0);
  ELSE
    INSERT INTO public.community_video_likes (video_id, user_id)
    VALUES (p_video_id, p_user_id)
    ON CONFLICT (video_id, user_id) DO NOTHING;

    UPDATE public.community_videos cv
    SET likes_count = cv.likes_count + 1
    WHERE cv.id = p_video_id
    RETURNING cv.likes_count INTO v_new_count;

    RETURN QUERY SELECT true, COALESCE(v_new_count, 0);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_community_video_like(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_community_video_like(UUID, UUID) TO service_role;
