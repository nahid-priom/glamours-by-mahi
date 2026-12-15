-- Website discount: catalog page pricing + place_online_order authoritative unit price.
-- Depends on 20261216000100_website_product_discount.sql helpers.
-- Does NOT modify resolve_effective_price or complete_pos_sale.

--------------------------------------------------------------------------------
-- 1) Catalog page: apply compute_website_variant_price in variant_pricing CTE
--------------------------------------------------------------------------------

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
SET statement_timeout TO '12s'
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
  v_sold_within_days int := NULL;
  v_published_within_days int := NULL;
  v_net_returns boolean := false;
  v_require_sales boolean := false;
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
  ELSIF v_sort IN ('homepage_bestselling', 'bestselling_30d', 'best_selling_30d') THEN
    v_sort := 'homepage_bestselling';
    v_sold_within_days := 30;
    v_net_returns := true;
    v_require_sales := true;
  ELSIF v_sort IN ('trending', 'trending_7d') THEN
    v_sort := 'trending';
    v_sold_within_days := 7;
    v_net_returns := true;
    v_require_sales := true;
  ELSIF v_sort IN ('new_arrivals', 'new-arrivals', 'published_newest') THEN
    v_sort := 'new_arrivals';
    v_published_within_days := 30;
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
      wp.unit_price AS selling_price,
      wp.regular_price AS retail_price,
      wp.compare_at_price
    FROM public.product_variants pv
    JOIN stock st ON st.variant_id = pv.id
    JOIN public.products p ON p.id = pv.product_id
    LEFT JOIN LATERAL (
      SELECT
        bp.retail_price,
        bp.discount_price,
        bp.website_discount_enabled,
        bp.website_discount_type,
        bp.website_discount_value,
        bp.website_discount_starts_at,
        bp.website_discount_ends_at
      FROM public.branch_product_prices bp
      WHERE bp.organization_id = v_org_id
        AND bp.branch_id = v_branch_id
        AND bp.product_id = pv.product_id
        AND (bp.variant_id = pv.id OR bp.variant_id IS NULL)
        AND bp.is_active = true
        AND bp.deleted_at IS NULL
        AND bp.effective_from <= timezone('utc', now())
        AND (bp.effective_to IS NULL OR bp.effective_to > timezone('utc', now()))
      ORDER BY
        CASE WHEN bp.variant_id = pv.id THEN 0 ELSE 1 END,
        bp.effective_from DESC
      LIMIT 1
    ) bpp ON true
    CROSS JOIN LATERAL public.compute_website_variant_price(
      bpp.retail_price,
      bpp.discount_price,
      pv.selling_price,
      p.selling_price,
      coalesce(bpp.website_discount_enabled, false),
      bpp.website_discount_type,
      bpp.website_discount_value,
      bpp.website_discount_starts_at,
      bpp.website_discount_ends_at,
      timezone('utc', now())
    ) wp
    WHERE pv.organization_id = v_org_id
      AND pv.deleted_at IS NULL
      AND pv.is_active = true
      AND p.organization_id = v_org_id
      AND p.deleted_at IS NULL
      AND p.is_active = true
      AND p.is_public_visible = true
      AND p.published_at IS NOT NULL
      AND coalesce(p.status, 'active') = 'active'
      AND (
        v_published_within_days IS NULL
        OR p.published_at >= (timezone('utc', now()) - make_interval(days => v_published_within_days))
      )
  ),
  sellable_variants AS (
    SELECT *
    FROM variant_pricing vp
    WHERE vp.selling_price > 0
  ),
  sales_gross AS (
    SELECT pv.product_id,
           coalesce(sum(si.qty), 0) AS qty
    FROM public.sale_items si
    JOIN public.sales s
      ON s.id = si.sale_id
     AND s.organization_id = v_org_id
     AND s.deleted_at IS NULL
     AND s.status = 'completed'
    JOIN public.product_variants pv
      ON pv.id = si.variant_id
     AND pv.organization_id = v_org_id
    WHERE v_sort IN ('bestselling', 'homepage_bestselling', 'trending')
      AND si.organization_id = v_org_id
      AND si.deleted_at IS NULL
      AND (
        v_sold_within_days IS NULL
        OR (
          s.completed_at IS NOT NULL
          AND s.completed_at >= (timezone('utc', now()) - make_interval(days => v_sold_within_days))
        )
      )
    GROUP BY pv.product_id
  ),
  sales_returned AS (
    SELECT pv.product_id,
           coalesce(sum(sri.qty), 0) AS qty
    FROM public.sale_return_items sri
    JOIN public.sale_returns sr
      ON sr.id = sri.sale_return_id
     AND sr.organization_id = v_org_id
     AND sr.deleted_at IS NULL
     AND sr.status IN ('approved', 'completed')
    JOIN public.product_variants pv
      ON pv.id = sri.variant_id
     AND pv.organization_id = v_org_id
    WHERE v_net_returns
      AND v_sort IN ('homepage_bestselling', 'trending')
      AND sri.organization_id = v_org_id
      AND sri.deleted_at IS NULL
      AND (
        v_sold_within_days IS NULL
        OR sr.created_at >= (timezone('utc', now()) - make_interval(days => v_sold_within_days))
      )
    GROUP BY pv.product_id
  ),
  sales_by_product AS (
    SELECT
      g.product_id,
      CASE
        WHEN v_net_returns THEN greatest(coalesce(g.qty, 0) - coalesce(r.qty, 0), 0)
        ELSE coalesce(g.qty, 0)
      END AS units_sold
    FROM sales_gross g
    LEFT JOIN sales_returned r ON r.product_id = g.product_id
  ),
  catalog_products AS (
    SELECT
      p.id AS product_id,
      p.name,
      p.base_sku,
      p.has_variants,
      p.created_at,
      p.published_at,
      p.category_id,
      c.name AS category_name,
      b.name AS brand_name,
      sum(sv.available) AS available_stock,
      min(sv.selling_price) AS price,
      (
        SELECT sv2.compare_at_price
        FROM sellable_variants sv2
        WHERE sv2.product_id = p.id
          AND sv2.compare_at_price IS NOT NULL
          AND sv2.compare_at_price > sv2.selling_price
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
    GROUP BY
      p.id, p.name, p.base_sku, p.has_variants, p.created_at, p.published_at,
      p.category_id, c.name, b.name, sp.units_sold
    HAVING min(sv.selling_price) > 0
      AND (p_min_price IS NULL OR min(sv.selling_price) >= p_min_price)
      AND (p_max_price IS NULL OR min(sv.selling_price) <= p_max_price)
      AND (NOT v_require_sales OR coalesce(sp.units_sold, 0) > 0)
  ),
  ordered AS (
    SELECT *
    FROM catalog_products cp
    ORDER BY
      CASE WHEN v_sort = 'price_asc' THEN cp.price END ASC NULLS LAST,
      CASE WHEN v_sort = 'price_desc' THEN cp.price END DESC NULLS LAST,
      CASE WHEN v_sort = 'newest' THEN cp.created_at END DESC NULLS LAST,
      CASE WHEN v_sort = 'new_arrivals' THEN cp.published_at END DESC NULLS LAST,
      CASE WHEN v_sort IN ('bestselling', 'homepage_bestselling', 'trending') THEN cp.units_sold END DESC NULLS LAST,
      CASE WHEN v_sort IN ('bestselling', 'homepage_bestselling', 'trending') THEN cp.published_at END DESC NULLS LAST,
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
                   'hasVariants', page.has_variants_flag,
                   'publishedAt', page.published_at,
                   'unitsSold', page.units_sold
                 )
               )
               ORDER BY
                 CASE WHEN v_sort = 'price_asc' THEN page.price END ASC NULLS LAST,
                 CASE WHEN v_sort = 'price_desc' THEN page.price END DESC NULLS LAST,
                 CASE WHEN v_sort = 'newest' THEN page.created_at END DESC NULLS LAST,
                 CASE WHEN v_sort = 'new_arrivals' THEN page.published_at END DESC NULLS LAST,
                 CASE WHEN v_sort IN ('bestselling', 'homepage_bestselling', 'trending') THEN page.units_sold END DESC NULLS LAST,
                 CASE WHEN v_sort IN ('bestselling', 'homepage_bestselling', 'trending') THEN page.published_at END DESC NULLS LAST,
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
    'asOf', timezone('utc', now()),
    'sort', v_sort,
    'sold_within_days', v_sold_within_days,
    'published_within_days', v_published_within_days,
    'net_returns', v_net_returns
  );
END;
$$;

COMMENT ON FUNCTION public.get_storefront_catalog_page(text, text, uuid, uuid, numeric, numeric, text, integer, integer) IS
  'Storefront catalog: HQ stock + website-only discount pricing via compute_website_variant_price. POS resolve_effective_price unchanged.';

REVOKE ALL ON FUNCTION public.get_storefront_catalog_page(text, text, uuid, uuid, numeric, numeric, text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_storefront_catalog_page(text, text, uuid, uuid, numeric, numeric, text, integer, integer) TO anon;
GRANT EXECUTE ON FUNCTION public.get_storefront_catalog_page(text, text, uuid, uuid, numeric, numeric, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_storefront_catalog_page(text, text, uuid, uuid, numeric, numeric, text, integer, integer) TO service_role;

--------------------------------------------------------------------------------
-- 2) Cart quote (price refresh before checkout confirm)
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.quote_storefront_cart(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org public.organizations%ROWTYPE;
  v_branch_id uuid;
  v_item jsonb;
  v_variant public.product_variants%ROWTYPE;
  v_qty numeric(14, 3);
  v_price jsonb;
  v_unit numeric(14, 2);
  v_regular numeric(14, 2);
  v_line_total numeric(14, 2);
  v_line_discount numeric(14, 2);
  v_subtotal numeric(14, 2) := 0;
  v_discount_total numeric(14, 2) := 0;
  v_shipping numeric(14, 2);
  v_lines jsonb := '[]'::jsonb;
BEGIN
  SELECT * INTO v_org
  FROM public.organizations o
  WHERE o.slug = NULLIF(btrim(coalesce(payload->>'organization_slug', payload->>'org_slug')), '')
    AND o.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization not found';
  END IF;

  SELECT b.id INTO v_branch_id
  FROM public.branches b
  WHERE b.organization_id = v_org.id
    AND b.deleted_at IS NULL
    AND b.is_active = true
  ORDER BY b.is_central DESC, b.created_at ASC
  LIMIT 1;

  IF v_branch_id IS NULL THEN
    RAISE EXCEPTION 'No active branch for organization';
  END IF;

  v_shipping := coalesce((payload->>'shipping')::numeric, 0);
  IF v_shipping < 0 THEN RAISE EXCEPTION 'shipping cannot be negative'; END IF;

  IF jsonb_typeof(payload->'items') IS DISTINCT FROM 'array'
     OR jsonb_array_length(payload->'items') < 1 THEN
    RAISE EXCEPTION 'At least one item is required';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(payload->'items')
  LOOP
    v_qty := coalesce((v_item->>'qty')::numeric, (v_item->>'quantity')::numeric);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid item qty';
    END IF;

    SELECT * INTO v_variant
    FROM public.product_variants pv
    WHERE pv.id = (v_item->>'variant_id')::uuid
      AND pv.organization_id = v_org.id
      AND pv.deleted_at IS NULL;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Variant not found: %', v_item->>'variant_id';
    END IF;

    v_price := public.resolve_website_price(v_org.id, v_branch_id, v_variant.product_id, v_variant.id);
    v_unit := coalesce((v_price->>'unit_price')::numeric, 0);
    v_regular := coalesce((v_price->>'regular_price')::numeric, v_unit);
    IF v_unit <= 0 THEN
      RAISE EXCEPTION 'Price unavailable for variant: %', v_variant.id;
    END IF;

    v_line_total := round(v_qty * v_unit, 2);
    v_line_discount := round(greatest(v_regular - v_unit, 0) * v_qty, 2);
    v_subtotal := v_subtotal + v_line_total;
    v_discount_total := v_discount_total + v_line_discount;

    v_lines := v_lines || jsonb_build_array(
      jsonb_build_object(
        'variant_id', v_variant.id,
        'product_id', v_variant.product_id,
        'qty', v_qty,
        'unit_price', v_unit,
        'regular_unit_price', v_regular,
        'line_total', v_line_total,
        'line_discount', v_line_discount,
        'on_sale', coalesce((v_price->>'on_sale')::boolean, false),
        'website_discount_applied', coalesce((v_price->>'website_discount_applied')::boolean, false)
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'fulfillment_branch_id', v_branch_id,
    'items', v_lines,
    'subtotal', v_subtotal,
    'discount_total', v_discount_total,
    'shipping', v_shipping,
    'grand_total', round(v_subtotal + v_shipping, 2),
    'asOf', timezone('utc', now())
  );
END;
$$;

REVOKE ALL ON FUNCTION public.quote_storefront_cart(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.quote_storefront_cart(jsonb) TO anon, authenticated, service_role;

--------------------------------------------------------------------------------
-- 3) place_online_order: website price + expected_total gate + line snapshot
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.place_online_order(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org public.organizations%ROWTYPE;
  v_branch_id uuid;
  v_client_txn_key text;
  v_phone text;
  v_name text;
  v_email text;
  v_address text;
  v_district text;
  v_notes text;
  v_shipping numeric(14, 2);
  v_customer_id uuid;
  v_existing public.sales%ROWTYPE;
  v_sale_id uuid;
  v_invoice_no text;
  v_item jsonb;
  v_variant public.product_variants%ROWTYPE;
  v_qty numeric(14, 3);
  v_unit_price numeric(14, 2);
  v_regular_price numeric(14, 2);
  v_line_discount numeric(14, 2);
  v_line_total numeric(14, 2);
  v_subtotal numeric(14, 2) := 0;
  v_discount_total numeric(14, 2) := 0;
  v_grand_total numeric(14, 2);
  v_location_id uuid;
  v_sale_item_id uuid;
  v_expires_at timestamptz;
  v_profile_id uuid;
  v_actor uuid;
  v_website_auth uuid := auth.uid();
  v_acct public.customer_auth_accounts%ROWTYPE;
  v_can_update_customer boolean := true;
  v_price jsonb;
  v_expected numeric(14, 2);
  v_confirm_price boolean;
  v_priced_items jsonb := '[]'::jsonb;
BEGIN
  v_client_txn_key := NULLIF(btrim(payload->>'client_txn_key'), '');
  IF v_client_txn_key IS NULL THEN
    RAISE EXCEPTION 'client_txn_key is required';
  END IF;

  SELECT * INTO v_org
  FROM public.organizations o
  WHERE o.slug = NULLIF(btrim(coalesce(payload->>'organization_slug', payload->>'org_slug')), '')
    AND o.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization not found';
  END IF;

  SELECT b.id INTO v_branch_id
  FROM public.branches b
  WHERE b.organization_id = v_org.id
    AND b.deleted_at IS NULL
    AND b.is_active = true
  ORDER BY b.is_central DESC, b.created_at ASC
  LIMIT 1;

  IF v_branch_id IS NULL THEN
    RAISE EXCEPTION 'No active branch for organization';
  END IF;

  v_phone := public._normalize_bd_phone(coalesce(payload->>'phone', ''));
  IF v_phone IS NULL THEN
    v_phone := regexp_replace(coalesce(payload->>'phone', ''), '[^0-9+]', '', 'g');
    IF v_phone ~ '01[3-9][0-9]{8}$' THEN
      v_phone := substring(v_phone from length(v_phone) - 10);
    END IF;
  END IF;
  IF v_phone IS NULL OR length(regexp_replace(v_phone, '\D', '', 'g')) < 10 THEN
    RAISE EXCEPTION 'Valid customer phone is required';
  END IF;

  v_name := NULLIF(btrim(coalesce(payload->>'customer_name', '')), '');
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'customer_name is required';
  END IF;
  v_email := public._normalize_email(coalesce(payload->>'email', ''));
  v_address := NULLIF(btrim(coalesce(payload->>'address', payload->>'delivery_address', '')), '');
  v_district := NULLIF(btrim(coalesce(payload->>'district', '')), '');
  v_notes := NULLIF(btrim(coalesce(payload->>'notes', payload->>'note', '')), '');
  v_shipping := coalesce((payload->>'shipping')::numeric, 0);
  IF v_shipping < 0 THEN RAISE EXCEPTION 'shipping cannot be negative'; END IF;

  IF jsonb_typeof(payload->'items') IS DISTINCT FROM 'array'
     OR jsonb_array_length(payload->'items') < 1 THEN
    RAISE EXCEPTION 'At least one item is required';
  END IF;

  SELECT * INTO v_existing
  FROM public.sales s
  WHERE s.organization_id = v_org.id
    AND s.client_txn_key = v_client_txn_key
    AND s.deleted_at IS NULL
  FOR UPDATE;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'sale_id', v_existing.id,
      'invoice_no', v_existing.invoice_no,
      'customer_id', v_existing.customer_id,
      'grand_total', v_existing.grand_total,
      'due_total', v_existing.due_total,
      'shipping', v_existing.shipping,
      'public_share_token', v_existing.public_share_token,
      'fulfilment_status', v_existing.fulfilment_status,
      'idempotent', true
    );
  END IF;

  BEGIN
    SELECT p.id INTO v_profile_id
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.organization_id = v_org.id
      AND p.deleted_at IS NULL
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_profile_id := NULL;
  END;
  v_actor := v_profile_id;

  IF v_website_auth IS NOT NULL THEN
    SELECT * INTO v_acct
    FROM public.customer_auth_accounts a
    WHERE a.auth_user_id = v_website_auth
      AND a.organization_id = v_org.id;
  END IF;

  IF v_acct.auth_user_id IS NOT NULL AND v_acct.link_status = 'linked' AND v_acct.customer_id IS NOT NULL THEN
    v_customer_id := v_acct.customer_id;
    v_can_update_customer := true;
  ELSE
    SELECT c.id INTO v_customer_id
    FROM public.customers c
    WHERE c.organization_id = v_org.id
      AND c.deleted_at IS NULL
      AND (
        c.phone = v_phone
        OR public._normalize_bd_phone(c.phone) = public._normalize_bd_phone(v_phone)
      )
    LIMIT 1;

    IF v_acct.auth_user_id IS NOT NULL
       AND v_acct.link_status IN ('pending_historical', 'identity_conflict') THEN
      v_can_update_customer := false;
    END IF;
  END IF;

  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (
      organization_id, branch_id, name, phone, email, address, district,
      preferred_channel, status, created_by, updated_by
    ) VALUES (
      v_org.id, v_branch_id, v_name, v_phone, v_email, v_address, v_district,
      'ecommerce', 'active', v_actor, v_actor
    )
    RETURNING id INTO v_customer_id;

    IF v_acct.auth_user_id IS NOT NULL AND v_acct.customer_id IS NULL AND v_acct.link_status = 'new' THEN
      UPDATE public.customer_auth_accounts
      SET customer_id = v_customer_id, link_status = 'linked', updated_at = timezone('utc', now())
      WHERE auth_user_id = v_website_auth;
    END IF;
  ELSIF v_can_update_customer THEN
    UPDATE public.customers
    SET name = coalesce(NULLIF(name, ''), v_name),
        email = coalesce(v_email, email),
        address = coalesce(v_address, address),
        district = coalesce(v_district, district),
        updated_by = v_actor
    WHERE id = v_customer_id;
  END IF;

  v_location_id := public._saleable_location(v_org.id, v_branch_id);
  IF v_location_id IS NULL THEN
    RAISE EXCEPTION 'No saleable stock location for branch';
  END IF;

  -- Price all lines authoritatively before insert (website discount aware).
  FOR v_item IN SELECT * FROM jsonb_array_elements(payload->'items')
  LOOP
    v_qty := coalesce((v_item->>'qty')::numeric, (v_item->>'quantity')::numeric);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid item qty';
    END IF;

    SELECT * INTO v_variant
    FROM public.product_variants pv
    WHERE pv.id = (v_item->>'variant_id')::uuid
      AND pv.organization_id = v_org.id
      AND pv.deleted_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Variant not found: %', v_item->>'variant_id';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = v_variant.product_id
        AND p.organization_id = v_org.id
        AND p.deleted_at IS NULL
        AND p.is_active = true
        AND p.published_at IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Product not available for online order: %', v_variant.product_id;
    END IF;

    v_price := public.resolve_website_price(v_org.id, v_branch_id, v_variant.product_id, v_variant.id);
    v_unit_price := coalesce((v_price->>'unit_price')::numeric, 0);
    v_regular_price := coalesce((v_price->>'regular_price')::numeric, v_unit_price);
    IF v_unit_price <= 0 THEN
      RAISE EXCEPTION 'Unauthorized zero-price online order for variant: %', v_variant.id;
    END IF;

    v_line_total := round(v_qty * v_unit_price, 2);
    v_line_discount := round(greatest(v_regular_price - v_unit_price, 0) * v_qty, 2);
    v_subtotal := v_subtotal + v_line_total;
    v_discount_total := v_discount_total + v_line_discount;

    v_priced_items := v_priced_items || jsonb_build_array(
      jsonb_build_object(
        'variant_id', v_variant.id,
        'qty', v_qty,
        'unit_price', v_unit_price,
        'regular_unit_price', v_regular_price,
        'line_discount', v_line_discount,
        'line_total', v_line_total
      )
    );
  END LOOP;

  v_grand_total := round(v_subtotal + v_shipping, 2);
  v_expected := NULLIF(payload->>'expected_grand_total', '')::numeric;
  v_confirm_price := coalesce((payload->>'confirm_price_change')::boolean, false);

  IF v_expected IS NOT NULL AND NOT v_confirm_price AND abs(v_grand_total - v_expected) > 0.009 THEN
    RAISE EXCEPTION
      'PRICE_CHANGED: payable is % (cart showed %). Confirm the updated total to continue.',
      v_grand_total, v_expected
      USING ERRCODE = 'P0001',
            DETAIL = jsonb_build_object(
              'code', 'PRICE_CHANGED',
              'expected_grand_total', v_expected,
              'grand_total', v_grand_total,
              'subtotal', v_subtotal,
              'shipping', v_shipping,
              'items', v_priced_items
            )::text;
  END IF;

  v_expires_at := timezone('utc', now()) + interval '48 hours';
  v_invoice_no := public.next_online_order_invoice(v_org.id);

  INSERT INTO public.sales (
    organization_id, branch_id, invoice_no, customer_id,
    status, payment_status, channel,
    subtotal, discount, tax, shipping, grand_total,
    paid_total, due_total, change_amount, client_txn_key,
    fulfilment_status, delivery_address, delivery_district,
    reservation_expires_at, note, created_by, updated_by,
    website_auth_user_id
  ) VALUES (
    v_org.id, v_branch_id, v_invoice_no, v_customer_id,
    'draft', 'unpaid', 'ecommerce',
    v_subtotal, v_discount_total, 0, v_shipping, v_grand_total,
    0, v_grand_total, 0, v_client_txn_key,
    'new', v_address, v_district,
    v_expires_at, v_notes, v_actor, v_actor,
    CASE WHEN v_acct.auth_user_id IS NOT NULL THEN v_website_auth ELSE NULL END
  )
  RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_priced_items)
  LOOP
    v_qty := (v_item->>'qty')::numeric;
    v_unit_price := (v_item->>'unit_price')::numeric;
    v_line_discount := coalesce((v_item->>'line_discount')::numeric, 0);
    v_line_total := (v_item->>'line_total')::numeric;

    INSERT INTO public.sale_items (
      organization_id, sale_id, variant_id, qty, unit_price,
      line_discount, line_total, created_by, updated_by
    ) VALUES (
      v_org.id, v_sale_id, (v_item->>'variant_id')::uuid, v_qty, v_unit_price,
      v_line_discount, v_line_total, v_actor, v_actor
    )
    RETURNING id INTO v_sale_item_id;

    PERFORM public._reserve_inventory(
      v_org.id, v_branch_id, (v_item->>'variant_id')::uuid, v_location_id, v_qty,
      v_sale_id, v_sale_item_id, v_actor, v_expires_at,
      v_client_txn_key || ':' || (v_item->>'variant_id')
    );
  END LOOP;

  PERFORM public.write_audit_log(
    v_org.id, v_branch_id, v_actor,
    'online_order.place', 'sale', v_sale_id,
    NULL,
    jsonb_build_object(
      'invoice_no', v_invoice_no,
      'grand_total', v_grand_total,
      'discount_total', v_discount_total,
      'client_txn_key', v_client_txn_key,
      'reserved', true,
      'website_auth_user_id', v_website_auth,
      'priced_items', v_priced_items
    ),
    v_notes,
    jsonb_build_object('source', 'place_online_order')
  );

  RETURN jsonb_build_object(
    'sale_id', v_sale_id,
    'invoice_no', v_invoice_no,
    'customer_id', v_customer_id,
    'grand_total', v_grand_total,
    'due_total', v_grand_total,
    'shipping', v_shipping,
    'discount', v_discount_total,
    'subtotal', v_subtotal,
    'public_share_token', (
      SELECT public_share_token FROM public.sales WHERE id = v_sale_id
    ),
    'fulfilment_status', 'new',
    'idempotent', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.place_online_order(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_online_order(jsonb) TO anon, authenticated, service_role;
