-- Website footer settings (brand blurb + link columns)

CREATE TABLE IF NOT EXISTS public.website_footer_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id),

  about_text text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  columns jsonb NOT NULL DEFAULT '[]'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,

  CONSTRAINT website_footer_settings_org_unique UNIQUE (organization_id)
);

CREATE INDEX IF NOT EXISTS website_footer_settings_org_idx
  ON public.website_footer_settings (organization_id);

DROP TRIGGER IF EXISTS website_footer_settings_set_updated_at ON public.website_footer_settings;
CREATE TRIGGER website_footer_settings_set_updated_at
  BEFORE UPDATE ON public.website_footer_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.website_footer_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS website_footer_settings_select_admin ON public.website_footer_settings;
CREATE POLICY website_footer_settings_select_admin ON public.website_footer_settings
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('website.read')
      OR public.user_has_permission('website.manage')
      OR public.user_has_permission('settings.manage')
    )
  );

DROP POLICY IF EXISTS website_footer_settings_select_public ON public.website_footer_settings;
CREATE POLICY website_footer_settings_select_public ON public.website_footer_settings
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS website_footer_settings_insert_admin ON public.website_footer_settings;
CREATE POLICY website_footer_settings_insert_admin ON public.website_footer_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('website.manage')
      OR public.user_has_permission('settings.manage')
    )
  );

DROP POLICY IF EXISTS website_footer_settings_update_admin ON public.website_footer_settings;
CREATE POLICY website_footer_settings_update_admin ON public.website_footer_settings
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('website.manage')
      OR public.user_has_permission('settings.manage')
    )
  )
  WITH CHECK (organization_id = public.current_organization_id());

GRANT SELECT ON public.website_footer_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON public.website_footer_settings TO authenticated;
