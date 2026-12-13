-- Footer social / contact links for storefront pink-circle icons

ALTER TABLE public.website_footer_settings
  ADD COLUMN IF NOT EXISTS facebook_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS instagram_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS whatsapp text NOT NULL DEFAULT '';

COMMENT ON COLUMN public.website_footer_settings.facebook_url IS
  'Public Facebook profile/page URL shown in storefront footer.';
COMMENT ON COLUMN public.website_footer_settings.instagram_url IS
  'Public Instagram profile URL shown in storefront footer.';
COMMENT ON COLUMN public.website_footer_settings.whatsapp IS
  'WhatsApp number or wa.me URL shown in storefront footer.';
