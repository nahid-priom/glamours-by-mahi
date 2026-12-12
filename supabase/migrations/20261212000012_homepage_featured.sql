-- Homepage Featured / This week's edit section

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS featured_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS featured_title text NOT NULL DEFAULT 'This week''s edit',
  ADD COLUMN IF NOT EXISTS featured_description text NOT NULL DEFAULT 'Four handpicked pieces, refreshed every week.',
  ADD COLUMN IF NOT EXISTS featured_product_ids uuid[] NOT NULL DEFAULT '{}'::uuid[];
