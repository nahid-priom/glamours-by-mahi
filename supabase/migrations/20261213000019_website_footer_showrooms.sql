-- Footer showroom / outlet cards (name, subtitle, address, phones, directions)

ALTER TABLE public.website_footer_settings
  ADD COLUMN IF NOT EXISTS showrooms jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.website_footer_settings.showrooms IS
  'JSON array of showroom cards: {id,name,subtitle,address,phones[],directionsUrl}.';
