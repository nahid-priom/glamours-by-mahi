-- Mahi ERP V5.1: enrich overview (chart labels, flash config, slow-moving dates,
-- variant stock, courier COD, alerts). Same signature. No mock fields.
-- Rollback: re-apply 20261215000020_mahi_erp_v5_dashboard_overview.sql
-- DO NOT apply to production without approval.

CREATE OR REPLACE FUNCTION public.get_dashboard_overview(p_branch_id uuid DEFAULT NULL::uuid, p_date_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_date_to timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_org uuid := public.current_organization_id();
  v_today_start timestamptz := date_trunc('day', timezone('Asia/Dhaka', now())) AT TIME ZONE 'Asia/Dhaka';
  v_range_from timestamptz := coalesce(p_date_from, v_today_start);
  v_range_to timestamptz := coalesce(p_date_to, v_today_start + interval '1 day' - interval '1 millisecond');
  v_prev_from timestamptz := v_range_from - (v_range_to - v_range_from + interval '1 millisecond');
  v_prev_to timestamptz := v_range_from - interval '1 millisecond';
  v_gross_sales numeric := 0;
  v_return_amount numeric := 0;
  v_today_sales numeric := 0;
  v_today_collection numeric := 0;
  v_prev_gross numeric := 0;
  v_prev_returns numeric := 0;
  v_yesterday_sales numeric := 0;
  v_yesterday_collection numeric := 0;
  v_today_expenses numeric := 0;
  v_yesterday_expenses numeric := 0;
  v_customer_due numeric := 0;
  v_supplier_due numeric := 0;
  v_customer_advance numeric := 0;
  v_supplier_advance numeric := 0;
  v_low_stock_count int := 0;
  v_negative_stock_count int := 0;
  v_stock_valuation numeric := NULL;
  v_stock_cost numeric := NULL;
  v_online_orders int := 0;
  v_returns_today int := 0;
  v_parcels_sent int := 0;
  v_products_sold numeric := 0;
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
  v_top_products jsonb := '[]'::jsonb;
  v_slow_products jsonb := '[]'::jsonb;
  v_variant_perf jsonb := '[]'::jsonb;
  v_alerts jsonb := '[]'::jsonb;
  v_order_statuses jsonb;
  v_flash jsonb;
  v_cod_pending numeric := 0;
  v_cod_received numeric := 0;
  v_courier_charges numeric := 0;
  v_courier_booked int := 0;
  v_courier_in_transit int := 0;
  v_courier_delivered int := 0;
  v_courier_returned int := 0;
  v_courier_failed int := 0;
  v_pending_online int := 0;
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

  -- Gross posted sales + collection
  SELECT coalesce(sum(s.grand_total), 0), coalesce(sum(s.paid_total), 0)
  INTO v_gross_sales, v_today_collection
  FROM public.sales s
  WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
    AND s.created_at >= v_range_from AND s.created_at <= v_range_to
    AND (p_branch_id IS NULL OR s.branch_id = p_branch_id);

  SELECT coalesce(sum(sr.total), 0)
  INTO v_return_amount
  FROM public.sale_returns sr
  JOIN public.sales s ON s.id = sr.sale_id
  WHERE sr.organization_id = v_org AND sr.deleted_at IS NULL AND sr.status = 'completed'
    AND sr.created_at >= v_range_from AND sr.created_at <= v_range_to
    AND (p_branch_id IS NULL OR coalesce(sr.branch_id, s.branch_id) = p_branch_id);

  v_today_sales := v_gross_sales - v_return_amount;

  SELECT coalesce(sum(s.grand_total), 0), coalesce(sum(s.paid_total), 0)
  INTO v_prev_gross, v_yesterday_collection
  FROM public.sales s
  WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
    AND s.created_at >= v_prev_from AND s.created_at <= v_prev_to
    AND (p_branch_id IS NULL OR s.branch_id = p_branch_id);

  SELECT coalesce(sum(sr.total), 0)
  INTO v_prev_returns
  FROM public.sale_returns sr
  JOIN public.sales s ON s.id = sr.sale_id
  WHERE sr.organization_id = v_org AND sr.deleted_at IS NULL AND sr.status = 'completed'
    AND sr.created_at >= v_prev_from AND sr.created_at <= v_prev_to
    AND (p_branch_id IS NULL OR coalesce(sr.branch_id, s.branch_id) = p_branch_id);

  v_yesterday_sales := v_prev_gross - v_prev_returns;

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
      AND (sl.location_type IS NULL OR sl.location_type = 'saleable')
    GROUP BY pv.product_id
  )
  SELECT count(*)::int INTO v_low_stock_count
  FROM public.products p
  JOIN variant_stock vs ON vs.product_id = p.id
  WHERE p.organization_id = v_org AND p.deleted_at IS NULL AND p.is_active = true
    AND p.reorder_level > 0 AND vs.qty > 0 AND vs.qty <= p.reorder_level;

  -- Negative available (qty - reserved) on saleable locations — as-of
  SELECT count(*)::int INTO v_negative_stock_count
  FROM (
    SELECT ib.variant_id
    FROM public.inventory_balances ib
    LEFT JOIN public.stock_locations sl ON sl.id = ib.location_id
    WHERE ib.organization_id = v_org AND ib.deleted_at IS NULL
      AND (sl.location_type IS NULL OR sl.location_type = 'saleable')
      AND (p_branch_id IS NULL OR sl.branch_id = p_branch_id)
      AND (coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0)) < 0
    GROUP BY ib.variant_id
  ) n;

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
    AND (p_branch_id IS NULL OR coalesce(sr.branch_id, s.branch_id) = p_branch_id);

  -- Parcels sent = dispatch/handover (not mere booking)
  IF to_regclass('public.courier_parcels') IS NOT NULL THEN
    SELECT count(*)::int INTO v_parcels_sent
    FROM public.courier_parcels cp
    WHERE cp.organization_id = v_org AND cp.deleted_at IS NULL
      AND cp.status IN ('picked_up', 'in_transit', 'delivered')
      AND cp.booked_at >= v_range_from AND cp.booked_at <= v_range_to
      AND (p_branch_id IS NULL OR cp.branch_id = p_branch_id);

    SELECT
      count(*) FILTER (WHERE cp.status = 'booked')::int,
      count(*) FILTER (WHERE cp.status IN ('picked_up', 'in_transit'))::int,
      count(*) FILTER (WHERE cp.status = 'delivered' AND cp.delivered_at >= v_range_from AND cp.delivered_at <= v_range_to)::int,
      count(*) FILTER (WHERE cp.status = 'returned')::int,
      count(*) FILTER (WHERE cp.status = 'failed')::int
    INTO v_courier_booked, v_courier_in_transit, v_courier_delivered, v_courier_returned, v_courier_failed
    FROM public.courier_parcels cp
    WHERE cp.organization_id = v_org AND cp.deleted_at IS NULL
      AND (p_branch_id IS NULL OR cp.branch_id = p_branch_id)
      AND (
        (cp.booked_at >= v_range_from AND cp.booked_at <= v_range_to)
        OR (cp.delivered_at IS NOT NULL AND cp.delivered_at >= v_range_from AND cp.delivered_at <= v_range_to)
        OR cp.status IN ('booked', 'picked_up', 'in_transit')
      );
  END IF;

  -- Products sold qty net of completed return lines
  SELECT coalesce(sum(si.qty), 0) - coalesce((
    SELECT sum(sri.qty)
    FROM public.sale_return_items sri
    JOIN public.sale_returns sr ON sr.id = sri.sale_return_id
    JOIN public.sales s2 ON s2.id = sr.sale_id
    WHERE sri.organization_id = v_org AND sri.deleted_at IS NULL
      AND sr.deleted_at IS NULL AND sr.status = 'completed'
      AND sr.created_at >= v_range_from AND sr.created_at <= v_range_to
      AND (p_branch_id IS NULL OR coalesce(sr.branch_id, s2.branch_id) = p_branch_id)
  ), 0)
  INTO v_products_sold
  FROM public.sale_items si
  JOIN public.sales s ON s.id = si.sale_id
  WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
    AND si.deleted_at IS NULL
    AND s.created_at >= v_range_from AND s.created_at <= v_range_to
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

  SELECT count(*)::int INTO v_pending_online
  FROM public.sales s
  WHERE s.organization_id = v_org AND s.deleted_at IS NULL
    AND coalesce(s.channel, '') IN ('ecommerce', 'online', 'moderator')
    AND coalesce(s.status, '') IN ('pending', 'confirmed', 'processing', 'ready')
    AND (p_branch_id IS NULL OR s.branch_id = p_branch_id);

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'date', d::date,
    'label', to_char(d::date, 'Dy'),
    'sales', coalesce(x.sales, 0),
    'collection', coalesce(x.collection, 0)
  ) ORDER BY d), '[]'::jsonb)
  INTO v_sales_overview
  FROM generate_series(v_range_from::date, least(v_range_to::date, v_range_from::date + 90), interval '1 day') d
  LEFT JOIN LATERAL (
    SELECT
      coalesce(sum(s.grand_total), 0) - coalesce((
        SELECT sum(sr.total) FROM public.sale_returns sr
        JOIN public.sales s2 ON s2.id = sr.sale_id
        WHERE sr.organization_id = v_org AND sr.deleted_at IS NULL AND sr.status = 'completed'
          AND sr.created_at >= d AND sr.created_at < d + interval '1 day'
          AND (p_branch_id IS NULL OR coalesce(sr.branch_id, s2.branch_id) = p_branch_id)
      ), 0) AS sales,
      coalesce(sum(s.paid_total), 0) AS collection
    FROM public.sales s
    WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
      AND s.created_at >= d AND s.created_at < d + interval '1 day'
      AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
  ) x ON true;

  -- Mapper keys: category, sales, count, percent
  SELECT coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb), coalesce(sum(t.sales), 0)
  INTO v_sales_by_category, v_category_total
  FROM (
    SELECT
      coalesce(c.name, 'Uncategorized') AS category,
      coalesce(sum(si.line_total), 0) AS sales,
      count(DISTINCT s.id)::int AS count,
      0::numeric AS percent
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
    ORDER BY sales DESC
    LIMIT 8
  ) t;

  IF v_category_total > 0 THEN
    SELECT coalesce(jsonb_agg(
      jsonb_set(elem, '{percent}', to_jsonb(round(((elem->>'sales')::numeric / v_category_total) * 1000) / 10))
    ), '[]'::jsonb)
    INTO v_sales_by_category
    FROM jsonb_array_elements(v_sales_by_category) elem;
  END IF;

  -- Mapper keys: productId, productName, branchName, qty, image
  SELECT coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_low_stock
  FROM (
    SELECT
      p.id AS "productId",
      p.name AS "productName",
      coalesce((
        SELECT b.name FROM public.stock_locations sl2
        JOIN public.branches b ON b.id = sl2.branch_id
        JOIN public.inventory_balances ib2 ON ib2.location_id = sl2.id
        JOIN public.product_variants pv2 ON pv2.id = ib2.variant_id
        WHERE pv2.product_id = p.id AND ib2.deleted_at IS NULL
          AND (p_branch_id IS NULL OR sl2.branch_id = p_branch_id)
        LIMIT 1
      ), '—') AS "branchName",
      vs.qty AS qty,
      coalesce((
        SELECT pi.storage_path FROM public.product_images pi
        WHERE pi.product_id = p.id AND pi.deleted_at IS NULL
        ORDER BY pi.is_cover DESC NULLS LAST, pi.sort_order ASC NULLS LAST
        LIMIT 1
      ), '') AS image
    FROM public.products p
    JOIN (
      SELECT pv.product_id, coalesce(sum(ib.quantity), 0) AS qty
      FROM public.product_variants pv
      JOIN public.inventory_balances ib ON ib.variant_id = pv.id AND ib.deleted_at IS NULL
      LEFT JOIN public.stock_locations sl ON sl.id = ib.location_id
      WHERE pv.organization_id = v_org AND pv.deleted_at IS NULL
        AND (p_branch_id IS NULL OR sl.branch_id = p_branch_id)
        AND (sl.location_type IS NULL OR sl.location_type = 'saleable')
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

  -- Top selling products
  SELECT coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_top_products
  FROM (
    SELECT
      row_number() OVER (ORDER BY sum(si.qty) DESC, sum(si.line_total) DESC)::int AS rank,
      p.id AS "productId",
      p.name AS name,
      coalesce((select min(pv2.sku) from product_variants pv2 where pv2.product_id=p.id and pv2.deleted_at is null), '') AS sku,
      coalesce(sum(si.qty), 0) AS qty,
      coalesce(sum(si.line_total), 0) AS revenue,
      coalesce((
        SELECT pi.storage_path FROM public.product_images pi
        WHERE pi.product_id = p.id AND pi.deleted_at IS NULL
        ORDER BY pi.is_cover DESC NULLS LAST, pi.sort_order ASC NULLS LAST
        LIMIT 1
      ), '') AS image
    FROM public.sale_items si
    JOIN public.sales s ON s.id = si.sale_id
    JOIN public.product_variants pv ON pv.id = si.variant_id
    JOIN public.products p ON p.id = pv.product_id
    WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
      AND si.deleted_at IS NULL
      AND s.created_at >= v_range_from AND s.created_at <= v_range_to
      AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
    GROUP BY p.id, p.name
    ORDER BY qty DESC, revenue DESC
    LIMIT 8
  ) t;

  -- Slow-moving: on-hand saleable stock, lowest period sales; exclude products created <14d
  SELECT coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_slow_products
  FROM (
    SELECT
      p.id AS "productId",
      p.name AS name,
      coalesce(vs.qty, 0) AS stock,
      coalesce(sold.qty, 0) AS qty,
      coalesce(sold.revenue, 0) AS revenue,
      ls.last_sale_at AS "lastSaleAt",
      CASE WHEN ls.last_sale_at IS NULL THEN NULL
        ELSE (timezone('Asia/Dhaka', now())::date - timezone('Asia/Dhaka', ls.last_sale_at)::date)
      END AS "daysWithoutSale",
      coalesce((
        SELECT pi.storage_path FROM public.product_images pi
        WHERE pi.product_id = p.id AND pi.deleted_at IS NULL
        ORDER BY pi.is_cover DESC NULLS LAST, pi.sort_order ASC NULLS LAST
        LIMIT 1
      ), '') AS image
    FROM public.products p
    JOIN (
      SELECT pv.product_id, coalesce(sum(ib.quantity), 0) AS qty
      FROM public.product_variants pv
      JOIN public.inventory_balances ib ON ib.variant_id = pv.id AND ib.deleted_at IS NULL
      LEFT JOIN public.stock_locations sl ON sl.id = ib.location_id
      WHERE pv.organization_id = v_org AND pv.deleted_at IS NULL AND pv.is_active = true
        AND (p_branch_id IS NULL OR sl.branch_id = p_branch_id)
        AND (sl.location_type IS NULL OR sl.location_type = 'saleable')
      GROUP BY pv.product_id
      HAVING coalesce(sum(ib.quantity), 0) > 0
    ) vs ON vs.product_id = p.id
    LEFT JOIN (
      SELECT pv.product_id, sum(si.qty) AS qty, sum(si.line_total) AS revenue
      FROM public.sale_items si
      JOIN public.sales s ON s.id = si.sale_id
      JOIN public.product_variants pv ON pv.id = si.variant_id
      WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
        AND si.deleted_at IS NULL
        AND s.created_at >= v_range_from AND s.created_at <= v_range_to
        AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
      GROUP BY pv.product_id
    ) sold ON sold.product_id = p.id
    LEFT JOIN (
      SELECT pv.product_id, max(s.created_at) AS last_sale_at
      FROM public.sale_items si
      JOIN public.sales s ON s.id = si.sale_id
      JOIN public.product_variants pv ON pv.id = si.variant_id
      WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
        AND si.deleted_at IS NULL
        AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
      GROUP BY pv.product_id
    ) ls ON ls.product_id = p.id
    WHERE p.organization_id = v_org AND p.deleted_at IS NULL AND p.is_active = true
      AND p.created_at < (timezone('utc', now()) - interval '14 days')
    ORDER BY coalesce(sold.qty, 0) ASC, vs.qty DESC
    LIMIT 8
  ) t;

-- Color / variant performance (by variant name)
  SELECT coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_variant_perf
  FROM (
    SELECT
      pv.id AS "variantId",
      p.id AS "productId",
      p.name AS "productName",
      coalesce(nullif(trim(pv.name), ''), 'Default') AS "variantName",
      coalesce(sum(si.qty), 0) AS qty,
      coalesce(sum(si.line_total), 0) AS revenue,
      coalesce((
        SELECT sum(ib.quantity - coalesce(ib.qty_reserved,0))
        FROM public.inventory_balances ib
        LEFT JOIN public.stock_locations sl ON sl.id = ib.location_id
        WHERE ib.variant_id = pv.id AND ib.deleted_at IS NULL
          AND (sl.location_type IS NULL OR sl.location_type = 'saleable')
          AND (p_branch_id IS NULL OR sl.branch_id = p_branch_id)
      ), 0) AS stock,
      coalesce(pv.image_path, (
        SELECT pi.storage_path FROM public.product_images pi
        WHERE pi.product_id = p.id AND pi.deleted_at IS NULL
        ORDER BY pi.is_cover DESC NULLS LAST, pi.sort_order ASC NULLS LAST
        LIMIT 1
      ), '') AS image
    FROM public.sale_items si
    JOIN public.sales s ON s.id = si.sale_id
    JOIN public.product_variants pv ON pv.id = si.variant_id
    JOIN public.products p ON p.id = pv.product_id
    WHERE s.organization_id = v_org AND s.deleted_at IS NULL AND s.status = 'completed'
      AND si.deleted_at IS NULL
      AND s.created_at >= v_range_from AND s.created_at <= v_range_to
      AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
    GROUP BY pv.id, p.id, p.name, pv.name, pv.image_path
    ORDER BY revenue DESC, qty DESC
    LIMIT 8
  ) t;

  
  IF to_regclass('public.courier_parcels') IS NOT NULL THEN
    SELECT coalesce(sum(cp.cod_amount), 0)
    INTO v_cod_pending
    FROM public.courier_parcels cp
    WHERE cp.organization_id = v_org AND cp.deleted_at IS NULL
      AND coalesce(cp.cod_amount, 0) > 0
      AND cp.status IN ('booked', 'picked_up', 'in_transit')
      AND (p_branch_id IS NULL OR cp.branch_id = p_branch_id);
  END IF;
  IF to_regclass('public.courier_settlements') IS NOT NULL THEN
    SELECT coalesce(sum(cs.settled_amount), 0), coalesce(sum(cs.courier_charge), 0)
    INTO v_cod_received, v_courier_charges
    FROM public.courier_settlements cs
    WHERE cs.organization_id = v_org AND cs.deleted_at IS NULL
      AND cs.status IN ('settled', 'posted', 'completed')
      AND cs.settlement_date >= v_range_from::date AND cs.settlement_date <= v_range_to::date
      AND (p_branch_id IS NULL OR cs.branch_id = p_branch_id);
  END IF;

v_order_statuses := jsonb_build_object(
    'pending', v_pending_online,
    'readyToShip', 0,
    'courierBooked', v_courier_booked,
    'inTransit', v_courier_in_transit,
    'deliveredToday', v_courier_delivered,
    'returnedToday', v_courier_returned,
    'failed', v_courier_failed,
    'codPending', v_cod_pending,
    'codReceived', v_cod_received,
    'courierCharges', v_courier_charges,
    'parcelsSent', v_parcels_sent
  );

  -- Homepage flash countdown config (no campaign order ledger)
  IF to_regclass('public.website_homepage_settings') IS NOT NULL THEN
    SELECT jsonb_build_object(
      'available', true,
      'metricsAvailable', false,
      'reason', 'Homepage flash countdown is configured; campaign order/revenue ledger is not provisioned',
      'enabled', coalesce(h.flash_enabled, false),
      'title', coalesce(nullif(h.flash_title, ''), 'Mahi Flash'),
      'endsAt', h.flash_ends_at,
      'linkUrl', coalesce(nullif(h.flash_link_url, ''), '/shop'),
      'activeCampaigns', CASE
        WHEN coalesce(h.flash_enabled, false)
         AND h.flash_ends_at IS NOT NULL
         AND h.flash_ends_at > timezone('utc', now())
        THEN 1 ELSE 0 END,
      'unitsSold', NULL,
      'revenue', NULL
    )
    INTO v_flash
    FROM public.website_homepage_settings h
    WHERE h.organization_id = v_org
    LIMIT 1;
  END IF;
  IF v_flash IS NULL THEN
    v_flash := jsonb_build_object(
      'available', false,
      'metricsAvailable', false,
      'reason', 'No homepage flash settings row for organization',
      'activeCampaigns', 0,
      'unitsSold', NULL,
      'revenue', NULL
    );
  END IF;

  -- Business alerts from verified metrics only
  SELECT coalesce(jsonb_agg(a.obj ORDER BY a.severity), '[]'::jsonb)
  INTO v_alerts
  FROM (
    SELECT 1 AS severity, jsonb_build_object(
      'id', 'negative-stock',
      'severity', 'critical',
      'title', 'Negative available stock',
      'detail', v_negative_stock_count || ' variant(s) below zero available',
      'href', '/inventory?status=negative_stock',
      'count', v_negative_stock_count
    ) AS obj
    WHERE v_negative_stock_count > 0
    UNION ALL
    SELECT 2, jsonb_build_object(
      'id', 'low-stock',
      'severity', 'warning',
      'title', 'Low stock',
      'detail', v_low_stock_count || ' product(s) at or below reorder level',
      'href', '/inventory/low-stock',
      'count', v_low_stock_count
    )
    WHERE v_low_stock_count > 0
    UNION ALL
    SELECT 3, jsonb_build_object(
      'id', 'customer-due',
      'severity', 'warning',
      'title', 'Customer dues outstanding',
      'detail', 'As-of due ৳' || round(v_customer_due)::text,
      'href', '/customers?due=1',
      'count', round(v_customer_due)
    )
    WHERE v_customer_due >= 10000
    UNION ALL
    SELECT 4, jsonb_build_object(
      'id', 'returns',
      'severity', 'info',
      'title', 'Returns in period',
      'detail', v_returns_today || ' completed return(s)',
      'href', '/sales/returns',
      'count', v_returns_today
    )
    WHERE v_returns_today > 0
    UNION ALL
    SELECT 5, jsonb_build_object(
      'id', 'pending-dispatch',
      'severity', 'warning',
      'title', 'Parcels booked (not dispatched)',
      'detail', v_courier_booked || ' parcel(s) still booked',
      'href', '/couriers/parcels',
      'count', v_courier_booked
    )
    WHERE v_courier_booked > 0
    UNION ALL
    SELECT 6, jsonb_build_object(
      'id', 'flash-ending',
      'severity', 'info',
      'title', 'Flash sale ending soon',
      'detail', coalesce(v_flash->>'title', 'Flash'),
      'href', '/website/homepage',
      'count', 1
    )
    WHERE coalesce((v_flash->>'enabled')::boolean, false)
      AND (v_flash->>'endsAt') IS NOT NULL
      AND (v_flash->>'endsAt')::timestamptz > timezone('utc', now())
      AND (v_flash->>'endsAt')::timestamptz <= timezone('utc', now()) + interval '48 hours'
  ) a;

  RETURN jsonb_build_object(
    'kpis', jsonb_build_object(
      'todaySales', v_today_sales,
      'grossSales', v_gross_sales,
      'returnAmount', v_return_amount,
      'todayCollection', v_today_collection,
      'todayExpenses', v_today_expenses,
      'netCashFlow', v_today_collection - v_today_expenses,
      'customerDue', v_customer_due,
      'supplierDue', v_supplier_due,
      'customerAdvance', v_customer_advance,
      'supplierAdvance', v_supplier_advance,
      'lowStockCount', v_low_stock_count,
      'negativeStockCount', v_negative_stock_count,
      'parcelsSent', v_parcels_sent,
      'productsSold', v_products_sold,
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
    'orderStatuses', v_order_statuses,
    'topProducts', v_top_products,
    'slowMovingProducts', v_slow_products,
    'variantPerformance', v_variant_perf,
    'businessAlerts', v_alerts,
    'flashSaleOverview', v_flash,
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
$function$

