-- Remove the legacy six-argument overload. The seven-argument function keeps
-- p_category optional and covers callers that omit it, while avoiding
-- PostgREST ambiguity between defaulted overloads.
DROP FUNCTION IF EXISTS public.browse_marketplace_by_score(
  text,
  integer,
  real,
  uuid,
  uuid[],
  uuid[]
);

NOTIFY pgrst, 'reload schema';
