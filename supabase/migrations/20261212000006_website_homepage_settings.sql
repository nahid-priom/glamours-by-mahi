-- Homepage sections settings (Categories circle strip, etc.)

CREATE TABLE IF NOT EXISTS public.website_homepage_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id),

  -- First section: circular Categories strip
  categories_enabled boolean NOT NULL DEFAULT true,
  categories_title text NOT NULL DEFAULT 'Categories',
  -- Selected category IDs in display order (empty = auto: active menu cats with products)
  category_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,

  CONSTRAINT website_homepage_settings_org_unique UNIQUE (organization_id)
);

CREATE INDEX IF NOT EXISTS website_homepage_settings_org_idx
  ON public.website_homepage_settings (organization_id);

DROP TRIGGER IF EXISTS website_homepage_settings_set_updated_at ON public.website_homepage_settings;
CREATE TRIGGER website_homepage_settings_set_updated_at
  BEFORE UPDATE ON public.website_homepage_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.website_homepage_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS website_homepage_settings_select_admin ON public.website_homepage_settings;
CREATE POLICY website_homepage_settings_select_admin ON public.website_homepage_settings
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('website.read')
      OR public.user_has_permission('website.manage')
      OR public.user_has_permission('settings.manage')
    )
  );

DROP POLICY IF EXISTS website_homepage_settings_select_public ON public.website_homepage_settings;
CREATE POLICY website_homepage_settings_select_public ON public.website_homepage_settings
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS website_homepage_settings_insert_admin ON public.website_homepage_settings;
CREATE POLICY website_homepage_settings_insert_admin ON public.website_homepage_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('website.manage')
      OR public.user_has_permission('settings.manage')
    )
  );

DROP POLICY IF EXISTS website_homepage_settings_update_admin ON public.website_homepage_settings;
CREATE POLICY website_homepage_settings_update_admin ON public.website_homepage_settings
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('website.manage')
      OR public.user_has_permission('settings.manage')
    )
  )
  WITH CHECK (organization_id = public.current_organization_id());

GRANT SELECT ON public.website_homepage_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON public.website_homepage_settings TO authenticated;
