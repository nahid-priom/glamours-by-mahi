-- Website-only product discounts (HQ / fulfillment branch).
-- CRITICAL: do NOT feed these into resolve_effective_price / POS discount_price paths.

--------------------------------------------------------------------------------
-- 1) Schema: dedicated website discount columns on branch_product_prices
--------------------------------------------------------------------------------

ALTER TABLE public.branch_product_prices
  ADD COLUMN IF NOT EXISTS website_discount_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS website_discount_type text NULL,
  ADD COLUMN IF NOT EXISTS website_discount_value numeric(14, 2) NULL,
  ADD COLUMN IF NOT EXISTS website_discount_starts_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS website_discount_ends_at timestamptz NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'branch_product_prices_website_discount_type_check'
  ) THEN
    ALTER TABLE public.branch_product_prices
      ADD CONSTRAINT branch_product_prices_website_discount_type_check
      CHECK (
        website_discount_type IS NULL
        OR website_discount_type IN ('fixed', 'percent')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'branch_product_prices_website_discount_value_check'
  ) THEN
    ALTER TABLE public.branch_product_prices
      ADD CONSTRAINT branch_product_prices_website_discount_value_check
      CHECK (
        website_discount_value IS NULL
        OR website_discount_value >= 0
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'branch_product_prices_website_discount_percent_check'
  ) THEN
    ALTER TABLE public.branch_product_prices
      ADD CONSTRAINT branch_product_prices_website_discount_percent_check
      CHECK (
        website_discount_type IS DISTINCT FROM 'percent'
        OR website_discount_value IS NULL
        OR website_discount_value <= 100
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'branch_product_prices_website_discount_dates_check'
  ) THEN
    ALTER TABLE public.branch_product_prices
      ADD CONSTRAINT branch_product_prices_website_discount_dates_check
      CHECK (
        website_discount_starts_at IS NULL
        OR website_discount_ends_at IS NULL
        OR website_discount_ends_at > website_discount_starts_at
      );
  END IF;
END $$;

COMMENT ON COLUMN public.branch_product_prices.website_discount_enabled IS
  'Website-only discount toggle. Never consumed by resolve_effective_price / POS.';
COMMENT ON COLUMN public.branch_product_prices.website_discount_type IS
  'fixed = amount off regular; percent = % off regular. Website only.';
COMMENT ON COLUMN public.branch_product_prices.website_discount_value IS
  'Configured discount value (amount or percent). Recalculates against current regular.';

CREATE INDEX IF NOT EXISTS branch_product_prices_website_discount_active_idx
  ON public.branch_product_prices (branch_id, product_id, variant_id)
  WHERE website_discount_enabled = true
    AND is_active = true
    AND deleted_at IS NULL;

--------------------------------------------------------------------------------
-- 2) Pure helpers (no POS coupling)
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.compute_website_variant_price(
  p_retail numeric,
  p_legacy_discount numeric,
  p_variant_selling numeric,
  p_product_selling numeric,
  p_website_enabled boolean,
  p_website_type text,
  p_website_value numeric,
  p_website_starts_at timestamptz,
  p_website_ends_at timestamptz,
  p_now timestamptz DEFAULT timezone('utc', now())
)
RETURNS TABLE (
  unit_price numeric,
  regular_price numeric,
  compare_at_price numeric,
  discount_amount numeric,
  discount_percent integer,
  on_sale boolean,
  website_discount_applied boolean
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_base_regular numeric(14, 2);
  v_legacy_unit numeric(14, 2);
  v_discount numeric(14, 2);
  v_final numeric(14, 2);
  v_pct integer;
  v_active boolean;
BEGIN
  v_base_regular := coalesce(
    nullif(p_retail, 0),
    nullif(p_variant_selling, 0),
    nullif(p_product_selling, 0),
    0
  )::numeric(14, 2);

  v_legacy_unit := coalesce(
    nullif(p_legacy_discount, 0),
    v_base_regular
  )::numeric(14, 2);

  v_active := coalesce(p_website_enabled, false)
    AND p_website_type IN ('fixed', 'percent')
    AND p_website_value IS NOT NULL
    AND p_website_value > 0
    AND v_base_regular > 0
    AND (p_website_starts_at IS NULL OR p_website_starts_at <= p_now)
    AND (p_website_ends_at IS NULL OR p_website_ends_at > p_now);

  IF v_active THEN
    IF p_website_type = 'percent' THEN
      IF p_website_value > 100 THEN
        v_active := false;
      ELSE
        v_discount := round((v_base_regular * p_website_value) / 100.0, 2);
      END IF;
    ELSE
      v_discount := round(p_website_value, 2);
    END IF;
  END IF;

  IF v_active AND v_discount IS NOT NULL AND v_discount > 0 AND v_discount < v_base_regular THEN
    v_final := round(v_base_regular - v_discount, 2);
    v_pct := round(((v_base_regular - v_final) / v_base_regular) * 100)::integer;
    IF v_pct <= 0 OR v_pct >= 100 THEN
      v_pct := 0;
    END IF;
    unit_price := v_final;
    regular_price := v_base_regular;
    compare_at_price := v_base_regular;
    discount_amount := v_discount;
    discount_percent := v_pct;
    on_sale := true;
    website_discount_applied := true;
    RETURN NEXT;
    RETURN;
  END IF;

  -- Legacy website pricing path (includes historical discount_price when present).
  unit_price := v_legacy_unit;
  regular_price := CASE
    WHEN nullif(p_legacy_discount, 0) IS NOT NULL AND v_base_regular > v_legacy_unit
      THEN v_base_regular
    ELSE v_legacy_unit
  END;
  compare_at_price := CASE
    WHEN nullif(p_legacy_discount, 0) IS NOT NULL AND v_base_regular > v_legacy_unit
      THEN v_base_regular
    ELSE NULL
  END;
  discount_amount := CASE
    WHEN compare_at_price IS NOT NULL THEN round(compare_at_price - v_legacy_unit, 2)
    ELSE 0
  END;
  discount_percent := CASE
    WHEN compare_at_price IS NOT NULL AND compare_at_price > 0
      THEN round(((compare_at_price - v_legacy_unit) / compare_at_price) * 100)::integer
    ELSE 0
  END;
  on_sale := compare_at_price IS NOT NULL AND compare_at_price > v_legacy_unit;
  website_discount_applied := false;
  RETURN NEXT;
END;
$$;

COMMENT ON FUNCTION public.compute_website_variant_price IS
  'Website display/checkout price helper. Website discount fields are isolated from POS resolve_effective_price.';

-- Authoritative single-variant website price at HQ fulfillment branch pricing row.
CREATE OR REPLACE FUNCTION public.resolve_website_price(
  p_org_id uuid,
  p_branch_id uuid,
  p_product_id uuid,
  p_variant_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_product public.products%ROWTYPE;
  v_variant public.product_variants%ROWTYPE;
  v_bpp record;
  v_price record;
BEGIN
  IF p_org_id IS NULL OR p_branch_id IS NULL OR p_product_id IS NULL OR p_variant_id IS NULL THEN
    RETURN jsonb_build_object('unit_price', 0, 'regular_price', 0, 'on_sale', false);
  END IF;

  SELECT * INTO v_product
  FROM public.products p
  WHERE p.id = p_product_id
    AND p.organization_id = p_org_id
    AND p.deleted_at IS NULL;

  IF NOT FOUND OR v_product.is_active IS NOT TRUE THEN
    RETURN jsonb_build_object('unit_price', 0, 'regular_price', 0, 'on_sale', false);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.branches b
    WHERE b.id = p_branch_id
      AND b.organization_id = p_org_id
      AND b.deleted_at IS NULL
      AND b.is_active = true
  ) THEN
    RETURN jsonb_build_object('unit_price', 0, 'regular_price', 0, 'on_sale', false);
  END IF;

  SELECT * INTO v_variant
  FROM public.product_variants pv
  WHERE pv.id = p_variant_id
    AND pv.product_id = p_product_id
    AND pv.organization_id = p_org_id
    AND pv.deleted_at IS NULL;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('unit_price', 0, 'regular_price', 0, 'on_sale', false);
  END IF;

  SELECT
    bp.retail_price,
    bp.discount_price,
    bp.website_discount_enabled,
    bp.website_discount_type,
    bp.website_discount_value,
    bp.website_discount_starts_at,
    bp.website_discount_ends_at
  INTO v_bpp
  FROM public.branch_product_prices bp
  WHERE bp.organization_id = p_org_id
    AND bp.branch_id = p_branch_id
    AND bp.product_id = p_product_id
    AND (bp.variant_id = p_variant_id OR bp.variant_id IS NULL)
    AND bp.is_active = true
    AND bp.deleted_at IS NULL
    AND bp.effective_from <= timezone('utc', now())
    AND (bp.effective_to IS NULL OR bp.effective_to > timezone('utc', now()))
  ORDER BY
    CASE WHEN bp.variant_id = p_variant_id THEN 0 ELSE 1 END,
    bp.effective_from DESC
  LIMIT 1;

  SELECT * INTO v_price
  FROM public.compute_website_variant_price(
    v_bpp.retail_price,
    v_bpp.discount_price,
    v_variant.selling_price,
    v_product.selling_price,
    coalesce(v_bpp.website_discount_enabled, false),
    v_bpp.website_discount_type,
    v_bpp.website_discount_value,
    v_bpp.website_discount_starts_at,
    v_bpp.website_discount_ends_at,
    timezone('utc', now())
  );

  RETURN jsonb_build_object(
    'unit_price', coalesce(v_price.unit_price, 0),
    'regular_price', coalesce(v_price.regular_price, 0),
    'compare_at_price', v_price.compare_at_price,
    'discount_amount', coalesce(v_price.discount_amount, 0),
    'discount_percent', coalesce(v_price.discount_percent, 0),
    'on_sale', coalesce(v_price.on_sale, false),
    'website_discount_applied', coalesce(v_price.website_discount_applied, false),
    'product_id', p_product_id,
    'variant_id', p_variant_id,
    'branch_id', p_branch_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_website_price(uuid, uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_website_price(uuid, uuid, uuid, uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.resolve_website_price(uuid, uuid, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_website_price(uuid, uuid, uuid, uuid) TO service_role;

--------------------------------------------------------------------------------
-- 3) Fulfillment context: expose website discount fields for cold-path mapping
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_storefront_fulfillment_context(p_org_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_branch_id uuid;
  v_location_ids uuid[];
BEGIN
  IF p_org_id IS NULL THEN
    RAISE EXCEPTION 'organization_id is required';
  END IF;

  SELECT b.id
  INTO v_branch_id
  FROM public.branches b
  WHERE b.organization_id = p_org_id
    AND b.is_active = true
    AND b.deleted_at IS NULL
  ORDER BY b.is_central DESC, b.created_at ASC
  LIMIT 1;

  IF v_branch_id IS NULL THEN
    RETURN jsonb_build_object(
      'branch_id', null,
      'saleable_location_ids', '[]'::jsonb,
      'prices', '[]'::jsonb
    );
  END IF;

  SELECT coalesce(array_agg(sl.id ORDER BY sl.is_default DESC, sl.created_at ASC), '{}'::uuid[])
  INTO v_location_ids
  FROM public.stock_locations sl
  WHERE sl.organization_id = p_org_id
    AND sl.branch_id = v_branch_id
    AND sl.location_type = 'saleable'
    AND sl.is_active = true
    AND sl.deleted_at IS NULL;

  RETURN jsonb_build_object(
    'branch_id', v_branch_id,
    'saleable_location_ids', to_jsonb(coalesce(v_location_ids, '{}'::uuid[])),
    'prices', coalesce(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'product_id', bpp.product_id,
            'variant_id', bpp.variant_id,
            'retail_price', bpp.retail_price,
            'discount_price', bpp.discount_price,
            'website_discount_enabled', bpp.website_discount_enabled,
            'website_discount_type', bpp.website_discount_type,
            'website_discount_value', bpp.website_discount_value,
            'website_discount_starts_at', bpp.website_discount_starts_at,
            'website_discount_ends_at', bpp.website_discount_ends_at,
            'effective_from', bpp.effective_from,
            'effective_to', bpp.effective_to
          )
        )
        FROM public.branch_product_prices bpp
        WHERE bpp.organization_id = p_org_id
          AND bpp.branch_id = v_branch_id
          AND bpp.is_active = true
          AND bpp.deleted_at IS NULL
          AND bpp.effective_from <= timezone('utc', now())
          AND (bpp.effective_to IS NULL OR bpp.effective_to > timezone('utc', now()))
      ),
      '[]'::jsonb
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_storefront_fulfillment_context(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_storefront_fulfillment_context(uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.get_storefront_fulfillment_context(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_storefront_fulfillment_context(uuid) TO service_role;
