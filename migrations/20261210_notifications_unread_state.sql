-- ============================================================================
-- Notification center: unread state per user (single-row read instead of COUNT)
--
-- Before: the badge did COUNT(*) ... WHERE is_read = false on every refresh and
-- the panel marked items read one by one from an IntersectionObserver.
--
-- Now: public.notification_user_state holds { unread_count, all_read,
-- last_read_at } per user, kept in sync by triggers. The badge reads one row and
-- opening the panel marks everything read in a single call.
-- ============================================================================

BEGIN;

-- ─── 1. State table ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.notification_user_state (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    unread_count INTEGER NOT NULL DEFAULT 0 CHECK (unread_count >= 0),
    all_read BOOLEAN NOT NULL DEFAULT true,
    last_read_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.notification_user_state IS
    'Single-row unread state per user. Source of truth for the notification badge.';
COMMENT ON COLUMN public.notification_user_state.unread_count IS
    'Number of unread notifications (kept in sync by triggers on notifications).';
COMMENT ON COLUMN public.notification_user_state.all_read IS
    'True when unread_count = 0.';
COMMENT ON COLUMN public.notification_user_state.last_read_at IS
    'Instant of the last "mark all as read". Items created after it are unread.';

ALTER TABLE public.notification_user_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_user_state_select_own ON public.notification_user_state;
CREATE POLICY notification_user_state_select_own ON public.notification_user_state
    FOR SELECT USING (auth.uid() = user_id);

-- Writes happen only through the SECURITY DEFINER functions/triggers below.
REVOKE ALL ON public.notification_user_state FROM anon, authenticated;
GRANT SELECT ON public.notification_user_state TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_user_state TO service_role;

-- ─── 2. Backfill from the existing is_read column ──────────────────────────

INSERT INTO public.notification_user_state AS s (user_id, unread_count, all_read, last_read_at, updated_at)
SELECT
    n.user_id,
    COUNT(*) FILTER (WHERE n.is_read = false)::integer,
    COUNT(*) FILTER (WHERE n.is_read = false) = 0,
    -- Leave the cutoff unset: until the user opens the panel once, the client
    -- keeps reading the legacy per-item `is_read`, so old unread items are not
    -- hidden. The first mark-all sets `last_read_at`.
    NULL::timestamptz,
    now()
FROM public.notifications n
GROUP BY n.user_id
ON CONFLICT (user_id) DO UPDATE
SET unread_count = EXCLUDED.unread_count,
    all_read = EXCLUDED.all_read,
    last_read_at = EXCLUDED.last_read_at,
    updated_at = now();

-- ─── 3. Keep the state in sync with notifications ──────────────────────────

CREATE OR REPLACE FUNCTION public.sync_notification_user_state()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_delta INTEGER;
BEGIN
    -- Bulk operations (mark all read / delete all) update the state row
    -- themselves and set this flag to avoid one trigger call per row.
    IF current_setting('dudit.notification_state_bulk', true) = 'on' THEN
        RETURN NULL;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.is_read THEN
            RETURN NULL;
        END IF;
        v_user_id := NEW.user_id;
        v_delta := 1;
    ELSIF TG_OP = 'DELETE' THEN
        IF OLD.is_read THEN
            RETURN NULL;
        END IF;
        v_user_id := OLD.user_id;
        v_delta := -1;
    ELSE
        IF NEW.is_read = OLD.is_read THEN
            RETURN NULL;
        END IF;
        v_user_id := NEW.user_id;
        v_delta := CASE WHEN NEW.is_read THEN -1 ELSE 1 END;
    END IF;

    INSERT INTO public.notification_user_state AS s (user_id, unread_count, all_read, updated_at)
    VALUES (v_user_id, GREATEST(v_delta, 0), v_delta <= 0, now())
    ON CONFLICT (user_id) DO UPDATE
    SET unread_count = GREATEST(s.unread_count + v_delta, 0),
        all_read = (GREATEST(s.unread_count + v_delta, 0) = 0),
        updated_at = now();

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_state_insert ON public.notifications;
CREATE TRIGGER trg_notifications_state_insert
    AFTER INSERT ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.sync_notification_user_state();

DROP TRIGGER IF EXISTS trg_notifications_state_delete ON public.notifications;
CREATE TRIGGER trg_notifications_state_delete
    AFTER DELETE ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.sync_notification_user_state();

DROP TRIGGER IF EXISTS trg_notifications_state_update ON public.notifications;
CREATE TRIGGER trg_notifications_state_update
    AFTER UPDATE OF is_read ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.sync_notification_user_state();

-- ─── 4. Bulk operations (service role only) ────────────────────────────────

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read(p_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER;
BEGIN
    IF p_user_id IS NULL THEN
        RETURN 0;
    END IF;

    -- Suppress per-row trigger accounting: the state row is updated below.
    PERFORM set_config('dudit.notification_state_bulk', 'on', true);

    UPDATE public.notifications
    SET is_read = true,
        read_at = COALESCE(read_at, now())
    WHERE user_id = p_user_id
      AND is_read = false;

    GET DIAGNOSTICS v_count = ROW_COUNT;

    INSERT INTO public.notification_user_state AS s (user_id, unread_count, all_read, last_read_at, updated_at)
    VALUES (p_user_id, 0, true, now(), now())
    ON CONFLICT (user_id) DO UPDATE
    SET unread_count = 0,
        all_read = true,
        last_read_at = now(),
        updated_at = now();

    RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_all_notifications_read(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_all_notifications_read(UUID) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.delete_all_notifications(p_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER;
BEGIN
    IF p_user_id IS NULL THEN
        RETURN 0;
    END IF;

    PERFORM set_config('dudit.notification_state_bulk', 'on', true);

    DELETE FROM public.notifications WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;

    INSERT INTO public.notification_user_state AS s (user_id, unread_count, all_read, updated_at)
    VALUES (p_user_id, 0, true, now())
    ON CONFLICT (user_id) DO UPDATE
    SET unread_count = 0,
        all_read = true,
        updated_at = now();

    RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_all_notifications(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_all_notifications(UUID) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_all_notifications(UUID) TO service_role;

-- ─── 5. Existing helper now reads the state row (O(1)) ─────────────────────

CREATE OR REPLACE FUNCTION public.get_unread_notification_count()
RETURNS BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        (SELECT s.unread_count::bigint FROM public.notification_user_state s WHERE s.user_id = auth.uid()),
        0::bigint
    );
$$;

-- Internal helper (not exposed via PostgREST, mirrors the 20260801 hardening).
REVOKE ALL ON FUNCTION public.get_unread_notification_count() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_unread_notification_count() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_unread_notification_count() TO service_role;

-- ─── 6. Notification types that were being silently rejected ───────────────
-- Ordens de serviço and enforcement appeals inserted types that were missing
-- from the CHECK constraint, so the inserts failed (and were swallowed by the
-- surrounding try/catch). Keep the full list from the latest constraint and
-- append the ones used by the app.

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN (
    'order_created',
    'order_paid',
    'order_shipped',
    'order_delivered',
    'order_cancelled',
    'order_refunded',
    'appointment_created',
    'appointment_confirmed',
    'appointment_reminder',
    'appointment_cancelled',
    'appointment_rescheduled',
    'subscription_created',
    'subscription_renewed',
    'subscription_price_change',
    'subscription_price_change_expired',
    'message_received',
    'admin_announcement',
    'low_stock',
    'replenishment_suggested',
    'service_return_reminder',
    'xml_import_completed',
    'cart_abandoned',
    'revenue_limit_alert',
    'service_order_assigned',
    'service_order_status_changed',
    'warning'
  ));

COMMIT;
