-- =============================================================================
-- Migration: 20261219141500_fix_cancellation_return_requests_items_and_refund.sql
-- Backfill existing marketplace cancellation requests that were created with
-- desired_resolution = 'none' and empty return_items:
-- 1. Insert all missing order_items (products, services, etc.) into return_items
--    with condition = 'not_performed' for services and 'sealed' for products.
-- 2. Normalize desired_resolution / resolution_type (and approved_resolution on
--    approved/processing/resolved rows) from 'none'/NULL to 'refund'.
-- 3. Populate refund_amount on non-rejected/non-expired cancellations when 0.
-- 4. Populate reason_category when NULL.
-- =============================================================================

BEGIN;

-- 1. Insert missing return_items for cancellation requests (idempotent)
WITH target_requests AS (
  SELECT
    rr.id AS return_request_id,
    rr.order_id,
    rr.reason,
    COALESCE(NULLIF(o.amount_paid, 0), NULLIF(o.paid_amount, 0), NULLIF(o.total_amount, 0), rr.order_total_snapshot, 0)::NUMERIC(14,2) AS amount_paid,
    COALESCE(
      NULLIF(o.subtotal_original, 0),
      (
        SELECT ROUND(COALESCE(SUM(COALESCE(oi_sum.subtotal, oi_sum.product_price * oi_sum.quantity, 0)), 0)::NUMERIC, 2)
        FROM public.order_items oi_sum
        WHERE oi_sum.order_id = rr.order_id
      ),
      0
    )::NUMERIC(14,2) AS order_subtotal
  FROM public.return_requests rr
  JOIN public.orders o ON o.id = rr.order_id
  WHERE rr.request_type = 'cancellation'
    AND rr.deleted_at IS NULL
)
INSERT INTO public.return_items (
  return_request_id,
  order_item_id,
  product_id,
  variant_id,
  product_name_snapshot,
  sku_snapshot,
  unit_price_snapshot,
  net_item_value_snapshot,
  ordered_quantity,
  quantity,
  condition,
  reason,
  desired_resolution
)
SELECT
  tr.return_request_id,
  oi.id AS order_item_id,
  oi.product_id,
  oi.variant_id,
  COALESCE(oi.product_name, 'Item') AS product_name_snapshot,
  NULLIF(TRIM(COALESCE(
    (SELECT pv.sku FROM public.product_variants pv WHERE pv.id = oi.variant_id),
    (SELECT p.sku FROM public.products p WHERE p.id = oi.product_id),
    (SELECT s.sku FROM public.services s WHERE s.id = oi.service_id),
    ''
  )), '') AS sku_snapshot,
  COALESCE(oi.product_price, 0)::NUMERIC(14,2) AS unit_price_snapshot,
  CASE
    WHEN tr.order_subtotal > 0 AND tr.amount_paid > 0 THEN
      ROUND(((COALESCE(NULLIF(oi.subtotal, 0), oi.product_price * oi.quantity, 0) / tr.order_subtotal) * tr.amount_paid)::NUMERIC, 2)
    ELSE
      ROUND(COALESCE(NULLIF(oi.subtotal, 0), oi.product_price * oi.quantity, 0)::NUMERIC, 2)
  END AS net_item_value_snapshot,
  GREATEST(1, FLOOR(COALESCE(oi.quantity, 1)))::INTEGER AS ordered_quantity,
  GREATEST(1, FLOOR(COALESCE(oi.quantity, 1)))::INTEGER AS quantity,
  CASE
    WHEN oi.service_id IS NOT NULL OR oi.line_type = 'service_booking' THEN 'not_performed'
    ELSE 'sealed'
  END AS condition,
  LEFT(TRIM(COALESCE(NULLIF(tr.reason, ''), 'other')), 120) AS reason,
  'refund' AS desired_resolution
FROM target_requests tr
JOIN public.order_items oi ON oi.order_id = tr.order_id
WHERE COALESCE(oi.quantity, 0) > 0
  AND NOT EXISTS (
    SELECT 1
    FROM public.return_items ri
    WHERE ri.return_request_id = tr.return_request_id
      AND ri.order_item_id = oi.id
  );

-- 2. Normalize desired_resolution on return_items for cancellations
UPDATE public.return_items ri
SET desired_resolution = 'refund'
FROM public.return_requests rr
WHERE ri.return_request_id = rr.id
  AND rr.request_type = 'cancellation'
  AND rr.deleted_at IS NULL
  AND (ri.desired_resolution IS NULL OR ri.desired_resolution = 'none');

-- 3. Normalize resolution, refund_amount and reason_category on return_requests
UPDATE public.return_requests rr
SET desired_resolution = CASE
      WHEN rr.desired_resolution IS NULL OR rr.desired_resolution = 'none' THEN 'refund'
      ELSE rr.desired_resolution
    END,
    resolution_type = CASE
      WHEN rr.resolution_type IS NULL OR rr.resolution_type = 'none' THEN 'refund'
      ELSE rr.resolution_type
    END,
    approved_resolution = CASE
      WHEN rr.status IN ('APPROVED', 'PROCESSING', 'RESOLVED')
        AND (rr.approved_resolution IS NULL OR rr.approved_resolution = 'none')
      THEN 'refund'
      ELSE rr.approved_resolution
    END,
    refund_amount = CASE
      WHEN COALESCE(rr.refund_amount, 0) <= 0
        AND rr.status NOT IN ('REJECTED', 'EXPIRED')
      THEN COALESCE(
        NULLIF(o.amount_paid, 0),
        NULLIF(o.paid_amount, 0),
        NULLIF(o.total_amount, 0),
        rr.order_total_snapshot,
        0
      )
      ELSE rr.refund_amount
    END,
    reason_category = COALESCE(
      rr.reason_category,
      CASE LOWER(TRIM(COALESCE(rr.reason, '')))
        WHEN 'purchased_by_mistake' THEN 'buyer_remorse'
        WHEN 'better_price' THEN 'buyer_remorse'
        WHEN 'changed_mind' THEN 'buyer_remorse'
        WHEN 'delivery_delay' THEN 'arrived_late'
        WHEN 'arrived_late' THEN 'arrived_late'
        WHEN 'payment_issue' THEN 'other'
        ELSE 'other'
      END
    ),
    updated_at = NOW()
FROM public.orders o
WHERE o.id = rr.order_id
  AND rr.request_type = 'cancellation'
  AND rr.deleted_at IS NULL
  AND (
    rr.desired_resolution IS NULL
    OR rr.desired_resolution = 'none'
    OR rr.resolution_type IS NULL
    OR rr.resolution_type = 'none'
    OR (rr.status IN ('APPROVED', 'PROCESSING', 'RESOLVED') AND (rr.approved_resolution IS NULL OR rr.approved_resolution = 'none'))
    OR (COALESCE(rr.refund_amount, 0) <= 0 AND rr.status NOT IN ('REJECTED', 'EXPIRED'))
    OR rr.reason_category IS NULL
  );

COMMIT;
