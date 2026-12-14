-- ============================================================================
-- Migration: 20261214_add_delivery_available_notification_type.sql
-- Descrição:
--   Adiciona o tipo 'delivery_available' na constraint notifications_type_check
--   para permitir notificações PWA (Push) e in-app para entregadores quando
--   houver novas entregas disponíveis ou atribuídas no Portal do Entregador.
-- ============================================================================

BEGIN;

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
    'warning',
    'delivery_available'
  ));

COMMIT;
