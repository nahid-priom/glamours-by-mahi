-- GGBM V3: Slim get_supplier_directory_cards — page first, then aggregate for page IDs only.
-- Removes per-row correlated subqueries over the full supplier set (timeout root cause).

CREATE OR REPLACE FUNCTION public.get_supplier_directory_cards(
  p_search text DEFAULT NULL,
  p_status text DEFAULT NULL,
  p_due_only boolean DEFAULT false,
  p_due_min numeric DEFAULT NULL,
  p_due_max numeric DEFAULT NULL,
  p_branch_id uuid DEFAULT NULL,
  p_sort_by text DEFAULT 'name',
  p_sort_dir text DEFAULT 'asc',
  p_page int DEFAULT 1,
  p_page_size int DEFAULT 30
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid := public.current_organization_id();
  v_page int := GREATEST(coalesce(p_page, 1), 1);
  v_size int := LEAST(GREATEST(coalesce(p_page_size, 30), 1), 100);
  v_search text := NULLIF(trim(p_search), '');
  v_sort text := lower(coalesce(p_sort_by, 'name'));
  v_dir text := lower(coalesce(p_sort_dir, 'asc'));
  v_total int := 0;
  v_items jsonb := '[]'::jsonb;
BEGIN
  IF v_org IS NULL THEN RAISE EXCEPTION 'Organization context required'; END IF;
  IF NOT public.user_has_permission('suppliers.read') THEN
    RAISE EXCEPTION 'Permission denied' USING ERRCODE = '42501';
  END IF;

  WITH filtered AS (
    SELECT s.*
    FROM public.suppliers s
    WHERE s.organization_id = v_org
      AND s.deleted_at IS NULL
      AND (p_status IS NULL OR s.status = p_status)
      AND (NOT coalesce(p_due_only, false) OR s.current_due > 0)
      AND (p_due_min IS NULL OR s.current_due >= p_due_min)
      AND (p_due_max IS NULL OR s.current_due <= p_due_max)
      AND (p_branch_id IS NULL OR s.branch_id IS NULL OR s.branch_id = p_branch_id)
      AND (
        v_search IS NULL
        OR s.name ILIKE '%' || v_search || '%'
        OR coalesce(s.phone, '') ILIKE '%' || v_search || '%'
        OR coalesce(s.email, '') ILIKE '%' || v_search || '%'
        OR coalesce(s.code, '') ILIKE '%' || v_search || '%'
      )
  ),
  counted AS (
    SELECT count(*)::int AS total_count FROM filtered
  ),
  page_ids AS (
    SELECT f.id
    FROM filtered f
    ORDER BY
      CASE WHEN v_sort = 'due' AND v_dir = 'asc' THEN f.current_due END ASC NULLS LAST,
      CASE WHEN v_sort = 'due' AND v_dir = 'desc' THEN f.current_due END DESC NULLS LAST,
      CASE WHEN v_dir = 'desc' THEN f.name END DESC,
      f.name ASC
    OFFSET (v_page - 1) * v_size
    LIMIT v_size
  ),
  ledger_agg AS (
    SELECT
      sl.supplier_id,
      coalesce(sum(sl.credit) FILTER (
        WHERE sl.entry_type IN ('supplier_payment', 'purchase_payment', 'payment')
      ), 0) AS total_paid,
      coalesce(sum(sl.debit) FILTER (
        WHERE sl.entry_type IN ('purchase_invoice', 'purchase_due')
      ), 0) AS total_purchased,
      max(sl.occurred_at) AS last_activity_at
    FROM public.supplier_ledger sl
    WHERE sl.organization_id = v_org
      AND sl.deleted_at IS NULL
      AND sl.supplier_id IN (SELECT id FROM page_ids)
    GROUP BY sl.supplier_id
  ),
  stock_agg AS (
    SELECT
      irs.supplier_id,
      coalesce(sum(sp.quantity), 0) AS stock_on_hand
    FROM public.inventory_source_positions sp
    JOIN public.inventory_receipt_sources irs ON irs.id = sp.receipt_source_id
    JOIN public.stock_locations loc ON loc.id = sp.location_id AND loc.deleted_at IS NULL
    WHERE sp.organization_id = v_org
      AND irs.supplier_id IN (SELECT id FROM page_ids)
      AND public.user_has_branch_access(loc.branch_id)
      AND (p_branch_id IS NULL OR loc.branch_id = p_branch_id)
    GROUP BY irs.supplier_id
  ),
  page_rows AS (
    SELECT
      s.*,
      coalesce(la.total_paid, 0) AS total_paid,
      coalesce(la.total_purchased, 0) AS total_purchased,
      coalesce(sa.stock_on_hand, 0) AS stock_on_hand,
      0::numeric AS units_sold,
      la.last_activity_at
    FROM public.suppliers s
    JOIN page_ids p ON p.id = s.id
    LEFT JOIN ledger_agg la ON la.supplier_id = s.id
    LEFT JOIN stock_agg sa ON sa.supplier_id = s.id
  )
  SELECT
    c.total_count,
    coalesce(
      (
        SELECT jsonb_agg(to_jsonb(r) ORDER BY r.name)
        FROM page_rows r
      ),
      '[]'::jsonb
    )
  INTO v_total, v_items
  FROM counted c;

  RETURN jsonb_build_object(
    'total_count', coalesce(v_total, 0),
    'page', v_page,
    'page_size', v_size,
    'items', coalesce(v_items, '[]'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_supplier_directory_cards(text, text, boolean, numeric, numeric, uuid, text, text, int, int) TO authenticated;

COMMENT ON FUNCTION public.get_supplier_directory_cards(text, text, boolean, numeric, numeric, uuid, text, text, int, int) IS
  'GGBM V3: supplier directory cards with page-scoped ledger/stock aggregates (no full-table correlated subqueries).';
