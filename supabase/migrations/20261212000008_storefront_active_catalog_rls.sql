-- Storefront visibility should match the app catalog loader (is_active),
-- not the unused lifecycle publish/status fields. Selected homepage products
-- are is_active but often still status=draft with published_at null.

UPDATE public.products
SET published_at = COALESCE(published_at, updated_at, created_at, now())
WHERE deleted_at IS NULL
  AND is_active = true
  AND published_at IS NULL;

DROP POLICY IF EXISTS storefront_products_select ON public.products;
CREATE POLICY storefront_products_select ON public.products
  FOR SELECT TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND is_active = true
  );

DROP POLICY IF EXISTS storefront_product_variants_select ON public.product_variants;
CREATE POLICY storefront_product_variants_select ON public.product_variants
  FOR SELECT TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND is_active = true
    AND EXISTS (
      SELECT 1
      FROM public.products p
      WHERE p.id = product_variants.product_id
        AND p.deleted_at IS NULL
        AND p.is_active = true
    )
  );

DROP POLICY IF EXISTS storefront_product_images_select ON public.product_images;
CREATE POLICY storefront_product_images_select ON public.product_images
  FOR SELECT TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.products p
      WHERE p.id = product_images.product_id
        AND p.deleted_at IS NULL
        AND p.is_active = true
    )
  );

DROP POLICY IF EXISTS storefront_product_options_select ON public.product_options;
CREATE POLICY storefront_product_options_select ON public.product_options
  FOR SELECT TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.products p
      WHERE p.id = product_options.product_id
        AND p.deleted_at IS NULL
        AND p.is_active = true
    )
  );

DROP POLICY IF EXISTS storefront_product_option_values_select ON public.product_option_values;
CREATE POLICY storefront_product_option_values_select ON public.product_option_values
  FOR SELECT TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.product_options po
      JOIN public.products p ON p.id = po.product_id
      WHERE po.id = product_option_values.option_id
        AND po.deleted_at IS NULL
        AND p.deleted_at IS NULL
        AND p.is_active = true
    )
  );

DROP POLICY IF EXISTS storefront_variant_option_values_select ON public.variant_option_values;
CREATE POLICY storefront_variant_option_values_select ON public.variant_option_values
  FOR SELECT TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.product_variants pv
      JOIN public.products p ON p.id = pv.product_id
      WHERE pv.id = variant_option_values.variant_id
        AND pv.deleted_at IS NULL
        AND p.deleted_at IS NULL
        AND p.is_active = true
    )
  );

DROP POLICY IF EXISTS storefront_inventory_balances_select ON public.inventory_balances;
CREATE POLICY storefront_inventory_balances_select ON public.inventory_balances
  FOR SELECT TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.product_variants pv
      JOIN public.products p ON p.id = pv.product_id
      WHERE pv.id = inventory_balances.variant_id
        AND pv.deleted_at IS NULL
        AND p.deleted_at IS NULL
        AND p.is_active = true
    )
  );
