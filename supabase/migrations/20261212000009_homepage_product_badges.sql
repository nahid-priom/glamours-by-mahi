-- Homepage product badge library + per-product assignments

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS product_badge_definitions jsonb NOT NULL DEFAULT '[
    {"id":"hot","label":"HOT","bgColor":"#E91E8C","textColor":"#FFFFFF","locked":true},
    {"id":"new","label":"NEW","bgColor":"#C9A227","textColor":"#FFFFFF","locked":true}
  ]'::jsonb,
  ADD COLUMN IF NOT EXISTS product_badge_assignments jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.website_homepage_settings.product_badge_definitions IS
  'Badge library for storefront product cards (HOT/NEW defaults + custom).';
COMMENT ON COLUMN public.website_homepage_settings.product_badge_assignments IS
  'Map of product_id -> badge_id[] (max 2 badges per product).';
