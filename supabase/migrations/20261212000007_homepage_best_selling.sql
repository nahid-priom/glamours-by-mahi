-- Homepage Best Selling section settings

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS best_selling_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS best_selling_title text NOT NULL DEFAULT 'Best Selling Products',
  ADD COLUMN IF NOT EXISTS best_selling_description text NOT NULL DEFAULT 'Customer Favorites, Trusted by Thousands.',
  ADD COLUMN IF NOT EXISTS best_selling_product_ids uuid[] NOT NULL DEFAULT '{}'::uuid[];
