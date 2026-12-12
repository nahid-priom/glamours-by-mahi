-- Customizable 3rd-section navbar links (Home stays fixed in app code)
ALTER TABLE public.website_navbar_settings
  ADD COLUMN IF NOT EXISTS nav_links jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.website_navbar_settings.nav_links IS
  'Custom header nav links after Home: [{id,label,href,iconUrl,iconPath}]';
