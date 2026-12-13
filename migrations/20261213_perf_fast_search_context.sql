-- ============================================================================
-- Migration: 20261213_perf_fast_search_context.sql
--
-- Eliminates 8 MATERIALIZED CTEs in `public.build_marketplace_search_context`
-- that caused ~1,100 shared buffer hits and 46-158ms of pure planning overhead
-- per cold Supavisor/PgBouncer transaction on a 136-row synonym table.
--
-- Preserves identical `expanded_terms` and `tsq` output while adding a zero-join
-- fast path when no synonym groups match.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.build_marketplace_search_context(p_query TEXT)
RETURNS TABLE (
  expanded_terms TEXT[],
  tsq TSQUERY
)
LANGUAGE plpgsql
STABLE
PARALLEL SAFE
SET search_path = public, extensions, pg_temp
AS $function$
DECLARE
  v_norm TEXT;
  v_tokens TEXT[];
  v_expanded TEXT[];
  v_tsquery_text TEXT;
  v_tsq TSQUERY;
  v_has_synonyms BOOLEAN := FALSE;
  v_matched_group_ids UUID[];
  v_phrase_group_ids UUID[];
  v_extra_or TEXT;
BEGIN
  v_norm := public.normalize_search_text(p_query);

  IF v_norm = '' THEN
    expanded_terms := ARRAY[]::TEXT[];
    tsq := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  v_tokens := public.mp_extract_search_tokens(v_norm);

  -- 1. Lightweight lookup: find any matching token or phrase synonym groups
  SELECT array_agg(DISTINCT synonym.group_id)
  INTO v_matched_group_ids
  FROM public.marketplace_synonym_terms synonym
  JOIN public.marketplace_synonym_groups synonym_group
    ON synonym_group.id = synonym.group_id
   AND synonym_group.is_active
  WHERE synonym.is_active
    AND position(' ' IN synonym.term_normalized) = 0
    AND synonym.term_normalized = ANY(v_tokens);

  IF position(' ' IN v_norm) > 0 THEN
    SELECT array_agg(DISTINCT synonym.group_id)
    INTO v_phrase_group_ids
    FROM public.marketplace_synonym_terms synonym
    JOIN public.marketplace_synonym_groups synonym_group
      ON synonym_group.id = synonym.group_id
     AND synonym_group.is_active
    WHERE synonym.is_active
      AND position(' ' IN synonym.term_normalized) > 0
      AND (
        v_norm = synonym.term_normalized
        OR position(' ' || synonym.term_normalized || ' ' IN ' ' || v_norm || ' ') > 0
      );
  END IF;

  v_has_synonyms := (v_matched_group_ids IS NOT NULL AND cardinality(v_matched_group_ids) > 0)
                 OR (v_phrase_group_ids IS NOT NULL AND cardinality(v_phrase_group_ids) > 0);

  -- 2. Fast path: no synonym groups matched (majority of queries) -> skip synonym expansion CTEs
  IF NOT v_has_synonyms THEN
    SELECT
      array_agg(DISTINCT t ORDER BY t)
    INTO v_expanded
    FROM unnest(v_tokens) AS t
    WHERE coalesce(t, '') <> '';

    SELECT string_agg('(' || term_expr || ')', ' & ' ORDER BY ordinality)
    INTO v_tsquery_text
    FROM (
      SELECT
        ordinality,
        CASE
          WHEN length(token) >= 4
           AND token ~ '^[a-z0-9]+$'
           AND stem IS NOT NULL
           AND length(stem) >= 4
           AND length(stem) >= length(token) - 1
            THEN token || ':*'
          ELSE token
        END AS term_expr
      FROM (
        SELECT
          token,
          ordinality,
          (SELECT lexeme FROM unnest(to_tsvector('portuguese', token)) LIMIT 1) AS stem
        FROM unnest(coalesce(v_tokens, ARRAY[]::TEXT[])) WITH ORDINALITY AS input(token, ordinality)
        WHERE coalesce(token, '') <> ''
      ) s
    ) q;
  ELSE
    -- 3. Synonym expansion path (compact, non-materialized)
    WITH all_group_ids AS (
      SELECT unnest(coalesce(v_matched_group_ids, ARRAY[]::UUID[])) AS group_id
      UNION
      SELECT unnest(coalesce(v_phrase_group_ids, ARRAY[]::UUID[])) AS group_id
    ),
    token_group_pairs AS (
      SELECT DISTINCT
        t.token,
        syn.term_normalized AS term
      FROM unnest(v_tokens) AS t(token)
      JOIN public.marketplace_synonym_terms m
        ON m.is_active
       AND position(' ' IN m.term_normalized) = 0
       AND m.term_normalized = t.token
       AND m.group_id = ANY(coalesce(v_matched_group_ids, ARRAY[]::UUID[]))
      JOIN public.marketplace_synonym_terms syn
        ON syn.group_id = m.group_id
       AND syn.is_active
    ),
    phrase_terms AS (
      SELECT DISTINCT syn.term_normalized AS term
      FROM public.marketplace_synonym_terms syn
      WHERE syn.is_active
        AND syn.group_id = ANY(coalesce(v_phrase_group_ids, ARRAY[]::UUID[]))
    ),
    group_keywords AS (
      SELECT DISTINCT norm_kw AS term
      FROM all_group_ids g_id
      JOIN public.marketplace_synonym_groups sg
        ON sg.id = g_id.group_id AND sg.is_active
      CROSS JOIN LATERAL unnest(coalesce(sg.category_keywords, ARRAY[]::TEXT[])) AS kw(val)
      CROSS JOIN LATERAL (SELECT public.normalize_search_text(kw.val) AS norm_kw) n
      WHERE n.norm_kw <> ''
    ),
    all_expanded AS (
      SELECT token AS term FROM unnest(v_tokens) AS token WHERE coalesce(token, '') <> ''
      UNION
      SELECT term FROM token_group_pairs
      UNION
      SELECT term FROM phrase_terms
      UNION
      SELECT term FROM group_keywords
    ),
    input_tokens AS (
      SELECT
        token,
        ordinality,
        (SELECT lexeme FROM unnest(to_tsvector('portuguese', token)) LIMIT 1) AS stem
      FROM unnest(coalesce(v_tokens, ARRAY[]::TEXT[])) WITH ORDINALITY AS input(token, ordinality)
      WHERE coalesce(token, '') <> ''
    ),
    tsquery_terms AS (
      SELECT
        input.token,
        input.ordinality,
        CASE
          WHEN length(input.token) >= 4
           AND input.token ~ '^[a-z0-9]+$'
           AND input.stem IS NOT NULL
           AND length(input.stem) >= 4
           AND length(input.stem) >= length(input.token) - 1
            THEN input.token || ':*'
          ELSE input.token
        END AS term_expr
      FROM input_tokens input
      UNION
      SELECT
        input.token,
        input.ordinality,
        replace(tgp.term, ' ', ' & ') AS term_expr
      FROM input_tokens input
      JOIN token_group_pairs tgp ON tgp.token = input.token
    ),
    tsquery_clauses AS (
      SELECT
        ordinality,
        '(' || string_agg(term_expr, ' | ' ORDER BY term_expr) || ')' AS clause
      FROM tsquery_terms
      WHERE coalesce(term_expr, '') <> ''
      GROUP BY token, ordinality
    )
    SELECT
      coalesce((SELECT array_agg(term ORDER BY term) FROM all_expanded), v_tokens),
      (SELECT string_agg(clause, ' & ' ORDER BY ordinality) FROM tsquery_clauses),
      (SELECT string_agg('(' || replace(term, ' ', ' & ') || ')', ' | ' ORDER BY term) FROM phrase_terms WHERE coalesce(term, '') <> '')
    INTO v_expanded, v_tsquery_text, v_extra_or;

    IF v_extra_or IS NOT NULL THEN
      v_tsquery_text := '(' || v_tsquery_text || ') | ' || v_extra_or;
    END IF;
  END IF;

  BEGIN
    v_tsq := to_tsquery('portuguese', v_tsquery_text);
  EXCEPTION WHEN OTHERS THEN
    v_tsq := plainto_tsquery('portuguese', v_norm);
  END;

  IF v_tsq IS NULL OR v_tsq = ''::TSQUERY THEN
    v_tsq := plainto_tsquery('portuguese', v_norm);
  END IF;

  expanded_terms := coalesce(v_expanded, v_tokens, ARRAY[]::TEXT[]);
  tsq := v_tsq;
  RETURN NEXT;
END;
$function$;

COMMIT;
