-- Homepage New Arrivals section (same pattern as Best Selling)

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS new_arrivals_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS new_arrivals_title text NOT NULL DEFAULT 'New Arrivals',
  ADD COLUMN IF NOT EXISTS new_arrivals_description text NOT NULL DEFAULT 'Fresh drops you will love.',
  ADD COLUMN IF NOT EXISTS new_arrivals_product_ids uuid[] NOT NULL DEFAULT '{}'::uuid[];
