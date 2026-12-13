-- Product ratings & reviews (storefront submit + POS/admin read)

CREATE TABLE IF NOT EXISTS public.product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id),
  product_id uuid NOT NULL REFERENCES public.products (id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  reviewer_name text NOT NULL,
  reviewer_phone text,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS product_reviews_product_published_idx
  ON public.product_reviews (product_id, created_at DESC)
  WHERE deleted_at IS NULL AND is_published = true;

CREATE INDEX IF NOT EXISTS product_reviews_org_product_idx
  ON public.product_reviews (organization_id, product_id, created_at DESC)
  WHERE deleted_at IS NULL;

COMMENT ON TABLE public.product_reviews IS
  'Customer product ratings/reviews from the storefront; visible in POS product edit.';

ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;

-- Staff: full read within org
DROP POLICY IF EXISTS product_reviews_select_org ON public.product_reviews;
CREATE POLICY product_reviews_select_org
  ON public.product_reviews
  FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND deleted_at IS NULL
  );

-- Staff: soft-delete / toggle publish
DROP POLICY IF EXISTS product_reviews_update_org ON public.product_reviews;
CREATE POLICY product_reviews_update_org
  ON public.product_reviews
  FOR UPDATE
  TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND deleted_at IS NULL
  )
  WITH CHECK (organization_id = public.current_organization_id());

GRANT SELECT, UPDATE ON public.product_reviews TO authenticated;

-- Public: list published reviews for a product
CREATE OR REPLACE FUNCTION public.list_product_reviews_public(
  p_product_id uuid,
  p_limit integer DEFAULT 40
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_limit int := greatest(1, least(coalesce(p_limit, 40), 100));
  v_avg numeric;
  v_count bigint;
  v_items jsonb;
BEGIN
  IF p_product_id IS NULL THEN
    RETURN jsonb_build_object('items', '[]'::jsonb, 'average', 0, 'count', 0);
  END IF;

  SELECT
    coalesce(round(avg(r.rating)::numeric, 1), 0),
    count(*)
  INTO v_avg, v_count
  FROM public.product_reviews r
  JOIN public.products p ON p.id = r.product_id
  WHERE r.product_id = p_product_id
    AND r.deleted_at IS NULL
    AND r.is_published = true
    AND p.deleted_at IS NULL
    AND p.is_active = true;

  SELECT coalesce(jsonb_agg(row_to_json(x)::jsonb), '[]'::jsonb)
  INTO v_items
  FROM (
    SELECT
      r.id,
      r.rating,
      r.title,
      r.body,
      r.reviewer_name AS "reviewerName",
      r.created_at AS "createdAt"
    FROM public.product_reviews r
    JOIN public.products p ON p.id = r.product_id
    WHERE r.product_id = p_product_id
      AND r.deleted_at IS NULL
      AND r.is_published = true
      AND p.deleted_at IS NULL
      AND p.is_active = true
    ORDER BY r.created_at DESC
    LIMIT v_limit
  ) x;

  RETURN jsonb_build_object(
    'items', v_items,
    'average', v_avg,
    'count', v_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.list_product_reviews_public(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_product_reviews_public(uuid, integer) TO anon, authenticated;

-- Public: submit a review (auto-published for now)
CREATE OR REPLACE FUNCTION public.submit_product_review(
  p_product_id uuid,
  p_rating integer,
  p_reviewer_name text,
  p_body text DEFAULT '',
  p_title text DEFAULT '',
  p_reviewer_phone text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org uuid;
  v_name text := left(trim(coalesce(p_reviewer_name, '')), 80);
  v_body text := left(trim(coalesce(p_body, '')), 2000);
  v_title text := left(trim(coalesce(p_title, '')), 120);
  v_phone text := nullif(left(trim(coalesce(p_reviewer_phone, '')), 32), '');
  v_rating int := p_rating;
  v_row public.product_reviews;
BEGIN
  IF p_product_id IS NULL OR v_name = '' OR v_rating IS NULL OR v_rating < 1 OR v_rating > 5 THEN
    RAISE EXCEPTION 'Invalid review payload';
  END IF;

  SELECT p.organization_id
  INTO v_org
  FROM public.products p
  WHERE p.id = p_product_id
    AND p.deleted_at IS NULL
    AND p.is_active = true
  LIMIT 1;

  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  INSERT INTO public.product_reviews (
    organization_id,
    product_id,
    rating,
    title,
    body,
    reviewer_name,
    reviewer_phone,
    is_published
  )
  VALUES (
    v_org,
    p_product_id,
    v_rating,
    v_title,
    v_body,
    v_name,
    v_phone,
    true
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'rating', v_row.rating,
    'title', v_row.title,
    'body', v_row.body,
    'reviewerName', v_row.reviewer_name,
    'createdAt', v_row.created_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_product_review(uuid, integer, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_product_review(uuid, integer, text, text, text, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
