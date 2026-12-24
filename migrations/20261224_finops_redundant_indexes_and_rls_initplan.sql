-- ============================================================================
-- FinOps Migration: Drop 60 Strictly Prefix-Redundant B-Tree Indexes
--                   + Fix auth_rls_initplan on partner_invitations_select
-- Date: 2026-12-24
--
-- Verification methodology (live Postgres 17.6, project qxuqjkpzargimmbyodnx):
--   Every dropped index below was verified against pg_index to be:
--     1. Non-primary (NOT indisprimary) and non-unique (NOT indisunique)
--     2. B-tree without expressions (amname = 'btree' AND indexprs IS NULL)
--     3. Strict left-prefix of an existing wider B-tree index on the same table
--        with IDENTICAL column order (indkey), IDENTICAL sort/nulls options
--        (indoption), and IDENTICAL partial predicate (indpred).
--
-- Expected impact:
--   - Reduces write amplification (INSERT/UPDATE/DELETE), WAL volume, vacuum
--     work, and index storage across 48 tables (including high-write tables:
--     orders, transactions, products, customers, audit_logs, stock_movements,
--     cart_items, addresses, partner_users).
--   - Zero regression in query plans: PostgreSQL uses the wider composite
--     B-tree index identically for leading-column equality/range lookups.
--   - Fixes the remaining Supabase Advisor `auth_rls_initplan` WARN on
--     `public.partner_invitations` (`partner_invitations_select`), preserving
--     the exact RLS semantics while evaluating `auth.uid()` once per statement.
--
-- Rollback strategy:
--   Re-create any index with `CREATE INDEX CONCURRENTLY IF NOT EXISTS ...`
--   using the original DDL captured in the FinOps audit report, and revert
--   `partner_invitations_select` to call `auth.uid()` directly if ever needed.
-- ============================================================================

BEGIN;

-- 1. Fix auth_rls_initplan on public.partner_invitations (preserves exact RLS logic)
DROP POLICY IF EXISTS partner_invitations_select ON public.partner_invitations;
CREATE POLICY partner_invitations_select
  ON public.partner_invitations
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.partners p
      WHERE p.id = partner_invitations.partner_id
        AND p.user_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.partner_users pu
      WHERE pu.partner_id = partner_invitations.partner_id
        AND pu.user_id = (SELECT auth.uid())
        AND lower(COALESCE(pu.role_id, pu.role, ''::text)) = ANY (ARRAY['owner'::text, 'admin'::text])
    )
  );

-- 2. Drop 60 strictly prefix-redundant non-unique B-tree indexes
DROP INDEX IF EXISTS public.idx_addresses_partner_id;                 -- covered by idx_addresses_partner_default_coords
DROP INDEX IF EXISTS public.idx_addresses_user_id;                    -- covered by idx_addresses_user_default_coords
DROP INDEX IF EXISTS public.idx_appointments_partner_staff;           -- covered by idx_appointments_staff_date_time
DROP INDEX IF EXISTS public.idx_audit_logs_partner_created;           -- covered by idx_audit_logs_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_audit_logs_partner_entity;            -- covered by idx_audit_logs_entity_fast
DROP INDEX IF EXISTS public.idx_billing_purchases_subscription_id;    -- covered by idx_billing_purchases_subscription_cycle
DROP INDEX IF EXISTS public.idx_cart_items_user_id;                   -- covered by idx_cart_items_user_selected / idx_cart_user_partner
DROP INDEX IF EXISTS public.idx_cash_movements_partner_id;            -- covered by idx_cash_movements_created_at / idx_cash_movements_partner_session
DROP INDEX IF EXISTS public.idx_cash_sessions_partner_id;             -- covered by idx_cash_sessions_partner_status
DROP INDEX IF EXISTS public.idx_collection_items_collection_id;       -- covered by collection_items_collection_id_item_type_item_id_key
DROP INDEX IF EXISTS public.idx_coupon_categories_coupon;             -- covered by coupon_categories_unique
DROP INDEX IF EXISTS public.idx_coupon_customers_coupon_id;           -- covered by coupon_customers_unique
DROP INDEX IF EXISTS public.idx_coupon_products_coupon;               -- covered by coupon_products_unique
DROP INDEX IF EXISTS public.idx_coupon_services_coupon;               -- covered by coupon_services_unique
DROP INDEX IF EXISTS public.idx_coupon_subscriptions_coupon;          -- covered by coupon_subscriptions_unique
DROP INDEX IF EXISTS public.idx_coupon_usages_coupon;                 -- covered by coupon_usages_order_unique
DROP INDEX IF EXISTS public.idx_customers_partner;                    -- covered by idx_customers_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_customers_partner_created;            -- covered by idx_customers_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_deliveries_partner;                   -- covered by idx_deliveries_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_delivery_orders_delivery;             -- covered by idx_delivery_orders_unique
DROP INDEX IF EXISTS public.idx_favorites_item;                       -- covered by idx_favorites_item_count
DROP INDEX IF EXISTS public.idx_finance_accounts_partner;             -- covered by idx_finance_accounts_type
DROP INDEX IF EXISTS public.idx_notification_preferences_user;        -- covered by notification_preferences_user_type_unique
DROP INDEX IF EXISTS public.idx_order_delivery_otps_order_id;         -- covered by idx_order_delivery_otps_confirmed
DROP INDEX IF EXISTS public.idx_order_items_order_id;                 -- covered by idx_order_items_order_id_id
DROP INDEX IF EXISTS public.idx_orders_buyer_id;                      -- covered by idx_orders_buyer_created
DROP INDEX IF EXISTS public.idx_orders_partner_created;               -- covered by idx_orders_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_orders_partner_id;                    -- covered by idx_orders_partner_created_id_desc / idx_orders_partner_buyer
DROP INDEX IF EXISTS public.idx_partner_integrations_partner;         -- covered by idx_partner_integrations_partner_provider
DROP INDEX IF EXISTS public.idx_partner_invitations_partner_id;       -- covered by idx_partner_invitations_partner_created
DROP INDEX IF EXISTS public.idx_partner_referrals_referred_user_id;   -- covered by idx_partner_referrals_referred_user_status
DROP INDEX IF EXISTS public.idx_partner_users_partner_id;             -- covered by idx_partner_users_partner_role_active / partner_users_unique
DROP INDEX IF EXISTS public.idx_partner_users_user_id;                -- covered by idx_partner_users_customers_rls
DROP INDEX IF EXISTS public.idx_partner_users_user_partner;           -- covered by idx_partner_users_customers_rls
DROP INDEX IF EXISTS public.idx_payment_methods_partner_id;           -- covered by idx_payment_methods_list_ordering
DROP INDEX IF EXISTS public.idx_payments_partner_id;                  -- covered by idx_payments_partner_created
DROP INDEX IF EXISTS public.idx_product_suppliers_product_id;         -- covered by product_suppliers_product_id_supplier_id_key
DROP INDEX IF EXISTS public.idx_products_partner_created;             -- covered by idx_products_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_products_partner_id;                  -- covered by idx_products_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_promotion_categories_promotion_category; -- covered by promotion_categories_unique
DROP INDEX IF EXISTS public.idx_push_subscriptions_user_id;           -- covered by push_subscriptions_user_token_unique
DROP INDEX IF EXISTS public.idx_qi_partner_id;                        -- covered by idx_quote_items_partner_store
DROP INDEX IF EXISTS public.idx_quote_items_quote_id;                 -- covered by idx_qi_quote_id_sort
DROP INDEX IF EXISTS public.idx_quotes_partner_created;               -- covered by idx_quotes_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_recurring_executions_subscription_id; -- covered by recurring_executions_subscription_scheduled_unique
DROP INDEX IF EXISTS public.idx_recurring_plans_partner_id;           -- covered by idx_recurring_plans_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_recurring_subscriptions_partner_id;   -- covered by idx_recurring_subscriptions_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_recurring_transactions_partner_id;    -- covered by idx_recurring_transactions_partner_active_next
DROP INDEX IF EXISTS public.idx_reports_status;                       -- covered by idx_reports_status_created_id
DROP INDEX IF EXISTS public.idx_reports_target;                       -- covered by idx_reports_target_status
DROP INDEX IF EXISTS public.idx_return_refunds_return_request_id;     -- covered by idx_return_refunds_request
DROP INDEX IF EXISTS public.idx_sales_goal_progress_goal;             -- covered by sales_goal_progress_unique_goal_user
DROP INDEX IF EXISTS public.idx_services_partner_id;                  -- covered by idx_services_is_unavailable
DROP INDEX IF EXISTS public.idx_stock_movements_partner;              -- covered by idx_stock_movements_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_stock_movements_partner_created;      -- covered by idx_stock_movements_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_store_members_partner_user_id;        -- covered by store_members_partner_user_id_store_id_key
DROP INDEX IF EXISTS public.idx_store_product_kits_kit_id;            -- covered by store_product_kits_kit_id_store_id_key
DROP INDEX IF EXISTS public.idx_suppliers_partner_id;                 -- covered by idx_suppliers_partner_created_id_desc
DROP INDEX IF EXISTS public.idx_transactions_partner_created;         -- covered by idx_transactions_partner_created_at_id_desc
DROP INDEX IF EXISTS public.idx_transactions_partner_id;              -- covered by idx_transactions_partner_created_at_id_desc / idx_transactions_partner_category_type

COMMIT;
