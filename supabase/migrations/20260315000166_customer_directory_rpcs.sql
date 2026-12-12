-- Customer directory summary + cards (parity with supplier directory RPCs)

CREATE OR REPLACE FUNCTION public.get_customer_directory_summary(
  p_branch_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid := public.current_organization_id();
  v_total_customers int := 0;
  v_total_sales numeric(14,2) := 0;
  v_total_collections numeric(14,2) := 0;
  v_current_due numeric(14,2) := 0;
  v_completed_orders int := 0;
BEGIN
  IF v_org IS NULL THEN RAISE EXCEPTION 'Organization context required'; END IF;
  IF NOT public.user_has_permission('customers.read') THEN
    RAISE EXCEPTION 'Permission denied' USING ERRCODE = '42501';
  END IF;

  SELECT count(*)::int,
         coalesce(sum(c.current_due), 0)
  INTO v_total_customers, v_current_due
  FROM public.customers c
  WHERE c.organization_id = v_org
    AND c.deleted_at IS NULL
    AND (p_branch_id IS NULL OR c.branch_id IS NULL OR c.branch_id = p_branch_id);

  SELECT coalesce(sum(cl.debit), 0)
  INTO v_total_sales
  FROM public.customer_ledger cl
  WHERE cl.organization_id = v_org
    AND cl.deleted_at IS NULL
    AND cl.entry_type IN ('sale_invoice', 'sale_due')
    AND (p_branch_id IS NULL OR cl.branch_id = p_branch_id);

  SELECT coalesce(sum(cl.credit), 0)
  INTO v_total_collections
  FROM public.customer_ledger cl
  WHERE cl.organization_id = v_org
    AND cl.deleted_at IS NULL
    AND cl.entry_type IN ('collection', 'sale_payment')
    AND (p_branch_id IS NULL OR cl.branch_id = p_branch_id);

  SELECT count(*)::int
  INTO v_completed_orders
  FROM public.sales s
  WHERE s.organization_id = v_org
    AND s.deleted_at IS NULL
    AND s.status = 'completed'
    AND (p_branch_id IS NULL OR s.branch_id = p_branch_id);

  RETURN jsonb_build_object(
    'total_customers', v_total_customers,
    'total_sales', v_total_sales,
    'total_collections', v_total_collections,
    'current_due', v_current_due,
    'completed_orders', v_completed_orders,
    'scope', CASE WHEN p_branch_id IS NULL THEN 'organization' ELSE 'branch' END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_customer_directory_cards(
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
  IF NOT public.user_has_permission('customers.read') THEN
    RAISE EXCEPTION 'Permission denied' USING ERRCODE = '42501';
  END IF;

  WITH filtered AS (
    SELECT
      c.id,
      c.organization_id,
      c.branch_id,
      c.name,
      c.phone,
      c.email,
      c.address,
      c.district,
      c.barcode,
      c.preferred_channel,
      c.notes,
      c.status,
      c.current_due,
      c.current_advance,
      coalesce(c.total_spent, 0) AS column_spent,
      coalesce(c.total_paid, 0) AS column_paid,
      c.created_at,
      c.updated_at,
      c.created_by,
      c.updated_by,
      c.deleted_at
    FROM public.customers c
    WHERE c.organization_id = v_org
      AND c.deleted_at IS NULL
      AND (p_status IS NULL OR c.status = p_status)
      AND (NOT coalesce(p_due_only, false) OR c.current_due > 0)
      AND (p_due_min IS NULL OR c.current_due >= p_due_min)
      AND (p_due_max IS NULL OR c.current_due <= p_due_max)
      AND (p_branch_id IS NULL OR c.branch_id IS NULL OR c.branch_id = p_branch_id)
      AND (
        v_search IS NULL
        OR c.name ILIKE '%' || v_search || '%'
        OR coalesce(c.phone, '') ILIKE '%' || v_search || '%'
        OR coalesce(c.email, '') ILIKE '%' || v_search || '%'
        OR coalesce(c.district, '') ILIKE '%' || v_search || '%'
      )
  ),
  ledger_agg AS (
    SELECT
      cl.customer_id,
      coalesce(sum(cl.credit) FILTER (
        WHERE cl.entry_type IN ('collection', 'sale_payment')
      ), 0) AS ledger_paid,
      coalesce(sum(cl.debit) FILTER (
        WHERE cl.entry_type IN ('sale_invoice', 'sale_due')
      ), 0) AS ledger_spent,
      max(cl.occurred_at) AS last_activity_at
    FROM public.customer_ledger cl
    WHERE cl.organization_id = v_org
      AND cl.deleted_at IS NULL
      AND cl.customer_id IN (SELECT id FROM filtered)
    GROUP BY cl.customer_id
  ),
  order_agg AS (
    SELECT
      s.customer_id,
      count(*)::int AS order_count
    FROM public.sales s
    WHERE s.organization_id = v_org
      AND s.deleted_at IS NULL
      AND s.status = 'completed'
      AND s.customer_id IN (SELECT id FROM filtered)
      AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
    GROUP BY s.customer_id
  ),
  base AS (
    SELECT
      f.*,
      coalesce(NULLIF(la.ledger_paid, 0), f.column_paid, 0) AS paid_resolved,
      coalesce(NULLIF(la.ledger_spent, 0), f.column_spent, 0) AS spent_resolved,
      coalesce(oa.order_count, 0) AS order_count,
      la.last_activity_at,
      crs.score AS rating,
      coalesce(crs.rating_status, 'unrated') AS rating_status
    FROM filtered f
    LEFT JOIN ledger_agg la ON la.customer_id = f.id
    LEFT JOIN order_agg oa ON oa.customer_id = f.id
    LEFT JOIN public.customer_rating_summaries crs
      ON crs.customer_id = f.id
     AND crs.organization_id = f.organization_id
     AND crs.deleted_at IS NULL
  ),
  counted AS (
    SELECT count(*)::int AS total_count FROM base
  ),
  sorted AS (
    SELECT
      b.*,
      row_number() OVER (
        ORDER BY
          CASE WHEN v_sort = 'due' AND v_dir = 'asc' THEN b.current_due END ASC NULLS LAST,
          CASE WHEN v_sort = 'due' AND v_dir = 'desc' THEN b.current_due END DESC NULLS LAST,
          CASE WHEN v_sort = 'spent' AND v_dir = 'asc' THEN b.spent_resolved END ASC NULLS LAST,
          CASE WHEN v_sort = 'spent' AND v_dir = 'desc' THEN b.spent_resolved END DESC NULLS LAST,
          CASE WHEN v_sort = 'paid' AND v_dir = 'asc' THEN b.paid_resolved END ASC NULLS LAST,
          CASE WHEN v_sort = 'paid' AND v_dir = 'desc' THEN b.paid_resolved END DESC NULLS LAST,
          CASE WHEN v_sort = 'orders' AND v_dir = 'asc' THEN b.order_count END ASC NULLS LAST,
          CASE WHEN v_sort = 'orders' AND v_dir = 'desc' THEN b.order_count END DESC NULLS LAST,
          CASE WHEN v_sort = 'activity' AND v_dir = 'asc' THEN b.last_activity_at END ASC NULLS LAST,
          CASE WHEN v_sort = 'activity' AND v_dir = 'desc' THEN b.last_activity_at END DESC NULLS LAST,
          CASE WHEN v_dir = 'desc' THEN b.name END DESC,
          b.name ASC
      ) AS sort_rank
    FROM base b
  ),
  paged AS (
    SELECT *
    FROM sorted
    WHERE sort_rank > (v_page - 1) * v_size
      AND sort_rank <= v_page * v_size
    ORDER BY sort_rank
  )
  SELECT
    c.total_count,
    coalesce(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'organization_id', p.organization_id,
            'branch_id', p.branch_id,
            'name', p.name,
            'phone', p.phone,
            'email', p.email,
            'address', p.address,
            'district', p.district,
            'barcode', p.barcode,
            'preferred_channel', p.preferred_channel,
            'notes', p.notes,
            'status', p.status,
            'current_due', p.current_due,
            'current_advance', p.current_advance,
            'total_spent', p.spent_resolved,
            'total_paid', p.paid_resolved,
            'order_count', p.order_count,
            'last_activity_at', p.last_activity_at,
            'rating', p.rating,
            'rating_status', p.rating_status,
            'created_at', p.created_at,
            'updated_at', p.updated_at,
            'created_by', p.created_by,
            'updated_by', p.updated_by,
            'deleted_at', p.deleted_at
          )
          ORDER BY p.sort_rank
        )
        FROM paged p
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

GRANT EXECUTE ON FUNCTION public.get_customer_directory_summary(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_directory_cards(text, text, boolean, numeric, numeric, uuid, text, text, int, int) TO authenticated;
