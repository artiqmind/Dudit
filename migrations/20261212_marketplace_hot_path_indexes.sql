-- Hot-path marketplace foreign key and query-covering indexes
-- Covers Service Detail reviews, Promotions/Campaigns, Recurring Plans, Explore Categories, Services, and Partner Payment Methods

CREATE INDEX IF NOT EXISTS idx_reviews_service_id_created_at
  ON public.reviews (service_id, created_at DESC)
  WHERE deleted_at IS NULL AND service_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_promotions_campaign_id
  ON public.promotions (campaign_id);

CREATE INDEX IF NOT EXISTS idx_promotion_products_product_id
  ON public.promotion_products (product_id);

CREATE INDEX IF NOT EXISTS idx_promotion_services_service_id
  ON public.promotion_services (service_id);

CREATE INDEX IF NOT EXISTS idx_campaign_customers_customer_id
  ON public.campaign_customers (customer_id);

CREATE INDEX IF NOT EXISTS idx_recurring_plan_items_product_id
  ON public.recurring_plan_items (product_id)
  WHERE product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_recurring_plan_items_service_id
  ON public.recurring_plan_items (service_id)
  WHERE service_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_recurring_plan_items_variant_id
  ON public.recurring_plan_items (variant_id)
  WHERE variant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_marketplace_product_categories_parent_id
  ON public.marketplace_product_categories (parent_id);

CREATE INDEX IF NOT EXISTS idx_marketplace_service_categories_parent_id
  ON public.marketplace_service_categories (parent_id);

CREATE INDEX IF NOT EXISTS idx_marketplace_partner_categories_parent_id
  ON public.marketplace_partner_categories (parent_id);

CREATE INDEX IF NOT EXISTS idx_services_marketplace_category_id
  ON public.services (marketplace_category_id)
  WHERE marketplace_category_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_services_category_id
  ON public.services (category_id)
  WHERE category_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_services_subcategory_id
  ON public.services (subcategory_id)
  WHERE subcategory_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_partner_payment_methods_partner_id
  ON public.partner_payment_methods (partner_id);

CREATE INDEX IF NOT EXISTS idx_order_items_promotion_id
  ON public.order_items (promotion_id)
  WHERE promotion_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_order_items_recurring_plan_id
  ON public.order_items (recurring_plan_id)
  WHERE recurring_plan_id IS NOT NULL;
