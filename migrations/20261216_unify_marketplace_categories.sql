-- ============================================================================
-- Migration: 20261216_unify_marketplace_categories.sql
-- Objetivo:
--   Unificar e aprimorar as categorias de Produtos, Serviços e Parceiros/Lojas
--   com foco em cobertura de mercado local/nacional e SEO/GEO.
--
-- Segurança:
--   - 100% idempotente (pode ser executada mais de uma vez sem erro).
--   - Preserva dados existentes: remapeia products.marketplace_category_id,
--     products.subcategory_id, services.marketplace_category_id,
--     partners.category_id e partners.subcategory_id antes de remover
--     categorias antigas obsoletas.
-- ============================================================================

BEGIN;

-- 1. Garantir coluna slug em produtos e serviços para alinhamento com URLs /explorar
ALTER TABLE public.marketplace_product_categories
  ADD COLUMN IF NOT EXISTS slug text;

ALTER TABLE public.marketplace_service_categories
  ADD COLUMN IF NOT EXISTS slug text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_marketplace_product_categories_slug
  ON public.marketplace_product_categories (slug)
  WHERE slug IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_marketplace_service_categories_slug
  ON public.marketplace_service_categories (slug)
  WHERE slug IS NOT NULL;

-- ============================================================================
-- 2. PRODUTOS (10 categorias gerais + Outros)
-- ============================================================================
DO $$
DECLARE
  v_alimentacao uuid;
  v_moda uuid;
  v_beleza uuid;
  v_casa uuid;
  v_tech uuid;
  v_auto uuid;
  v_construcao uuid;
  v_saude uuid;
  v_pets uuid;
  v_lazer uuid;
  v_outros uuid;
BEGIN
  -- Helper inline pattern: update by slug or name, else insert
  -- 2.1 Alimentação e Bebidas
  SELECT id INTO v_alimentacao FROM public.marketplace_product_categories
   WHERE slug = 'alimentacao-e-bebidas' OR name IN ('Alimentação e Bebidas', 'Alimentação') ORDER BY (slug = 'alimentacao-e-bebidas') DESC LIMIT 1;
  IF v_alimentacao IS NULL THEN
    INSERT INTO public.marketplace_product_categories (name, slug, icon_url, parent_id)
    VALUES ('Alimentação e Bebidas', 'alimentacao-e-bebidas', 'https://img.dudit.com.br/static/categories/products/Alimentacao.png', NULL)
    RETURNING id INTO v_alimentacao;
  ELSE
    UPDATE public.marketplace_product_categories
       SET name = 'Alimentação e Bebidas', slug = 'alimentacao-e-bebidas', icon_url = 'https://img.dudit.com.br/static/categories/products/Alimentacao.png', parent_id = NULL
     WHERE id = v_alimentacao;
  END IF;

  -- 2.2 Moda e Acessórios
  SELECT id INTO v_moda FROM public.marketplace_product_categories
   WHERE slug = 'moda-e-acessorios' OR name IN ('Moda e Acessórios', 'Moda e Beleza') ORDER BY (slug = 'moda-e-acessorios') DESC LIMIT 1;
  IF v_moda IS NULL THEN
    INSERT INTO public.marketplace_product_categories (name, slug, icon_url, parent_id)
    VALUES ('Moda e Acessórios', 'moda-e-acessorios', 'https://img.dudit.com.br/static/categories/products/Moda-e-beleza.png', NULL)
    RETURNING id INTO v_moda;
  ELSE
    UPDATE public.marketplace_product_categories
       SET name = 'Moda e Acessórios', slug = 'moda-e-acessorios', icon_url = 'https://img.dudit.com.br/static/categories/products/Moda-e-beleza.png', parent_id = NULL
     WHERE id = v_moda;
  END IF;

  -- 2.3 Beleza e Cuidados
  SELECT id INTO v_beleza FROM public.marketplace_product_categories
   WHERE slug = 'beleza-e-cuidados' OR name = 'Beleza e Cuidados' LIMIT 1;
  IF v_beleza IS NULL THEN
    INSERT INTO public.marketplace_product_categories (name, slug, icon_url, parent_id)
    VALUES ('Beleza e Cuidados', 'beleza-e-cuidados', 'https://img.dudit.com.br/static/categories/services/Beleza-e-estetica.png', NULL)
    RETURNING id INTO v_beleza;
  ELSE
    UPDATE public.marketplace_product_categories
       SET name = 'Beleza e Cuidados', slug = 'beleza-e-cuidados', icon_url = 'https://img.dudit.com.br/static/categories/services/Beleza-e-estetica.png', parent_id = NULL
     WHERE id = v_beleza;
  END IF;

  -- 2.4 Casa, Móveis e Decoração
  SELECT id INTO v_casa FROM public.marketplace_product_categories
   WHERE slug = 'casa-e-decoracao' OR name IN ('Casa, Móveis e Decoração', 'Casa') ORDER BY (slug = 'casa-e-decoracao') DESC LIMIT 1;
  IF v_casa IS NULL THEN
    INSERT INTO public.marketplace_product_categories (name, slug, icon_url, parent_id)
    VALUES ('Casa, Móveis e Decoração', 'casa-e-decoracao', 'https://img.dudit.com.br/static/categories/products/Casa-e-utilidades.png', NULL)
    RETURNING id INTO v_casa;
  ELSE
    UPDATE public.marketplace_product_categories
       SET name = 'Casa, Móveis e Decoração', slug = 'casa-e-decoracao', icon_url = 'https://img.dudit.com.br/static/categories/products/Casa-e-utilidades.png', parent_id = NULL
     WHERE id = v_casa;
  END IF;

  -- 2.5 Tecnologia e Eletrônicos
  SELECT id INTO v_tech FROM public.marketplace_product_categories
   WHERE slug = 'tecnologia-e-eletronicos' OR name IN ('Tecnologia e Eletrônicos', 'Tecnologia') ORDER BY (slug = 'tecnologia-e-eletronicos') DESC LIMIT 1;
  IF v_tech IS NULL THEN
    INSERT INTO public.marketplace_product_categories (name, slug, icon_url, parent_id)
    VALUES ('Tecnologia e Eletrônicos', 'tecnologia-e-eletronicos', 'https://img.dudit.com.br/static/categories/products/Tecnologia-e-eletronicos.png', NULL)
    RETURNING id INTO v_tech;
  ELSE
    UPDATE public.marketplace_product_categories
       SET name = 'Tecnologia e Eletrônicos', slug = 'tecnologia-e-eletronicos', icon_url = 'https://img.dudit.com.br/static/categories/products/Tecnologia-e-eletronicos.png', parent_id = NULL
     WHERE id = v_tech;
  END IF;

  -- 2.6 Automotivo e Motos
  SELECT id INTO v_auto FROM public.marketplace_product_categories
   WHERE slug = 'automotivo' OR name IN ('Automotivo e Motos', 'Automotivo') ORDER BY (slug = 'automotivo') DESC LIMIT 1;
  IF v_auto IS NULL THEN
    INSERT INTO public.marketplace_product_categories (name, slug, icon_url, parent_id)
    VALUES ('Automotivo e Motos', 'automotivo', 'https://img.dudit.com.br/static/categories/products/Auto-e-moto.png', NULL)
    RETURNING id INTO v_auto;
  ELSE
    UPDATE public.marketplace_product_categories
       SET name = 'Automotivo e Motos', slug = 'automotivo', icon_url = 'https://img.dudit.com.br/static/categories/products/Auto-e-moto.png', parent_id = NULL
     WHERE id = v_auto;
  END IF;

  -- 2.7 Construção e Ferramentas
  SELECT id INTO v_construcao FROM public.marketplace_product_categories
   WHERE slug = 'construcao-e-ferramentas' OR name = 'Construção e Ferramentas' LIMIT 1;
  IF v_construcao IS NULL THEN
    INSERT INTO public.marketplace_product_categories (name, slug, icon_url, parent_id)
    VALUES ('Construção e Ferramentas', 'construcao-e-ferramentas', 'https://img.dudit.com.br/static/categories/products/Construcao-e-ferramentas.png', NULL)
    RETURNING id INTO v_construcao;
  ELSE
    UPDATE public.marketplace_product_categories
       SET name = 'Construção e Ferramentas', slug = 'construcao-e-ferramentas', icon_url = 'https://img.dudit.com.br/static/categories/products/Construcao-e-ferramentas.png', parent_id = NULL
     WHERE id = v_construcao;
  END IF;

  -- 2.8 Saúde e Bem-Estar
  SELECT id INTO v_saude FROM public.marketplace_product_categories
   WHERE slug = 'saude-e-bem-estar' OR name IN ('Saúde e Bem-Estar', 'Saúde') ORDER BY (slug = 'saude-e-bem-estar') DESC LIMIT 1;
  IF v_saude IS NULL THEN
    INSERT INTO public.marketplace_product_categories (name, slug, icon_url, parent_id)
    VALUES ('Saúde e Bem-Estar', 'saude-e-bem-estar', 'https://img.dudit.com.br/static/categories/products/Saude-e-bem-estar.png', NULL)
    RETURNING id INTO v_saude;
  ELSE
    UPDATE public.marketplace_product_categories
       SET name = 'Saúde e Bem-Estar', slug = 'saude-e-bem-estar', icon_url = 'https://img.dudit.com.br/static/categories/products/Saude-e-bem-estar.png', parent_id = NULL
     WHERE id = v_saude;
  END IF;

  -- 2.9 Pets
  SELECT id INTO v_pets FROM public.marketplace_product_categories
   WHERE slug = 'pets' OR name = 'Pets' LIMIT 1;
  IF v_pets IS NULL THEN
    INSERT INTO public.marketplace_product_categories (name, slug, icon_url, parent_id)
    VALUES ('Pets', 'pets', 'https://img.dudit.com.br/static/categories/products/Pets.png', NULL)
    RETURNING id INTO v_pets;
  ELSE
    UPDATE public.marketplace_product_categories
       SET name = 'Pets', slug = 'pets', icon_url = 'https://img.dudit.com.br/static/categories/products/Pets.png', parent_id = NULL
     WHERE id = v_pets;
  END IF;

  -- 2.10 Esporte, Lazer e Papelaria
  SELECT id INTO v_lazer FROM public.marketplace_product_categories
   WHERE slug = 'lazer-e-papelaria' OR name = 'Esporte, Lazer e Papelaria' LIMIT 1;
  IF v_lazer IS NULL THEN
    INSERT INTO public.marketplace_product_categories (name, slug, icon_url, parent_id)
    VALUES ('Esporte, Lazer e Papelaria', 'lazer-e-papelaria', 'https://img.dudit.com.br/static/categories/products/Infantil-e-brinquedos.png', NULL)
    RETURNING id INTO v_lazer;
  ELSE
    UPDATE public.marketplace_product_categories
       SET name = 'Esporte, Lazer e Papelaria', slug = 'lazer-e-papelaria', icon_url = 'https://img.dudit.com.br/static/categories/products/Infantil-e-brinquedos.png', parent_id = NULL
     WHERE id = v_lazer;
  END IF;

  -- 2.11 Outros
  SELECT id INTO v_outros FROM public.marketplace_product_categories
   WHERE slug = 'outros' OR name = 'Outros' LIMIT 1;
  IF v_outros IS NULL THEN
    INSERT INTO public.marketplace_product_categories (name, slug, icon_url, parent_id)
    VALUES ('Outros', 'outros', 'https://img.dudit.com.br/static/categories/Outros.png', NULL)
    RETURNING id INTO v_outros;
  ELSE
    UPDATE public.marketplace_product_categories
       SET name = 'Outros', slug = 'outros', icon_url = 'https://img.dudit.com.br/static/categories/Outros.png', parent_id = NULL
     WHERE id = v_outros;
  END IF;

  -- Remapear qualquer produto apontando para categorias antigas/duplicadas que serão removidas
  UPDATE public.products
     SET marketplace_category_id = v_outros
   WHERE marketplace_category_id IS NOT NULL
     AND marketplace_category_id NOT IN (
       v_alimentacao, v_moda, v_beleza, v_casa, v_tech,
       v_auto, v_construcao, v_saude, v_pets, v_lazer, v_outros
     );

  UPDATE public.products
     SET subcategory_id = NULL
   WHERE subcategory_id IS NOT NULL
     AND subcategory_id NOT IN (
       v_alimentacao, v_moda, v_beleza, v_casa, v_tech,
       v_auto, v_construcao, v_saude, v_pets, v_lazer, v_outros
     );

  DELETE FROM public.marketplace_product_categories
   WHERE id NOT IN (
     v_alimentacao, v_moda, v_beleza, v_casa, v_tech,
     v_auto, v_construcao, v_saude, v_pets, v_lazer, v_outros
   );
END $$;

-- ============================================================================
-- 3. SERVIÇOS (8 categorias gerais + Outros Serviços)
-- ============================================================================
DO $$
DECLARE
  v_reformas uuid;
  v_auto uuid;
  v_beleza uuid;
  v_assistencia uuid;
  v_saude uuid;
  v_pets uuid;
  v_fretes uuid;
  v_aulas uuid;
  v_outros uuid;
BEGIN
  -- 3.1 Reformas e Manutenção (corrige também o icon_url que estava apontando para Beleza)
  SELECT id INTO v_reformas FROM public.marketplace_service_categories
   WHERE slug = 'reformas-e-manutencao' OR name = 'Reformas e Manutenção' LIMIT 1;
  IF v_reformas IS NULL THEN
    INSERT INTO public.marketplace_service_categories (name, slug, icon_url, parent_id)
    VALUES ('Reformas e Manutenção', 'reformas-e-manutencao', 'https://img.dudit.com.br/static/categories/services/Servicos-gerais.png', NULL)
    RETURNING id INTO v_reformas;
  ELSE
    UPDATE public.marketplace_service_categories
       SET name = 'Reformas e Manutenção', slug = 'reformas-e-manutencao', icon_url = 'https://img.dudit.com.br/static/categories/services/Servicos-gerais.png', parent_id = NULL
     WHERE id = v_reformas;
  END IF;

  -- 3.2 Automotivo e Mecânica
  SELECT id INTO v_auto FROM public.marketplace_service_categories
   WHERE slug = 'servicos-automotivos' OR name = 'Automotivo e Mecânica' LIMIT 1;
  IF v_auto IS NULL THEN
    INSERT INTO public.marketplace_service_categories (name, slug, icon_url, parent_id)
    VALUES ('Automotivo e Mecânica', 'servicos-automotivos', 'https://img.dudit.com.br/static/categories/services/Automotivo.png', NULL)
    RETURNING id INTO v_auto;
  ELSE
    UPDATE public.marketplace_service_categories
       SET name = 'Automotivo e Mecânica', slug = 'servicos-automotivos', icon_url = 'https://img.dudit.com.br/static/categories/services/Automotivo.png', parent_id = NULL
     WHERE id = v_auto;
  END IF;

  -- 3.3 Beleza e Estética
  SELECT id INTO v_beleza FROM public.marketplace_service_categories
   WHERE slug = 'beleza-e-estetica' OR name = 'Beleza e Estética' LIMIT 1;
  IF v_beleza IS NULL THEN
    INSERT INTO public.marketplace_service_categories (name, slug, icon_url, parent_id)
    VALUES ('Beleza e Estética', 'beleza-e-estetica', 'https://img.dudit.com.br/static/categories/services/Beleza-e-estetica.png', NULL)
    RETURNING id INTO v_beleza;
  ELSE
    UPDATE public.marketplace_service_categories
       SET name = 'Beleza e Estética', slug = 'beleza-e-estetica', icon_url = 'https://img.dudit.com.br/static/categories/services/Beleza-e-estetica.png', parent_id = NULL
     WHERE id = v_beleza;
  END IF;

  -- 3.4 Assistência Técnica
  SELECT id INTO v_assistencia FROM public.marketplace_service_categories
   WHERE slug = 'assistencia-tecnica' OR name = 'Assistência Técnica' LIMIT 1;
  IF v_assistencia IS NULL THEN
    INSERT INTO public.marketplace_service_categories (name, slug, icon_url, parent_id)
    VALUES ('Assistência Técnica', 'assistencia-tecnica', 'https://img.dudit.com.br/static/categories/services/Assitencia-tecnica.png', NULL)
    RETURNING id INTO v_assistencia;
  ELSE
    UPDATE public.marketplace_service_categories
       SET name = 'Assistência Técnica', slug = 'assistencia-tecnica', icon_url = 'https://img.dudit.com.br/static/categories/services/Assitencia-tecnica.png', parent_id = NULL
     WHERE id = v_assistencia;
  END IF;

  -- 3.5 Saúde e Bem-Estar
  SELECT id INTO v_saude FROM public.marketplace_service_categories
   WHERE slug = 'servicos-de-saude' OR name = 'Saúde e Bem-Estar' LIMIT 1;
  IF v_saude IS NULL THEN
    INSERT INTO public.marketplace_service_categories (name, slug, icon_url, parent_id)
    VALUES ('Saúde e Bem-Estar', 'servicos-de-saude', 'https://img.dudit.com.br/static/categories/products/Saude-e-bem-estar.png', NULL)
    RETURNING id INTO v_saude;
  ELSE
    UPDATE public.marketplace_service_categories
       SET name = 'Saúde e Bem-Estar', slug = 'servicos-de-saude', icon_url = 'https://img.dudit.com.br/static/categories/products/Saude-e-bem-estar.png', parent_id = NULL
     WHERE id = v_saude;
  END IF;

  -- 3.6 Pets
  SELECT id INTO v_pets FROM public.marketplace_service_categories
   WHERE slug = 'servicos-pet' OR name = 'Pets' LIMIT 1;
  IF v_pets IS NULL THEN
    INSERT INTO public.marketplace_service_categories (name, slug, icon_url, parent_id)
    VALUES ('Pets', 'servicos-pet', 'https://img.dudit.com.br/static/categories/products/Pets.png', NULL)
    RETURNING id INTO v_pets;
  ELSE
    UPDATE public.marketplace_service_categories
       SET name = 'Pets', slug = 'servicos-pet', icon_url = 'https://img.dudit.com.br/static/categories/products/Pets.png', parent_id = NULL
     WHERE id = v_pets;
  END IF;

  -- 3.7 Fretes, Limpeza e Eventos
  SELECT id INTO v_fretes FROM public.marketplace_service_categories
   WHERE slug = 'fretes-limpeza-e-eventos' OR name = 'Fretes, Limpeza e Eventos' LIMIT 1;
  IF v_fretes IS NULL THEN
    INSERT INTO public.marketplace_service_categories (name, slug, icon_url, parent_id)
    VALUES ('Fretes, Limpeza e Eventos', 'fretes-limpeza-e-eventos', 'https://img.dudit.com.br/static/categories/services/Eventos-e-festas.png', NULL)
    RETURNING id INTO v_fretes;
  ELSE
    UPDATE public.marketplace_service_categories
       SET name = 'Fretes, Limpeza e Eventos', slug = 'fretes-limpeza-e-eventos', icon_url = 'https://img.dudit.com.br/static/categories/services/Eventos-e-festas.png', parent_id = NULL
     WHERE id = v_fretes;
  END IF;

  -- 3.8 Aulas e Consultorias (absorve antigo 'Profissionais')
  SELECT id INTO v_aulas FROM public.marketplace_service_categories
   WHERE slug = 'aulas-e-consultorias' OR name IN ('Aulas e Consultorias', 'Profissionais') ORDER BY (slug = 'aulas-e-consultorias') DESC LIMIT 1;
  IF v_aulas IS NULL THEN
    INSERT INTO public.marketplace_service_categories (name, slug, icon_url, parent_id)
    VALUES ('Aulas e Consultorias', 'aulas-e-consultorias', 'https://img.dudit.com.br/static/categories/services/Aulas-e-treinamentos.png', NULL)
    RETURNING id INTO v_aulas;
  ELSE
    UPDATE public.marketplace_service_categories
       SET name = 'Aulas e Consultorias', slug = 'aulas-e-consultorias', icon_url = 'https://img.dudit.com.br/static/categories/services/Aulas-e-treinamentos.png', parent_id = NULL
     WHERE id = v_aulas;
  END IF;

  -- 3.9 Outros Serviços (absorve antigo 'Outros')
  SELECT id INTO v_outros FROM public.marketplace_service_categories
   WHERE slug = 'outros-servicos' OR name IN ('Outros Serviços', 'Outros') ORDER BY (slug = 'outros-servicos') DESC LIMIT 1;
  IF v_outros IS NULL THEN
    INSERT INTO public.marketplace_service_categories (name, slug, icon_url, parent_id)
    VALUES ('Outros Serviços', 'outros-servicos', 'https://img.dudit.com.br/static/categories/Outros.png', NULL)
    RETURNING id INTO v_outros;
  ELSE
    UPDATE public.marketplace_service_categories
       SET name = 'Outros Serviços', slug = 'outros-servicos', icon_url = 'https://img.dudit.com.br/static/categories/Outros.png', parent_id = NULL
     WHERE id = v_outros;
  END IF;

  UPDATE public.services
     SET marketplace_category_id = v_outros
   WHERE marketplace_category_id IS NOT NULL
     AND marketplace_category_id NOT IN (
       v_reformas, v_auto, v_beleza, v_assistencia, v_saude, v_pets, v_fretes, v_aulas, v_outros
     );

  DELETE FROM public.marketplace_service_categories
   WHERE id NOT IN (
     v_reformas, v_auto, v_beleza, v_assistencia, v_saude, v_pets, v_fretes, v_aulas, v_outros
   );
END $$;

-- ============================================================================
-- 4. PARCEIROS / LOJAS / VENDEDORES (10 categorias principais + subtipos)
--    Preserva parceiros existentes mapeando slugs antigos -> novos.
-- ============================================================================
DO $$
DECLARE
  cat_restaurantes uuid;
  cat_mercados uuid;
  cat_moda uuid;
  cat_casa uuid;
  cat_tech uuid;
  cat_auto uuid;
  cat_beleza uuid;
  cat_saude uuid;
  cat_pets uuid;
  cat_profissionais uuid;
  cat_outros uuid;
BEGIN
  -- 4.1 Inserir/Atualizar categorias raiz novas
  INSERT INTO public.marketplace_partner_categories (name, slug, icon_url, parent_id)
  VALUES ('Restaurantes e Alimentação', 'restaurantes-e-alimentacao', 'utensils', NULL)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_url = 'https://img.dudit.com.br/static/categories/stores/Alimentacao.png', parent_id = NULL
  RETURNING id INTO cat_restaurantes;

  INSERT INTO public.marketplace_partner_categories (name, slug, icon_url, parent_id)
  VALUES ('Mercados e Bebidas', 'mercados-e-bebidas', 'shopping-bag', NULL)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_url = 'https://img.dudit.com.br/static/categories/stores/Mercados-e-bebidas.png', parent_id = NULL
  RETURNING id INTO cat_mercados;

  INSERT INTO public.marketplace_partner_categories (name, slug, icon_url, parent_id)
  VALUES ('Moda, Calçados e Beleza', 'moda-e-beleza', 'shirt', NULL)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_url = 'https://img.dudit.com.br/static/categories/stores/Moda-e-beleza.png', parent_id = NULL
  RETURNING id INTO cat_moda;

  INSERT INTO public.marketplace_partner_categories (name, slug, icon_url, parent_id)
  VALUES ('Casa, Construção e Móveis', 'casa-e-construcao', 'home', NULL)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_url = 'https://img.dudit.com.br/static/categories/stores/Casa-e-moveis.png', parent_id = NULL
  RETURNING id INTO cat_casa;

  INSERT INTO public.marketplace_partner_categories (name, slug, icon_url, parent_id)
  VALUES ('Tecnologia e Assistência', 'tecnologia-e-assistencia', 'smartphone', NULL)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_url = 'https://img.dudit.com.br/static/categories/stores/Tecnologia-e-assistencia.png', parent_id = NULL
  RETURNING id INTO cat_tech;

  INSERT INTO public.marketplace_partner_categories (name, slug, icon_url, parent_id)
  VALUES ('Automotivo e Oficinas', 'automotivo-e-oficinas', 'car', NULL)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_url = 'https://img.dudit.com.br/static/categories/stores/Auto-e-moto.png', parent_id = NULL
  RETURNING id INTO cat_auto;

  INSERT INTO public.marketplace_partner_categories (name, slug, icon_url, parent_id)
  VALUES ('Salões, Barbearias e Estética', 'saloes-e-barbearias', 'scissors', NULL)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_url = 'https://img.dudit.com.br/static/categories/stores/Saloes-estetica.png', parent_id = NULL
  RETURNING id INTO cat_beleza;

  INSERT INTO public.marketplace_partner_categories (name, slug, icon_url, parent_id)
  VALUES ('Saúde e Farmácias', 'saude-e-farmacias', 'activity', NULL)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_url = 'https://img.dudit.com.br/static/categories/stores/Saude-e-farmacia.png', parent_id = NULL
  RETURNING id INTO cat_saude;

  INSERT INTO public.marketplace_partner_categories (name, slug, icon_url, parent_id)
  VALUES ('Pet Shops e Veterinárias', 'pet-shops-e-veterinarias', 'paw-print', NULL)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_url = 'https://img.dudit.com.br/static/categories/stores/Pets-veterinaria.png', parent_id = NULL
  RETURNING id INTO cat_pets;

  INSERT INTO public.marketplace_partner_categories (name, slug, icon_url, parent_id)
  VALUES ('Profissionais e Prestadores', 'profissionais-e-prestadores', 'wrench', NULL)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_url = 'https://img.dudit.com.br/static/categories/stores/Prestadores.png', parent_id = NULL
  RETURNING id INTO cat_profissionais;

  INSERT INTO public.marketplace_partner_categories (name, slug, icon_url, parent_id)
  VALUES ('Outros Negócios', 'outros-negocios', 'grid', NULL)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_url = 'https://img.dudit.com.br/static/categories/Outros.png', parent_id = NULL
  RETURNING id INTO cat_outros;

  -- 4.2 Subcategorias (ON CONFLICT atualiza parent_id e name sem quebrar FKs de parceiros!)
  -- Restaurantes e Alimentação
  INSERT INTO public.marketplace_partner_categories (name, slug, parent_id) VALUES
    ('Restaurante', 'restaurante', cat_restaurantes),
    ('Lanchonete', 'lanchonete', cat_restaurantes),
    ('Pizzaria', 'pizzaria', cat_restaurantes),
    ('Hamburgueria', 'hamburgueria', cat_restaurantes),
    ('Marmitaria', 'marmitaria', cat_restaurantes),
    ('Padaria', 'padaria', cat_restaurantes),
    ('Confeitaria e Doceria', 'confeitaria', cat_restaurantes),
    ('Açaiteria e Sorveteria', 'acaiteria-e-sorveteria', cat_restaurantes),
    ('Cafeteria', 'cafeteria', cat_restaurantes),
    ('Salgaderia', 'salgaderia', cat_restaurantes)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id;

  -- Mercados e Bebidas
  INSERT INTO public.marketplace_partner_categories (name, slug, parent_id) VALUES
    ('Supermercado', 'supermercado', cat_mercados),
    ('Mercado e Mercearia', 'mercado', cat_mercados),
    ('Açougue', 'acougue', cat_mercados),
    ('Hortifruti', 'hortifruti', cat_mercados),
    ('Distribuidora de Bebidas', 'distribuidora-de-bebidas', cat_mercados),
    ('Água e Gás', 'agua-e-gas', cat_mercados),
    ('Loja de Conveniência', 'loja-de-conveniencia', cat_mercados)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id;

  -- Moda, Calçados e Beleza
  INSERT INTO public.marketplace_partner_categories (name, slug, parent_id) VALUES
    ('Loja de Roupas', 'loja-de-roupas', cat_moda),
    ('Calçados', 'calcados', cat_moda),
    ('Acessórios e Ótica', 'acessorios', cat_moda),
    ('Joias e Bijuterias', 'joias-bijuterias', cat_moda),
    ('Perfumaria e Cosméticos', 'perfumaria-e-cosmeticos', cat_moda)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id;

  -- Casa, Construção e Móveis
  INSERT INTO public.marketplace_partner_categories (name, slug, parent_id) VALUES
    ('Material de Construção', 'material-de-construcao', cat_casa),
    ('Loja de Móveis', 'loja-de-moveis', cat_casa),
    ('Utilidades e Decoração', 'utilidades-e-decoracao', cat_casa),
    ('Marcenaria', 'marcenaria', cat_casa),
    ('Vidraçaria', 'vidracaria', cat_casa),
    ('Marmoraria', 'marmoraria', cat_casa),
    ('Serralheria', 'serralheria', cat_casa),
    ('Floricultura e Jardinagem', 'floricultura', cat_casa)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id;

  -- Tecnologia e Assistência
  INSERT INTO public.marketplace_partner_categories (name, slug, parent_id) VALUES
    ('Assistência Técnica', 'assistencia-tecnica', cat_tech),
    ('Loja de Celulares', 'celulares', cat_tech),
    ('Informática', 'informatica', cat_tech),
    ('Eletrônicos e Games', 'eletronicos', cat_tech)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id;

  -- Automotivo e Oficinas
  INSERT INTO public.marketplace_partner_categories (name, slug, parent_id) VALUES
    ('Oficina Mecânica', 'oficina-mecanica', cat_auto),
    ('Auto Center', 'auto-center', cat_auto),
    ('Autopeças', 'autopecas', cat_auto),
    ('Borracharia', 'borracharia', cat_auto),
    ('Autoelétrica', 'autoeletrica', cat_auto),
    ('Lava-Rápido e Estética Automotiva', 'lava-rapido', cat_auto),
    ('Funilaria e Pintura', 'funilaria', cat_auto),
    ('Guincho', 'guincho', cat_auto)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id;

  -- Salões, Barbearias e Estética
  INSERT INTO public.marketplace_partner_categories (name, slug, parent_id) VALUES
    ('Barbearia', 'barbearia', cat_beleza),
    ('Salão de Beleza', 'salao-de-beleza', cat_beleza),
    ('Manicure e Pedicure', 'manicure', cat_beleza),
    ('Clínica de Estética', 'estetica', cat_beleza),
    ('Massagem e Spa', 'massagem', cat_beleza)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id;

  -- Saúde e Farmácias
  INSERT INTO public.marketplace_partner_categories (name, slug, parent_id) VALUES
    ('Farmácia', 'farmacia', cat_saude),
    ('Clínica Médica', 'clinica', cat_saude),
    ('Dentista e Odontologia', 'dentista', cat_saude),
    ('Fisioterapia', 'fisioterapia', cat_saude),
    ('Psicologia', 'psicologia', cat_saude),
    ('Nutrição', 'nutricionista', cat_saude),
    ('Academia e Personal', 'academia', cat_saude)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id;

  -- Pet Shops e Veterinárias
  INSERT INTO public.marketplace_partner_categories (name, slug, parent_id) VALUES
    ('Pet Shop', 'pet-shop', cat_pets),
    ('Clínica Veterinária', 'clinica-veterinaria', cat_pets),
    ('Banho e Tosa', 'banho-e-tosa', cat_pets)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id;

  -- Profissionais e Prestadores
  INSERT INTO public.marketplace_partner_categories (name, slug, parent_id) VALUES
    ('Eletricista', 'eletricista', cat_profissionais),
    ('Encanador e Hidráulica', 'encanador', cat_profissionais),
    ('Ar-Condicionado e Refrigeração', 'ar-condicionado', cat_profissionais),
    ('Pedreiro e Reformas', 'pedreiro', cat_profissionais),
    ('Pintor', 'pintor', cat_profissionais),
    ('Chaveiro', 'chaveiro', cat_profissionais),
    ('Jardineiro e Dedetização', 'jardineiro', cat_profissionais),
    ('Limpeza e Diarista', 'limpeza', cat_profissionais),
    ('Frete e Mudança', 'frete', cat_profissionais),
    ('Contabilidade', 'contabilidade', cat_profissionais),
    ('Advocacia', 'advocacia', cat_profissionais),
    ('Marketing e Design', 'marketing-design', cat_profissionais),
    ('Consultoria', 'consultoria', cat_profissionais),
    ('Escola, Cursos e Aulas', 'escola-cursos', cat_profissionais)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id;

  -- Outros Negócios
  INSERT INTO public.marketplace_partner_categories (name, slug, parent_id) VALUES
    ('Papelaria e Presentes', 'papelaria', cat_outros),
    ('Fotografia e Eventos', 'fotografia-e-eventos', cat_outros),
    ('Buffet e Festas', 'buffet', cat_outros)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id;

  -- 4.3 Remapear parceiros que apontam para categorias-pai antigas
  UPDATE public.partners p
     SET category_id = CASE old_cat.slug
       WHEN 'alimentacao' THEN cat_restaurantes
       WHEN 'varejo' THEN cat_mercados
       WHEN 'servicos' THEN cat_profissionais
       WHEN 'beleza-e-estetica' THEN cat_beleza
       WHEN 'saude' THEN cat_saude
       WHEN 'automotivo' THEN cat_auto
       WHEN 'construcao-e-casa' THEN cat_casa
       WHEN 'profissional-consultoria' THEN cat_profissionais
       WHEN 'educacao' THEN cat_profissionais
       WHEN 'outros' THEN cat_outros
       ELSE p.category_id
     END
    FROM public.marketplace_partner_categories old_cat
   WHERE p.category_id = old_cat.id
     AND old_cat.slug IN (
       'alimentacao', 'varejo', 'servicos', 'beleza-e-estetica', 'saude',
       'automotivo', 'construcao-e-casa', 'profissional-consultoria', 'educacao', 'outros'
     );

  -- Sincronizar partners.category_id com o novo parent_id da subcategoria escolhida
  UPDATE public.partners p
     SET category_id = sub.parent_id
    FROM public.marketplace_partner_categories sub
   WHERE p.subcategory_id = sub.id
     AND sub.parent_id IS NOT NULL
     AND p.category_id IS DISTINCT FROM sub.parent_id;

  -- Remapear subcategorias antigas que foram fundidas
  UPDATE public.partners p
     SET subcategory_id = (SELECT id FROM public.marketplace_partner_categories WHERE slug = 'marmitaria' LIMIT 1),
         category_id = cat_restaurantes
    FROM public.marketplace_partner_categories old_sub
   WHERE p.subcategory_id = old_sub.id AND old_sub.slug = 'marmitas';

  UPDATE public.partners p
     SET subcategory_id = (SELECT id FROM public.marketplace_partner_categories WHERE slug = 'mercado' LIMIT 1),
         category_id = cat_mercados
    FROM public.marketplace_partner_categories old_sub
   WHERE p.subcategory_id = old_sub.id AND old_sub.slug = 'mercearia';

  UPDATE public.partners p
     SET subcategory_id = (SELECT id FROM public.marketplace_partner_categories WHERE slug = 'eletricista' LIMIT 1),
         category_id = cat_profissionais
    FROM public.marketplace_partner_categories old_sub
   WHERE p.subcategory_id = old_sub.id AND old_sub.slug = 'eletrica';

  UPDATE public.partners p
     SET subcategory_id = (SELECT id FROM public.marketplace_partner_categories WHERE slug = 'encanador' LIMIT 1),
         category_id = cat_profissionais
    FROM public.marketplace_partner_categories old_sub
   WHERE p.subcategory_id = old_sub.id AND old_sub.slug = 'hidraulica';

  UPDATE public.partners p
     SET subcategory_id = (SELECT id FROM public.marketplace_partner_categories WHERE slug = 'escola-cursos' LIMIT 1),
         category_id = cat_profissionais
    FROM public.marketplace_partner_categories old_sub
   WHERE p.subcategory_id = old_sub.id AND old_sub.slug IN ('aulas-particulares', 'treinamentos');

  -- Remover categorias-pai e subcategorias obsoletas que não são mais referenciadas
  DELETE FROM public.marketplace_partner_categories
   WHERE slug IN (
     'alimentacao', 'varejo', 'servicos', 'beleza-e-estetica', 'saude',
     'automotivo', 'construcao-e-casa', 'profissional-consultoria', 'educacao', 'outros',
     'marmitas', 'mercearia', 'eletrica', 'hidraulica', 'aulas-particulares', 'treinamentos'
   );
END $$;

COMMIT;
