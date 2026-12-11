BEGIN;

-- 1. Expandir CHECK de condition em return_items para suportar condições de serviços
ALTER TABLE public.return_items
  DROP CONSTRAINT IF EXISTS return_items_condition_check;

ALTER TABLE public.return_items
  ADD CONSTRAINT return_items_condition_check
  CHECK (
    condition IS NULL OR condition IN (
      'sealed',
      'opened',
      'damaged',
      'not_performed',
      'partially_performed',
      'performed_with_issues',
      'performed'
    )
  );

-- 2. Backfill store_id em return_evidence onde ficou NULL (ex.: criado via create_return_request)
UPDATE public.return_evidence re
SET store_id = COALESCE(rr.store_id, o.store_id)
FROM public.return_requests rr
LEFT JOIN public.orders o ON o.id = rr.order_id
WHERE re.return_request_id = rr.id
  AND re.store_id IS NULL
  AND COALESCE(rr.store_id, o.store_id) IS NOT NULL;

-- 3. Permitir leitura de return_evidence quando store_id é NULL (compatível com registros antigos/marketplace)
DROP POLICY IF EXISTS "return_evidence_partner_read" ON public.return_evidence;
CREATE POLICY "return_evidence_partner_read" ON public.return_evidence
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.partner_users pu
      WHERE pu.partner_id = return_evidence.partner_id
        AND pu.user_id = (SELECT auth.uid())
        AND (
          public.active_store_id() IS NULL
          OR return_evidence.store_id IS NULL
          OR return_evidence.store_id = public.active_store_id()
        )
    )
  );

NOTIFY pgrst, 'reload schema';

COMMIT;
