-- Promo banners: up to 3 slides (jsonb array)

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS promo_banners jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Backfill from legacy single-banner columns when array is empty
UPDATE public.website_homepage_settings
SET promo_banners = jsonb_build_array(
  jsonb_build_object(
    'id', gen_random_uuid()::text,
    'desktopPath', promo_banner_desktop_path,
    'mobilePath', promo_banner_mobile_path,
    'linkUrl', COALESCE(NULLIF(promo_banner_link_url, ''), '/shop'),
    'alt', COALESCE(NULLIF(promo_banner_alt, ''), 'Promotional banner')
  )
)
WHERE COALESCE(jsonb_array_length(promo_banners), 0) = 0
  AND promo_banner_desktop_path IS NOT NULL
  AND length(trim(promo_banner_desktop_path)) > 0;
