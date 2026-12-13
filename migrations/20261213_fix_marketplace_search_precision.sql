-- ============================================================================
-- Migration: 20261213_fix_marketplace_search_precision.sql
--
-- Corrige falsos positivos graves na busca do marketplace (ex: "comida"
-- retornando Comedouro, Paracetamol 20 Comprimidos, Avaliação Física Completa,
-- Combo Corte + Barba, Alinhamento 3D, Troca de Óleo, Camiseta masculina;
-- "bolo de chocolate" / "corte de cabelo" / "tenis de corrida" retornando
-- Troca de Óleo, Reparo de Suspensão e Jogo de Lençol; "casa" retornando
-- roupas; "ar condicionado" retornando Arranhador para Gatos e Pneu Aro 17).
--
-- Causas raiz corrigidas:
--   1. `to_tsquery('portuguese', token || ':*')` aplicava stemmer antes do `:*`
--      (ex: "comida:*" -> 'com':*, "tenis:*" -> 'ten':*, "bolo:*" -> 'bol':*,
--      "casa:*" -> 'cas':*, "ar:*" -> 'ar':*), casando dezenas de palavras
--      não relacionadas. Agora `:*` só é aplicado quando o lexema após stem
--      tem >= 4 caracteres e não foi encurtado agressivamente pelo stemmer.
--   2. Stopwords em PT-BR ("de", "da", "do", "para", "com", etc.) não eram
--      removidas dos tokens nem de `expanded_terms`, fazendo "de" casar
--      sinônimos `LIKE 'de%'` (dedetizacao/desentupidora) e substring `'%de%'`
--      em nomes de produtos.
--   3. `matched_groups` em `build_marketplace_search_context` usava `LIKE token||'%'`
--      e `%` (trigram 0.3) sobre `marketplace_synonym_terms`, fazendo "casa"
--      casar "calca"/"camisa" (puxando todo o grupo de roupas) e "ar" casar
--      "ar condicionado" (puxando chaveiro, pedreiro, diarista, etc.). Agora
--      usa match exato de termo ou frase completa.
--   4. Grupos de sinônimos muito amplos misturavam itens irmãos distintos no
--      mesmo grupo (ex: camisa -> bermuda/calca, celular -> notebook, pneu ->
--      troca de oleo/guincho, ar condicionado -> chaveiro/diarista, pets ->
--      acessorio). Separados em grupos coesos + adicionados grupos de
--      alimentação ("comida" -> Alimentação) e saúde/farmácia ("remedio").
--   5. `mp_search_row_matches`, `mp_search_category_boost` e `mp_compute_search_rank`
--      faziam substring arbitrário `position(v_n IN v_name) > 0`, OR entre tokens
--      em buscas multi-palavra e `word_similarity > 0.28` (que dava 0.428 para
--      "comida" em "Comedouro"/"Comprimidos"/"Completa"). Agora usam fronteira
--      de palavra, exigem todos os tokens relevantes em buscas multi-palavra e
--      usam `strict_word_similarity >= 0.50` / `similarity >= 0.42` somente para
--      queries com >= 4 caracteres.
--
-- Idempotente e segura para rodar em produção.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. Helper de stopwords em PT-BR para filtragem de tokens de busca
-- ============================================================================

CREATE OR REPLACE FUNCTION public.mp_is_search_stopword(p_token TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public, extensions, pg_temp
AS $function$
  SELECT coalesce(p_token, '') = ANY (ARRAY[
    'a', 'as', 'o', 'os', 'e', 'ou',
    'de', 'da', 'das', 'do', 'dos',
    'em', 'no', 'na', 'nos', 'nas',
    'um', 'uma', 'uns', 'umas',
    'para', 'pra', 'pro', 'por', 'pelo', 'pela',
    'com', 'sem', 'que', 'se', 'ao', 'aos',
    'ate', 'sobre', 'entre', 'sob', 'apos', 'ante', 'contra', 'desde'
  ]);
$function$;

CREATE OR REPLACE FUNCTION public.mp_extract_search_tokens(p_norm_query TEXT)
RETURNS TEXT[]
LANGUAGE plpgsql
IMMUTABLE
PARALLEL SAFE
SET search_path = public, extensions, pg_temp
AS $function$
DECLARE
  v_raw TEXT[];
  v_filtered TEXT[];
BEGIN
  IF coalesce(p_norm_query, '') = '' THEN
    RETURN ARRAY[]::TEXT[];
  END IF;

  v_raw := regexp_split_to_array(p_norm_query, '\s+');

  SELECT array_agg(t ORDER BY ord)
  INTO v_filtered
  FROM unnest(v_raw) WITH ORDINALITY AS u(t, ord)
  WHERE t IS NOT NULL
    AND length(t) >= 2
    AND NOT public.mp_is_search_stopword(t);

  IF v_filtered IS NOT NULL AND cardinality(v_filtered) > 0 THEN
    RETURN v_filtered;
  END IF;

  -- Fallback se a query contiver apenas stopwords ou 1 caractere
  SELECT array_agg(t ORDER BY ord)
  INTO v_filtered
  FROM unnest(v_raw) WITH ORDINALITY AS u(t, ord)
  WHERE t IS NOT NULL AND t <> '';

  RETURN coalesce(v_filtered, ARRAY[]::TEXT[]);
END;
$function$;

-- ============================================================================
-- 2. Reorganizar grupos de sinônimos para evitar expansão cruzada ruidosa
-- ============================================================================

-- Novos grupos coesos (guarda-chuvas reais e sinônimos verdadeiros)
INSERT INTO public.marketplace_synonym_groups (name, slug, description, category_keywords)
VALUES
  (
    'Alimentação e Comida',
    'food_umbrella',
    'Comida, alimentos, refeições e categoria Alimentação',
    ARRAY['alimentacao']
  ),
  (
    'Saúde e Farmácia',
    'health_pharmacy',
    'Remédios, medicamentos, farmácia e drogaria',
    ARRAY['saude', 'farmacia']
  ),
  (
    'Camisas e Camisetas',
    'clothing_shirts',
    'Camisas, camisetas e blusas',
    ARRAY['camisa', 'camiseta', 'blusa']
  ),
  (
    'Bermudas e Shorts',
    'clothing_shorts',
    'Bermudas e shorts',
    ARRAY['bermuda', 'short']
  ),
  (
    'Celulares e Smartphones',
    'smartphones',
    'Celulares e smartphones',
    ARRAY['celular', 'smartphone']
  ),
  (
    'Pneus e Borracharia',
    'tires_and_wheels',
    'Pneus, borracharia e borracheiro',
    ARRAY['pneu', 'pneus', 'borracharia']
  ),
  (
    'Troca de Óleo e Lubrificantes',
    'oil_change',
    'Troca de óleo e lubrificantes automotivos',
    ARRAY['troca de oleo', 'oleo']
  ),
  (
    'Ar Condicionado e Climatização',
    'air_conditioning',
    'Ar condicionado, climatização e refrigeração',
    ARRAY['ar condicionado', 'climatizacao', 'refrigeracao']
  ),
  (
    'Limpeza e Diarista',
    'home_cleaning',
    'Diarista, faxina e faxineira',
    ARRAY['diarista', 'faxina', 'faxineira']
  ),
  (
    'Chaveiro e Fechaduras',
    'locksmith',
    'Chaveiro e fechaduras',
    ARRAY['chaveiro', 'fechadura']
  ),
  (
    'Barbearia e Barbeiro',
    'barbershop',
    'Barbeiro e barbearia',
    ARRAY['barbeiro', 'barbearia']
  ),
  (
    'Manicure e Unhas',
    'nails_beauty',
    'Manicure, pedicure e unhas',
    ARRAY['manicure', 'pedicure', 'unha']
  )
ON CONFLICT (slug) DO UPDATE
SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category_keywords = EXCLUDED.category_keywords,
  is_active = TRUE;

-- Ajustar grupos antigos para não misturar itens irmãos distintos
UPDATE public.marketplace_synonym_groups
SET category_keywords = ARRAY['moda', 'roupas', 'vestuario', 'moda e beleza']
WHERE slug = 'clothing';

UPDATE public.marketplace_synonym_groups
SET category_keywords = ARRAY['pets', 'pet']
WHERE slug = 'pets';

UPDATE public.marketplace_synonym_groups
SET category_keywords = ARRAY['automotivo']
WHERE slug = 'vehicles';

UPDATE public.marketplace_synonym_groups
SET category_keywords = ARRAY['tecnologia', 'eletronico', 'eletronicos']
WHERE slug = 'electronics';

UPDATE public.marketplace_synonym_groups
SET category_keywords = ARRAY['oficina', 'mecanica', 'autocenter', 'automotivo']
WHERE slug = 'automotive_services';

UPDATE public.marketplace_synonym_groups
SET category_keywords = ARRAY['cabeleireiro', 'salao', 'estetica', 'beleza e estetica']
WHERE slug = 'beauty_services';

UPDATE public.marketplace_synonym_groups
SET category_keywords = ARRAY['confeitaria', 'padaria', 'doceria', 'buffet']
WHERE slug = 'food_and_parties';

UPDATE public.marketplace_synonym_groups
SET category_keywords = ARRAY['reformas e manutencao', 'pedreiro', 'pintor', 'marceneiro']
WHERE slug = 'home_maintenance';

-- Desativar termos que causavam explosão cruzada nos grupos antigos
UPDATE public.marketplace_synonym_terms t
SET is_active = FALSE
FROM public.marketplace_synonym_groups g
WHERE t.group_id = g.id
  AND (
    -- clothing: manter apenas guarda-chuva (roupa/roupas/vestuario/moda)
    (g.slug = 'clothing' AND t.term_normalized IN ('bermuda', 'blusa', 'calca', 'camisa', 'camiseta', 'jaqueta', 'short', 'shorts'))
    -- pets: remover termos genéricos que casavam outros segmentos
    OR (g.slug = 'pets' AND t.term_normalized IN ('acessorio', 'brinquedo', 'coleira', 'racao', 'adestramento'))
    -- vehicles: remover termos muito genéricos ou específicos demais
    OR (g.slug = 'vehicles' AND t.term_normalized IN ('auto', 'peca', 'pneu', 'moto'))
    -- electronics: manter apenas guarda-chuva (eletronico/eletronicos/tecnologia)
    OR (g.slug = 'electronics' AND t.term_normalized IN ('celular', 'computador', 'fone', 'notebook'))
    -- automotive_services: separar pneu, troca de oleo, bateria, guincho, alinhamento
    OR (g.slug = 'automotive_services' AND t.term_normalized IN ('pneu', 'pneus', 'borracharia', 'borracheiro', 'troca de oleo', 'bateria automotiva', 'autoeletrica', 'guincho', 'alinhamento', 'balanceamento'))
    -- beauty_services: separar barbearia, manicure, massagem, sobrancelha
    OR (g.slug = 'beauty_services' AND t.term_normalized IN ('barbearia', 'barbeiro', 'manicure', 'pedicure', 'massagem', 'sobrancelha'))
    -- home_maintenance: separar ar condicionado, chaveiro, diarista/faxina, dedetizacao
    OR (g.slug = 'home_maintenance' AND t.term_normalized IN ('ar condicionado', 'instalacao ar condicionado', 'limpeza ar condicionado', 'refrigeracao', 'chaveiro', 'fechadura', 'diarista', 'faxina', 'faxineira', 'dedetizacao'))
  );

-- Inserir termos nos grupos novos (idempotente)
INSERT INTO public.marketplace_synonym_terms (group_id, term, term_normalized, is_active)
SELECT g.id, v.term, public.normalize_search_text(v.term), TRUE
FROM public.marketplace_synonym_groups g
CROSS JOIN (
  VALUES
    -- Alimentação / Comida
    ('food_umbrella', 'comida'),
    ('food_umbrella', 'comidas'),
    ('food_umbrella', 'alimento'),
    ('food_umbrella', 'alimentos'),
    ('food_umbrella', 'alimentacao'),
    ('food_umbrella', 'refeicao'),
    ('food_umbrella', 'refeicoes'),

    -- Saúde / Farmácia
    ('health_pharmacy', 'remedio'),
    ('health_pharmacy', 'remedios'),
    ('health_pharmacy', 'medicamento'),
    ('health_pharmacy', 'medicamentos'),
    ('health_pharmacy', 'farmacia'),
    ('health_pharmacy', 'drogaria'),

    -- Camisas e Camisetas
    ('clothing_shirts', 'camisa'),
    ('clothing_shirts', 'camisas'),
    ('clothing_shirts', 'camiseta'),
    ('clothing_shirts', 'camisetas'),

    -- Bermudas e Shorts
    ('clothing_shorts', 'bermuda'),
    ('clothing_shorts', 'bermudas'),
    ('clothing_shorts', 'short'),
    ('clothing_shorts', 'shorts'),

    -- Celulares e Smartphones
    ('smartphones', 'celular'),
    ('smartphones', 'celulares'),
    ('smartphones', 'smartphone'),
    ('smartphones', 'smartphones'),

    -- Pets (adicionar petshop)
    ('pets', 'petshop'),
    ('pets', 'pet shop'),

    -- Pneus e Borracharia
    ('tires_and_wheels', 'pneu'),
    ('tires_and_wheels', 'pneus'),
    ('tires_and_wheels', 'borracharia'),
    ('tires_and_wheels', 'borracheiro'),

    -- Troca de Óleo
    ('oil_change', 'troca de oleo'),
    ('oil_change', 'oleo motor'),
    ('oil_change', 'lubrificante'),

    -- Ar Condicionado
    ('air_conditioning', 'ar condicionado'),
    ('air_conditioning', 'instalacao ar condicionado'),
    ('air_conditioning', 'limpeza ar condicionado'),
    ('air_conditioning', 'climatizacao'),
    ('air_conditioning', 'refrigeracao'),

    -- Limpeza / Diarista
    ('home_cleaning', 'diarista'),
    ('home_cleaning', 'faxina'),
    ('home_cleaning', 'faxineira'),

    -- Chaveiro
    ('locksmith', 'chaveiro'),
    ('locksmith', 'fechadura'),

    -- Barbearia
    ('barbershop', 'barbeiro'),
    ('barbershop', 'barbearia'),

    -- Manicure
    ('nails_beauty', 'manicure'),
    ('nails_beauty', 'pedicure')
) AS v(slug, term)
WHERE g.slug = v.slug
ON CONFLICT (group_id, term_normalized) DO UPDATE
SET is_active = TRUE;

-- ============================================================================
-- 3. `build_marketplace_search_context`:
--    - Remove stopwords dos tokens
--    - Match EXATO em `marketplace_synonym_terms` (sem `%` e sem `LIKE token||'%'`)
--    - Prefix `:*` só quando o lexema stemmed tem >= 4 chars e não sofreu corte
--      agressivo do stemmer (elimina 'com':*, 'ten':*, 'bol':*, 'cas':*, 'ar':*)
-- ============================================================================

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
BEGIN
  v_norm := public.normalize_search_text(p_query);

  IF v_norm = '' THEN
    expanded_terms := ARRAY[]::TEXT[];
    tsq := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  v_tokens := public.mp_extract_search_tokens(v_norm);

  WITH input_tokens AS MATERIALIZED (
    SELECT
      token,
      ordinality,
      (SELECT lexeme FROM unnest(to_tsvector('portuguese', token)) LIMIT 1) AS stem
    FROM unnest(coalesce(v_tokens, ARRAY[]::TEXT[])) WITH ORDINALITY AS input(token, ordinality)
    WHERE coalesce(token, '') <> ''
  ),
  unique_tokens AS MATERIALIZED (
    SELECT DISTINCT token
    FROM input_tokens
  ),
  -- Sinônimos de palavra única: SOMENTE igualdade exata (nunca LIKE prefixo nem trigram %)
  matched_token_groups AS MATERIALIZED (
    SELECT DISTINCT
      input.token,
      synonym.group_id
    FROM unique_tokens input
    JOIN public.marketplace_synonym_terms synonym
      ON synonym.is_active
     AND position(' ' IN synonym.term_normalized) = 0
     AND synonym.term_normalized = input.token
    JOIN public.marketplace_synonym_groups synonym_group
      ON synonym_group.id = synonym.group_id
     AND synonym_group.is_active
  ),
  -- Sinônimos multi-palavra (ex: "ar condicionado", "troca de oleo"): só casam se a frase inteira aparecer na query
  matched_phrase_groups AS MATERIALIZED (
    SELECT DISTINCT
      synonym.group_id
    FROM public.marketplace_synonym_terms synonym
    JOIN public.marketplace_synonym_groups synonym_group
      ON synonym_group.id = synonym.group_id
     AND synonym_group.is_active
    WHERE synonym.is_active
      AND position(' ' IN synonym.term_normalized) > 0
      AND (
        v_norm = synonym.term_normalized
        OR position(' ' || synonym.term_normalized || ' ' IN ' ' || v_norm || ' ') > 0
      )
  ),
  all_matched_group_ids AS MATERIALIZED (
    SELECT group_id FROM matched_token_groups
    UNION
    SELECT group_id FROM matched_phrase_groups
  ),
  group_terms AS MATERIALIZED (
    SELECT DISTINCT
      matched.token,
      synonym.term_normalized AS term
    FROM matched_token_groups matched
    JOIN public.marketplace_synonym_terms synonym
      ON synonym.group_id = matched.group_id
     AND synonym.is_active
  ),
  phrase_group_terms AS MATERIALIZED (
    SELECT DISTINCT
      synonym.term_normalized AS term
    FROM matched_phrase_groups matched
    JOIN public.marketplace_synonym_terms synonym
      ON synonym.group_id = matched.group_id
     AND synonym.is_active
  ),
  group_keywords AS MATERIALIZED (
    SELECT DISTINCT
      public.normalize_search_text(keyword.value) AS term
    FROM all_matched_group_ids matched
    JOIN public.marketplace_synonym_groups synonym_group
      ON synonym_group.id = matched.group_id
     AND synonym_group.is_active
    CROSS JOIN LATERAL unnest(
      coalesce(synonym_group.category_keywords, ARRAY[]::TEXT[])
    ) AS keyword(value)
    WHERE public.normalize_search_text(keyword.value) <> ''
  ),
  all_expanded_terms AS MATERIALIZED (
    SELECT token AS term
    FROM unique_tokens

    UNION

    SELECT term
    FROM group_terms

    UNION

    SELECT term
    FROM phrase_group_terms

    UNION

    SELECT term
    FROM group_keywords
  ),
  tsquery_terms AS MATERIALIZED (
    -- Tokens digitados pelo usuário:
    -- Usa match exato stemmed; aplica `:*` APENAS quando o lexema stemmed tem >= 4 chars
    -- e preservou quase todo o token (evita 'comida:*' -> 'com':*, 'tenis:*' -> 'ten':*, etc.)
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

    -- Sinônimos expandidos (match exato/stemmed, sem :*)
    SELECT
      input.token,
      input.ordinality,
      replace(group_term.term, ' ', ' & ') AS term_expr
    FROM input_tokens input
    JOIN group_terms group_term
      ON group_term.token = input.token
  ),
  tsquery_clauses AS (
    SELECT
      token,
      ordinality,
      '(' || string_agg(term_expr, ' | ' ORDER BY term_expr) || ')' AS clause
    FROM tsquery_terms
    WHERE coalesce(term_expr, '') <> ''
    GROUP BY token, ordinality
  ),
  phrase_tsquery_clause AS (
    SELECT string_agg('(' || replace(term, ' ', ' & ') || ')', ' | ' ORDER BY term) AS extra_or
    FROM phrase_group_terms
    WHERE coalesce(term, '') <> ''
  )
  SELECT
    coalesce(
      (SELECT array_agg(term ORDER BY term) FROM all_expanded_terms),
      v_tokens
    ),
    CASE
      WHEN (SELECT extra_or FROM phrase_tsquery_clause) IS NOT NULL THEN
        '(' || (SELECT string_agg(clause, ' & ' ORDER BY ordinality) FROM tsquery_clauses) || ') | ' || (SELECT extra_or FROM phrase_tsquery_clause)
      ELSE
        (SELECT string_agg(clause, ' & ' ORDER BY ordinality) FROM tsquery_clauses)
    END
  INTO v_expanded, v_tsquery_text;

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

-- ============================================================================
-- 4. `mp_search_category_boost`: usa fronteira de palavra (nunca substring solta)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.mp_search_category_boost(p_category text, p_subcategory text, p_expanded text[])
 RETURNS real
 LANGUAGE plpgsql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_cat TEXT;
  v_sub TEXT;
  v_both TEXT;
  v_n TEXT;
BEGIN
  IF (p_category IS NULL AND p_subcategory IS NULL) OR p_expanded IS NULL OR cardinality(p_expanded) = 0 THEN
    RETURN 0;
  END IF;

  v_cat := public.normalize_search_text(coalesce(p_category, ''));
  v_sub := public.normalize_search_text(coalesce(p_subcategory, ''));

  IF (v_cat <> '' AND v_cat = ANY(p_expanded)) OR (v_sub <> '' AND v_sub = ANY(p_expanded)) THEN
    RETURN 0.55;
  END IF;

  v_both := trim(v_cat || ' ' || v_sub);
  IF v_both = '' THEN
    RETURN 0;
  END IF;

  FOREACH v_n IN ARRAY p_expanded LOOP
    IF v_n IS NOT NULL AND length(v_n) >= 3
       AND position(' ' || v_n || ' ' IN ' ' || v_both || ' ') > 0 THEN
      RETURN 0.45;
    END IF;
  END LOOP;

  RETURN 0;
END;
$function$;

-- ============================================================================
-- 5. `mp_search_row_matches`:
--    - Exige TODOS os tokens relevantes em buscas multi-palavra (não OR)
--    - Usa fronteira de palavra (nunca substring no meio de outra palavra)
--    - Fuzzy trigram apenas para queries >= 4 chars com strict_word_similarity >= 0.50
-- ============================================================================

CREATE OR REPLACE FUNCTION public.mp_search_row_matches(
  p_name text,
  p_category text,
  p_subcategory text,
  p_fts tsvector,
  p_tsq tsquery,
  p_norm_query text,
  p_tokens text[],
  p_expanded text[]
)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_name TEXT := public.normalize_search_text(p_name);
  v_padded_name TEXT := ' ' || v_name || ' ';
  v_t TEXT;
  v_n TEXT;
  v_token_count INT := coalesce(cardinality(p_tokens), 0);
  v_all_tokens_match BOOLEAN := TRUE;
BEGIN
  -- 1. Exact / full-query prefix match on normalized name
  IF v_name = p_norm_query
     OR (length(p_norm_query) >= 3 AND starts_with(v_name, p_norm_query))
     OR (length(p_norm_query) < 3 AND position(' ' || p_norm_query || ' ' IN v_padded_name) > 0) THEN
    RETURN TRUE;
  END IF;

  -- 2. Word-boundary match: TODOS os tokens relevantes da query precisam casar no nome
  IF v_token_count > 0 AND v_name <> '' THEN
    FOREACH v_t IN ARRAY p_tokens LOOP
      IF v_t IS NULL OR v_t = '' THEN
        CONTINUE;
      END IF;
      IF length(v_t) >= 3 THEN
        IF NOT (starts_with(v_name, v_t) OR position(' ' || v_t IN v_padded_name) > 0) THEN
          v_all_tokens_match := FALSE;
          EXIT;
        END IF;
      ELSE
        -- Token curto (2 chars, ex: "ar", "tv"): exige palavra inteira
        IF position(' ' || v_t || ' ' IN v_padded_name) = 0 THEN
          v_all_tokens_match := FALSE;
          EXIT;
        END IF;
      END IF;
    END LOOP;
    IF v_all_tokens_match THEN
      RETURN TRUE;
    END IF;
  END IF;

  -- 3. FTS match (ignora peso D = nome da loja denormalizado)
  IF p_tsq IS NOT NULL AND p_tsq <> ''::tsquery AND p_fts @@ p_tsq THEN
    IF coalesce(ts_rank('{0,0.1,0.4,1.0}'::float4[], p_fts, p_tsq), 0) > 0 THEN
      RETURN TRUE;
    END IF;
  END IF;

  -- 4. Category / subcategory match (apenas quando query é termo único ou frase de categoria/sinônimo)
  IF v_token_count <= 1 OR (p_expanded IS NOT NULL AND p_norm_query = ANY(p_expanded)) THEN
    IF public.mp_search_category_boost(p_category, p_subcategory, p_expanded) > 0 THEN
      RETURN TRUE;
    END IF;
  END IF;

  -- 5. Expanded synonym whole-word match (apenas para busca de termo único ou frase completa)
  IF v_name <> '' AND p_expanded IS NOT NULL AND v_token_count <= 1 THEN
    FOREACH v_n IN ARRAY p_expanded LOOP
      IF v_n IS NOT NULL AND length(v_n) >= 3 AND position(' ' || v_n || ' ' IN v_padded_name) > 0 THEN
        RETURN TRUE;
      END IF;
    END LOOP;
  END IF;

  -- 6. Fuzzy trigram fallback (somente queries >= 4 chars e com threshold estrito por palavra inteira)
  IF length(p_norm_query) >= 4 AND v_name <> '' THEN
    IF similarity(v_name, p_norm_query) >= 0.42
       OR strict_word_similarity(p_norm_query, v_name) >= 0.50 THEN
      RETURN TRUE;
    END IF;
  END IF;

  RETURN FALSE;
END;
$function$;

-- ============================================================================
-- 6. `mp_compute_search_rank`: alinhado com fronteira de palavra e strict_word_similarity
-- ============================================================================

CREATE OR REPLACE FUNCTION public.mp_compute_search_rank(
  p_name text,
  p_norm_query text,
  p_tokens text[],
  p_expanded text[],
  p_category text,
  p_subcategory text,
  p_fts tsvector,
  p_tsq tsquery,
  p_marketplace_score numeric,
  p_rating numeric,
  p_sales_30d integer,
  p_created_at timestamp with time zone
)
 RETURNS real
 LANGUAGE plpgsql
 STABLE PARALLEL SAFE
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_name TEXT := public.normalize_search_text(p_name);
  v_padded_name TEXT := ' ' || v_name || ' ';
  v_exact REAL := 0;
  v_prefix REAL := 0;
  v_fts REAL := 0;
  v_category REAL := 0;
  v_synonym REAL := 0;
  v_fuzzy REAL := 0;
  v_boost REAL := 0;
  v_fresh REAL := 1;
  v_token TEXT;
  v_n TEXT;
  v_core REAL;
  v_matched_tokens INT := 0;
  v_total_tokens INT := coalesce(cardinality(p_tokens), 0);
BEGIN
  IF v_name = p_norm_query THEN
    v_exact := 1.0;
  END IF;

  IF length(p_norm_query) >= 3 AND starts_with(v_name, p_norm_query) THEN
    v_prefix := GREATEST(v_prefix, 0.88);
  ELSIF position(' ' || p_norm_query || ' ' IN v_padded_name) > 0 THEN
    v_prefix := GREATEST(v_prefix, 0.86);
  END IF;

  IF v_total_tokens > 0 THEN
    FOREACH v_token IN ARRAY p_tokens LOOP
      IF v_token IS NULL OR v_token = '' THEN
        CONTINUE;
      END IF;
      IF length(v_token) >= 3 THEN
        IF starts_with(v_name, v_token) OR position(' ' || v_token IN v_padded_name) > 0 THEN
          v_matched_tokens := v_matched_tokens + 1;
        END IF;
      ELSE
        IF position(' ' || v_token || ' ' IN v_padded_name) > 0 THEN
          v_matched_tokens := v_matched_tokens + 1;
        END IF;
      END IF;
    END LOOP;
    IF v_matched_tokens = v_total_tokens THEN
      v_prefix := GREATEST(v_prefix, 0.82);
    ELSIF v_matched_tokens > 0 THEN
      v_prefix := GREATEST(v_prefix, (0.50 * v_matched_tokens::REAL / v_total_tokens::REAL)::REAL);
    END IF;
  END IF;

  IF p_tsq IS NOT NULL AND p_tsq <> ''::tsquery AND p_fts @@ p_tsq THEN
    v_fts := LEAST(ts_rank_cd('{0,0.1,0.4,1.0}'::float4[], p_fts, p_tsq, 32)::REAL, 1.0) * 0.72;
  END IF;

  v_category := public.mp_search_category_boost(p_category, p_subcategory, p_expanded);

  IF v_name <> '' AND p_expanded IS NOT NULL THEN
    FOREACH v_n IN ARRAY p_expanded LOOP
      IF v_n IS NOT NULL AND length(v_n) >= 3 AND position(' ' || v_n || ' ' IN v_padded_name) > 0 THEN
        v_synonym := 0.38;
        EXIT;
      END IF;
    END LOOP;
  END IF;

  IF length(p_norm_query) >= 4 AND v_name <> '' THEN
    v_fuzzy := GREATEST(
      similarity(v_name, p_norm_query),
      strict_word_similarity(p_norm_query, v_name)
    ) * 0.32;
  END IF;

  v_core := GREATEST(v_exact, v_prefix, v_fts, v_category, v_synonym, v_fuzzy);

  IF coalesce(p_sales_30d, 0) > 0 THEN
    v_boost := v_boost + LEAST(coalesce(p_sales_30d, 0), 100)::REAL / 100.0 * 0.05;
  END IF;
  v_boost := v_boost + LEAST(coalesce(p_rating, 0), 5)::REAL / 5.0 * 0.04;
  v_boost := v_boost + LEAST(coalesce(p_marketplace_score, 0), 1)::REAL * 0.06;

  BEGIN
    v_fresh := public.mp_freshness_factor(p_created_at);
  EXCEPTION WHEN OTHERS THEN
    v_fresh := CASE
      WHEN p_created_at > now() - interval '7 days' THEN 1.25
      WHEN p_created_at > now() - interval '30 days' THEN 1.10
      ELSE 1.0
    END;
  END;

  v_boost := v_boost + (LEAST(v_fresh, 1.25) / 1.25) * 0.04;

  RETURN (v_core + v_boost)::REAL;
END;
$function$;

-- ============================================================================
-- 7. `search_marketplace_fts`: usar `mp_extract_search_tokens`, `<<%` e >= 4 chars
-- ============================================================================

CREATE OR REPLACE FUNCTION public.search_marketplace_fts(
  p_query text,
  p_type text DEFAULT 'tudo'::text,
  p_limit integer DEFAULT 20,
  p_cursor_rank real DEFAULT NULL::real,
  p_cursor_id uuid DEFAULT NULL::uuid,
  p_partner_ids uuid[] DEFAULT NULL::uuid[],
  p_store_ids uuid[] DEFAULT NULL::uuid[],
  p_extra_store_terms text[] DEFAULT NULL::text[]
)
 RETURNS TABLE(item_type text, id uuid, rank real, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_norm TEXT;
  v_tokens TEXT[];
  v_expanded TEXT[];
  v_expanded_like TEXT[];
  v_token_prefix_like TEXT[];
  v_tsq TSQUERY;
  v_extra_norm TEXT[];
  v_extra_like TEXT[];
  v_extra_tsq TSQUERY;
  v_now TIMESTAMPTZ := now();
BEGIN
  v_norm := public.normalize_search_text(p_query);
  IF v_norm = '' THEN RETURN; END IF;

  v_tokens := public.mp_extract_search_tokens(v_norm);

  SELECT context.expanded_terms, context.tsq
  INTO v_expanded, v_tsq
  FROM public.build_marketplace_search_context(p_query) AS context;

  -- Padrões LIKE para pré-filtro indexável via GIN pg_trgm (apenas termos >= 3 chars)
  SELECT array_agg('%' || t || '%')
  INTO v_expanded_like
  FROM unnest(coalesce(v_expanded, ARRAY[]::TEXT[])) AS t
  WHERE t IS NOT NULL AND length(t) >= 3;

  SELECT array_agg(t || '%')
  INTO v_token_prefix_like
  FROM unnest(coalesce(v_tokens, ARRAY[]::TEXT[])) AS t
  WHERE t IS NOT NULL AND length(t) >= 3;

  -- Termos extras de vitrines relacionadas (ex: "pneu" -> borracharia, auto center...)
  IF p_extra_store_terms IS NOT NULL AND cardinality(p_extra_store_terms) > 0 THEN
    SELECT array_agg(DISTINCT n)
    INTO v_extra_norm
    FROM (
      SELECT public.normalize_search_text(raw_t) AS n
      FROM unnest(p_extra_store_terms) AS raw_t
    ) s
    WHERE n IS NOT NULL AND length(n) >= 3;

    IF v_extra_norm IS NOT NULL AND cardinality(v_extra_norm) > 0 THEN
      SELECT array_agg('%' || n || '%')
      INTO v_extra_like
      FROM unnest(v_extra_norm) AS n;

      BEGIN
        SELECT to_tsquery(
          'portuguese',
          string_agg('(' || replace(n, ' ', ' & ') || ')', ' | ')
        )
        INTO v_extra_tsq
        FROM unnest(v_extra_norm) AS n;
      EXCEPTION WHEN OTHERS THEN
        v_extra_tsq := NULL;
      END;
    END IF;
  END IF;

  RETURN QUERY
  WITH combined AS (
    -- ── PRODUTOS ────────────────────────────────────────────────────────────
    SELECT
      'produto'::TEXT AS item_type,
      p.id,
      p.created_at,
      p.partner_id,
      p.store_id,
      public.mp_compute_search_rank(
        p.name, v_norm, v_tokens, v_expanded,
        p.mp_search_category_text, p.mp_search_subcategory_text,
        p.fts, v_tsq, p.marketplace_score, p.rating, p.sales_last_30_days, p.created_at
      ) * CASE
            WHEN COALESCE(st.risk_score, 0) >= 100 THEN 0.0::REAL
            WHEN COALESCE(st.risk_score, 0) >= 50 THEN 0.55::REAL
            WHEN COALESCE(st.risk_score, 0) >= 25 THEN 0.88::REAL
            ELSE 1.0::REAL
          END AS rank
    FROM public.products p
    JOIN public.partners pt ON pt.id = p.partner_id
    LEFT JOIN public.stores st ON st.id = p.store_id
    WHERE (p_type IN ('tudo', 'produtos'))
      AND p.is_active = TRUE
      AND p.deleted_at IS NULL
      AND p.show_in_marketplace = TRUE
      AND (st.showcase_suspended_at IS NULL OR (st.showcase_suspended_until IS NOT NULL AND st.showcase_suspended_until <= v_now))
      AND (pt.showcase_suspended_at IS NULL OR (pt.showcase_suspended_until IS NOT NULL AND pt.showcase_suspended_until <= v_now))
      AND COALESCE(st.risk_score, 0) < 100
      AND (p_partner_ids IS NULL OR p.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (p.store_id IS NOT NULL AND p.store_id = ANY(p_store_ids)))
      -- Pré-filtro indexável (GIN fts + GIN pg_trgm em name e category)
      AND (
        (v_tsq IS NOT NULL AND p.fts @@ v_tsq)
        OR public.normalize_search_text(p.name) LIKE v_norm || '%'
        OR (v_token_prefix_like IS NOT NULL AND public.normalize_search_text(p.name) LIKE ANY(v_token_prefix_like))
        OR (length(v_norm) >= 4 AND (
          public.normalize_search_text(p.name) % v_norm
          OR v_norm <<% public.normalize_search_text(p.name)
        ))
        OR (v_expanded_like IS NOT NULL AND (
          public.normalize_search_text(p.name) LIKE ANY(v_expanded_like)
          OR public.normalize_search_text(
            COALESCE(p.mp_search_category_text, ''::text) || ' '::text || COALESCE(p.mp_search_subcategory_text, ''::text)
          ) LIKE ANY(v_expanded_like)
        ))
      )
      AND public.mp_search_row_matches(
        p.name, p.mp_search_category_text, p.mp_search_subcategory_text,
        p.fts, v_tsq, v_norm, v_tokens, v_expanded
      )

    UNION ALL

    -- ── SERVIÇOS ────────────────────────────────────────────────────────────
    SELECT
      'servico'::TEXT,
      s.id,
      s.created_at,
      s.partner_id,
      s.store_id,
      public.mp_compute_search_rank(
        s.name, v_norm, v_tokens, v_expanded,
        s.mp_search_category_text, s.mp_search_subcategory_text,
        s.fts, v_tsq, s.marketplace_score, s.rating, s.bookings_last_30_days, s.created_at
      ) * CASE
            WHEN COALESCE(st.risk_score, 0) >= 100 THEN 0.0::REAL
            WHEN COALESCE(st.risk_score, 0) >= 50 THEN 0.55::REAL
            WHEN COALESCE(st.risk_score, 0) >= 25 THEN 0.88::REAL
            ELSE 1.0::REAL
          END
    FROM public.services s
    JOIN public.partners pt ON pt.id = s.partner_id
    LEFT JOIN public.stores st ON st.id = s.store_id
    WHERE (p_type IN ('tudo', 'servicos'))
      AND s.is_active = TRUE
      AND s.deleted_at IS NULL
      AND s.show_in_marketplace = TRUE
      AND (st.showcase_suspended_at IS NULL OR (st.showcase_suspended_until IS NOT NULL AND st.showcase_suspended_until <= v_now))
      AND (pt.showcase_suspended_at IS NULL OR (pt.showcase_suspended_until IS NOT NULL AND pt.showcase_suspended_until <= v_now))
      AND COALESCE(st.risk_score, 0) < 100
      AND (p_partner_ids IS NULL OR s.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (s.store_id IS NOT NULL AND s.store_id = ANY(p_store_ids)))
      -- Pré-filtro indexável (GIN fts + GIN pg_trgm em name e category)
      AND (
        (v_tsq IS NOT NULL AND s.fts @@ v_tsq)
        OR public.normalize_search_text(s.name) LIKE v_norm || '%'
        OR (v_token_prefix_like IS NOT NULL AND public.normalize_search_text(s.name) LIKE ANY(v_token_prefix_like))
        OR (length(v_norm) >= 4 AND (
          public.normalize_search_text(s.name) % v_norm
          OR v_norm <<% public.normalize_search_text(s.name)
        ))
        OR (v_expanded_like IS NOT NULL AND (
          public.normalize_search_text(s.name) LIKE ANY(v_expanded_like)
          OR public.normalize_search_text(
            COALESCE(s.mp_search_category_text, ''::text) || ' '::text || COALESCE(s.mp_search_subcategory_text, ''::text)
          ) LIKE ANY(v_expanded_like)
        ))
      )
      AND public.mp_search_row_matches(
        s.name, s.mp_search_category_text, s.mp_search_subcategory_text,
        s.fts, v_tsq, v_norm, v_tokens, v_expanded
      )

    UNION ALL

    -- ── LOJAS / VITRINES ────────────────────────────────────────────────────
    SELECT
      'loja'::TEXT,
      st.id,
      st.created_at,
      st.partner_id,
      st.id AS store_id,
      (
        CASE
          WHEN public.mp_search_row_matches(
            st.name, pt.mp_search_category_text, NULL,
            st.fts, v_tsq, v_norm, v_tokens, v_expanded
          ) THEN
            public.mp_compute_search_rank(
              st.name, v_norm, v_tokens, v_expanded,
              pt.mp_search_category_text, NULL,
              st.fts, v_tsq, st.marketplace_reputation, st.rating, st.completed_orders_count, st.created_at
            )
          ELSE
            -- Match via termo relacionado (ex: "pneu" -> borracharia): rank levemente menor que match direto
            (
              0.42
              + LEAST(COALESCE(st.marketplace_reputation, 0), 1)::REAL * 0.06
              + LEAST(COALESCE(st.rating, 0), 5)::REAL / 5.0 * 0.04
            )::REAL
        END
      ) * CASE
            WHEN COALESCE(st.risk_score, 0) >= 100 THEN 0.0::REAL
            WHEN COALESCE(st.risk_score, 0) >= 50 THEN 0.55::REAL
            WHEN COALESCE(st.risk_score, 0) >= 25 THEN 0.88::REAL
            ELSE 1.0::REAL
          END
    FROM public.stores st
    JOIN public.partners pt ON pt.id = st.partner_id
    WHERE (p_type IN ('tudo', 'vitrines'))
      AND st.is_active = TRUE
      AND (st.showcase_suspended_at IS NULL OR (st.showcase_suspended_until IS NOT NULL AND st.showcase_suspended_until <= v_now))
      AND (pt.showcase_suspended_at IS NULL OR (pt.showcase_suspended_until IS NOT NULL AND pt.showcase_suspended_until <= v_now))
      AND COALESCE(st.risk_score, 0) < 100
      AND (p_partner_ids IS NULL OR st.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR st.id = ANY(p_store_ids))
      AND (
        (
          (
            (v_tsq IS NOT NULL AND st.fts @@ v_tsq)
            OR public.normalize_search_text(st.name) LIKE v_norm || '%'
            OR (v_token_prefix_like IS NOT NULL AND public.normalize_search_text(st.name) LIKE ANY(v_token_prefix_like))
            OR (length(v_norm) >= 4 AND (
              public.normalize_search_text(st.name) % v_norm
              OR v_norm <<% public.normalize_search_text(st.name)
            ))
            OR (v_expanded_like IS NOT NULL AND (
              public.normalize_search_text(st.name) LIKE ANY(v_expanded_like)
              OR public.normalize_search_text(COALESCE(pt.mp_search_category_text, '')) LIKE ANY(v_expanded_like)
            ))
          )
          AND public.mp_search_row_matches(
            st.name, pt.mp_search_category_text, NULL,
            st.fts, v_tsq, v_norm, v_tokens, v_expanded
          )
        )
        OR (
          v_extra_norm IS NOT NULL AND (
            (v_extra_tsq IS NOT NULL AND st.fts @@ v_extra_tsq)
            OR (v_extra_like IS NOT NULL AND (
              public.normalize_search_text(st.name) LIKE ANY(v_extra_like)
              OR public.normalize_search_text(COALESCE(pt.mp_search_category_text, '')) LIKE ANY(v_extra_like)
            ))
          )
        )
      )

    UNION ALL

    -- ── PLANOS RECORRENTES ──────────────────────────────────────────────────
    SELECT
      'plano'::TEXT,
      rp.id,
      rp.created_at,
      rp.partner_id,
      rp.store_id,
      public.mp_compute_search_rank(
        rp.name, v_norm, v_tokens, v_expanded,
        NULL, NULL,
        rp.fts, v_tsq, rp.marketplace_score, 0, rp.signups_last_30_days, rp.created_at
      ) * CASE
            WHEN COALESCE(st.risk_score, 0) >= 100 THEN 0.0::REAL
            WHEN COALESCE(st.risk_score, 0) >= 50 THEN 0.55::REAL
            WHEN COALESCE(st.risk_score, 0) >= 25 THEN 0.88::REAL
            ELSE 1.0::REAL
          END
    FROM public.recurring_plans rp
    JOIN public.partners pt ON pt.id = rp.partner_id
    LEFT JOIN public.stores st ON st.id = rp.store_id
    WHERE (p_type IN ('tudo', 'planos'))
      AND rp.status = 'active'
      AND rp.show_in_marketplace = TRUE
      AND (st.showcase_suspended_at IS NULL OR (st.showcase_suspended_until IS NOT NULL AND st.showcase_suspended_until <= v_now))
      AND (pt.showcase_suspended_at IS NULL OR (pt.showcase_suspended_until IS NOT NULL AND pt.showcase_suspended_until <= v_now))
      AND COALESCE(st.risk_score, 0) < 100
      AND (p_partner_ids IS NULL OR rp.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (rp.store_id IS NOT NULL AND rp.store_id = ANY(p_store_ids)))
      AND (
        (v_tsq IS NOT NULL AND rp.fts @@ v_tsq)
        OR public.normalize_search_text(rp.name) LIKE v_norm || '%'
        OR (v_token_prefix_like IS NOT NULL AND public.normalize_search_text(rp.name) LIKE ANY(v_token_prefix_like))
        OR (length(v_norm) >= 4 AND (
          public.normalize_search_text(rp.name) % v_norm
          OR v_norm <<% public.normalize_search_text(rp.name)
        ))
        OR (v_expanded_like IS NOT NULL AND public.normalize_search_text(rp.name) LIKE ANY(v_expanded_like))
      )
      AND public.mp_search_row_matches(
        rp.name, NULL, NULL,
        rp.fts, v_tsq, v_norm, v_tokens, v_expanded
      )
  ),
  diversified AS (
    SELECT
      c.*,
      row_number() OVER (
        PARTITION BY COALESCE(c.store_id::text, c.partner_id::text)
        ORDER BY c.rank DESC, c.id DESC
      ) AS seller_row
    FROM combined c
  )
  SELECT d.item_type, d.id, d.rank, d.created_at
  FROM diversified d
  WHERE d.seller_row <= 3
    AND (
      p_cursor_rank IS NULL
      OR p_cursor_id IS NULL
      OR (d.rank < p_cursor_rank OR (d.rank = p_cursor_rank AND d.id < p_cursor_id))
    )
  ORDER BY d.rank DESC, d.id DESC
  LIMIT greatest(p_limit, 1);
END;
$function$;

-- ============================================================================
-- 8. `search_marketplace_products_fts`: manter 100% consistente com a versão geral
-- ============================================================================

CREATE OR REPLACE FUNCTION public.search_marketplace_products_fts(
  p_query text,
  p_limit integer DEFAULT 20,
  p_cursor_rank real DEFAULT NULL,
  p_cursor_id uuid DEFAULT NULL,
  p_partner_ids uuid[] DEFAULT NULL,
  p_store_ids uuid[] DEFAULT NULL
)
RETURNS TABLE(item_type text, id uuid, rank real, created_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_norm text;
  v_tokens text[];
  v_expanded text[];
  v_expanded_like text[];
  v_token_prefix_like text[];
  v_tsq tsquery;
  v_now timestamptz := now();
BEGIN
  v_norm := public.normalize_search_text(p_query);
  IF v_norm = '' THEN RETURN; END IF;

  v_tokens := public.mp_extract_search_tokens(v_norm);

  SELECT context.expanded_terms, context.tsq
  INTO v_expanded, v_tsq
  FROM public.build_marketplace_search_context(p_query) AS context;

  SELECT array_agg('%' || term || '%')
  INTO v_expanded_like
  FROM unnest(coalesce(v_expanded, ARRAY[]::text[])) AS term
  WHERE term IS NOT NULL AND length(term) >= 3;

  SELECT array_agg(token || '%')
  INTO v_token_prefix_like
  FROM unnest(coalesce(v_tokens, ARRAY[]::text[])) AS token
  WHERE token IS NOT NULL AND length(token) >= 3;

  RETURN QUERY
  WITH product_hits AS (
    SELECT
      p.id,
      p.created_at,
      p.partner_id,
      p.store_id,
      public.mp_compute_search_rank(
        p.name, v_norm, v_tokens, v_expanded,
        p.mp_search_category_text, p.mp_search_subcategory_text,
        p.fts, v_tsq, p.marketplace_score, p.rating, p.sales_last_30_days, p.created_at
      ) * CASE
            WHEN COALESCE(st.risk_score, 0) >= 100 THEN 0.0::REAL
            WHEN COALESCE(st.risk_score, 0) >= 50 THEN 0.55::REAL
            WHEN COALESCE(st.risk_score, 0) >= 25 THEN 0.88::REAL
            ELSE 1.0::REAL
          END AS rank
    FROM public.products p
    JOIN public.partners pt ON pt.id = p.partner_id
    LEFT JOIN public.stores st ON st.id = p.store_id
    WHERE p.is_active = TRUE
      AND p.deleted_at IS NULL
      AND p.show_in_marketplace = TRUE
      AND (st.showcase_suspended_at IS NULL OR (st.showcase_suspended_until IS NOT NULL AND st.showcase_suspended_until <= v_now))
      AND (pt.showcase_suspended_at IS NULL OR (pt.showcase_suspended_until IS NOT NULL AND pt.showcase_suspended_until <= v_now))
      AND COALESCE(st.risk_score, 0) < 100
      AND (p_partner_ids IS NULL OR p.partner_id = ANY(p_partner_ids))
      AND (p_store_ids IS NULL OR (p.store_id IS NOT NULL AND p.store_id = ANY(p_store_ids)))
      AND (
        (v_tsq IS NOT NULL AND p.fts @@ v_tsq)
        OR public.normalize_search_text(p.name) LIKE v_norm || '%'
        OR (v_token_prefix_like IS NOT NULL AND public.normalize_search_text(p.name) LIKE ANY(v_token_prefix_like))
        OR (length(v_norm) >= 4 AND (
          public.normalize_search_text(p.name) % v_norm
          OR v_norm <<% public.normalize_search_text(p.name)
        ))
        OR (v_expanded_like IS NOT NULL AND (
          public.normalize_search_text(p.name) LIKE ANY(v_expanded_like)
          OR public.normalize_search_text(
            COALESCE(p.mp_search_category_text, ''::text) || ' '::text || COALESCE(p.mp_search_subcategory_text, ''::text)
          ) LIKE ANY(v_expanded_like)
        ))
      )
      AND public.mp_search_row_matches(
        p.name, p.mp_search_category_text, p.mp_search_subcategory_text,
        p.fts, v_tsq, v_norm, v_tokens, v_expanded
      )
  ), diversified AS (
    SELECT
      h.*,
      row_number() OVER (
        PARTITION BY COALESCE(h.store_id::text, h.partner_id::text)
        ORDER BY h.rank DESC, h.id DESC
      ) AS seller_row
    FROM product_hits h
  )
  SELECT 'produto'::text, d.id, d.rank, d.created_at
  FROM diversified d
  WHERE d.seller_row <= 3
    AND (
      p_cursor_rank IS NULL
      OR p_cursor_id IS NULL
      OR (d.rank < p_cursor_rank OR (d.rank = p_cursor_rank AND d.id < p_cursor_id))
    )
  ORDER BY d.rank DESC, d.id DESC
  LIMIT greatest(p_limit, 1);
END;
$function$;

COMMIT;
