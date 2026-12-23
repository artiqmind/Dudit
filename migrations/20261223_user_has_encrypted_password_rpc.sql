-- Verifica com precisão se o usuário possui senha cadastrada em auth.users
-- (usuários criados via Magic Link / OTP têm identity provider='email', mas encrypted_password vazio).
CREATE OR REPLACE FUNCTION public.user_has_encrypted_password(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = auth, public
AS $$
  SELECT COALESCE(NULLIF(encrypted_password, '') IS NOT NULL, false)
  FROM auth.users
  WHERE id = p_user_id;
$$;

REVOKE ALL ON FUNCTION public.user_has_encrypted_password(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.user_has_encrypted_password(uuid) TO service_role;
