-- GGBM Commerce V4: fix category cover backfill (00016 matched 0 rows due to join shape).
-- Sets categories.image_url from existing product_images.storage_path for in-stock products
-- on the central fulfillment branch only. No invented paths. Idempotent for blank image_url.

WITH org AS (
  SELECT id FROM public.organizations
  WHERE slug = 'glamourous-by-mahi' AND deleted_at IS NULL
  LIMIT 1
),
fb AS (
  SELECT b.id
  FROM public.branches b
  JOIN org ON org.id = b.organization_id
  WHERE b.deleted_at IS NULL
  ORDER BY b.is_central DESC NULLS LAST, b.created_at ASC
  LIMIT 1
),
locs AS (
  SELECT sl.id
  FROM public.stock_locations sl
  JOIN fb ON fb.id = sl.branch_id
  WHERE sl.location_type = 'saleable'
    AND sl.is_active = true
    AND sl.deleted_at IS NULL
),
in_stock_products AS (
  SELECT p.id AS product_id, p.category_id
  FROM public.products p
  JOIN org ON org.id = p.organization_id
  JOIN public.product_variants pv
    ON pv.product_id = p.id
   AND pv.deleted_at IS NULL
   AND pv.is_active = true
  JOIN public.inventory_balances ib
    ON ib.variant_id = pv.id
   AND ib.deleted_at IS NULL
   AND ib.location_id IN (SELECT id FROM locs)
  WHERE p.deleted_at IS NULL
    AND p.is_active = true
    AND p.category_id IS NOT NULL
  GROUP BY p.id, p.category_id
  HAVING sum(greatest(coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0), 0)) > 0
),
picks AS (
  SELECT DISTINCT ON (isp.category_id)
    isp.category_id,
    pi.storage_path
  FROM in_stock_products isp
  JOIN public.product_images pi
    ON pi.product_id = isp.product_id
   AND pi.deleted_at IS NULL
   AND nullif(pi.storage_path, '') IS NOT NULL
  ORDER BY
    isp.category_id,
    CASE WHEN pi.is_cover THEN 0 ELSE 1 END,
    pi.sort_order ASC NULLS LAST
)
UPDATE public.categories c
SET image_url = picks.storage_path,
    updated_at = timezone('utc', now())
FROM picks
JOIN org ON true
WHERE c.id = picks.category_id
  AND c.organization_id = org.id
  AND c.deleted_at IS NULL
  AND nullif(trim(coalesce(c.image_url, '')), '') IS NULL;
