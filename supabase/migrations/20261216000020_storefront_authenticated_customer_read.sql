-- Logged-in website customers are role=authenticated but have no staff profile.
-- Public storefront SELECT policies were anon-only for org/category/brand tables,
-- so homepage/shop broke after customer login (resolveStorefrontOrgId failed).
-- Extend the same public storefront policies to authenticated. Staff admin policies
-- remain unchanged (OR'd with these for authenticated staff).

DROP POLICY IF EXISTS storefront_organizations_select ON public.organizations;
CREATE POLICY storefront_organizations_select ON public.organizations
  FOR SELECT
  TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND slug = 'glamourous-by-mahi'
  );

DROP POLICY IF EXISTS storefront_categories_select ON public.categories;
CREATE POLICY storefront_categories_select ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND is_active = true
  );

DROP POLICY IF EXISTS storefront_subcategories_select ON public.subcategories;
CREATE POLICY storefront_subcategories_select ON public.subcategories
  FOR SELECT
  TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND is_active = true
  );

DROP POLICY IF EXISTS storefront_brands_select ON public.brands;
CREATE POLICY storefront_brands_select ON public.brands
  FOR SELECT
  TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND is_active = true
  );

-- Mirror anon column grant so authenticated storefront selects stay consistent
-- if table-level SELECT is ever narrowed later.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'products'
      AND column_name = 'is_public_visible'
  ) THEN
    GRANT SELECT (is_public_visible) ON TABLE public.products TO authenticated;
  END IF;
END $$;

COMMENT ON POLICY storefront_organizations_select ON public.organizations IS
  'Public storefront may resolve the GGBM org by slug for anon and website customers (authenticated without staff profile).';
