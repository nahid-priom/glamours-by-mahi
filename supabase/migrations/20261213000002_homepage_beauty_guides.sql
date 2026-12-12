-- Beauty Guide homepage section (image, headline, date, details)

ALTER TABLE public.website_homepage_settings
  ADD COLUMN IF NOT EXISTS beauty_guide_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS beauty_guides jsonb NOT NULL DEFAULT '[]'::jsonb;
