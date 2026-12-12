-- ============================================================================
-- Migration: 20261212_delivery_driver_payable_trigger.sql
-- Descrição:
--   Cria automaticamente 1 conta a pagar (despesa pendente em public.transactions)
--   por pedido da entrega quando uma atribuição de entregador (delivery_assignments)
--   é concluída (status = 'delivered' com driver_id preenchido).
--   - Mantém status = 'pending' (baixa manual pelo lojista no ERP).
--   - Idempotente via idempotency_key = 'delivery_driver_payout:<order_id>'
--     (nunca duplica mesmo se o status for reprocessado).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.trg_fn_create_delivery_driver_payable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_driver_name text;
  v_due_date date;
  v_tx_date timestamptz;
  v_rec record;
  v_fee numeric(12,2);
  v_bonus numeric(12,2);
  v_amount numeric(12,2);
  v_order_label text;
  v_desc text;
  v_notes text;
BEGIN
  IF NEW.status <> 'delivered' OR NEW.driver_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status = 'delivered' THEN
    RETURN NEW;
  END IF;

  SELECT NULLIF(TRIM(up.full_name), '')
  INTO v_driver_name
  FROM public.user_profiles up
  WHERE up.id = NEW.driver_id;

  v_tx_date := COALESCE(NEW.completed_at, now());
  v_due_date := (v_tx_date AT TIME ZONE 'America/Sao_Paulo')::date;

  -- Processa o pedido principal desta atribuição e eventuais pedidos irmãos
  -- na mesma delivery_id que não possuam linha própria em delivery_assignments.
  FOR v_rec IN
    SELECT
      o.id AS order_id,
      o.order_number,
      o.store_id,
      CASE
        WHEN o.id = NEW.order_id THEN COALESCE(NEW.delivery_fee, o.delivery_fee, 0)
        ELSE COALESCE(o.delivery_fee, 0)
      END AS fee_amount,
      CASE
        WHEN o.id = NEW.order_id THEN COALESCE(NEW.bonus_amount, 0)
        ELSE 0
      END AS bonus_amount
    FROM public.orders o
    WHERE o.partner_id = NEW.partner_id
      AND (
        o.id = NEW.order_id
        OR (
          NEW.delivery_id IS NOT NULL
          AND o.id IN (
            SELECT do_item.order_id
            FROM public.delivery_orders do_item
            WHERE do_item.delivery_id = NEW.delivery_id
          )
          AND NOT EXISTS (
            SELECT 1
            FROM public.delivery_assignments da_other
            WHERE da_other.delivery_id = NEW.delivery_id
              AND da_other.order_id = o.id
              AND da_other.id <> NEW.id
          )
        )
      )
  LOOP
    v_fee := ROUND(GREATEST(COALESCE(v_rec.fee_amount, 0), 0)::numeric, 2);
    v_bonus := ROUND(GREATEST(COALESCE(v_rec.bonus_amount, 0), 0)::numeric, 2);
    v_amount := ROUND((v_fee + v_bonus)::numeric, 2);

    IF v_amount <= 0 THEN
      CONTINUE;
    END IF;

    v_order_label := COALESCE(NULLIF(TRIM(v_rec.order_number), ''), '#' || LEFT(v_rec.order_id::text, 8));
    v_desc := CASE
      WHEN v_driver_name IS NOT NULL
        THEN 'Repasse entregador (' || v_driver_name || ') - Pedido ' || v_order_label
      ELSE 'Repasse entregador - Pedido ' || v_order_label
    END;

    v_notes := 'Repasse automático de entrega concluída. Taxa: R$ '
      || REPLACE(TO_CHAR(v_fee, 'FM999999990.00'), '.', ',')
      || CASE
        WHEN v_bonus > 0
          THEN ' + Bônus: R$ ' || REPLACE(TO_CHAR(v_bonus, 'FM999999990.00'), '.', ',')
        ELSE ''
      END;

    INSERT INTO public.transactions (
      partner_id,
      store_id,
      transaction_type,
      status,
      origin,
      amount,
      original_amount,
      paid_amount,
      due_date,
      transaction_date,
      description,
      category,
      notes,
      reference_note,
      idempotency_key
    ) VALUES (
      NEW.partner_id,
      v_rec.store_id,
      'expense',
      'pending',
      'system',
      v_amount,
      v_amount,
      0,
      v_due_date,
      v_tx_date,
      v_desc,
      'Entregas e Fretes',
      v_notes,
      'delivery_assignment:' || NEW.id::text || ':order:' || v_rec.order_id::text,
      'delivery_driver_payout:' || v_rec.order_id::text
    )
    ON CONFLICT (partner_id, idempotency_key) WHERE idempotency_key IS NOT NULL
    DO NOTHING;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_create_delivery_driver_payable ON public.delivery_assignments;
CREATE TRIGGER trg_create_delivery_driver_payable
AFTER INSERT OR UPDATE OF status ON public.delivery_assignments
FOR EACH ROW
WHEN (NEW.status = 'delivered' AND NEW.driver_id IS NOT NULL)
EXECUTE FUNCTION public.trg_fn_create_delivery_driver_payable();
