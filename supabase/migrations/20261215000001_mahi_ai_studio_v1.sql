-- Mahi AI Studio V1 — schema, permissions, storage, quota helpers
-- Additive only; idempotent where practical.

--------------------------------------------------------------------------------
-- Permissions
--------------------------------------------------------------------------------
INSERT INTO public.permissions (key, description)
SELECT v.key, v.description
FROM (VALUES
  ('ai.access', 'Access Mahi AI Studio features'),
  ('ai.generate', 'Create AI image generation jobs'),
  ('ai.view_own', 'View own AI generation jobs'),
  ('ai.view_all', 'View all AI generation jobs in the organization'),
  ('ai.approve', 'Approve AI-generated images for publishing'),
  ('ai.publish', 'Publish approved AI images to product catalog'),
  ('ai.manage_prompts', 'Manage per-category AI prompt templates'),
  ('ai.manage_models', 'Manage AI model reference images'),
  ('ai.manage_settings', 'Manage AI Studio organization settings'),
  ('ai.view_usage', 'View AI generation usage and cost summaries')
) AS v(key, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.permissions p WHERE p.key = v.key AND p.deleted_at IS NULL
);

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name IN ('Owner', 'Super Admin')
  AND r.deleted_at IS NULL
  AND p.key IN (
    'ai.access',
    'ai.generate',
    'ai.view_own',
    'ai.view_all',
    'ai.approve',
    'ai.publish',
    'ai.manage_prompts',
    'ai.manage_models',
    'ai.manage_settings',
    'ai.view_usage'
  )
  AND p.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id AND rp.deleted_at IS NULL
  );

--------------------------------------------------------------------------------
-- Tables
--------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id),
  enabled boolean NOT NULL DEFAULT true,
  image_model text,
  text_model text NOT NULL DEFAULT 'gemini-flash-latest',
  approval_required boolean NOT NULL DEFAULT true,
  brand_instructions text,
  photography_style text,
  generation_mode text NOT NULL DEFAULT 'manual',
  daily_org_limit int NOT NULL DEFAULT 100,
  daily_user_limit int NOT NULL DEFAULT 20,
  monthly_budget_usd numeric NOT NULL DEFAULT 50,
  max_concurrent int NOT NULL DEFAULT 3,
  default_aspect_ratio text NOT NULL DEFAULT '3:4',
  last_connection_ok boolean,
  last_connection_at timestamptz,
  last_connection_error text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_by uuid REFERENCES public.profiles (id),
  updated_by uuid REFERENCES public.profiles (id),
  CONSTRAINT ai_settings_org_unique UNIQUE (organization_id),
  CONSTRAINT ai_settings_generation_mode_chk CHECK (
    generation_mode IN ('manual', 'smart_auto')
  )
);

CREATE TABLE IF NOT EXISTS public.ai_model_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id),
  name text NOT NULL,
  storage_path text NOT NULL,
  style_tags text[] NOT NULL DEFAULT '{}'::text[],
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  consent_note text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_by uuid REFERENCES public.profiles (id),
  updated_by uuid REFERENCES public.profiles (id)
);

CREATE TABLE IF NOT EXISTS public.ai_category_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id),
  category_id uuid NOT NULL REFERENCES public.categories (id),
  strategy text NOT NULL,
  prompt text NOT NULL,
  aspect_ratio text,
  model_reference_id uuid REFERENCES public.ai_model_references (id) ON DELETE SET NULL,
  version int NOT NULL DEFAULT 1,
  is_published boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_by uuid REFERENCES public.profiles (id),
  updated_by uuid REFERENCES public.profiles (id),
  CONSTRAINT ai_category_prompts_org_category_unique UNIQUE (organization_id, category_id),
  CONSTRAINT ai_category_prompts_strategy_chk CHECK (
    strategy IN ('fashion_model', 'cosmetics_studio', 'clean_studio')
  )
);

CREATE TABLE IF NOT EXISTS public.ai_draft_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id),
  user_id uuid NOT NULL REFERENCES public.profiles (id),
  category_id uuid REFERENCES public.categories (id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  bound_product_id uuid REFERENCES public.products (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_by uuid REFERENCES public.profiles (id),
  updated_by uuid REFERENCES public.profiles (id)
);

CREATE TABLE IF NOT EXISTS public.ai_generation_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id),
  branch_id uuid REFERENCES public.branches (id) ON DELETE SET NULL,
  product_id uuid REFERENCES public.products (id) ON DELETE SET NULL,
  variant_id uuid REFERENCES public.product_variants (id) ON DELETE SET NULL,
  draft_session_id uuid REFERENCES public.ai_draft_sessions (id) ON DELETE SET NULL,
  source_storage_path text,
  source_hash text,
  generated_storage_path text,
  published_product_image_id uuid REFERENCES public.product_images (id) ON DELETE SET NULL,
  model_id text,
  prompt_snapshot text,
  prompt_version int,
  status text NOT NULL DEFAULT 'queued',
  idempotency_key text,
  attempt_count int NOT NULL DEFAULT 0,
  estimated_cost_usd numeric,
  usage_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_code text,
  created_by uuid REFERENCES public.profiles (id),
  approved_by uuid REFERENCES public.profiles (id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  processing_at timestamptz,
  completed_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  CONSTRAINT ai_generation_jobs_status_chk CHECK (
    status IN (
      'queued',
      'processing',
      'ready',
      'approved',
      'published',
      'failed',
      'rejected',
      'cancelled'
    )
  ),
  CONSTRAINT ai_generation_jobs_idempotency_key_unique UNIQUE (idempotency_key)
);

--------------------------------------------------------------------------------
-- Indexes
--------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ai_settings_organization_id_idx
  ON public.ai_settings (organization_id);

CREATE INDEX IF NOT EXISTS ai_model_references_organization_id_idx
  ON public.ai_model_references (organization_id);

CREATE INDEX IF NOT EXISTS ai_category_prompts_organization_id_idx
  ON public.ai_category_prompts (organization_id);

CREATE INDEX IF NOT EXISTS ai_draft_sessions_organization_id_idx
  ON public.ai_draft_sessions (organization_id);
CREATE INDEX IF NOT EXISTS ai_draft_sessions_user_id_idx
  ON public.ai_draft_sessions (user_id);

CREATE INDEX IF NOT EXISTS ai_generation_jobs_organization_id_idx
  ON public.ai_generation_jobs (organization_id);
CREATE INDEX IF NOT EXISTS ai_generation_jobs_status_idx
  ON public.ai_generation_jobs (status);
CREATE INDEX IF NOT EXISTS ai_generation_jobs_created_by_idx
  ON public.ai_generation_jobs (created_by);
CREATE INDEX IF NOT EXISTS ai_generation_jobs_product_id_idx
  ON public.ai_generation_jobs (product_id);

--------------------------------------------------------------------------------
-- updated_at triggers (when helper exists)
--------------------------------------------------------------------------------
DO $do$
BEGIN
  IF to_regprocedure('public.set_updated_at()') IS NOT NULL THEN
    EXECUTE $trg$
      DROP TRIGGER IF EXISTS ai_settings_set_updated_at ON public.ai_settings;
      CREATE TRIGGER ai_settings_set_updated_at
        BEFORE UPDATE ON public.ai_settings
        FOR EACH ROW
        EXECUTE FUNCTION public.set_updated_at();
    $trg$;

    EXECUTE $trg$
      DROP TRIGGER IF EXISTS ai_model_references_set_updated_at ON public.ai_model_references;
      CREATE TRIGGER ai_model_references_set_updated_at
        BEFORE UPDATE ON public.ai_model_references
        FOR EACH ROW
        EXECUTE FUNCTION public.set_updated_at();
    $trg$;

    EXECUTE $trg$
      DROP TRIGGER IF EXISTS ai_category_prompts_set_updated_at ON public.ai_category_prompts;
      CREATE TRIGGER ai_category_prompts_set_updated_at
        BEFORE UPDATE ON public.ai_category_prompts
        FOR EACH ROW
        EXECUTE FUNCTION public.set_updated_at();
    $trg$;

    EXECUTE $trg$
      DROP TRIGGER IF EXISTS ai_draft_sessions_set_updated_at ON public.ai_draft_sessions;
      CREATE TRIGGER ai_draft_sessions_set_updated_at
        BEFORE UPDATE ON public.ai_draft_sessions
        FOR EACH ROW
        EXECUTE FUNCTION public.set_updated_at();
    $trg$;

    EXECUTE $trg$
      DROP TRIGGER IF EXISTS ai_generation_jobs_set_updated_at ON public.ai_generation_jobs;
      CREATE TRIGGER ai_generation_jobs_set_updated_at
        BEFORE UPDATE ON public.ai_generation_jobs
        FOR EACH ROW
        EXECUTE FUNCTION public.set_updated_at();
    $trg$;
  END IF;
END
$do$;

--------------------------------------------------------------------------------
-- Row level security
--------------------------------------------------------------------------------
ALTER TABLE public.ai_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_category_prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_draft_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_generation_jobs ENABLE ROW LEVEL SECURITY;

-- ai_settings
DROP POLICY IF EXISTS ai_settings_select ON public.ai_settings;
CREATE POLICY ai_settings_select ON public.ai_settings
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('ai.access')
      OR public.user_has_permission('ai.manage_settings')
      OR public.user_has_permission('settings.manage')
    )
  );

DROP POLICY IF EXISTS ai_settings_insert ON public.ai_settings;
CREATE POLICY ai_settings_insert ON public.ai_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('ai.manage_settings')
      OR public.user_has_permission('settings.manage')
    )
  );

DROP POLICY IF EXISTS ai_settings_update ON public.ai_settings;
CREATE POLICY ai_settings_update ON public.ai_settings
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('ai.manage_settings')
      OR public.user_has_permission('settings.manage')
    )
  )
  WITH CHECK (organization_id = public.current_organization_id());

-- ai_model_references
DROP POLICY IF EXISTS ai_model_references_select ON public.ai_model_references;
CREATE POLICY ai_model_references_select ON public.ai_model_references
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('ai.access')
      OR public.user_has_permission('ai.manage_models')
    )
  );

DROP POLICY IF EXISTS ai_model_references_insert ON public.ai_model_references;
CREATE POLICY ai_model_references_insert ON public.ai_model_references
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('ai.manage_models')
  );

DROP POLICY IF EXISTS ai_model_references_update ON public.ai_model_references;
CREATE POLICY ai_model_references_update ON public.ai_model_references
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('ai.manage_models')
  )
  WITH CHECK (organization_id = public.current_organization_id());

DROP POLICY IF EXISTS ai_model_references_delete ON public.ai_model_references;
CREATE POLICY ai_model_references_delete ON public.ai_model_references
  FOR DELETE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('ai.manage_models')
  );

-- ai_category_prompts
DROP POLICY IF EXISTS ai_category_prompts_select ON public.ai_category_prompts;
CREATE POLICY ai_category_prompts_select ON public.ai_category_prompts
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('ai.access')
      OR public.user_has_permission('ai.manage_prompts')
    )
  );

DROP POLICY IF EXISTS ai_category_prompts_insert ON public.ai_category_prompts;
CREATE POLICY ai_category_prompts_insert ON public.ai_category_prompts
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('ai.manage_prompts')
  );

DROP POLICY IF EXISTS ai_category_prompts_update ON public.ai_category_prompts;
CREATE POLICY ai_category_prompts_update ON public.ai_category_prompts
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('ai.manage_prompts')
  )
  WITH CHECK (organization_id = public.current_organization_id());

DROP POLICY IF EXISTS ai_category_prompts_delete ON public.ai_category_prompts;
CREATE POLICY ai_category_prompts_delete ON public.ai_category_prompts
  FOR DELETE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('ai.manage_prompts')
  );

-- ai_draft_sessions
DROP POLICY IF EXISTS ai_draft_sessions_select ON public.ai_draft_sessions;
CREATE POLICY ai_draft_sessions_select ON public.ai_draft_sessions
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND user_id = auth.uid()
    AND public.user_has_permission('ai.access')
  );

DROP POLICY IF EXISTS ai_draft_sessions_insert ON public.ai_draft_sessions;
CREATE POLICY ai_draft_sessions_insert ON public.ai_draft_sessions
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND user_id = auth.uid()
    AND public.user_has_permission('ai.access')
  );

DROP POLICY IF EXISTS ai_draft_sessions_update ON public.ai_draft_sessions;
CREATE POLICY ai_draft_sessions_update ON public.ai_draft_sessions
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND user_id = auth.uid()
    AND public.user_has_permission('ai.access')
  )
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND user_id = auth.uid()
  );

DROP POLICY IF EXISTS ai_draft_sessions_delete ON public.ai_draft_sessions;
CREATE POLICY ai_draft_sessions_delete ON public.ai_draft_sessions
  FOR DELETE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND user_id = auth.uid()
    AND public.user_has_permission('ai.access')
  );

-- ai_generation_jobs
DROP POLICY IF EXISTS ai_generation_jobs_select ON public.ai_generation_jobs;
CREATE POLICY ai_generation_jobs_select ON public.ai_generation_jobs
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('ai.access')
    AND (
      public.user_has_permission('ai.view_all')
      OR (
        public.user_has_permission('ai.view_own')
        AND created_by = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS ai_generation_jobs_insert ON public.ai_generation_jobs;
CREATE POLICY ai_generation_jobs_insert ON public.ai_generation_jobs
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('ai.generate')
    AND (created_by IS NULL OR created_by = auth.uid())
  );

DROP POLICY IF EXISTS ai_generation_jobs_update ON public.ai_generation_jobs;
CREATE POLICY ai_generation_jobs_update ON public.ai_generation_jobs
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND (
      public.user_has_permission('ai.view_all')
      OR created_by = auth.uid()
    )
  )
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND (
      (created_by = auth.uid() AND public.user_has_permission('ai.generate'))
      OR public.user_has_permission('ai.approve')
      OR public.user_has_permission('ai.publish')
    )
  );

--------------------------------------------------------------------------------
-- Storage: private ai-generated-images bucket (authenticated only)
--------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'ai-generated-images',
  'ai-generated-images',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS ai_generated_images_storage_select ON storage.objects;
CREATE POLICY ai_generated_images_storage_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'ai-generated-images'
    AND (storage.foldername(name))[1] = public.current_organization_id()::text
    AND (
      public.user_has_permission('ai.access')
      OR public.user_has_permission('ai.view_all')
      OR public.user_has_permission('ai.view_own')
    )
  );

DROP POLICY IF EXISTS ai_generated_images_storage_insert ON storage.objects;
CREATE POLICY ai_generated_images_storage_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'ai-generated-images'
    AND (storage.foldername(name))[1] = public.current_organization_id()::text
    AND public.user_has_permission('ai.generate')
  );

DROP POLICY IF EXISTS ai_generated_images_storage_update ON storage.objects;
CREATE POLICY ai_generated_images_storage_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'ai-generated-images'
    AND (storage.foldername(name))[1] = public.current_organization_id()::text
    AND (
      public.user_has_permission('ai.generate')
      OR public.user_has_permission('ai.approve')
      OR public.user_has_permission('ai.publish')
    )
  )
  WITH CHECK (
    bucket_id = 'ai-generated-images'
    AND (storage.foldername(name))[1] = public.current_organization_id()::text
  );

DROP POLICY IF EXISTS ai_generated_images_storage_delete ON storage.objects;
CREATE POLICY ai_generated_images_storage_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'ai-generated-images'
    AND (storage.foldername(name))[1] = public.current_organization_id()::text
    AND (
      public.user_has_permission('ai.manage_settings')
      OR public.user_has_permission('ai.approve')
    )
  );

--------------------------------------------------------------------------------
-- Seed ai_settings for glamourous-by-mahi
--------------------------------------------------------------------------------
/*
  Per-category strategy defaults (use in ai_category_prompts.prompt when linking a category):

  fashion_model:
    Professional female model wearing the exact garment from the source photo.
    Natural South Asian skin tones, modest confident pose, studio or soft lifestyle background.
    Preserve true color, fabric texture, neckline, sleeves, and print. No extra logos or text.

  cosmetics_studio:
    Hero pack shot of the exact product from the source image on a clean studio surface.
    Accurate label typography and cap color, soft diffused light, subtle reflection, minimal props.
    Optional macro texture swatch beside the pack. No competitor brands or misleading claims.

  clean_studio:
    Product centered on a seamless neutral background with grounded shadow.
    Maximum label and silhouette clarity for ecommerce catalog use.
*/
INSERT INTO public.ai_settings (
  organization_id,
  brand_instructions,
  photography_style
)
SELECT
  o.id,
  $brand$
Creative director brief for Glamourous by Mahi (beauty, fashion, lifestyle — Bangladesh).

Global rules:
- Keep the product faithful to the source photo: silhouette, fabric weave, color, logos, and packaging text must stay accurate.
- Premium modern South Asian aesthetic; natural skin tones; retail-appropriate modest styling.
- No watermarks, no competitor brands, no offensive content, no invented claims on cosmetics labels.
- Fashion categories: prefer strategy fashion_model. Cosmetics and skincare: prefer cosmetics_studio. Accessories or neutral SKUs: clean_studio when unsure.

Compose ecommerce-ready vertical heroes suitable for the storefront and paid social catalogs.
$brand$,
  $photo$
Soft diffused studio lighting with gentle falloff; true-to-life color; crisp product edges; light neutral backgrounds unless the category prompt specifies lifestyle context. Default aspect ratio 3:4 for PDP heroes. Avoid heavy filters, oversaturation, or unrealistic skin smoothing.
$photo$
FROM public.organizations o
WHERE o.slug = 'glamourous-by-mahi'
  AND o.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.ai_settings s WHERE s.organization_id = o.id
  );

--------------------------------------------------------------------------------
-- RPCs
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ai_reserve_generation_quota(p_user uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid := public.current_organization_id();
  v_settings public.ai_settings%ROWTYPE;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_org_count int;
  v_user_count int;
BEGIN
  IF v_org IS NULL THEN
    RETURN false;
  END IF;

  IF NOT public.user_has_permission('ai.generate') THEN
    RETURN false;
  END IF;

  SELECT *
  INTO v_settings
  FROM public.ai_settings s
  WHERE s.organization_id = v_org;

  IF NOT FOUND THEN
    v_settings.enabled := true;
    v_settings.daily_org_limit := 100;
    v_settings.daily_user_limit := 20;
  END IF;

  IF NOT COALESCE(v_settings.enabled, true) THEN
    RETURN false;
  END IF;

  v_day_start := date_trunc('day', timezone('Asia/Dhaka', now())) AT TIME ZONE 'Asia/Dhaka';
  v_day_end := v_day_start + interval '1 day';

  SELECT count(*)::int
  INTO v_org_count
  FROM public.ai_generation_jobs j
  WHERE j.organization_id = v_org
    AND j.created_at >= v_day_start
    AND j.created_at < v_day_end
    AND j.status NOT IN ('cancelled', 'rejected', 'failed');

  SELECT count(*)::int
  INTO v_user_count
  FROM public.ai_generation_jobs j
  WHERE j.organization_id = v_org
    AND j.created_by = p_user
    AND j.created_at >= v_day_start
    AND j.created_at < v_day_end
    AND j.status NOT IN ('cancelled', 'rejected', 'failed');

  RETURN v_org_count < COALESCE(v_settings.daily_org_limit, 100)
     AND v_user_count < COALESCE(v_settings.daily_user_limit, 20);
END;
$$;

CREATE OR REPLACE FUNCTION public.ai_get_or_create_settings()
RETURNS public.ai_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org uuid := public.current_organization_id();
  v_row public.ai_settings%ROWTYPE;
BEGIN
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF NOT (
    public.user_has_permission('ai.access')
    OR public.user_has_permission('ai.manage_settings')
    OR public.user_has_permission('settings.manage')
  ) THEN
    RAISE EXCEPTION 'Missing AI settings permission' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_row
  FROM public.ai_settings s
  WHERE s.organization_id = v_org;

  IF FOUND THEN
    RETURN v_row;
  END IF;

  INSERT INTO public.ai_settings (
    organization_id,
    created_by,
    updated_by
  )
  VALUES (
    v_org,
    auth.uid(),
    auth.uid()
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.ai_reserve_generation_quota(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_reserve_generation_quota(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.ai_get_or_create_settings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_get_or_create_settings() TO authenticated;