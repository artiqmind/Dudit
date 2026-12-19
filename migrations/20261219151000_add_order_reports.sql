-- ============================================================================
-- Migration: Add 'order' support to reports system
-- Allows buyers to report an order directly to Dudit regardless of order or
-- return status (delivered, completed, cancelled, return resolved, etc.).
-- - Extends reports.target_type CHECK constraint to include 'order'
-- - Updates self-report guard trigger for orders
-- - Updates _resolve_report_partner for risk_score attribution on validation
-- - Extends admin_audit_logs_target_type_check to include 'order'
-- ============================================================================

BEGIN;

-- ─── 1. Extend reports.target_type CHECK constraint ────────────────────────
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_target_type_check;
ALTER TABLE public.reports
    ADD CONSTRAINT reports_target_type_check
    CHECK (target_type IN (
        'product',
        'partner',
        'review',
        'service',
        'return_request',
        'recurring_plan',
        'community_video',
        'order'
    ));

-- ─── 2. Update self-report guard trigger ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.reports_block_self_report()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    target_owner UUID;
BEGIN
    IF NEW.target_type = 'partner' THEN
        SELECT user_id INTO target_owner FROM public.partners WHERE id = NEW.target_id;
    ELSIF NEW.target_type = 'product' THEN
        SELECT p.user_id INTO target_owner
          FROM public.products pr
          JOIN public.partners p ON p.id = pr.partner_id
         WHERE pr.id = NEW.target_id;
    ELSIF NEW.target_type = 'service' THEN
        SELECT p.user_id INTO target_owner
          FROM public.services s
          JOIN public.partners p ON p.id = s.partner_id
         WHERE s.id = NEW.target_id;
    ELSIF NEW.target_type = 'recurring_plan' THEN
        SELECT p.user_id INTO target_owner
          FROM public.recurring_plans rp
          JOIN public.partners p ON p.id = rp.partner_id
         WHERE rp.id = NEW.target_id;
    ELSIF NEW.target_type = 'community_video' THEN
        SELECT p.user_id INTO target_owner
          FROM public.community_videos cv
          JOIN public.partners p ON p.id = cv.partner_id
         WHERE cv.id = NEW.target_id;
    ELSIF NEW.target_type = 'order' THEN
        SELECT p.user_id INTO target_owner
          FROM public.orders o
          JOIN public.partners p ON p.id = o.partner_id
         WHERE o.id = NEW.target_id;
    ELSIF NEW.target_type = 'review' THEN
        SELECT user_id INTO target_owner FROM public.reviews WHERE id = NEW.target_id;
    END IF;

    IF target_owner IS NOT NULL AND target_owner = NEW.reporter_user_id THEN
        RAISE EXCEPTION 'self_report_forbidden' USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

-- ─── 3. Update _resolve_report_partner for risk_score attribution ──────────
CREATE OR REPLACE FUNCTION public._resolve_report_partner(
    p_target_type TEXT,
    p_target_id UUID
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    pid UUID;
BEGIN
    IF p_target_type = 'partner' THEN
        SELECT id INTO pid FROM public.partners WHERE id = p_target_id;
    ELSIF p_target_type = 'store' THEN
        SELECT partner_id INTO pid FROM public.stores WHERE id = p_target_id;
    ELSIF p_target_type = 'product' THEN
        SELECT partner_id INTO pid FROM public.products WHERE id = p_target_id;
    ELSIF p_target_type = 'service' THEN
        SELECT partner_id INTO pid FROM public.services WHERE id = p_target_id;
    ELSIF p_target_type = 'recurring_plan' THEN
        SELECT partner_id INTO pid FROM public.recurring_plans WHERE id = p_target_id;
    ELSIF p_target_type = 'community_video' THEN
        SELECT partner_id INTO pid FROM public.community_videos WHERE id = p_target_id;
    ELSIF p_target_type = 'review' THEN
        SELECT partner_id INTO pid FROM public.reviews WHERE id = p_target_id;
    ELSIF p_target_type = 'return_request' THEN
        SELECT partner_id INTO pid FROM public.return_requests WHERE id = p_target_id;
    ELSIF p_target_type = 'order' THEN
        SELECT partner_id INTO pid FROM public.orders WHERE id = p_target_id;
    END IF;
    RETURN pid;
END;
$$;

-- ─── 4. Ensure admin_audit_logs allows 'order' target_type ─────────────────
ALTER TABLE public.admin_audit_logs DROP CONSTRAINT IF EXISTS admin_audit_logs_target_type_check;
ALTER TABLE public.admin_audit_logs
    ADD CONSTRAINT admin_audit_logs_target_type_check
    CHECK (target_type IN (
        'user', 'partner', 'product', 'service', 'subscription', 'recurring_plan',
        'system', 'review', 'return_request', 'order', 'advertisement',
        'marketplace_synonym_group', 'marketplace_synonym_term',
        'delivery_driver', 'community_video', 'refund_request', 'purchase', 'payment',
        'service_order', 'quote', 'promotion', 'blog_post', 'collection', 'compliance_log'
    ));

COMMIT;
