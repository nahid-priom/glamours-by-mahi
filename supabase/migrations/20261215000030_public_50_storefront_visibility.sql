-- Public 50 launch: storefront-only visibility flag (does not affect ERP is_active).

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_public_visible boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.products.is_public_visible IS
  'When false, product is hidden from public storefront only. ERP/POS ignore this flag.';

CREATE INDEX IF NOT EXISTS products_org_public_visible_idx
  ON public.products (organization_id, is_public_visible)
  WHERE deleted_at IS NULL;

-- Anon/public catalog must respect storefront visibility.
DROP POLICY IF EXISTS storefront_products_select ON public.products;
CREATE POLICY storefront_products_select ON public.products
  FOR SELECT TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND is_active = true
    AND is_public_visible = true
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
        AND p.is_public_visible = true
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
        AND p.is_public_visible = true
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
        AND p.is_public_visible = true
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
        AND p.is_public_visible = true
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
        AND p.is_public_visible = true
    )
  );

-- Patch catalog RPC: require is_public_visible on product join filters.
CREATE OR REPLACE FUNCTION public.get_storefront_catalog_page(
  p_org_slug text DEFAULT 'glamourous-by-mahi',
  p_search text DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_brand_id uuid DEFAULT NULL,
  p_min_price numeric DEFAULT NULL,
  p_max_price numeric DEFAULT NULL,
  p_sort text DEFAULT 'recommended',
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 24
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org_id uuid;
  v_branch_id uuid;
  v_search text := nullif(lower(trim(coalesce(p_search, ''))), '');
  v_sort text := lower(trim(coalesce(p_sort, 'recommended')));
  v_page int := greatest(1, coalesce(p_page, 1));
  v_page_size int := greatest(1, least(coalesce(p_page_size, 24), 48));
  v_offset int;
  v_total bigint := 0;
  v_items jsonb := '[]'::jsonb;
BEGIN
  SELECT o.id INTO v_org_id
  FROM public.organizations o
  WHERE o.slug = coalesce(nullif(trim(p_org_slug), ''), 'glamourous-by-mahi')
    AND o.deleted_at IS NULL
  LIMIT 1;

  IF v_org_id IS NULL THEN
    RETURN jsonb_build_object(
      'items', '[]'::jsonb,
      'total_count', 0,
      'page', v_page,
      'page_size', v_page_size,
      'fulfillment_branch_id', NULL,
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

  IF v_branch_id IS NULL THEN
    RETURN jsonb_build_object(
      'items', '[]'::jsonb,
      'total_count', 0,
      'page', v_page,
      'page_size', v_page_size,
      'fulfillment_branch_id', NULL,
      'asOf', timezone('utc', now())
    );
  END IF;

  v_offset := (v_page - 1) * v_page_size;

  IF v_sort IN ('price-asc', 'price_asc') THEN
    v_sort := 'price_asc';
  ELSIF v_sort IN ('price-desc', 'price_desc') THEN
    v_sort := 'price_desc';
  ELSIF v_sort IN ('popular', 'bestselling', 'best_selling') THEN
    v_sort := 'bestselling';
  ELSIF v_sort = 'newest' THEN
    v_sort := 'newest';
  ELSE
    v_sort := 'recommended';
  END IF;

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
  variant_pricing AS (
    SELECT
      pv.id AS variant_id,
      pv.product_id,
      pv.sku,
      pv.image_path AS variant_image_path,
      st.available,
      public.resolve_effective_price(v_org_id, v_branch_id, pv.product_id, pv.id) AS selling_price,
      (
        SELECT bpp.retail_price
        FROM public.branch_product_prices bpp
        WHERE bpp.organization_id = v_org_id
          AND bpp.branch_id = v_branch_id
          AND bpp.product_id = pv.product_id
          AND (bpp.variant_id = pv.id OR bpp.variant_id IS NULL)
          AND bpp.is_active = true
          AND bpp.deleted_at IS NULL
          AND bpp.effective_from <= timezone('utc', now())
          AND (bpp.effective_to IS NULL OR bpp.effective_to > timezone('utc', now()))
        ORDER BY
          CASE WHEN bpp.variant_id = pv.id THEN 0 ELSE 1 END,
          bpp.effective_from DESC
        LIMIT 1
      ) AS retail_price,
      (
        SELECT bpp.discount_price
        FROM public.branch_product_prices bpp
        WHERE bpp.organization_id = v_org_id
          AND bpp.branch_id = v_branch_id
          AND bpp.product_id = pv.product_id
          AND (bpp.variant_id = pv.id OR bpp.variant_id IS NULL)
          AND bpp.is_active = true
          AND bpp.deleted_at IS NULL
          AND bpp.effective_from <= timezone('utc', now())
          AND (bpp.effective_to IS NULL OR bpp.effective_to > timezone('utc', now()))
        ORDER BY
          CASE WHEN bpp.variant_id = pv.id THEN 0 ELSE 1 END,
          bpp.effective_from DESC
        LIMIT 1
      ) AS discount_price
    FROM public.product_variants pv
    JOIN stock st ON st.variant_id = pv.id
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.organization_id = v_org_id
      AND pv.deleted_at IS NULL
      AND pv.is_active = true
      AND p.organization_id = v_org_id
      AND p.deleted_at IS NULL
      AND p.is_active = true
      AND p.is_public_visible = true
      AND p.published_at IS NOT NULL
      AND coalesce(p.status, 'active') = 'active'
  ),
  sellable_variants AS (
    SELECT *
    FROM variant_pricing vp
    WHERE vp.selling_price > 0
  ),
  sales_by_product AS (
    SELECT pv.product_id,
           coalesce(sum(si.qty), 0) AS units_sold
    FROM public.sale_items si
    JOIN public.sales s
      ON s.id = si.sale_id
     AND s.organization_id = v_org_id
     AND s.deleted_at IS NULL
     AND s.status = 'completed'
    JOIN public.product_variants pv
      ON pv.id = si.variant_id
     AND pv.organization_id = v_org_id
    WHERE si.organization_id = v_org_id
      AND si.deleted_at IS NULL
    GROUP BY pv.product_id
  ),
  catalog_products AS (
    SELECT
      p.id AS product_id,
      p.name,
      p.base_sku,
      p.has_variants,
      p.created_at,
      p.category_id,
      c.name AS category_name,
      b.name AS brand_name,
      sum(sv.available) AS available_stock,
      min(sv.selling_price) AS price,
      (
        SELECT sv2.retail_price
        FROM sellable_variants sv2
        WHERE sv2.product_id = p.id
          AND sv2.retail_price IS NOT NULL
          AND sv2.retail_price > sv2.selling_price
        ORDER BY sv2.selling_price ASC, sv2.sku ASC
        LIMIT 1
      ) AS compare_at_price,
      (p.has_variants OR count(sv.variant_id) > 1) AS has_variants_flag,
      coalesce(
        nullif(p.base_sku, ''),
        (
          SELECT sv2.sku
          FROM sellable_variants sv2
          WHERE sv2.product_id = p.id
          ORDER BY sv2.selling_price ASC, sv2.sku ASC
          LIMIT 1
        )
      ) AS sku,
      coalesce(
        (
          SELECT img.storage_path
          FROM public.product_images img
          WHERE img.product_id = p.id
            AND img.deleted_at IS NULL
            AND img.variant_id IS NULL
            AND nullif(img.storage_path, '') IS NOT NULL
          ORDER BY
            CASE WHEN img.is_cover THEN 0 ELSE 1 END,
            img.sort_order ASC NULLS LAST
          LIMIT 1
        ),
        (
          SELECT coalesce(img.storage_path, nullif(sv_pick.variant_image_path, ''))
          FROM sellable_variants sv_pick
          LEFT JOIN LATERAL (
            SELECT img.storage_path
            FROM public.product_images img
            WHERE img.product_id = p.id
              AND img.deleted_at IS NULL
              AND (img.variant_id IS NULL OR img.variant_id = sv_pick.variant_id)
              AND nullif(img.storage_path, '') IS NOT NULL
            ORDER BY
              CASE WHEN img.variant_id = sv_pick.variant_id THEN 0 ELSE 1 END,
              CASE WHEN img.is_cover THEN 0 ELSE 1 END,
              img.sort_order ASC NULLS LAST
            LIMIT 1
          ) img ON true
          WHERE sv_pick.product_id = p.id
          ORDER BY sv_pick.selling_price ASC, sv_pick.sku ASC
          LIMIT 1
        )
      ) AS thumbnail_path,
      coalesce(sp.units_sold, 0) AS units_sold
    FROM sellable_variants sv
    JOIN public.products p ON p.id = sv.product_id
    LEFT JOIN public.categories c ON c.id = p.category_id
    LEFT JOIN public.brands b ON b.id = p.brand_id
    LEFT JOIN sales_by_product sp ON sp.product_id = p.id
    WHERE (p_category_id IS NULL OR p.category_id = p_category_id)
      AND (p_brand_id IS NULL OR p.brand_id = p_brand_id)
      AND (
        v_search IS NULL
        OR lower(p.name) LIKE '%' || v_search || '%'
        OR lower(coalesce(p.base_sku, '')) LIKE '%' || v_search || '%'
        OR lower(coalesce(b.name, '')) LIKE '%' || v_search || '%'
        OR EXISTS (
          SELECT 1
          FROM sellable_variants sv2
          WHERE sv2.product_id = p.id
            AND lower(sv2.sku) LIKE '%' || v_search || '%'
        )
      )
    GROUP BY p.id, p.name, p.base_sku, p.has_variants, p.created_at, p.category_id, c.name, b.name, sp.units_sold
    HAVING min(sv.selling_price) > 0
      AND (p_min_price IS NULL OR min(sv.selling_price) >= p_min_price)
      AND (p_max_price IS NULL OR min(sv.selling_price) <= p_max_price)
  ),
  ordered AS (
    SELECT *
    FROM catalog_products cp
    ORDER BY
      CASE WHEN v_sort = 'price_asc' THEN cp.price END ASC NULLS LAST,
      CASE WHEN v_sort = 'price_desc' THEN cp.price END DESC NULLS LAST,
      CASE WHEN v_sort = 'newest' THEN cp.created_at END DESC NULLS LAST,
      CASE WHEN v_sort = 'bestselling' THEN cp.units_sold END DESC NULLS LAST,
      CASE WHEN v_sort = 'bestselling' THEN cp.created_at END DESC NULLS LAST,
      CASE WHEN v_sort = 'recommended' THEN lower(cp.name) END ASC NULLS LAST,
      lower(cp.name) ASC
  )
  SELECT count(*)::bigint,
         coalesce(
           (
             SELECT jsonb_agg(
               jsonb_strip_nulls(
                 jsonb_build_object(
                   'productId', page.product_id,
                   'name', page.name,
                   'sku', page.sku,
                   'brandName', page.brand_name,
                   'categoryId', page.category_id,
                   'categoryName', page.category_name,
                   'price', page.price,
                   'compareAtPrice', page.compare_at_price,
                   'thumbnailPath', page.thumbnail_path,
                   'availableStock', page.available_stock,
                   'hasVariants', page.has_variants_flag
                 )
               )
               ORDER BY
                 CASE WHEN v_sort = 'price_asc' THEN page.price END ASC NULLS LAST,
                 CASE WHEN v_sort = 'price_desc' THEN page.price END DESC NULLS LAST,
                 CASE WHEN v_sort = 'newest' THEN page.created_at END DESC NULLS LAST,
                 CASE WHEN v_sort = 'bestselling' THEN page.units_sold END DESC NULLS LAST,
                 CASE WHEN v_sort = 'bestselling' THEN page.created_at END DESC NULLS LAST,
                 CASE WHEN v_sort = 'recommended' THEN lower(page.name) END ASC NULLS LAST,
                 lower(page.name) ASC
             )
             FROM (
               SELECT * FROM ordered
               OFFSET v_offset
               LIMIT v_page_size
             ) page
           ),
           '[]'::jsonb
         )
  INTO v_total, v_items
  FROM ordered;

  RETURN jsonb_build_object(
    'items', coalesce(v_items, '[]'::jsonb),
    'total_count', coalesce(v_total, 0),
    'page', v_page,
    'page_size', v_page_size,
    'fulfillment_branch_id', v_branch_id,
    'asOf', timezone('utc', now())
  );
END;
$$;

COMMENT ON FUNCTION public.get_storefront_catalog_page(text, text, uuid, uuid, numeric, numeric, text, integer, integer) IS
  'GGBM Commerce V4 public storefront catalog page: public-visible published active products with saleable stock. No cost fields.';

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
        AND p.is_public_visible = true
    )
  );
