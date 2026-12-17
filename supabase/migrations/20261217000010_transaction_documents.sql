-- Optional documents (memo, receipt, bank slip, photo…) attached to a sale, purchase,
-- supplier payment or customer due collection. Shown on the matching details screens.
--
-- Files live in the private `transaction-documents` bucket under
--   {organization_id}/{entity_type}/{entity_id}/{timestamp}-{file name}

CREATE TABLE IF NOT EXISTS public.transaction_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL DEFAULT public.current_organization_id(),
  entity_type text NOT NULL
    CHECK (entity_type IN ('sale', 'purchase', 'supplier_payment', 'customer_collection')),
  entity_id uuid NOT NULL,
  file_name text NOT NULL,
  file_path text NOT NULL,
  mime_type text,
  file_size bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT auth.uid(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS transaction_documents_entity_idx
  ON public.transaction_documents (entity_type, entity_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS transaction_documents_org_idx
  ON public.transaction_documents (organization_id)
  WHERE deleted_at IS NULL;

-- Who may see / add documents for each kind of transaction.
CREATE OR REPLACE FUNCTION public.can_read_transaction_documents(p_entity_type text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE p_entity_type
    WHEN 'sale' THEN
      public.user_has_permission('sales.read') OR public.user_has_permission('accounts.read')
    WHEN 'customer_collection' THEN
      public.user_has_permission('sales.read') OR public.user_has_permission('customers.read')
      OR public.user_has_permission('accounts.read')
    WHEN 'purchase' THEN
      public.user_has_permission('purchases.read') OR public.user_has_permission('accounts.read')
    WHEN 'supplier_payment' THEN
      public.user_has_permission('purchases.read') OR public.user_has_permission('suppliers.read')
      OR public.user_has_permission('accounts.read')
    ELSE false
  END
$$;

CREATE OR REPLACE FUNCTION public.can_write_transaction_documents(p_entity_type text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE p_entity_type
    WHEN 'sale' THEN
      public.user_has_permission('pos.create') OR public.user_has_permission('sales.update')
    WHEN 'customer_collection' THEN
      public.user_has_permission('customer_due.collect') OR public.user_has_permission('accounts.post')
      OR public.user_has_permission('accounts.manage')
    WHEN 'purchase' THEN
      public.user_has_permission('purchases.create')
    WHEN 'supplier_payment' THEN
      public.user_has_permission('supplier_due.pay') OR public.user_has_permission('purchases.pay')
      OR public.user_has_permission('accounts.post') OR public.user_has_permission('accounts.manage')
    ELSE false
  END
$$;

REVOKE ALL ON FUNCTION public.can_read_transaction_documents(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_write_transaction_documents(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_read_transaction_documents(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_write_transaction_documents(text) TO authenticated;

ALTER TABLE public.transaction_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS transaction_documents_select ON public.transaction_documents;
CREATE POLICY transaction_documents_select ON public.transaction_documents
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND deleted_at IS NULL
    AND public.can_read_transaction_documents(entity_type)
  );

DROP POLICY IF EXISTS transaction_documents_insert ON public.transaction_documents;
CREATE POLICY transaction_documents_insert ON public.transaction_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND public.can_write_transaction_documents(entity_type)
    AND file_path LIKE organization_id::text || '/' || entity_type || '/' || entity_id::text || '/%'
  );

-- Soft delete only (set deleted_at); rows are never hard-deleted from the app.
DROP POLICY IF EXISTS transaction_documents_update ON public.transaction_documents;
CREATE POLICY transaction_documents_update ON public.transaction_documents
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND public.can_write_transaction_documents(entity_type)
  )
  WITH CHECK (organization_id = public.current_organization_id());

GRANT SELECT, INSERT, UPDATE ON public.transaction_documents TO authenticated;

-- Storage bucket (private, 10 MB per file).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'transaction-documents',
  'transaction-documents',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]::text[]
)
ON CONFLICT (id) DO NOTHING;

-- Path: {org}/{entity_type}/{entity_id}/{file}
DROP POLICY IF EXISTS transaction_documents_storage_select ON storage.objects;
CREATE POLICY transaction_documents_storage_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'transaction-documents'
    AND (storage.foldername(name))[1] = public.current_organization_id()::text
    AND public.can_read_transaction_documents((storage.foldername(name))[2])
  );

DROP POLICY IF EXISTS transaction_documents_storage_insert ON storage.objects;
CREATE POLICY transaction_documents_storage_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'transaction-documents'
    AND (storage.foldername(name))[1] = public.current_organization_id()::text
    AND public.can_write_transaction_documents((storage.foldername(name))[2])
  );

DROP POLICY IF EXISTS transaction_documents_storage_delete ON storage.objects;
CREATE POLICY transaction_documents_storage_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'transaction-documents'
    AND (storage.foldername(name))[1] = public.current_organization_id()::text
    AND public.can_write_transaction_documents((storage.foldername(name))[2])
  );
