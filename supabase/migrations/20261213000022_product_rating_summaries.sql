-- Batch rating summaries for product cards (storefront grids).

CREATE OR REPLACE FUNCTION public.get_product_rating_summaries(p_product_ids uuid[])
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT coalesce(
  (
    SELECT jsonb_object_agg(
      s.product_id::text,
      jsonb_build_object(
        'average', s.average,
        'count', s.cnt
      )
    )
    FROM (
      SELECT
        r.product_id,
        round(avg(r.rating)::numeric, 1) AS average,
        count(*)::int AS cnt
      FROM public.product_reviews r
      JOIN public.products p ON p.id = r.product_id
      WHERE r.product_id = ANY (coalesce(p_product_ids, ARRAY[]::uuid[]))
        AND r.deleted_at IS NULL
        AND r.is_published = true
        AND p.deleted_at IS NULL
        AND p.is_active = true
      GROUP BY r.product_id
    ) s
  ),
  '{}'::jsonb
  );
$$;

REVOKE ALL ON FUNCTION public.get_product_rating_summaries(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_product_rating_summaries(uuid[]) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';