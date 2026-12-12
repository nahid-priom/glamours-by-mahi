-- Homepage promo / campaign banner (user-uploaded)

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS promo_banner_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS promo_banner_desktop_path text,
  ADD COLUMN IF NOT EXISTS promo_banner_mobile_path text,
  ADD COLUMN IF NOT EXISTS promo_banner_link_url text NOT NULL DEFAULT '/shop',
  ADD COLUMN IF NOT EXISTS promo_banner_alt text NOT NULL DEFAULT 'Promotional banner';
