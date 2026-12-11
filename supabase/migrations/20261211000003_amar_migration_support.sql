-- Private AmarSolution migration support tables (idempotency / checkpoints / errors).
-- Does not alter operational business posting rules.

CREATE TABLE IF NOT EXISTS public.migration_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  source_system text NOT NULL DEFAULT 'amar_solution',
  environment text NOT NULL DEFAULT 'development',
  run_key text NOT NULL,
  status text NOT NULL DEFAULT 'running',
  git_commit text,
  started_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  finished_at timestamptz,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (organization_id, source_system, run_key)
);

CREATE TABLE IF NOT EXISTS public.migration_id_map (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  source_system text NOT NULL DEFAULT 'amar_solution',
  entity_type text NOT NULL,
  source_scope text NOT NULL DEFAULT 'global',
  source_record_id text NOT NULL,
  target_table text NOT NULL,
  target_id uuid NOT NULL,
  payload_sha256 text,
  migration_run_id uuid REFERENCES public.migration_runs (id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (organization_id, source_system, entity_type, source_scope, source_record_id)
);

CREATE INDEX IF NOT EXISTS migration_id_map_target_idx
  ON public.migration_id_map (organization_id, target_table, target_id);

CREATE TABLE IF NOT EXISTS public.migration_checkpoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  source_system text NOT NULL DEFAULT 'amar_solution',
  phase text NOT NULL,
  cursor_key text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (organization_id, source_system, phase, cursor_key)
);

CREATE TABLE IF NOT EXISTS public.migration_errors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  source_system text NOT NULL DEFAULT 'amar_solution',
  migration_run_id uuid REFERENCES public.migration_runs (id),
  phase text NOT NULL,
  entity_type text,
  source_record_id text,
  error_code text,
  message text NOT NULL,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS migration_errors_phase_idx
  ON public.migration_errors (organization_id, phase, created_at DESC);

ALTER TABLE public.migration_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.migration_id_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.migration_checkpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.migration_errors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migration_runs_admin ON public.migration_runs;
CREATE POLICY migration_runs_admin ON public.migration_runs
  FOR ALL TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('settings.manage')
  )
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('settings.manage')
  );

DROP POLICY IF EXISTS migration_id_map_admin ON public.migration_id_map;
CREATE POLICY migration_id_map_admin ON public.migration_id_map
  FOR ALL TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('settings.manage')
  )
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('settings.manage')
  );

DROP POLICY IF EXISTS migration_checkpoints_admin ON public.migration_checkpoints;
CREATE POLICY migration_checkpoints_admin ON public.migration_checkpoints
  FOR ALL TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('settings.manage')
  )
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('settings.manage')
  );

DROP POLICY IF EXISTS migration_errors_admin ON public.migration_errors;
CREATE POLICY migration_errors_admin ON public.migration_errors
  FOR ALL TO authenticated
  USING (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('settings.manage')
  )
  WITH CHECK (
    organization_id = public.current_organization_id()
    AND public.user_has_permission('settings.manage')
  );

REVOKE ALL ON public.migration_runs FROM PUBLIC, anon;
REVOKE ALL ON public.migration_id_map FROM PUBLIC, anon;
REVOKE ALL ON public.migration_checkpoints FROM PUBLIC, anon;
REVOKE ALL ON public.migration_errors FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.migration_runs TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.migration_id_map TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.migration_checkpoints TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.migration_errors TO authenticated, service_role;
