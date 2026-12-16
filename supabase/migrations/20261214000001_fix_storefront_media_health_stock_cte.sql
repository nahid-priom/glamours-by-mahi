-- Already applied on linked production (2026-12-14); idempotent CREATE OR REPLACE
-- matches remote version 20261214000001 and repairs local/fresh DB resets.
-- Fix get_storefront_media_health: second WITH referenced CTE "stock"
-- from the previous statement, which Postgres does not allow
-- ("relation \"stock\" does not exist").

CREATE OR REPLACE FUNCTION public.get_storefront_media_health(p_org_slug text DEFAULT 'glamourous-by-mahi')
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org_id uuid;
  v_branch_id uuid;
  v_total_products bigint := 0;
  v_active_products bigint := 0;
  v_with_images bigint := 0;
  v_missing_images bigint := 0;
  v_sellable_missing_images bigint := 0;
  v_categories_total bigint := 0;
  v_categories_missing_image bigint := 0;
  v_publicly_sellable bigint := 0;
BEGIN
  SELECT o.id INTO v_org_id
  FROM public.organizations o
  WHERE o.slug = coalesce(nullif(trim(p_org_slug), ''), 'glamourous-by-mahi')
    AND o.deleted_at IS NULL
  LIMIT 1;

  IF v_org_id IS NULL THEN
    RETURN jsonb_build_object(
      'total_products', 0,
      'active_products', 0,
      'with_images', 0,
      'missing_images', 0,
      'sellable_missing_images', 0,
      'categories_total', 0,
      'categories_missing_image', 0,
      'publicly_sellable', 0,
      'asOf', timezone('utc', now())
    );
  END IF;

  SELECT b.id
  INTO v_branch_id
  FROM public.branches b
  WHERE b.organization_id = v_org_id
    AND b.is_active = true
    AND b.deleted_at IS NULL
  ORDER BY b.is_central DESC, b.created_at ASC
  LIMIT 1;

  SELECT count(*)::bigint
  INTO v_total_products
  FROM public.products p
  WHERE p.organization_id = v_org_id
    AND p.deleted_at IS NULL;

  SELECT count(*)::bigint
  INTO v_active_products
  FROM public.products p
  WHERE p.organization_id = v_org_id
    AND p.deleted_at IS NULL
    AND p.is_active = true
    AND p.published_at IS NOT NULL
    AND coalesce(p.status, 'active') = 'active';

  WITH product_media AS (
    SELECT
      p.id,
      EXISTS (
        SELECT 1
        FROM public.product_images pi
        WHERE pi.product_id = p.id
          AND pi.deleted_at IS NULL
          AND nullif(pi.storage_path, '') IS NOT NULL
      )
      OR EXISTS (
        SELECT 1
        FROM public.product_variants pv
        WHERE pv.product_id = p.id
          AND pv.deleted_at IS NULL
          AND nullif(pv.image_path, '') IS NOT NULL
      ) AS has_image
    FROM public.products p
    WHERE p.organization_id = v_org_id
      AND p.deleted_at IS NULL
  )
  SELECT
    count(*) FILTER (WHERE has_image),
    count(*) FILTER (WHERE NOT has_image)
  INTO v_with_images, v_missing_images
  FROM product_media;

  SELECT count(*)::bigint,
         count(*) FILTER (WHERE nullif(trim(coalesce(c.image_url, '')), '') IS NULL)::bigint
  INTO v_categories_total, v_categories_missing_image
  FROM public.categories c
  WHERE c.organization_id = v_org_id
    AND c.deleted_at IS NULL
    AND c.is_active = true;

  IF v_branch_id IS NOT NULL THEN
    WITH saleable AS (
      SELECT sl.id
      FROM public.stock_locations sl
      WHERE sl.organization_id = v_org_id
        AND sl.branch_id = v_branch_id
        AND sl.location_type = 'saleable'
        AND sl.is_active = true
        AND sl.deleted_at IS NULL
    ),
    stock AS (
      SELECT ib.variant_id,
             sum(greatest(coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0), 0)) AS available
      FROM public.inventory_balances ib
      JOIN saleable s ON s.id = ib.location_id
      WHERE ib.organization_id = v_org_id
        AND ib.deleted_at IS NULL
      GROUP BY ib.variant_id
      HAVING sum(greatest(coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0), 0)) > 0
    )
    SELECT count(DISTINCT p.id)::bigint
    INTO v_publicly_sellable
    FROM public.product_variants pv
    JOIN stock st ON st.variant_id = pv.id
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.organization_id = v_org_id
      AND pv.deleted_at IS NULL
      AND pv.is_active = true
      AND p.organization_id = v_org_id
      AND p.deleted_at IS NULL
      AND p.is_active = true
      AND p.published_at IS NOT NULL
      AND coalesce(p.status, 'active') = 'active'
      AND public.resolve_effective_price(v_org_id, v_branch_id, p.id, pv.id) > 0;

    WITH saleable AS (
      SELECT sl.id
      FROM public.stock_locations sl
      WHERE sl.organization_id = v_org_id
        AND sl.branch_id = v_branch_id
        AND sl.location_type = 'saleable'
        AND sl.is_active = true
        AND sl.deleted_at IS NULL
    ),
    stock AS (
      SELECT ib.variant_id,
             sum(greatest(coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0), 0)) AS available
      FROM public.inventory_balances ib
      JOIN saleable s ON s.id = ib.location_id
      WHERE ib.organization_id = v_org_id
        AND ib.deleted_at IS NULL
      GROUP BY ib.variant_id
      HAVING sum(greatest(coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0), 0)) > 0
    ),
    sellable_products AS (
      SELECT DISTINCT p.id AS product_id
      FROM public.product_variants pv
      JOIN stock st ON st.variant_id = pv.id
      JOIN public.products p ON p.id = pv.product_id
      WHERE pv.organization_id = v_org_id
        AND pv.deleted_at IS NULL
        AND pv.is_active = true
        AND p.organization_id = v_org_id
        AND p.deleted_at IS NULL
        AND p.is_active = true
        AND p.published_at IS NOT NULL
        AND coalesce(p.status, 'active') = 'active'
        AND public.resolve_effective_price(v_org_id, v_branch_id, p.id, pv.id) > 0
    )
    SELECT count(*)::bigint
    INTO v_sellable_missing_images
    FROM sellable_products sp
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.product_images pi
      WHERE pi.product_id = sp.product_id
        AND pi.deleted_at IS NULL
        AND nullif(pi.storage_path, '') IS NOT NULL
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.product_variants pv
      WHERE pv.product_id = sp.product_id
        AND pv.deleted_at IS NULL
        AND nullif(pv.image_path, '') IS NOT NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'total_products', coalesce(v_total_products, 0),
    'active_products', coalesce(v_active_products, 0),
    'with_images', coalesce(v_with_images, 0),
    'missing_images', coalesce(v_missing_images, 0),
    'sellable_missing_images', coalesce(v_sellable_missing_images, 0),
    'categories_total', coalesce(v_categories_total, 0),
    'categories_missing_image', coalesce(v_categories_missing_image, 0),
    'publicly_sellable', coalesce(v_publicly_sellable, 0),
    'asOf', timezone('utc', now())
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_storefront_media_health(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_storefront_media_health(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_storefront_media_health(text) TO service_role;

COMMENT ON FUNCTION public.get_storefront_media_health(text) IS
  'Storefront media KPIs for ops dashboards: image coverage vs publicly sellable catalog.';
