-- Configurable Shop by Style cards (name, image, products) with section hide/show

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS shop_by_style_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS shop_by_styles jsonb NOT NULL DEFAULT '[]'::jsonb;
