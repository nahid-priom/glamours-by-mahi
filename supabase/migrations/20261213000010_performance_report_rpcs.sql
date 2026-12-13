-- Performance: server-side report aggregates (replace unbounded PostgREST fetch-all).
-- SECURITY DEFINER with explicit permission + org checks. No data mutation.

CREATE OR REPLACE FUNCTION public.get_sales_report_summary(
  p_date_from timestamptz,
  p_date_to timestamptz,
  p_branch_id uuid DEFAULT NULL,
  p_customer_id uuid DEFAULT NULL,
  p_salesperson_id uuid DEFAULT NULL,
  p_channel text DEFAULT NULL,
  p_search text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid := public.current_organization_id();
  v_search text := NULLIF(lower(trim(COALESCE(p_search, ''))), '');
  v_channel text := NULLIF(trim(COALESCE(p_channel, '')), '');
BEGIN
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF NOT public.user_has_permission('reports.read')
     AND NOT public.user_has_permission('sales.read')
     AND NOT public.user_has_permission('dashboard.read') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF p_branch_id IS NOT NULL AND NOT public.user_has_branch_access(p_branch_id) THEN
    RAISE EXCEPTION 'Branch access denied';
  END IF;

  RETURN (
    WITH sales_f AS (
      SELECT s.*
      FROM public.sales s
      LEFT JOIN public.customers c ON c.id = s.customer_id
      WHERE s.organization_id = v_org
        AND s.deleted_at IS NULL
        AND s.status = 'completed'
        AND s.completed_at >= p_date_from
        AND s.completed_at <= p_date_to
        AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
        AND (p_customer_id IS NULL OR s.customer_id = p_customer_id)
        AND (p_salesperson_id IS NULL OR s.salesperson_id = p_salesperson_id)
        AND (v_channel IS NULL OR s.order_source = v_channel)
        AND (
          v_search IS NULL
          OR lower(s.invoice_no) LIKE '%' || v_search || '%'
          OR lower(COALESCE(c.name, '')) LIKE '%' || v_search || '%'
          OR lower(COALESCE(s.order_source, '')) LIKE '%' || v_search || '%'
        )
    ),
    returns_f AS (
      SELECT COALESCE(SUM(r.total), 0)::numeric AS return_value
      FROM public.sale_returns r
      WHERE r.organization_id = v_org
        AND r.deleted_at IS NULL
        AND r.status IN ('approved', 'completed')
        AND r.created_at >= p_date_from
        AND r.created_at <= p_date_to
        AND (p_branch_id IS NULL OR r.branch_id = p_branch_id)
    )
    SELECT jsonb_build_object(
      'transactions', (SELECT COUNT(*)::int FROM sales_f),
      'grossSales', (SELECT COALESCE(SUM(subtotal), 0) FROM sales_f),
      'totalDiscount', (SELECT COALESCE(SUM(discount), 0) FROM sales_f),
      'salesReturns', (SELECT return_value FROM returns_f),
      'netSales', GREATEST(
        0,
        (SELECT COALESCE(SUM(grand_total), 0) FROM sales_f)
          - (SELECT return_value FROM returns_f)
      ),
      'receivedAmount', (SELECT COALESCE(SUM(paid_total), 0) FROM sales_f),
      'outstandingAmount', (SELECT COALESCE(SUM(due_total), 0) FROM sales_f)
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_sales_report_page(
  p_date_from timestamptz,
  p_date_to timestamptz,
  p_branch_id uuid DEFAULT NULL,
  p_customer_id uuid DEFAULT NULL,
  p_salesperson_id uuid DEFAULT NULL,
  p_channel text DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 50
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid := public.current_organization_id();
  v_search text := NULLIF(lower(trim(COALESCE(p_search, ''))), '');
  v_channel text := NULLIF(trim(COALESCE(p_channel, '')), '');
  v_page integer := GREATEST(COALESCE(p_page, 1), 1);
  v_size integer := LEAST(GREATEST(COALESCE(p_page_size, 50), 1), 200);
  v_offset integer;
BEGIN
  IF v_org IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.user_has_permission('reports.read')
     AND NOT public.user_has_permission('sales.read') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF p_branch_id IS NOT NULL AND NOT public.user_has_branch_access(p_branch_id) THEN
    RAISE EXCEPTION 'Branch access denied';
  END IF;
  v_offset := (v_page - 1) * v_size;

  RETURN (
    WITH filtered AS (
      SELECT
        s.id, s.invoice_no, s.channel, s.order_source, s.subtotal, s.discount, s.tax, s.shipping,
        s.grand_total, s.paid_total, s.due_total, s.completed_at, s.branch_id, s.salesperson_id,
        s.customer_id, c.name AS customer_name
      FROM public.sales s
      LEFT JOIN public.customers c ON c.id = s.customer_id
      WHERE s.organization_id = v_org
        AND s.deleted_at IS NULL
        AND s.status = 'completed'
        AND s.completed_at >= p_date_from
        AND s.completed_at <= p_date_to
        AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
        AND (p_customer_id IS NULL OR s.customer_id = p_customer_id)
        AND (p_salesperson_id IS NULL OR s.salesperson_id = p_salesperson_id)
        AND (v_channel IS NULL OR s.order_source = v_channel)
        AND (
          v_search IS NULL
          OR lower(s.invoice_no) LIKE '%' || v_search || '%'
          OR lower(COALESCE(c.name, '')) LIKE '%' || v_search || '%'
          OR lower(COALESCE(s.order_source, '')) LIKE '%' || v_search || '%'
        )
    ),
    counted AS (SELECT COUNT(*)::int AS total_count FROM filtered)
    SELECT jsonb_build_object(
      'total_count', (SELECT total_count FROM counted),
      'page', v_page,
      'page_size', v_size,
      'rows', COALESCE((
        SELECT jsonb_agg(to_jsonb(p) ORDER BY p.completed_at DESC)
        FROM (
          SELECT
            id, invoice_no, channel, order_source, subtotal, discount, tax, shipping,
            grand_total, paid_total, due_total, completed_at, branch_id, salesperson_id,
            customer_id,
            jsonb_build_object('name', customer_name) AS customers
          FROM filtered
          ORDER BY completed_at DESC
          OFFSET v_offset LIMIT v_size
        ) p
      ), '[]'::jsonb)
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_sales_group_summary(
  p_date_from timestamptz,
  p_date_to timestamptz,
  p_group_by text DEFAULT 'branch',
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
  v_group text := lower(COALESCE(NULLIF(trim(p_group_by), ''), 'branch'));
BEGIN
  IF v_org IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.user_has_permission('reports.read')
     AND NOT public.user_has_permission('sales.read') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF p_branch_id IS NOT NULL AND NOT public.user_has_branch_access(p_branch_id) THEN
    RAISE EXCEPTION 'Branch access denied';
  END IF;

  IF v_group = 'salesperson' THEN
    RETURN (
      WITH agg AS (
        SELECT
          COALESCE(s.salesperson_id::text, 'unassigned') AS group_id,
          COUNT(*)::int AS sales,
          COALESCE(SUM(s.grand_total), 0)::numeric AS total,
          COALESCE(SUM(s.due_total), 0)::numeric AS due
        FROM public.sales s
        WHERE s.organization_id = v_org
          AND s.deleted_at IS NULL
          AND s.status = 'completed'
          AND s.completed_at >= p_date_from
          AND s.completed_at <= p_date_to
          AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
        GROUP BY COALESCE(s.salesperson_id::text, 'unassigned')
      )
      SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.total DESC), '[]'::jsonb) FROM agg a
    );
  END IF;

  IF v_group = 'channel' THEN
    RETURN (
      WITH agg AS (
        SELECT
          COALESCE(NULLIF(s.order_source, ''), 'unknown') AS group_id,
          COUNT(*)::int AS sales,
          COALESCE(SUM(s.grand_total), 0)::numeric AS total,
          COALESCE(SUM(s.paid_total), 0)::numeric AS paid,
          COALESCE(SUM(s.due_total), 0)::numeric AS due
        FROM public.sales s
        WHERE s.organization_id = v_org
          AND s.deleted_at IS NULL
          AND s.status = 'completed'
          AND s.completed_at >= p_date_from
          AND s.completed_at <= p_date_to
          AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
        GROUP BY COALESCE(NULLIF(s.order_source, ''), 'unknown')
      )
      SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.total DESC), '[]'::jsonb) FROM agg a
    );
  END IF;

  -- default branch
  RETURN (
    WITH agg AS (
      SELECT
        COALESCE(s.branch_id::text, 'unknown') AS group_id,
        COUNT(*)::int AS sales,
        COALESCE(SUM(s.grand_total), 0)::numeric AS total,
        COALESCE(SUM(s.discount), 0)::numeric AS discount,
        COALESCE(SUM(s.due_total), 0)::numeric AS due
      FROM public.sales s
      WHERE s.organization_id = v_org
        AND s.deleted_at IS NULL
        AND s.status = 'completed'
        AND s.completed_at >= p_date_from
        AND s.completed_at <= p_date_to
        AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
      GROUP BY COALESCE(s.branch_id::text, 'unknown')
    )
    SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.total DESC), '[]'::jsonb) FROM agg a
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_product_performance_report(
  p_date_from timestamptz,
  p_date_to timestamptz,
  p_branch_id uuid DEFAULT NULL,
  p_level text DEFAULT 'variant',
  p_limit integer DEFAULT 200
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid := public.current_organization_id();
  v_level text := lower(COALESCE(NULLIF(trim(p_level), ''), 'variant'));
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 200), 1), 500);
BEGIN
  IF v_org IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.user_has_permission('reports.read')
     AND NOT public.user_has_permission('sales.read') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF p_branch_id IS NOT NULL AND NOT public.user_has_branch_access(p_branch_id) THEN
    RAISE EXCEPTION 'Branch access denied';
  END IF;

  RETURN (
    WITH sold AS (
      SELECT
        si.variant_id,
        pv.sku,
        pv.name AS variant_name,
        p.id AS product_id,
        p.name AS product_name,
        SUM(si.qty)::numeric AS qty,
        SUM(si.line_total)::numeric AS revenue,
        SUM(COALESCE(si.cost_price, 0) * si.qty)::numeric AS cogs
      FROM public.sale_items si
      JOIN public.sales s ON s.id = si.sale_id
      JOIN public.product_variants pv ON pv.id = si.variant_id
      JOIN public.products p ON p.id = pv.product_id
      WHERE si.organization_id = v_org
        AND si.deleted_at IS NULL
        AND s.deleted_at IS NULL
        AND s.status = 'completed'
        AND s.completed_at >= p_date_from
        AND s.completed_at <= p_date_to
        AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
      GROUP BY si.variant_id, pv.sku, pv.name, p.id, p.name
    ),
    returned AS (
      SELECT
        sri.variant_id,
        SUM(sri.qty)::numeric AS returned_qty,
        SUM(sri.line_total)::numeric AS return_value
      FROM public.sale_return_items sri
      JOIN public.sale_returns r ON r.id = sri.sale_return_id
      WHERE sri.organization_id = v_org
        AND sri.deleted_at IS NULL
        AND r.deleted_at IS NULL
        AND r.status IN ('approved', 'completed')
        AND r.created_at >= p_date_from
        AND r.created_at <= p_date_to
        AND (p_branch_id IS NULL OR r.branch_id = p_branch_id)
      GROUP BY sri.variant_id
    ),
    joined AS (
      SELECT
        s.*,
        COALESCE(r.returned_qty, 0) AS returned_qty,
        COALESCE(r.return_value, 0) AS return_value
      FROM sold s
      LEFT JOIN returned r ON r.variant_id = s.variant_id
    ),
    rolled AS (
      SELECT
        CASE WHEN v_level = 'product' THEN product_id::text ELSE variant_id::text END AS key,
        CASE
          WHEN v_level = 'product' THEN product_name
          ELSE product_name || ' · ' || COALESCE(variant_name, sku, variant_id::text)
        END AS label,
        MAX(sku) AS sku,
        MAX(COALESCE(variant_name, '')) AS variant_name,
        SUM(qty) AS qty,
        SUM(returned_qty) AS returned_qty,
        SUM(revenue) AS revenue,
        SUM(return_value) AS return_value,
        SUM(cogs) AS cogs
      FROM joined
      GROUP BY 1, 2
    ),
    final AS (
      SELECT
        key,
        label,
        sku,
        variant_name,
        qty,
        returned_qty,
        revenue,
        return_value,
        cogs,
        (qty - returned_qty) AS net_qty,
        GREATEST(0, revenue - return_value) AS net_revenue,
        GREATEST(
          0,
          cogs - CASE WHEN qty > 0 AND returned_qty > 0 THEN (cogs / qty) * returned_qty ELSE 0 END
        ) AS net_cogs
      FROM rolled
    )
    SELECT COALESCE(jsonb_agg(to_jsonb(f) ORDER BY f.net_revenue DESC), '[]'::jsonb)
    FROM (
      SELECT
        key,
        label,
        sku,
        variant_name AS "variantName",
        qty,
        returned_qty AS "returnedQty",
        revenue,
        return_value AS "returnValue",
        cogs,
        net_qty AS "netQty",
        net_revenue AS "netRevenue",
        net_cogs AS "netCogs",
        (net_revenue - net_cogs) AS "grossProfit",
        CASE WHEN net_revenue > 0 THEN ((net_revenue - net_cogs) / net_revenue) * 100 ELSE 0 END AS "marginPct",
        key AS "variantId"
      FROM final
      ORDER BY net_revenue DESC
      LIMIT v_limit
    ) f
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_party_due_report(
  p_party_type text DEFAULT 'customer',
  p_search text DEFAULT NULL,
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 50
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid := public.current_organization_id();
  v_type text := lower(COALESCE(NULLIF(trim(p_party_type), ''), 'customer'));
  v_search text := NULLIF(lower(trim(COALESCE(p_search, ''))), '');
  v_page integer := GREATEST(COALESCE(p_page, 1), 1);
  v_size integer := LEAST(GREATEST(COALESCE(p_page_size, 50), 1), 200);
  v_offset integer;
BEGIN
  IF v_org IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.user_has_permission('reports.read')
     AND NOT public.user_has_permission('customers.read')
     AND NOT public.user_has_permission('suppliers.read')
     AND NOT public.user_has_permission('accounts.read') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  v_offset := (v_page - 1) * v_size;

  IF v_type = 'supplier' THEN
    RETURN (
      WITH filtered AS (
        SELECT id, name, phone, current_due
        FROM public.suppliers
        WHERE organization_id = v_org
          AND deleted_at IS NULL
          AND current_due > 0
          AND (
            v_search IS NULL
            OR lower(name) LIKE '%' || v_search || '%'
            OR lower(COALESCE(phone, '')) LIKE '%' || v_search || '%'
          )
      ),
      counted AS (SELECT COUNT(*)::int AS total_count FROM filtered),
      summed AS (SELECT COALESCE(SUM(current_due), 0)::numeric AS due_total FROM filtered)
      SELECT jsonb_build_object(
        'total_count', (SELECT total_count FROM counted),
        'due_total', (SELECT due_total FROM summed),
        'page', v_page,
        'page_size', v_size,
        'rows', COALESCE((
          SELECT jsonb_agg(to_jsonb(r) ORDER BY r.current_due DESC)
          FROM (
            SELECT id, name, phone, current_due
            FROM filtered
            ORDER BY current_due DESC
            OFFSET v_offset LIMIT v_size
          ) r
        ), '[]'::jsonb)
      )
    );
  END IF;

  RETURN (
    WITH filtered AS (
      SELECT id, name, phone, current_due, total_spent, total_paid
      FROM public.customers
      WHERE organization_id = v_org
        AND deleted_at IS NULL
        AND current_due > 0
        AND (
          v_search IS NULL
          OR lower(name) LIKE '%' || v_search || '%'
          OR lower(COALESCE(phone, '')) LIKE '%' || v_search || '%'
        )
    ),
    counted AS (SELECT COUNT(*)::int AS total_count FROM filtered),
    summed AS (SELECT COALESCE(SUM(current_due), 0)::numeric AS due_total FROM filtered)
    SELECT jsonb_build_object(
      'total_count', (SELECT total_count FROM counted),
      'due_total', (SELECT due_total FROM summed),
      'page', v_page,
      'page_size', v_size,
      'rows', COALESCE((
        SELECT jsonb_agg(to_jsonb(r) ORDER BY r.current_due DESC)
        FROM (
          SELECT id, name, phone, current_due, total_spent, total_paid
          FROM filtered
          ORDER BY current_due DESC
          OFFSET v_offset LIMIT v_size
        ) r
      ), '[]'::jsonb)
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_inventory_balance_totals(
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
BEGIN
  IF v_org IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.user_has_permission('reports.read')
     AND NOT public.user_has_permission('inventory.read') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF p_branch_id IS NOT NULL AND NOT public.user_has_branch_access(p_branch_id) THEN
    RAISE EXCEPTION 'Branch access denied';
  END IF;

  RETURN (
    SELECT jsonb_build_object(
      'row_count', COUNT(*)::int,
      'qty_total', COALESCE(SUM(ib.quantity), 0),
      'cost_total', COALESCE(SUM(ib.quantity * COALESCE(ib.average_unit_cost, 0)), 0)
    )
    FROM public.inventory_balances ib
    JOIN public.stock_locations sl ON sl.id = ib.location_id AND sl.deleted_at IS NULL
    WHERE ib.organization_id = v_org
      AND ib.deleted_at IS NULL
      AND ib.quantity > 0
      AND (p_branch_id IS NULL OR sl.branch_id = p_branch_id)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_category_product_counts()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid := public.current_organization_id();
BEGIN
  IF v_org IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.user_has_permission('products.read')
     AND NOT public.user_has_permission('inventory.read') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'category_id', x.category_id,
      'category_name', x.category_name,
      'product_count', x.product_count
    ) ORDER BY x.category_name), '[]'::jsonb)
    FROM (
      SELECT
        c.id AS category_id,
        COALESCE(c.name, 'Uncategorized') AS category_name,
        COUNT(p.id)::int AS product_count
      FROM public.products p
      LEFT JOIN public.categories c ON c.id = p.category_id
      WHERE p.organization_id = v_org
        AND p.deleted_at IS NULL
      GROUP BY c.id, c.name
    ) x
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_sales_report_summary(timestamptz, timestamptz, uuid, uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_sales_report_page(timestamptz, timestamptz, uuid, uuid, uuid, text, text, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_sales_group_summary(timestamptz, timestamptz, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_product_performance_report(timestamptz, timestamptz, uuid, text, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_party_due_report(text, text, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_inventory_balance_totals(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_category_product_counts() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_sales_report_summary(timestamptz, timestamptz, uuid, uuid, uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_sales_report_page(timestamptz, timestamptz, uuid, uuid, uuid, text, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_sales_group_summary(timestamptz, timestamptz, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_product_performance_report(timestamptz, timestamptz, uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_party_due_report(text, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_inventory_balance_totals(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_category_product_counts() TO authenticated;
