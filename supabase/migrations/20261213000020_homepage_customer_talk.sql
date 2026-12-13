-- Floating Customer Talk FAB settings (WhatsApp / Phone / Messenger)

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS customer_talk jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.website_homepage_settings.customer_talk IS
  'JSON: {enabled, whatsapp, phone, messenger} for storefront floating Customer Talk widget.';
