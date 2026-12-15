-- Align product list inventory summary with Amar Mode B / POS:
-- saleable locations only, available = quantity - qty_reserved (floored at 0).

CREATE OR REPLACE FUNCTION public.list_products_with_inventory_summary(payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid := public.current_organization_id();
  v_branch uuid := NULLIF(payload->>'branch_id', '')::uuid;
  v_search text := nullif(btrim(payload->>'search'), '');
  v_category_raw text := nullif(btrim(payload->>'category_id'), '');
  v_uncategorized boolean := coalesce(v_category_raw = '__uncategorized__', false);
  v_category uuid := CASE
    WHEN v_category_raw IS NULL OR v_uncategorized THEN NULL
    ELSE v_category_raw::uuid
  END;
  v_brand uuid := NULLIF(payload->>'brand_id', '')::uuid;
  v_status text := nullif(btrim(payload->>'status'), '');
  v_stock_status text := lower(nullif(btrim(payload->>'stock_status'), ''));
  v_page int := greatest(coalesce((payload->>'page')::int, 1), 1);
  v_page_size int := least(greatest(coalesce((payload->>'page_size')::int, 24), 1), 100);
  v_offset int := (v_page - 1) * v_page_size;
BEGIN
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.user_has_permission('products.read') THEN
    RAISE EXCEPTION 'Missing permission products.read' USING ERRCODE = '42501';
  END IF;

  IF v_branch IS NOT NULL AND NOT public.user_has_branch_access(v_branch) THEN
    RAISE EXCEPTION 'No access to branch' USING ERRCODE = '42501';
  END IF;

  RETURN (
    WITH stock AS (
      SELECT
        pv.product_id,
        count(DISTINCT pv.id) FILTER (WHERE pv.deleted_at IS NULL) AS variant_count,
        coalesce(
          sum(
            CASE
              WHEN sl.id IS NULL THEN 0
              ELSE greatest(coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0), 0)
            END
          ),
          0
        ) AS total_stock,
        coalesce(
          sum(
            CASE
              WHEN sl.id IS NULL THEN 0
              ELSE greatest(coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0), 0)
                   * coalesce(pv.purchase_price, 0)
            END
          ),
          0
        ) AS stock_cost,
        coalesce(
          sum(
            CASE
              WHEN sl.id IS NULL THEN 0
              ELSE greatest(coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0), 0)
                   * coalesce(pv.selling_price, 0)
            END
          ),
          0
        ) AS stock_value
      FROM public.product_variants pv
      LEFT JOIN public.inventory_balances ib
        ON ib.variant_id = pv.id
       AND ib.organization_id = v_org
       AND ib.deleted_at IS NULL
      LEFT JOIN public.stock_locations sl
        ON sl.id = ib.location_id
       AND sl.deleted_at IS NULL
       AND sl.location_type = 'saleable'
       AND (v_branch IS NULL OR sl.branch_id = v_branch)
      WHERE pv.organization_id = v_org
        AND pv.deleted_at IS NULL
      GROUP BY pv.product_id
    ),
    filtered AS (
      SELECT
        p.id,
        p.name,
        p.base_sku,
        p.base_barcode,
        p.status,
        p.reorder_level,
        p.is_active,
        p.category_id,
        p.brand_id,
        p.product_type,
        p.unit,
        p.purchase_price,
        p.selling_price,
        p.created_at,
        c.name AS category_name,
        b.name AS brand_name,
        coalesce(st.variant_count, 0) AS variant_count,
        coalesce(st.total_stock, 0) AS total_stock,
        coalesce(st.stock_cost, 0) AS stock_cost,
        coalesce(st.stock_value, 0) AS stock_value,
        CASE
          WHEN coalesce(st.total_stock, 0) <= 0 THEN 'out_of_stock'
          WHEN p.reorder_level > 0 AND coalesce(st.total_stock, 0) <= p.reorder_level THEN 'low_stock'
          ELSE 'in_stock'
        END AS stock_status,
        (
          SELECT pi.storage_path
          FROM public.product_images pi
          WHERE pi.product_id = p.id AND pi.deleted_at IS NULL
          ORDER BY pi.is_cover DESC, pi.sort_order ASC
          LIMIT 1
        ) AS cover_path
      FROM public.products p
      LEFT JOIN public.categories c ON c.id = p.category_id
      LEFT JOIN public.brands b ON b.id = p.brand_id
      LEFT JOIN stock st ON st.product_id = p.id
      WHERE p.organization_id = v_org
        AND p.deleted_at IS NULL
        AND (
          v_search IS NULL
          OR p.name ILIKE '%' || v_search || '%'
          OR p.base_sku ILIKE '%' || v_search || '%'
          OR p.base_barcode ILIKE '%' || v_search || '%'
        )
        AND (
          (v_uncategorized AND p.category_id IS NULL)
          OR (NOT v_uncategorized AND (v_category IS NULL OR p.category_id = v_category))
        )
        AND (v_brand IS NULL OR p.brand_id = v_brand)
        AND (v_status IS NULL OR p.status::text = v_status)
        AND (
          v_stock_status IS NULL
          OR (v_stock_status = 'out_of_stock' AND coalesce(st.total_stock, 0) <= 0)
          OR (v_stock_status = 'low_stock' AND coalesce(st.total_stock, 0) > 0
              AND p.reorder_level > 0 AND coalesce(st.total_stock, 0) <= p.reorder_level)
          OR (v_stock_status = 'in_stock' AND coalesce(st.total_stock, 0) > coalesce(p.reorder_level, 0))
          OR (
            v_stock_status = 'expiring_soon'
            AND EXISTS (
              SELECT 1 FROM public.expiry_alerts ea
              WHERE ea.product_id = p.id
                AND ea.organization_id = v_org
                AND ea.is_read = false
            )
          )
        )
    )
    SELECT jsonb_build_object(
      'items', coalesce((
        SELECT jsonb_agg(to_jsonb(f) ORDER BY f.name)
        FROM (
          SELECT * FROM filtered
          ORDER BY name
          OFFSET v_offset
          LIMIT v_page_size
        ) f
      ), '[]'::jsonb),
      'total', (SELECT count(*)::bigint FROM filtered),
      'page', v_page,
      'page_size', v_page_size
    )
  );
END;
$$;

COMMENT ON FUNCTION public.list_products_with_inventory_summary(jsonb) IS
  'Paginated product catalog with saleable available stock (qty - reserved), optional branch scope.';
