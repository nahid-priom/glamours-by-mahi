-- GGBM Commerce V4: backfill category cover images from real in-stock product images only.
-- Maps existing product_images.storage_path onto categories.image_url for glamourous-by-mahi
-- when image_url is null/blank. Prefers is_cover product images from publicly sellable SKUs.

UPDATE public.categories c
SET image_url = picks.storage_path,
    updated_at = timezone('utc', now())
FROM (
  SELECT DISTINCT ON (p.category_id)
    p.category_id,
    pi.storage_path
  FROM public.organizations o
  JOIN public.branches b
    ON b.organization_id = o.id
   AND b.is_active = true
   AND b.deleted_at IS NULL
  JOIN public.stock_locations sl
    ON sl.organization_id = o.id
   AND sl.branch_id = b.id
   AND sl.location_type = 'saleable'
   AND sl.is_active = true
   AND sl.deleted_at IS NULL
  JOIN public.inventory_balances ib
    ON ib.organization_id = o.id
   AND ib.location_id = sl.id
   AND ib.deleted_at IS NULL
  JOIN public.product_variants pv
    ON pv.id = ib.variant_id
   AND pv.organization_id = o.id
   AND pv.deleted_at IS NULL
   AND pv.is_active = true
  JOIN public.products p
    ON p.id = pv.product_id
   AND p.organization_id = o.id
   AND p.deleted_at IS NULL
   AND p.is_active = true
   AND p.published_at IS NOT NULL
   AND coalesce(p.status, 'active') = 'active'
   AND p.category_id IS NOT NULL
  JOIN public.product_images pi
    ON pi.product_id = p.id
   AND pi.deleted_at IS NULL
   AND pi.variant_id IS NULL
   AND nullif(pi.storage_path, '') IS NOT NULL
  WHERE o.slug = 'glamourous-by-mahi'
    AND o.deleted_at IS NULL
    AND greatest(coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0), 0) > 0
    AND public.resolve_effective_price(o.id, b.id, p.id, pv.id) > 0
  ORDER BY
    p.category_id,
    b.is_central DESC,
    b.created_at ASC,
    CASE WHEN pi.is_cover THEN 0 ELSE 1 END,
    pi.sort_order ASC NULLS LAST,
    p.created_at DESC
) picks
WHERE c.id = picks.category_id
  AND c.organization_id = (
    SELECT id FROM public.organizations WHERE slug = 'glamourous-by-mahi' AND deleted_at IS NULL LIMIT 1
  )
  AND c.deleted_at IS NULL
  AND nullif(trim(coalesce(c.image_url, '')), '') IS NULL;

COMMENT ON COLUMN public.categories.image_url IS
  'Menu/category hero image URL or storage path. V4 backfill (20261213000016) may set this from product_images.storage_path for sellable in-stock products only.';