-- Homepage Flash Sale strip (under hero)

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS flash_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS flash_title text NOT NULL DEFAULT 'Mahi Flash',
  ADD COLUMN IF NOT EXISTS flash_subtitle text NOT NULL DEFAULT 'Ends in',
  ADD COLUMN IF NOT EXISTS flash_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS flash_link_url text NOT NULL DEFAULT '/shop';
