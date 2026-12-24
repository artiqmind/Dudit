-- ============================================================================
-- FinOps Migration: SQL Aggregation RPCs for ERP Dashboard
--   1. public.get_dashboard_products_summary
--   2. public.get_dashboard_services_summary
--   3. public.get_dashboard_financial_summary
-- Date: 2026-12-24
--
-- Purpose:
--   Moves SUM / COUNT / GROUP BY / Top-N dashboard aggregations from Node.js
--   into PostgreSQL, eliminating:
--     - Silent metric truncation above fixed PostgREST limits (300/400/600/1000)
--     - Unnecessary transfer & JSON serialization of thousands of raw rows
--
-- Security:
--   - All 3 functions are SECURITY DEFINER with explicit `SET search_path = public`
--   - Execute is REVOKED from PUBLIC, anon, and authenticated; GRANTED ONLY to
--     `service_role` (called strictly from server-side `lib/data/dashboard.ts`
--     after `requirePermission(partnerId, ..., "view")`).
--   - Every query scopes strictly by `partner_id = p_partner_id` and optional
--     `store_id = ANY(p_store_ids)`.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.get_dashboard_products_summary(uuid, uuid[], timestamptz, date, text);
--   DROP FUNCTION IF EXISTS public.get_dashboard_services_summary(uuid, uuid[], date, date);
--   DROP FUNCTION IF EXISTS public.get_dashboard_financial_summary(uuid, uuid[], date, timestamptz, date, text);
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_dashboard_products_summary(
  p_partner_id uuid,
  p_store_ids uuid[] DEFAULT NULL,
  p_from_ts timestamptz DEFAULT (now() - interval '30 days'),
  p_today date DEFAULT CURRENT_DATE,
  p_tz text DEFAULT 'America/Sao_Paulo'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_stores boolean := (p_store_ids IS NOT NULL AND cardinality(p_store_ids) > 0);
  v_tz text := COALESCE(NULLIF(trim(p_tz), ''), 'America/Sao_Paulo');
  v_result jsonb;
BEGIN
  WITH active_products AS (
    SELECT
      p.id,
      p.name,
      p.sku,
      p.brand,
      COALESCE(p.stock_quantity, 0) AS stock_quantity,
      COALESCE(p.unit, 'UN') AS unit,
      COALESCE(p.price, 0)::numeric AS price,
      COALESCE(p.is_active, false) AS is_active,
      COALESCE(p.show_in_marketplace, false) AS show_in_marketplace,
      COALESCE(pc.name, 'Sem categoria') AS category_name
    FROM public.products p
    LEFT JOIN public.product_categories pc ON pc.id = p.category_id
    WHERE p.partner_id = p_partner_id
      AND p.deleted_at IS NULL
      AND COALESCE(p.status, '') <> 'deleted'
      AND (NOT v_has_stores OR p.store_id = ANY(p_store_ids))
  ),
  period_orders AS (
    SELECT
      o.id,
      COALESCE(o.total_amount, 0)::numeric AS total_amount,
      lower(COALESCE(o.situation, '')) AS situation_l,
      o.created_at
    FROM public.orders o
    WHERE o.partner_id = p_partner_id
      AND o.created_at >= p_from_ts
      AND (NOT v_has_stores OR o.store_id = ANY(p_store_ids))
  ),
  period_items AS (
    SELECT
      COALESCE(NULLIF(oi.product_name, ''), 'Produto') AS product_name,
      COALESCE(oi.quantity, 0)::numeric AS quantity,
      COALESCE(oi.net_item_value, 0)::numeric AS net_item_value
    FROM public.order_items oi
    INNER JOIN public.orders o ON o.id = oi.order_id
    WHERE o.partner_id = p_partner_id
      AND oi.created_at >= p_from_ts
      AND (NOT v_has_stores OR o.store_id = ANY(p_store_ids))
  ),
  product_name_category AS (
    SELECT DISTINCT ON (name) name, category_name
    FROM active_products
    ORDER BY name, id
  ),
  sold_by_product AS (
    SELECT
      product_name AS label,
      SUM(quantity)::numeric AS value
    FROM period_items
    GROUP BY product_name
  ),
  category_revenue AS (
    SELECT
      COALESCE(pnc.category_name, 'Sem categoria') AS label,
      SUM(pi.net_item_value)::numeric AS value
    FROM period_items pi
    LEFT JOIN product_name_category pnc ON pnc.name = pi.product_name
    GROUP BY COALESCE(pnc.category_name, 'Sem categoria')
  ),
  days_series AS (
    SELECT (p_today - gs)::date AS day_date
    FROM generate_series(13, 0, -1) AS gs
  ),
  daily_orders AS (
    SELECT
      (o.created_at AT TIME ZONE v_tz)::date AS day_date,
      SUM(o.total_amount)::numeric AS value
    FROM period_orders o
    WHERE (o.created_at AT TIME ZONE v_tz)::date >= (p_today - 13)
      AND (o.created_at AT TIME ZONE v_tz)::date <= p_today
    GROUP BY 1
  ),
  hours_agg AS (
    SELECT
      lpad(EXTRACT(HOUR FROM (o.created_at AT TIME ZONE v_tz))::int::text, 2, '0') || 'h' AS label,
      COUNT(*)::int AS value
    FROM period_orders o
    GROUP BY 1
    ORDER BY value DESC, label ASC
    LIMIT 8
  )
  SELECT jsonb_build_object(
    'totals', (
      SELECT jsonb_build_object(
        'revenue', COALESCE((SELECT SUM(total_amount) FROM period_orders), 0),
        'order_count', COALESCE((SELECT COUNT(*) FROM period_orders), 0),
        'completed_count', COALESCE((
          SELECT COUNT(*) FROM period_orders
          WHERE situation_l IN ('completed', 'concluído', 'concluido', 'paid', 'pago')
        ), 0),
        'out_of_stock_count', COALESCE((SELECT COUNT(*) FROM active_products WHERE stock_quantity <= 0), 0),
        'low_stock_count', COALESCE((SELECT COUNT(*) FROM active_products WHERE stock_quantity > 0 AND stock_quantity <= 5), 0),
        'active_count', COALESCE((SELECT COUNT(*) FROM active_products WHERE is_active), 0)
      )
    ),
    'best_sellers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('label', label, 'value', value) ORDER BY value DESC, label ASC)
      FROM (SELECT label, value FROM sold_by_product ORDER BY value DESC, label ASC LIMIT 5) t
    ), '[]'::jsonb),
    'category_sales', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('label', label, 'value', value) ORDER BY value DESC, label ASC)
      FROM (SELECT label, value FROM category_revenue ORDER BY value DESC, label ASC LIMIT 5) t
    ), '[]'::jsonb),
    'sales_evolution', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'day', to_char(ds.day_date, 'YYYY-MM-DD'),
          'label', to_char(ds.day_date, 'DD/MM'),
          'value', COALESCE(d.value, 0)
        )
        ORDER BY ds.day_date ASC
      )
      FROM days_series ds
      LEFT JOIN daily_orders d ON d.day_date = ds.day_date
    ), '[]'::jsonb),
    'busy_hours', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('label', label, 'value', value) ORDER BY value DESC, label ASC)
      FROM hours_agg
    ), '[]'::jsonb),
    'idle_products', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', ap.id,
        'name', ap.name,
        'category', ap.category_name,
        'price', ap.price
      ) ORDER BY ap.name ASC)
      FROM (
        SELECT ap.*
        FROM active_products ap
        LEFT JOIN sold_by_product s ON s.label = ap.name
        WHERE s.label IS NULL
        ORDER BY ap.name ASC
        LIMIT 6
      ) ap
    ), '[]'::jsonb),
    'critical_stock', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', ap.id,
        'name', ap.name,
        'category', ap.category_name,
        'stock', ap.stock_quantity
      ) ORDER BY (CASE WHEN ap.stock_quantity <= 0 THEN 0 ELSE 1 END), ap.stock_quantity ASC, ap.name ASC)
      FROM (
        SELECT *
        FROM active_products
        WHERE stock_quantity <= 5
        ORDER BY (CASE WHEN stock_quantity <= 0 THEN 0 ELSE 1 END), stock_quantity ASC, name ASC
        LIMIT 8
      ) ap
    ), '[]'::jsonb),
    'inventory_rows', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', ap.id,
        'name', COALESCE(NULLIF(ap.name, ''), 'Produto'),
        'category', ap.category_name,
        'sku', COALESCE(NULLIF(ap.sku, ''), '-'),
        'brand', COALESCE(NULLIF(ap.brand, ''), '-'),
        'stock', ap.stock_quantity,
        'unit', ap.unit,
        'price', ap.price,
        'active', ap.is_active,
        'visible', ap.show_in_marketplace
      ) ORDER BY ap.name ASC)
      FROM (SELECT * FROM active_products ORDER BY name ASC LIMIT 300) ap
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_dashboard_products_summary(uuid, uuid[], timestamptz, date, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_products_summary(uuid, uuid[], timestamptz, date, text) TO service_role;


CREATE OR REPLACE FUNCTION public.get_dashboard_services_summary(
  p_partner_id uuid,
  p_store_ids uuid[] DEFAULT NULL,
  p_from_date date DEFAULT (CURRENT_DATE - 29),
  p_today date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_stores boolean := (p_store_ids IS NOT NULL AND cardinality(p_store_ids) > 0);
  v_result jsonb;
BEGIN
  WITH period_appointments AS (
    SELECT
      a.id,
      COALESCE(a.customer_name, '') AS customer_name,
      COALESCE(NULLIF(a.service_name, ''), 'Serviço') AS service_name,
      a.start_date,
      a.start_time,
      COALESCE(a.duration_minutes, 0) AS duration_minutes,
      COALESCE(NULLIF(a.staff_name, ''), 'Sem profissional') AS staff_name,
      COALESCE(a.status, '') AS status,
      lower(COALESCE(a.status, '')) AS status_l,
      COALESCE(a.price, 0)::numeric AS price
    FROM public.appointments a
    WHERE a.partner_id = p_partner_id
      AND a.start_date >= p_from_date
      AND COALESCE(a.source, '') <> 'unavailable'
      AND (NOT v_has_stores OR a.store_id = ANY(p_store_ids))
  ),
  active_services AS (
    SELECT DISTINCT ON (s.name)
      s.name,
      COALESCE(sc.name, 'Sem categoria') AS category_name
    FROM public.services s
    LEFT JOIN public.service_categories sc ON sc.id = s.category_id
    WHERE s.partner_id = p_partner_id
      AND s.deleted_at IS NULL
      AND s.status = 'ativo'
      AND (NOT v_has_stores OR s.store_id = ANY(p_store_ids))
    ORDER BY s.name, s.id
  )
  SELECT jsonb_build_object(
    'totals', (
      SELECT jsonb_build_object(
        'total_count', COUNT(*)::int,
        'today_count', COUNT(*) FILTER (WHERE start_date = p_today)::int,
        'today_in_progress', COUNT(*) FILTER (WHERE start_date = p_today AND status_l LIKE '%iniciado%')::int,
        'awaiting_count', COUNT(*) FILTER (WHERE status_l LIKE '%aguard%')::int,
        'cancelled_count', COUNT(*) FILTER (WHERE status_l LIKE '%cancel%')::int,
        'attended_count', COUNT(*) FILTER (
          WHERE status_l IN ('paid', 'pago', 'recebido', 'confirmed', 'confirmado', 'completed', 'concluído', 'concluido')
             OR status_l LIKE '%conclu%'
        )::int,
        'paid_revenue', COALESCE(SUM(price) FILTER (
          WHERE status_l IN ('paid', 'pago', 'recebido', 'confirmed', 'confirmado', 'completed', 'concluído', 'concluido')
        ), 0)::numeric
      )
      FROM period_appointments
    ),
    'today_appointments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', t.id,
        'customer_name', t.customer_name,
        'service_name', t.service_name,
        'start_time', to_char(t.start_time, 'HH24:MI'),
        'staff_name', t.staff_name,
        'is_cancelled', (t.status_l LIKE '%cancel%')
      ) ORDER BY t.start_time ASC, t.id ASC)
      FROM (
        SELECT * FROM period_appointments
        WHERE start_date = p_today
        ORDER BY start_time ASC, id ASC
        LIMIT 8
      ) t
    ), '[]'::jsonb),
    'staff_rows', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'name', staff_name,
        'count', cnt,
        'revenue', rev,
        'minutes', mins,
        'cancelled', canc
      ) ORDER BY cnt DESC, staff_name ASC)
      FROM (
        SELECT
          staff_name,
          COUNT(*)::int AS cnt,
          SUM(price)::numeric AS rev,
          SUM(duration_minutes)::int AS mins,
          COUNT(*) FILTER (WHERE status_l LIKE '%cancel%')::int AS canc
        FROM period_appointments
        GROUP BY staff_name
        ORDER BY cnt DESC, staff_name ASC
        LIMIT 8
      ) s
    ), '[]'::jsonb),
    'service_rows', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'name', service_name,
        'count', cnt,
        'revenue', rev,
        'minutes', mins,
        'cancelled', canc
      ) ORDER BY cnt DESC, service_name ASC)
      FROM (
        SELECT
          service_name,
          COUNT(*)::int AS cnt,
          SUM(price)::numeric AS rev,
          SUM(duration_minutes)::int AS mins,
          COUNT(*) FILTER (WHERE status_l LIKE '%cancel%')::int AS canc
        FROM period_appointments
        GROUP BY service_name
        ORDER BY cnt DESC, service_name ASC
        LIMIT 8
      ) s
    ), '[]'::jsonb),
    'category_rows', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('label', label, 'value', value) ORDER BY value DESC, label ASC)
      FROM (
        SELECT
          COALESCE(asvc.category_name, 'Sem categoria') AS label,
          COUNT(*)::int AS value
        FROM period_appointments pa
        LEFT JOIN active_services asvc ON asvc.name = pa.service_name
        GROUP BY COALESCE(asvc.category_name, 'Sem categoria')
        ORDER BY value DESC, label ASC
        LIMIT 8
      ) c
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_dashboard_services_summary(uuid, uuid[], date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_services_summary(uuid, uuid[], date, date) TO service_role;


CREATE OR REPLACE FUNCTION public.get_dashboard_financial_summary(
  p_partner_id uuid,
  p_store_ids uuid[] DEFAULT NULL,
  p_from_date date DEFAULT (CURRENT_DATE - 120),
  p_from_ts timestamptz DEFAULT (now() - interval '120 days'),
  p_today date DEFAULT CURRENT_DATE,
  p_tz text DEFAULT 'America/Sao_Paulo'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_stores boolean := (p_store_ids IS NOT NULL AND cardinality(p_store_ids) > 0);
  v_tz text := COALESCE(NULLIF(trim(p_tz), ''), 'America/Sao_Paulo');
  v_curr_month text := to_char(p_today, 'YYYY-MM');
  v_prev_month text := to_char((date_trunc('month', p_today::timestamp) - interval '1 month')::date, 'YYYY-MM');
  v_next_7 date := p_today + 7;
  v_result jsonb;
BEGIN
  WITH base_tx AS (
    SELECT
      t.id,
      t.description,
      COALESCE(NULLIF(t.category, ''), 'Outros') AS category_or_outros,
      COALESCE(NULLIF(t.category, ''), 'Sem categoria') AS category_label,
      COALESCE(t.amount, 0)::numeric AS raw_amount,
      abs(COALESCE(t.amount, 0))::numeric AS abs_amount,
      t.due_date,
      t.payment_date,
      t.created_at,
      COALESCE(t.status, '') AS status,
      lower(COALESCE(t.status, '')) AS status_l,
      COALESCE(t.transaction_type, '') AS transaction_type,
      COALESCE(
        (t.payment_date AT TIME ZONE v_tz)::date,
        (t.created_at AT TIME ZONE v_tz)::date,
        t.due_date
      ) AS effective_date,
      (t.payment_date AT TIME ZONE v_tz)::date AS payment_day
    FROM public.transactions t
    WHERE t.partner_id = p_partner_id
      AND (t.kind IS NULL OR t.kind IN ('settlement', 'refund', 'chargeback'))
      AND (t.created_at >= p_from_ts OR t.due_date >= p_from_date OR t.payment_date >= p_from_ts)
      AND (NOT v_has_stores OR t.store_id = ANY(p_store_ids))
  ),
  days_14 AS (
    SELECT (p_today - gs)::date AS day_date
    FROM generate_series(13, 0, -1) AS gs
  ),
  paid_rev_14 AS (
    SELECT
      payment_day AS day_date,
      SUM(raw_amount)::numeric AS value
    FROM base_tx
    WHERE transaction_type = 'income'
      AND status_l IN ('paid', 'pago', 'recebido', 'confirmed', 'confirmado', 'completed', 'concluído', 'concluido')
      AND payment_day >= (p_today - 13)
      AND payment_day <= p_today
    GROUP BY 1
  ),
  cashflow_14 AS (
    SELECT
      effective_date AS day_date,
      COALESCE(SUM(abs_amount) FILTER (WHERE transaction_type = 'income'), 0)::numeric AS inc,
      COALESCE(SUM(abs_amount) FILTER (WHERE transaction_type = 'expense'), 0)::numeric AS exp
    FROM base_tx
    WHERE effective_date >= (p_today - 13)
      AND effective_date <= p_today
    GROUP BY 1
  ),
  daily_agg AS (
    SELECT
      to_char(effective_date, 'YYYY-MM-DD') AS day_key,
      COALESCE(SUM(abs_amount) FILTER (WHERE transaction_type = 'income'), 0)::numeric AS income,
      COALESCE(SUM(abs_amount) FILTER (WHERE transaction_type = 'expense'), 0)::numeric AS expense
    FROM base_tx
    WHERE effective_date IS NOT NULL
    GROUP BY 1
  )
  SELECT jsonb_build_object(
    'balance', COALESCE((
      SELECT SUM(COALESCE(fa.current_balance, fa.initial_balance, 0))::numeric
      FROM public.finance_accounts fa
      WHERE fa.partner_id = p_partner_id
        AND fa.is_active = true
        AND (NOT v_has_stores OR fa.store_id = ANY(p_store_ids))
    ), 0),
    'totals', (
      SELECT jsonb_build_object(
        'current_month_income', COALESCE(SUM(abs_amount) FILTER (WHERE transaction_type = 'income' AND to_char(effective_date, 'YYYY-MM') = v_curr_month), 0)::numeric,
        'current_month_expense', COALESCE(SUM(abs_amount) FILTER (WHERE transaction_type = 'expense' AND to_char(effective_date, 'YYYY-MM') = v_curr_month), 0)::numeric,
        'prev_month_income', COALESCE(SUM(abs_amount) FILTER (WHERE transaction_type = 'income' AND to_char(effective_date, 'YYYY-MM') = v_prev_month), 0)::numeric,
        'prev_month_expense', COALESCE(SUM(abs_amount) FILTER (WHERE transaction_type = 'expense' AND to_char(effective_date, 'YYYY-MM') = v_prev_month), 0)::numeric,
        'total_income', COALESCE(SUM(abs_amount) FILTER (WHERE transaction_type = 'income'), 0)::numeric,
        'total_expense', COALESCE(SUM(abs_amount) FILTER (WHERE transaction_type = 'expense'), 0)::numeric
      )
      FROM base_tx
    ),
    'revenue_14d', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object('label', to_char(d.day_date, 'DD/MM'), 'value', COALESCE(r.value, 0))
        ORDER BY d.day_date ASC
      )
      FROM days_14 d
      LEFT JOIN paid_rev_14 r ON r.day_date = d.day_date
    ), '[]'::jsonb),
    'cashflow_14d', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'label', to_char(d.day_date, 'DD/MM'),
          'value', COALESCE(c.inc, 0),
          'secondary', COALESCE(c.exp, 0)
        )
        ORDER BY d.day_date ASC
      )
      FROM days_14 d
      LEFT JOIN cashflow_14 c ON c.day_date = d.day_date
    ), '[]'::jsonb),
    'expenses_by_category', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('label', label, 'value', value) ORDER BY value DESC, label ASC)
      FROM (
        SELECT category_or_outros AS label, SUM(abs_amount)::numeric AS value
        FROM base_tx
        WHERE transaction_type = 'expense'
        GROUP BY category_or_outros
        ORDER BY value DESC, label ASC
        LIMIT 5
      ) e
    ), '[]'::jsonb),
    'daily_movements', COALESCE((
      SELECT jsonb_object_agg(
        day_key,
        jsonb_build_object('income', income, 'expense', expense, 'net', income - expense)
      )
      FROM daily_agg
    ), '{}'::jsonb),
    'latest_movements', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', t.id,
        'description', t.description,
        'category', t.category_label,
        'date_val', to_char(COALESCE(t.payment_day, t.due_date, (t.created_at AT TIME ZONE v_tz)::date), 'YYYY-MM-DD'),
        'amount', t.abs_amount,
        'transaction_type', t.transaction_type
      ) ORDER BY t.created_at DESC, t.id DESC)
      FROM (SELECT * FROM base_tx ORDER BY created_at DESC, id DESC LIMIT 8) t
    ), '[]'::jsonb),
    'overdue_accounts', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', t.id,
        'description', t.description,
        'category', t.category_label,
        'due_date', to_char(t.due_date, 'YYYY-MM-DD'),
        'amount', t.abs_amount,
        'transaction_type', t.transaction_type
      ) ORDER BY t.created_at DESC, t.id DESC)
      FROM (
        SELECT * FROM base_tx
        WHERE status_l NOT IN ('paid', 'pago', 'recebido', 'confirmed', 'confirmado', 'cancelled', 'cancelado', 'completed', 'concluído', 'concluido')
          AND due_date IS NOT NULL
          AND due_date < p_today
        ORDER BY created_at DESC, id DESC
        LIMIT 8
      ) t
    ), '[]'::jsonb),
    'alerts_and_pendings', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', t.id,
        'description', t.description,
        'due_date', to_char(t.due_date, 'YYYY-MM-DD'),
        'amount', t.abs_amount,
        'is_overdue', (t.due_date < p_today)
      ) ORDER BY (CASE WHEN t.due_date < p_today THEN 0 ELSE 1 END), t.created_at DESC, t.id DESC)
      FROM (
        SELECT * FROM base_tx
        WHERE status_l NOT IN ('paid', 'pago', 'recebido', 'confirmed', 'confirmado', 'cancelled', 'cancelado', 'completed', 'concluído', 'concluido')
          AND due_date IS NOT NULL
          AND due_date <= v_next_7
        ORDER BY (CASE WHEN due_date < p_today THEN 0 ELSE 1 END), created_at DESC, id DESC
        LIMIT 8
      ) t
    ), '[]'::jsonb),
    'largest_expenses', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', t.id,
        'description', t.description,
        'category', t.category_label,
        'date_val', to_char(COALESCE(t.due_date, (t.created_at AT TIME ZONE v_tz)::date), 'YYYY-MM-DD'),
        'amount', t.abs_amount
      ) ORDER BY t.abs_amount DESC, t.created_at DESC)
      FROM (
        SELECT * FROM base_tx
        WHERE transaction_type = 'expense'
        ORDER BY abs_amount DESC, created_at DESC
        LIMIT 8
      ) t
    ), '[]'::jsonb),
    'transaction_rows', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', t.id,
        'description', COALESCE(NULLIF(t.description, ''), 'Movimentação'),
        'category', t.category_label,
        'type', COALESCE(NULLIF(t.transaction_type, ''), 'Não informado'),
        'status', COALESCE(NULLIF(t.status, ''), 'Não informado'),
        'dueDate', COALESCE(to_char(t.due_date, 'YYYY-MM-DD'), ''),
        'paymentDate', COALESCE(t.payment_date::text, ''),
        'createdAt', COALESCE(t.created_at::text, ''),
        'amount', t.abs_amount
      ) ORDER BY t.created_at DESC, t.id DESC)
      FROM (SELECT * FROM base_tx ORDER BY created_at DESC, id DESC LIMIT 300) t
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_dashboard_financial_summary(uuid, uuid[], date, timestamptz, date, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_financial_summary(uuid, uuid[], date, timestamptz, date, text) TO service_role;
