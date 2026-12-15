-- Storefront anon column GRANT gap fix (V6).
--
-- 20260315000119 granted anon a column allow-list on public.products.
-- 20261215000030 later added products.is_public_visible and used it in
-- storefront RLS + PRODUCT_SELECT, but never extended the anon GRANT.
-- Result: anon PostgREST selects that project is_public_visible (including
-- category products(count) embeds and curated catalog fallbacks) fail with
-- 42501 permission denied.
--
-- Minimal correction: grant ONLY the public visibility flag column.
-- Does not grant unrestricted table SELECT. Does not change RLS.
-- Does not expose cost/margin/ERP-private columns.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'products'
      AND column_name = 'is_public_visible'
  ) THEN
    GRANT SELECT (is_public_visible) ON TABLE public.products TO anon;
  END IF;
END $$;

COMMENT ON COLUMN public.products.is_public_visible IS
  'Storefront-only visibility flag. Anon may SELECT this column (column grant) so public catalog projections and RLS-aligned embeds work; server-side RPC/RLS still enforce the value.';
