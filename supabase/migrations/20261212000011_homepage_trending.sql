-- Homepage Trending Now section (same pattern as Best Selling / New Arrivals)

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS trending_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS trending_title text NOT NULL DEFAULT 'Trending Now',
  ADD COLUMN IF NOT EXISTS trending_description text NOT NULL DEFAULT 'Most loved this week',
  ADD COLUMN IF NOT EXISTS trending_product_ids uuid[] NOT NULL DEFAULT '{}'::uuid[];
