-- ============================================================================
-- Migration: 20261231_growth_cashback_and_qr_tracking.sql
-- Descrição:
--   1. Configurações de Cashback da Loja (via store_credits) em public.partners
--   2. Rastreio de origem de pedidos (QR Code das placas, bio, etc.) em public.orders
--   3. Destaque orgânico verificado por QR Code (anti-burla) em public.partners
--   4. Controle de lembrete PWA de crédito prestes a vencer em public.store_credits
--   5. Novos tipos de notificação PWA/in-app:
--      'cashback_earned', 'store_credit_expiring', 'qr_boost_unlocked'
-- ============================================================================

BEGIN;

-- 1. Cashback da loja (crédito de cliente) + boost verificado por QR Code
ALTER TABLE public.partners
  ADD COLUMN IF NOT EXISTS cashback_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cashback_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0
    CHECK (cashback_percentage >= 0 AND cashback_percentage <= 50),
  ADD COLUMN IF NOT EXISTS cashback_validity_days INTEGER NOT NULL DEFAULT 30
    CHECK (cashback_validity_days >= 1 AND cashback_validity_days <= 365),
  ADD COLUMN IF NOT EXISTS cashback_min_order_value NUMERIC(12, 2) NOT NULL DEFAULT 0
    CHECK (cashback_min_order_value >= 0),
  ADD COLUMN IF NOT EXISTS qr_boost_until TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS qr_boost_last_granted_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_partners_cashback_active
  ON public.partners (id)
  WHERE cashback_enabled = true AND cashback_percentage > 0;

CREATE INDEX IF NOT EXISTS idx_partners_qr_boost_until
  ON public.partners (qr_boost_until)
  WHERE qr_boost_until IS NOT NULL;

-- 2. Origem do pedido (ex.: qr_placa, qr_display, qr_cartao)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS acquisition_source TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_partner_qr_verified
  ON public.orders (partner_id, buyer_id, created_at DESC)
  WHERE acquisition_source LIKE 'qr_%' AND mp_payment_id IS NOT NULL;

-- 3. Controle de lembrete PWA de crédito prestes a expirar (sem duplicar)
ALTER TABLE public.store_credits
  ADD COLUMN IF NOT EXISTS expiry_reminder_sent_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_store_credits_expiring_reminder
  ON public.store_credits (expires_at)
  WHERE status = 'ACTIVE'
    AND remaining_amount > 0
    AND expires_at IS NOT NULL
    AND expiry_reminder_sent_at IS NULL;

-- 4. Tipos de notificação PWA / in-app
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
    'delivery_available',
    'cashback_earned',
    'store_credit_expiring',
    'qr_boost_unlocked'
  ));

COMMIT;
