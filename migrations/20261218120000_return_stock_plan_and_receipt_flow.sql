-- ============================================================================
-- Fluxo de devolução ao estoque em duas etapas:
--   1) Planejamento (na aprovação ou depois): quais itens/quantidades devem
--      voltar ao estoque quando chegarem.
--   2) Conferência de recebimento: confirma item a item o que chegou e só
--      então gera a entrada física no estoque (RETURN_IN) ou libera reserva.
--
-- Também mantém histórico de recibos (inclusive parciais) e permite múltiplas
-- movimentações de estoque por solicitação de devolução.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Planejamento e recebimento por item
-- ----------------------------------------------------------------------------
ALTER TABLE public.return_items
  ADD COLUMN IF NOT EXISTS stock_return_planned_qty INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stock_return_received_qty INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stock_return_planned_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS stock_return_planned_by UUID NULL,
  ADD COLUMN IF NOT EXISTS stock_return_last_received_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS stock_return_last_received_by UUID NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'return_items_stock_return_planned_qty_check'
      AND conrelid = 'public.return_items'::regclass
  ) THEN
    ALTER TABLE public.return_items
      ADD CONSTRAINT return_items_stock_return_planned_qty_check
      CHECK (stock_return_planned_qty >= 0 AND stock_return_planned_qty <= quantity);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'return_items_stock_return_received_qty_check'
      AND conrelid = 'public.return_items'::regclass
  ) THEN
    ALTER TABLE public.return_items
      ADD CONSTRAINT return_items_stock_return_received_qty_check
      CHECK (stock_return_received_qty >= 0 AND stock_return_received_qty <= stock_return_planned_qty);
  END IF;
END;
$$;

COMMENT ON COLUMN public.return_items.stock_return_planned_qty IS
  'Quantidade planejada para retornar ao estoque quando o item chegar.';
COMMENT ON COLUMN public.return_items.stock_return_received_qty IS
  'Quantidade já recebida/conferida e com entrada de estoque (ou liberação de reserva) processada.';

-- Backfill: devoluções antigas que já tinham movimentação de estoque passam a
-- refletir planejado = recebido = quantidade devolvida.
UPDATE public.return_items ri
SET
  stock_return_planned_qty = ri.quantity,
  stock_return_received_qty = ri.quantity,
  stock_return_planned_at = COALESCE(ri.stock_return_planned_at, rr.updated_at, rr.created_at),
  stock_return_last_received_at = COALESCE(
    ri.stock_return_last_received_at,
    (
      SELECT MAX(sm.created_at)
      FROM public.stock_movements sm
      WHERE sm.source_return_request_id = rr.id
    ),
    rr.updated_at,
    rr.created_at
  )
FROM public.return_requests rr
WHERE ri.return_request_id = rr.id
  AND ri.product_id IS NOT NULL
  AND ri.stock_return_planned_qty = 0
  AND ri.stock_return_received_qty = 0
  AND (
    rr.inventory_movement_id IS NOT NULL
    OR EXISTS (
      SELECT 1 FROM public.stock_movements sm
      WHERE sm.source_return_request_id = rr.id
    )
  );

-- ----------------------------------------------------------------------------
-- 2. Histórico de recebimentos (lotes, inclusive parciais)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.return_stock_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_request_id UUID NOT NULL REFERENCES public.return_requests(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
  store_id UUID NULL REFERENCES public.stores(id) ON DELETE SET NULL,
  movement_id UUID NULL REFERENCES public.stock_movements(id) ON DELETE SET NULL,
  stock_mode TEXT NOT NULL DEFAULT 'in' CHECK (stock_mode IN ('in', 'reservation_release')),
  received_by UUID NULL,
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_return_stock_receipts_request_created
  ON public.return_stock_receipts(return_request_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_return_stock_receipts_movement
  ON public.return_stock_receipts(movement_id)
  WHERE movement_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.return_stock_receipt_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES public.return_stock_receipts(id) ON DELETE CASCADE,
  return_item_id UUID NOT NULL REFERENCES public.return_items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  product_id UUID NULL,
  variant_id UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_return_stock_receipt_items_receipt
  ON public.return_stock_receipt_items(receipt_id);

CREATE INDEX IF NOT EXISTS idx_return_stock_receipt_items_return_item
  ON public.return_stock_receipt_items(return_item_id);

ALTER TABLE public.return_stock_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.return_stock_receipt_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS return_stock_receipts_select_visible ON public.return_stock_receipts;
CREATE POLICY return_stock_receipts_select_visible
  ON public.return_stock_receipts
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.return_requests rr
      WHERE rr.id = return_stock_receipts.return_request_id
    )
  );

DROP POLICY IF EXISTS return_stock_receipt_items_select_visible ON public.return_stock_receipt_items;
CREATE POLICY return_stock_receipt_items_select_visible
  ON public.return_stock_receipt_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.return_stock_receipts rsr
      JOIN public.return_requests rr ON rr.id = rsr.return_request_id
      WHERE rsr.id = return_stock_receipt_items.receipt_id
    )
  );

REVOKE ALL ON public.return_stock_receipts FROM anon;
REVOKE ALL ON public.return_stock_receipt_items FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.return_stock_receipts FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.return_stock_receipt_items FROM authenticated;
GRANT SELECT ON public.return_stock_receipts TO authenticated;
GRANT SELECT ON public.return_stock_receipt_items TO authenticated;
GRANT ALL ON public.return_stock_receipts TO service_role;
GRANT ALL ON public.return_stock_receipt_items TO service_role;

-- ----------------------------------------------------------------------------
-- 3. Permitir múltiplos lotes de entrada de estoque por devolução
-- ----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_stock_movements_source_return_request;
CREATE INDEX IF NOT EXISTS idx_stock_movements_source_return_request
  ON public.stock_movements(source_return_request_id)
  WHERE source_return_request_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 4. RPC: salvar planejamento de retorno ao estoque (atômico)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_return_stock_plan(
  p_partner_id UUID,
  p_request_id UUID,
  p_actor_user_id UUID,
  p_items JSONB DEFAULT '[]'::JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_request RECORD;
  v_item JSONB;
  v_return_item_id UUID;
  v_qty INTEGER;
  v_ri public.return_items%ROWTYPE;
  v_seen UUID[] := ARRAY[]::UUID[];
  v_planned_count INTEGER := 0;
  v_total_planned INTEGER := 0;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF p_partner_id IS NULL OR p_request_id IS NULL THEN
    RAISE EXCEPTION 'Parâmetros obrigatórios' USING ERRCODE = '22004';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Lista de itens inválida' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_items) > 100 THEN
    RAISE EXCEPTION 'A lista de planejamento deve conter no máximo 100 itens' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_request
  FROM public.return_requests rr
  WHERE rr.id = p_request_id
    AND rr.partner_id = p_partner_id
    AND rr.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação não encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_request.status IN ('REJECTED', 'EXPIRED') THEN
    RAISE EXCEPTION 'Não é possível planejar estoque de uma solicitação recusada ou expirada' USING ERRCODE = '22023';
  END IF;

  IF v_request.status NOT IN ('APPROVED', 'WAITING_ITEM_RETURN', 'PROCESSING', 'RESOLVED') THEN
    RAISE EXCEPTION 'Aprove a solicitação antes de planejar o retorno ao estoque' USING ERRCODE = '22023';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'Item de planejamento inválido' USING ERRCODE = '22023';
    END IF;

    v_return_item_id := NULLIF(v_item->>'return_item_id', '')::UUID;
    IF v_return_item_id IS NULL THEN
      RAISE EXCEPTION 'Item da devolução obrigatório' USING ERRCODE = '22023';
    END IF;
    IF v_return_item_id = ANY(v_seen) THEN
      RAISE EXCEPTION 'Item duplicado no planejamento' USING ERRCODE = '22023';
    END IF;
    IF NULLIF(v_item->>'quantity', '') IS NULL THEN
      RAISE EXCEPTION 'Quantidade obrigatória' USING ERRCODE = '22023';
    END IF;
    IF (v_item->>'quantity')::NUMERIC <> trunc((v_item->>'quantity')::NUMERIC) THEN
      RAISE EXCEPTION 'Quantidade deve ser inteira' USING ERRCODE = '22023';
    END IF;

    v_qty := (v_item->>'quantity')::INTEGER;
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantidade planejada deve ser maior que zero' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_ri
    FROM public.return_items ri
    WHERE ri.id = v_return_item_id
      AND ri.return_request_id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Item não pertence a esta solicitação' USING ERRCODE = '22023';
    END IF;
    IF v_ri.product_id IS NULL THEN
      RAISE EXCEPTION 'Itens de serviço não movimentam estoque' USING ERRCODE = '22023';
    END IF;
    IF v_qty > v_ri.quantity THEN
      RAISE EXCEPTION 'Quantidade planejada excede a quantidade devolvida' USING ERRCODE = '22023';
    END IF;
    IF v_qty < v_ri.stock_return_received_qty THEN
      RAISE EXCEPTION 'Quantidade planejada não pode ser menor que a já recebida' USING ERRCODE = '22023';
    END IF;

    UPDATE public.return_items
    SET stock_return_planned_qty = v_qty,
        stock_return_planned_at = v_now,
        stock_return_planned_by = p_actor_user_id
    WHERE id = v_return_item_id;

    v_seen := array_append(v_seen, v_return_item_id);
    v_planned_count := v_planned_count + 1;
    v_total_planned := v_total_planned + v_qty;
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM public.return_items ri
    WHERE ri.return_request_id = p_request_id
      AND ri.stock_return_received_qty > 0
      AND NOT (ri.id = ANY(v_seen))
  ) THEN
    RAISE EXCEPTION 'Itens já recebidos devem permanecer no planejamento' USING ERRCODE = '22023';
  END IF;

  UPDATE public.return_items ri
  SET stock_return_planned_qty = 0,
      stock_return_planned_at = v_now,
      stock_return_planned_by = p_actor_user_id
  WHERE ri.return_request_id = p_request_id
    AND NOT (ri.id = ANY(v_seen))
    AND ri.product_id IS NOT NULL
    AND ri.stock_return_received_qty = 0
    AND ri.stock_return_planned_qty <> 0;

  UPDATE public.return_requests
  SET updated_at = v_now,
      updated_by = p_actor_user_id
  WHERE id = p_request_id;

  RETURN jsonb_build_object(
    'success', true,
    'planned_items', v_planned_count,
    'total_planned', v_total_planned
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_return_stock_plan(UUID, UUID, UUID, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_return_stock_plan(UUID, UUID, UUID, JSONB) TO service_role;

-- ----------------------------------------------------------------------------
-- 5. RPC: confirmar recebimento e dar entrada no estoque (atômico)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.confirm_return_stock_receipt(
  p_partner_id UUID,
  p_request_id UUID,
  p_actor_user_id UUID,
  p_items JSONB,
  p_notes TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_request RECORD;
  v_order RECORD;
  v_item JSONB;
  v_return_item_id UUID;
  v_qty INTEGER;
  v_ri public.return_items%ROWTYPE;
  v_seen UUID[] := ARRAY[]::UUID[];
  v_store_id UUID;
  v_was_deducted BOOLEAN := FALSE;
  v_stock_mode TEXT := 'in';
  v_movement JSONB;
  v_movement_id UUID;
  v_receipt_id UUID;
  v_stock_items JSONB := '[]'::JSONB;
  v_response_items JSONB := '[]'::JSONB;
  v_pending_items JSONB := '[]'::JSONB;
  v_all_received BOOLEAN := FALSE;
  v_label TEXT;
  v_now TIMESTAMPTZ := NOW();
  v_stock_row RECORD;
  v_product_id UUID;
  v_variant_id UUID;
BEGIN
  IF p_partner_id IS NULL OR p_request_id IS NULL OR p_actor_user_id IS NULL THEN
    RAISE EXCEPTION 'Parâmetros obrigatórios' USING ERRCODE = '22004';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Informe ao menos um item recebido' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_items) > 100 THEN
    RAISE EXCEPTION 'A lista de recebimento deve conter no máximo 100 itens' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_request
  FROM public.return_requests rr
  WHERE rr.id = p_request_id
    AND rr.partner_id = p_partner_id
    AND rr.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação não encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_request.status IN ('REJECTED', 'EXPIRED') THEN
    RAISE EXCEPTION 'Não é possível receber itens de uma solicitação recusada ou expirada' USING ERRCODE = '22023';
  END IF;

  IF v_request.status NOT IN ('APPROVED', 'WAITING_ITEM_RETURN', 'PROCESSING', 'RESOLVED') THEN
    RAISE EXCEPTION 'Aprove a solicitação antes de confirmar o recebimento dos itens' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_order
  FROM public.orders o
  WHERE o.id = v_request.order_id
    AND o.partner_id = p_partner_id;

  v_store_id := COALESCE(v_request.store_id, v_order.store_id);
  v_was_deducted := COALESCE(v_order.inventory_deducted, FALSE)
    OR COALESCE(v_order.delivery_status, '') IN ('sent', 'delivered');
  v_stock_mode := CASE WHEN v_was_deducted THEN 'in' ELSE 'reservation_release' END;
  v_label := 'Devolução DVL-' || UPPER(SUBSTRING(p_request_id::TEXT FROM 1 FOR 6));

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'Item de recebimento inválido' USING ERRCODE = '22023';
    END IF;

    v_return_item_id := NULLIF(v_item->>'return_item_id', '')::UUID;
    IF v_return_item_id IS NULL THEN
      RAISE EXCEPTION 'Item da devolução obrigatório' USING ERRCODE = '22023';
    END IF;
    IF v_return_item_id = ANY(v_seen) THEN
      RAISE EXCEPTION 'Item duplicado no recebimento' USING ERRCODE = '22023';
    END IF;
    IF NULLIF(v_item->>'quantity', '') IS NULL THEN
      RAISE EXCEPTION 'Quantidade obrigatória' USING ERRCODE = '22023';
    END IF;
    IF (v_item->>'quantity')::NUMERIC <> trunc((v_item->>'quantity')::NUMERIC) THEN
      RAISE EXCEPTION 'Quantidade deve ser inteira' USING ERRCODE = '22023';
    END IF;

    v_qty := (v_item->>'quantity')::INTEGER;
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantidade recebida deve ser maior que zero' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_ri
    FROM public.return_items ri
    WHERE ri.id = v_return_item_id
      AND ri.return_request_id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Item não pertence a esta solicitação' USING ERRCODE = '22023';
    END IF;
    IF v_ri.product_id IS NULL THEN
      RAISE EXCEPTION 'Itens de serviço não movimentam estoque' USING ERRCODE = '22023';
    END IF;
    IF v_ri.stock_return_planned_qty <= 0 THEN
      RAISE EXCEPTION 'Item não planejado para retorno ao estoque' USING ERRCODE = '22023';
    END IF;
    IF v_qty > (v_ri.stock_return_planned_qty - v_ri.stock_return_received_qty) THEN
      RAISE EXCEPTION 'Quantidade recebida excede o planejado pendente do item' USING ERRCODE = '22023';
    END IF;

    UPDATE public.return_items
    SET stock_return_received_qty = stock_return_received_qty + v_qty,
        stock_return_last_received_at = v_now,
        stock_return_last_received_by = p_actor_user_id
    WHERE id = v_return_item_id;

    v_seen := array_append(v_seen, v_return_item_id);
    v_stock_items := v_stock_items || jsonb_build_array(jsonb_build_object(
      'product_id', v_ri.product_id,
      'variant_id', v_ri.variant_id,
      'quantity', v_qty
    ));
    v_response_items := v_response_items || jsonb_build_array(jsonb_build_object(
      'return_item_id', v_ri.id,
      'product_id', v_ri.product_id,
      'variant_id', v_ri.variant_id,
      'product_name', v_ri.product_name_snapshot,
      'sku', v_ri.sku_snapshot,
      'quantity', v_qty,
      'planned_quantity', v_ri.stock_return_planned_qty,
      'received_quantity', v_ri.stock_return_received_qty + v_qty
    ));
  END LOOP;

  IF v_was_deducted THEN
    v_movement := public.create_batch_stock_movement(
      p_partner_id,
      'in',
      'RETURN_IN',
      v_label,
      p_actor_user_id,
      v_stock_items,
      v_store_id,
      v_label,
      NULL
    );
    v_movement_id := NULLIF(v_movement->>'id', '')::UUID;

    IF v_movement_id IS NULL THEN
      RAISE EXCEPTION 'Falha ao gerar movimentação de entrada no estoque' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.stock_movements
    SET source_return_request_id = p_request_id,
        store_id = COALESCE(store_id, v_store_id),
        reason = 'RETURN_IN',
        reference_name = v_label,
        notes = COALESCE(NULLIF(notes, ''), v_label)
    WHERE id = v_movement_id;
  ELSE
    -- Pedido nunca teve baixa física: apenas libera a reserva dos itens que
    -- chegaram, devolvendo-os para disponível (stock_reserved) sem somar
    -- novamente ao estoque físico.
    FOR v_stock_row IN
      SELECT
        NULLIF(item->>'product_id', '')::UUID AS product_id,
        NULLIF(item->>'variant_id', '')::UUID AS variant_id,
        COALESCE((item->>'quantity')::INTEGER, 0) AS quantity
      FROM jsonb_array_elements(v_stock_items) AS item
    LOOP
      v_product_id := v_stock_row.product_id;
      v_variant_id := v_stock_row.variant_id;
      IF v_product_id IS NULL OR v_stock_row.quantity <= 0 THEN
        CONTINUE;
      END IF;

      IF v_variant_id IS NOT NULL THEN
        UPDATE public.product_variants v
        SET stock_reserved = GREATEST(0, COALESCE(v.stock_reserved, 0) - v_stock_row.quantity),
            updated_at = v_now
        FROM public.products p
        WHERE v.id = v_variant_id
          AND v.product_id = v_product_id
          AND p.id = v.product_id
          AND p.partner_id = p_partner_id;
      ELSE
        UPDATE public.products
        SET stock_reserved = GREATEST(0, COALESCE(stock_reserved, 0) - v_stock_row.quantity),
            updated_at = v_now
        WHERE id = v_product_id
          AND partner_id = p_partner_id;
      END IF;
    END LOOP;
  END IF;

  INSERT INTO public.return_stock_receipts (
    return_request_id, partner_id, store_id, movement_id, stock_mode,
    received_by, notes, created_at
  ) VALUES (
    p_request_id, p_partner_id, v_store_id, v_movement_id, v_stock_mode,
    p_actor_user_id, NULLIF(BTRIM(COALESCE(p_notes, '')), ''), v_now
  ) RETURNING id INTO v_receipt_id;

  INSERT INTO public.return_stock_receipt_items (
    receipt_id, return_item_id, quantity, product_id, variant_id, created_at
  )
  SELECT
    v_receipt_id,
    NULLIF(item->>'return_item_id', '')::UUID,
    COALESCE((item->>'quantity')::INTEGER, 0),
    NULLIF(item->>'product_id', '')::UUID,
    NULLIF(item->>'variant_id', '')::UUID,
    v_now
  FROM jsonb_array_elements(v_response_items) AS item
  WHERE COALESCE((item->>'quantity')::INTEGER, 0) > 0;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'return_item_id', ri.id,
    'product_name', ri.product_name_snapshot,
    'sku', ri.sku_snapshot,
    'planned_quantity', ri.stock_return_planned_qty,
    'received_quantity', ri.stock_return_received_qty,
    'pending_quantity', ri.stock_return_planned_qty - ri.stock_return_received_qty
  )), '[]'::JSONB)
  INTO v_pending_items
  FROM public.return_items ri
  WHERE ri.return_request_id = p_request_id
    AND ri.stock_return_planned_qty > ri.stock_return_received_qty;

  v_all_received := jsonb_array_length(v_pending_items) = 0;

  UPDATE public.return_requests
  SET inventory_movement_id = COALESCE(inventory_movement_id, v_movement_id),
      reverse_logistics_status = CASE
        WHEN v_all_received
          AND reverse_logistics_method IS NOT NULL
          AND reverse_logistics_method <> 'not_required'
          AND reverse_logistics_status IS DISTINCT FROM 'received'
        THEN 'received'
        ELSE reverse_logistics_status
      END,
      updated_at = v_now,
      updated_by = p_actor_user_id
  WHERE id = p_request_id;

  RETURN jsonb_build_object(
    'success', true,
    'request_id', p_request_id,
    'receipt_id', v_receipt_id,
    'movement_id', v_movement_id,
    'store_id', v_store_id,
    'stock_mode', v_stock_mode,
    'items', v_response_items,
    'pending_items', v_pending_items,
    'all_planned_received', v_all_received
  );
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_return_stock_receipt(UUID, UUID, UUID, JSONB, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_return_stock_receipt(UUID, UUID, UUID, JSONB, TEXT) TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
