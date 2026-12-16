-- DEV/data fix: backfill null/empty category & subcategory slugs so storefront
-- resolveCategoryBySlug can match menu links (slug || derived name) via indexed slug.
-- Idempotent; mirrors 20260315000037 backfill rules with collision suffixing.

UPDATE public.categories
SET slug = trim(both '-' FROM regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g'))
WHERE deleted_at IS NULL
  AND (slug IS NULL OR btrim(slug) = '');

UPDATE public.subcategories
SET slug = trim(both '-' FROM regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g'))
WHERE deleted_at IS NULL
  AND (slug IS NULL OR btrim(slug) = '');

WITH ranked AS (
  SELECT id,
         row_number() OVER (PARTITION BY organization_id, slug ORDER BY created_at, id) AS rn
  FROM public.categories
  WHERE deleted_at IS NULL
    AND slug IS NOT NULL
    AND btrim(slug) <> ''
)
UPDATE public.categories c
SET slug = c.slug || '-' || left(c.id::text, 4)
FROM ranked r
WHERE r.id = c.id AND r.rn > 1;

WITH ranked AS (
  SELECT id,
         row_number() OVER (PARTITION BY organization_id, slug ORDER BY created_at, id) AS rn
  FROM public.subcategories
  WHERE deleted_at IS NULL
    AND slug IS NOT NULL
    AND btrim(slug) <> ''
)
UPDATE public.subcategories s
SET slug = s.slug || '-' || left(s.id::text, 4)
FROM ranked r
WHERE r.id = s.id AND r.rn > 1;
