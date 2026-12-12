-- Homepage hero side banners (3 stacked promos beside the main carousel)

--------------------------------------------------------------------------------
-- Table
--------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.website_hero_side_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id),

  promos jsonb NOT NULL DEFAULT '[]'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,

  CONSTRAINT website_hero_side_settings_org_unique UNIQUE (organization_id)
);

CREATE INDEX IF NOT EXISTS website_hero_side_settings_org_idx
  ON public.website_hero_side_settings (organization_id);

DROP TRIGGER IF EXISTS website_hero_side_settings_set_updated_at ON public.website_hero_side_settings;
CREATE TRIGGER website_hero_side_settings_set_updated_at
  BEFORE UPDATE ON public.website_hero_side_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

--------------------------------------------------------------------------------
-- RLS
--------------------------------------------------------------------------------
ALTER TABLE public.website_hero_side_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS website_hero_side_settings_select_admin ON public.website_hero_side_settings;
CREATE POLICY website_hero_side_settings_select_admin ON public.website_hero_side_settings
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('website.read')
      OR public.user_has_permission('website.manage')
      OR public.user_has_permission('website.hero.read')
      OR public.user_has_permission('settings.manage')
    )
  );

DROP POLICY IF EXISTS website_hero_side_settings_select_public ON public.website_hero_side_settings;
CREATE POLICY website_hero_side_settings_select_public ON public.website_hero_side_settings
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS website_hero_side_settings_insert_admin ON public.website_hero_side_settings;
CREATE POLICY website_hero_side_settings_insert_admin ON public.website_hero_side_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('website.manage')
      OR public.user_has_permission('website.hero.update')
      OR public.user_has_permission('settings.manage')
    )
  );

DROP POLICY IF EXISTS website_hero_side_settings_update_admin ON public.website_hero_side_settings;
CREATE POLICY website_hero_side_settings_update_admin ON public.website_hero_side_settings
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('website.manage')
      OR public.user_has_permission('website.hero.update')
      OR public.user_has_permission('settings.manage')
    )
  )
  WITH CHECK (organization_id = public.current_organization_id());

GRANT SELECT ON public.website_hero_side_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON public.website_hero_side_settings TO authenticated;
