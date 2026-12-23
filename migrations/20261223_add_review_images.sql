-- Adiciona suporte a até 3 imagens por avaliação de produto/serviço
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS images text[] DEFAULT '{}'::text[];
