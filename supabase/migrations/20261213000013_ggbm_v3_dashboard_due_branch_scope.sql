-- GGBM V3: Align dashboard party dues with directory branch scope.
-- Authority remains parties.current_due. When p_branch_id is set, sum only
-- parties assigned to that branch (or unassigned / NULL branch_id), matching
-- get_customer_directory_summary / get_supplier_directory_summary.
-- Also expose advances (negative current_due) separately in KPIs.
-- Additive / idempotent REPLACE of get_dashboard_overview body sections via full replace.

CREATE OR REPLACE FUNCTION public.get_dashboard_overview(
  p_branch_id uuid DEFAULT NULL,
  p_date_from timestamptz DEFAULT NULL,
  p_date_to timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org uuid := public.current_organization_id();
  v_today_start timestamptz := date_trunc('day', timezone('Asia/Dhaka', now())) AT TIME ZONE 'Asia/Dhaka';
  v_range_from timestamptz := coalesce(p_date_from, v_today_start);
  v_range_to timestamptz := coalesce(p_date_to, v_today_start + interval '1 day' - interval '1 millisecond');
  v_prev_from timestamptz := v_range_from - (v_range_to - v_range_from + interval '1 millisecond');
  v_prev_to timestamptz := v_range_from - interval '1 millisecond';
  v_today_sales numeric := 0;
  v_today_collection numeric := 0;
  v_yesterday_sales numeric := 0;
  v_yesterday_collection numeric := 0;
  v_today_expenses numeric := 0;
  v_yesterday_expenses numeric := 0;
  v_customer_due numeric := 0;
  v_supplier_due numeric := 0;
  v_customer_advance numeric := 0;
  v_supplier_advance numeric := 0;
  v_low_stock_count int := 0;
  v_stock_valuation numeric := NULL;
  v_stock_cost numeric := NULL;
  v_online_orders int := 0;
  v_returns_today int := 0;
  v_profit_today numeric := 0;
  v_gross_profit numeric := 0;
  v_cogs_today numeric := 0;
  v_prev_profit numeric := 0;
  v_total_products int := 0;
  v_sales_overview jsonb := '[]'::jsonb;
  v_sales_by_category jsonb := '[]'::jsonb;
  v_category_total numeric := 0;
  v_low_stock jsonb := '[]'::jsonb;
  v_recent jsonb := '[]'::jsonb;
BEGIN
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF NOT public.user_has_permission('dashboard.read') THEN
    RAISE EXCEPTION 'Missing permission dashboard.read' USING ERRCODE = '42501';
  END IF;
  IF p_branch_id IS NOT NULL AND NOT public.user_has_branch_access(p_branch_id) THEN
    RAISE EXCEPTION 'No access to branch' USING ERRCODE = '42501';
  END IF;

  SELECT coalesce(sum(s.grand_total), 0), coalesce(sum(s.paid_total), 0)
  INTO v_today_sales, v_today_collection
  FROM public.sales s
  WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
    AND s.created_at >= v_range_from AND s.created_at <= v_range_to
    AND (p_branch_id IS NULL OR s.branch_id = p_branch_id);

  SELECT coalesce(sum(s.grand_total), 0), coalesce(sum(s.paid_total), 0)
  INTO v_yesterday_sales, v_yesterday_collection
  FROM public.sales s
  WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
    AND s.created_at >= v_prev_from AND s.created_at <= v_prev_to
    AND (p_branch_id IS NULL OR s.branch_id = p_branch_id);

  IF to_regclass('public.expense_entries') IS NOT NULL THEN
    EXECUTE format(
      $q$SELECT coalesce(sum(e.amount), 0) FROM public.expense_entries e
      WHERE e.organization_id = %L::uuid AND e.deleted_at IS NULL AND e.status = 'posted'
        AND e.entry_date >= %L::date AND e.entry_date <= %L::date$q$,
      v_org, v_range_from::date, v_range_to::date
    ) INTO v_today_expenses;
    EXECUTE format(
      $q$SELECT coalesce(sum(e.amount), 0) FROM public.expense_entries e
      WHERE e.organization_id = %L::uuid AND e.deleted_at IS NULL AND e.status = 'posted'
        AND e.entry_date >= %L::date AND e.entry_date <= %L::date$q$,
      v_org, v_prev_from::date, v_prev_to::date
    ) INTO v_yesterday_expenses;
  END IF;

  -- Party dues: same branch filter as directory summaries (master current_due).
  SELECT
    coalesce(sum(CASE WHEN c.current_due > 0 THEN c.current_due ELSE 0 END), 0),
    coalesce(sum(CASE WHEN c.current_due < 0 THEN abs(c.current_due) ELSE 0 END), 0)
  INTO v_customer_due, v_customer_advance
  FROM public.customers c
  WHERE c.organization_id = v_org AND c.deleted_at IS NULL
    AND (p_branch_id IS NULL OR c.branch_id IS NULL OR c.branch_id = p_branch_id);

  SELECT
    coalesce(sum(CASE WHEN sup.current_due > 0 THEN sup.current_due ELSE 0 END), 0),
    coalesce(sum(CASE WHEN sup.current_due < 0 THEN abs(sup.current_due) ELSE 0 END), 0)
  INTO v_supplier_due, v_supplier_advance
  FROM public.suppliers sup
  WHERE sup.organization_id = v_org AND sup.deleted_at IS NULL
    AND (p_branch_id IS NULL OR sup.branch_id IS NULL OR sup.branch_id = p_branch_id);

  WITH variant_stock AS (
    SELECT pv.product_id, coalesce(sum(ib.quantity), 0) AS qty
    FROM public.product_variants pv
    JOIN public.inventory_balances ib
      ON ib.variant_id = pv.id AND ib.organization_id = v_org AND ib.deleted_at IS NULL
    LEFT JOIN public.stock_locations sl ON sl.id = ib.location_id
    WHERE pv.organization_id = v_org AND pv.deleted_at IS NULL AND pv.is_active = true
      AND (p_branch_id IS NULL OR sl.branch_id = p_branch_id OR sl.branch_id IS NULL)
    GROUP BY pv.product_id
  )
  SELECT count(*)::int INTO v_low_stock_count
  FROM public.products p
  JOIN variant_stock vs ON vs.product_id = p.id
  WHERE p.organization_id = v_org AND p.deleted_at IS NULL AND p.is_active = true
    AND p.reorder_level > 0 AND vs.qty > 0 AND vs.qty <= p.reorder_level;

  IF to_regprocedure('public.get_inventory_valuation_summary(jsonb)') IS NOT NULL THEN
    BEGIN
      SELECT (v->>'total_stock_value')::numeric, (v->>'total_stock_purchase_cost')::numeric
      INTO v_stock_valuation, v_stock_cost
      FROM (
        SELECT public.get_inventory_valuation_summary(jsonb_build_object('branch_id', p_branch_id)) AS v
      ) x;
    EXCEPTION WHEN OTHERS THEN
      v_stock_valuation := NULL;
      v_stock_cost := NULL;
    END;
  END IF;

  SELECT count(*)::int INTO v_online_orders
  FROM public.sales s
  WHERE s.organization_id = v_org AND s.deleted_at IS NULL
    AND coalesce(s.channel, '') IN ('ecommerce', 'online', 'moderator')
    AND s.created_at >= v_range_from AND s.created_at <= v_range_to
    AND (p_branch_id IS NULL OR s.branch_id = p_branch_id);

  SELECT count(*)::int INTO v_returns_today
  FROM public.sale_returns sr
  JOIN public.sales s ON s.id = sr.sale_id
  WHERE sr.organization_id = v_org AND sr.deleted_at IS NULL AND sr.status = 'completed'
    AND sr.created_at >= v_range_from AND sr.created_at <= v_range_to
    AND (p_branch_id IS NULL OR s.branch_id = p_branch_id);

  SELECT coalesce(sum(round(si.qty * coalesce(si.cost_price, 0), 2)), 0)
  INTO v_cogs_today
  FROM public.sale_items si
  JOIN public.sales s ON s.id = si.sale_id
  WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
    AND si.deleted_at IS NULL
    AND s.created_at >= v_range_from AND s.created_at <= v_range_to
    AND (p_branch_id IS NULL OR s.branch_id = p_branch_id);

  v_gross_profit := v_today_sales - v_cogs_today;
  v_profit_today := v_gross_profit - v_today_expenses;

  SELECT coalesce(sum(round(si.qty * coalesce(si.cost_price, 0), 2)), 0)
  INTO v_prev_profit
  FROM public.sale_items si
  JOIN public.sales s ON s.id = si.sale_id
  WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
    AND si.deleted_at IS NULL
    AND s.created_at >= v_prev_from AND s.created_at <= v_prev_to
    AND (p_branch_id IS NULL OR s.branch_id = p_branch_id);
  v_prev_profit := (v_yesterday_sales - v_prev_profit) - v_yesterday_expenses;

  SELECT count(*)::int INTO v_total_products
  FROM public.products p
  WHERE p.organization_id = v_org AND p.deleted_at IS NULL AND p.is_active = true;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'date', d::date,
    'sales', coalesce(x.sales, 0),
    'collection', coalesce(x.collection, 0)
  ) ORDER BY d), '[]'::jsonb)
  INTO v_sales_overview
  FROM generate_series(v_range_from::date, v_range_to::date, interval '1 day') d
  LEFT JOIN LATERAL (
    SELECT coalesce(sum(s.grand_total), 0) AS sales, coalesce(sum(s.paid_total), 0) AS collection
    FROM public.sales s
    WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
      AND s.created_at >= d AND s.created_at < d + interval '1 day'
      AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
  ) x ON true;

  SELECT coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb), coalesce(sum(t.amount), 0)
  INTO v_sales_by_category, v_category_total
  FROM (
    SELECT coalesce(c.name, 'Uncategorized') AS name, coalesce(sum(si.line_total), 0) AS amount
    FROM public.sale_items si
    JOIN public.sales s ON s.id = si.sale_id
    LEFT JOIN public.product_variants pv ON pv.id = si.variant_id
    LEFT JOIN public.products p ON p.id = pv.product_id
    LEFT JOIN public.categories c ON c.id = p.category_id
    WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
      AND si.deleted_at IS NULL
      AND s.created_at >= v_range_from AND s.created_at <= v_range_to
      AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
    GROUP BY coalesce(c.name, 'Uncategorized')
    ORDER BY amount DESC
    LIMIT 8
  ) t;

  SELECT coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_low_stock
  FROM (
    SELECT p.id, p.name, p.reorder_level AS "reorderLevel", vs.qty AS quantity
    FROM public.products p
    JOIN (
      SELECT pv.product_id, coalesce(sum(ib.quantity), 0) AS qty
      FROM public.product_variants pv
      JOIN public.inventory_balances ib ON ib.variant_id = pv.id AND ib.deleted_at IS NULL
      LEFT JOIN public.stock_locations sl ON sl.id = ib.location_id
      WHERE pv.organization_id = v_org AND pv.deleted_at IS NULL
        AND (p_branch_id IS NULL OR sl.branch_id = p_branch_id)
      GROUP BY pv.product_id
    ) vs ON vs.product_id = p.id
    WHERE p.organization_id = v_org AND p.deleted_at IS NULL AND p.is_active = true
      AND p.reorder_level > 0 AND vs.qty > 0 AND vs.qty <= p.reorder_level
    ORDER BY vs.qty ASC
    LIMIT 8
  ) t;

  SELECT coalesce(jsonb_agg(row_to_json(r)::jsonb), '[]'::jsonb)
  INTO v_recent
  FROM (
    SELECT
      s.id,
      'Sale completed' AS action,
      coalesce(c.name, 'Walk-in') AS "userName",
      s.invoice_no || ' · ৳' || round(s.grand_total)::text AS details,
      s.created_at,
      s.invoice_no AS "invoiceNo",
      coalesce(c.name, 'Walk-in') AS "customerName",
      s.grand_total AS amount,
      CASE WHEN coalesce(s.due_total, 0) > 0.009 THEN 'Due' ELSE 'Paid' END AS "paymentStatus"
    FROM public.sales s
    LEFT JOIN public.customers c ON c.id = s.customer_id
    WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
      AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
    ORDER BY s.created_at DESC
    LIMIT 8
  ) r;

  RETURN jsonb_build_object(
    'kpis', jsonb_build_object(
      'todaySales', v_today_sales,
      'todayCollection', v_today_collection,
      'todayExpenses', v_today_expenses,
      'netCashFlow', v_today_collection - v_today_expenses,
      'customerDue', v_customer_due,
      'supplierDue', v_supplier_due,
      'customerAdvance', v_customer_advance,
      'supplierAdvance', v_supplier_advance,
      'lowStockCount', v_low_stock_count,
      'stockValuation', v_stock_valuation,
      'stockCost', v_stock_cost,
      'onlineOrders', v_online_orders,
      'returnsToday', v_returns_today,
      'profitToday', v_profit_today,
      'grossProfit', v_gross_profit,
      'cogsToday', v_cogs_today,
      'totalProducts', v_total_products,
      'dueScope', CASE WHEN p_branch_id IS NULL THEN 'organization' ELSE 'branch' END,
      'trends', jsonb_build_object(
        'sales', CASE WHEN v_yesterday_sales <= 0 THEN NULL
          ELSE round(((v_today_sales - v_yesterday_sales) / v_yesterday_sales) * 1000) / 10 END,
        'collection', CASE WHEN v_yesterday_collection <= 0 THEN NULL
          ELSE round(((v_today_collection - v_yesterday_collection) / v_yesterday_collection) * 1000) / 10 END,
        'expenses', CASE WHEN v_yesterday_expenses <= 0 THEN NULL
          ELSE round(((v_today_expenses - v_yesterday_expenses) / v_yesterday_expenses) * 1000) / 10 END,
        'profit', CASE WHEN v_prev_profit = 0 AND v_profit_today = 0 THEN NULL
          WHEN v_prev_profit = 0 THEN NULL
          ELSE round(((v_profit_today - v_prev_profit) / abs(v_prev_profit)) * 1000) / 10 END,
        'netCashFlow', CASE
          WHEN (v_yesterday_collection - v_yesterday_expenses) = 0 THEN NULL
          ELSE round((
            ((v_today_collection - v_today_expenses) - (v_yesterday_collection - v_yesterday_expenses))
            / nullif(v_yesterday_collection - v_yesterday_expenses, 0)
          ) * 1000) / 10 END
      )
    ),
    'salesOverview', v_sales_overview,
    'salesByCategory', v_sales_by_category,
    'categoryTotal', v_category_total,
    'channelPerformance', '[]'::jsonb,
    'channelTotal', 0,
    'orderStatuses', jsonb_build_object(
      'pending', 0, 'readyToShip', 0, 'courierBooked', 0,
      'inTransit', 0, 'deliveredToday', 0, 'returnedToday', 0
    ),
    'topProducts', '[]'::jsonb,
    'branchPerformance', '[]'::jsonb,
    'lowStockProducts', v_low_stock,
    'cashFlowTrend', '[]'::jsonb,
    'attendanceToday', jsonb_build_object(
      'present', 0, 'late', 0, 'absent', 0, 'leave', 0, 'employees', '[]'::jsonb
    ),
    'recentActivity', v_recent,
    'accounts', '[]'::jsonb,
    'refreshedAt', timezone('utc', now())
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_dashboard_overview(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_dashboard_overview(uuid, timestamptz, timestamptz) TO authenticated, service_role;

COMMENT ON FUNCTION public.get_dashboard_overview(uuid, timestamptz, timestamptz) IS
  'GGBM V3 slim dashboard: period KPIs + branch-scoped party dues/advances aligned with directory summaries.';
