-- Unlimited custom homepage product sections (title, description, category, products)

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS custom_sections jsonb NOT NULL DEFAULT '[]'::jsonb;
