-- Customer Website Authentication V2
-- Maps Supabase Auth users ↔ ERP customers without treating ERP profiles as login proof.
-- Email OTP / phone OTP are NOT implemented; historical linking stays pending without OTP.
-- Does not weaken staff/admin auth (no profiles row for storefront customers).

--------------------------------------------------------------------------------
-- Helpers
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public._normalize_bd_phone(p_raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_digits text;
BEGIN
  v_digits := regexp_replace(coalesce(p_raw, ''), '\D', '', 'g');
  IF v_digits = '' THEN
    RETURN NULL;
  END IF;

  IF v_digits LIKE '880%' AND length(v_digits) >= 13 THEN
    v_digits := '0' || substr(v_digits, 4);
  ELSIF v_digits LIKE '88%' AND length(v_digits) >= 12 AND v_digits NOT LIKE '880%' THEN
    v_digits := '0' || substr(v_digits, 3);
  ELSIF length(v_digits) = 10 AND v_digits LIKE '1%' THEN
    v_digits := '0' || v_digits;
  END IF;

  IF v_digits ~ '^01[3-9][0-9]{8}$' THEN
    RETURN v_digits;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public._normalize_bd_phone(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._normalize_bd_phone(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public._normalize_email(p_raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT NULLIF(lower(btrim(coalesce(p_raw, ''))), '');
$$;

REVOKE ALL ON FUNCTION public._normalize_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._normalize_email(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public._storefront_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT id
  FROM public.organizations
  WHERE slug = 'glamourous-by-mahi'
    AND deleted_at IS NULL
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public._storefront_org_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._storefront_org_id() TO anon, authenticated, service_role;

--------------------------------------------------------------------------------
-- Rate limiting (storefront auth abuse protection)
--------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.storefront_auth_rate_limits (
  bucket_key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  hit_count int NOT NULL DEFAULT 0 CHECK (hit_count >= 0)
);

ALTER TABLE public.storefront_auth_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public._storefront_auth_rate_limit(
  p_bucket text,
  p_max_hits int DEFAULT 20,
  p_window_seconds int DEFAULT 60
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_row public.storefront_auth_rate_limits%ROWTYPE;
BEGIN
  INSERT INTO public.storefront_auth_rate_limits (bucket_key, window_started_at, hit_count)
  VALUES (p_bucket, v_now, 1)
  ON CONFLICT (bucket_key) DO UPDATE
    SET
      window_started_at = CASE
        WHEN public.storefront_auth_rate_limits.window_started_at
          <= v_now - make_interval(secs => p_window_seconds)
        THEN v_now
        ELSE public.storefront_auth_rate_limits.window_started_at
      END,
      hit_count = CASE
        WHEN public.storefront_auth_rate_limits.window_started_at
          <= v_now - make_interval(secs => p_window_seconds)
        THEN 1
        ELSE public.storefront_auth_rate_limits.hit_count + 1
      END
  RETURNING * INTO v_row;

  RETURN v_row.hit_count <= p_max_hits;
END;
$$;

REVOKE ALL ON FUNCTION public._storefront_auth_rate_limit(text, int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._storefront_auth_rate_limit(text, int, int) TO service_role;

--------------------------------------------------------------------------------
-- Identity mapping
--------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.customer_auth_accounts (
  auth_user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations (id),
  customer_id uuid REFERENCES public.customers (id),
  pending_historical_customer_id uuid REFERENCES public.customers (id),
  phone_conflict_customer_id uuid REFERENCES public.customers (id),
  email_conflict_customer_id uuid REFERENCES public.customers (id),
  link_status text NOT NULL DEFAULT 'new'
    CHECK (link_status IN ('linked', 'pending_historical', 'new', 'identity_conflict')),
  provisioning_status text NOT NULL DEFAULT 'complete'
    CHECK (provisioning_status IN ('complete', 'incomplete')),
  display_name text NOT NULL,
  phone_normalized text NOT NULL,
  email_normalized text NOT NULL,
  district text,
  address text,
  identity_conflict boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT customer_auth_accounts_email_normalized_lower
    CHECK (email_normalized = lower(email_normalized))
);

CREATE UNIQUE INDEX IF NOT EXISTS customer_auth_accounts_org_phone_uidx
  ON public.customer_auth_accounts (organization_id, phone_normalized);

CREATE UNIQUE INDEX IF NOT EXISTS customer_auth_accounts_org_email_uidx
  ON public.customer_auth_accounts (organization_id, email_normalized);

CREATE INDEX IF NOT EXISTS customer_auth_accounts_customer_id_idx
  ON public.customer_auth_accounts (customer_id)
  WHERE customer_id IS NOT NULL;

CREATE TRIGGER customer_auth_accounts_set_updated_at
  BEFORE UPDATE ON public.customer_auth_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.customer_auth_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS customer_auth_accounts_select_own ON public.customer_auth_accounts;
CREATE POLICY customer_auth_accounts_select_own
  ON public.customer_auth_accounts
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = auth_user_id);

DROP POLICY IF EXISTS customer_auth_accounts_update_own ON public.customer_auth_accounts;
CREATE POLICY customer_auth_accounts_update_own
  ON public.customer_auth_accounts
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = auth_user_id)
  WITH CHECK (
    (SELECT auth.uid()) = auth_user_id
    AND customer_id IS NOT DISTINCT FROM (
      SELECT a.customer_id FROM public.customer_auth_accounts a WHERE a.auth_user_id = auth.uid()
    )
    AND pending_historical_customer_id IS NOT DISTINCT FROM (
      SELECT a.pending_historical_customer_id FROM public.customer_auth_accounts a WHERE a.auth_user_id = auth.uid()
    )
    AND link_status IS NOT DISTINCT FROM (
      SELECT a.link_status FROM public.customer_auth_accounts a WHERE a.auth_user_id = auth.uid()
    )
  );

GRANT SELECT, UPDATE ON public.customer_auth_accounts TO authenticated;
GRANT ALL ON public.customer_auth_accounts TO service_role;

--------------------------------------------------------------------------------
-- Storefront addresses (auth-owned; independent of unverified historical ERP)
--------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.storefront_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id),
  auth_user_id uuid NOT NULL REFERENCES public.customer_auth_accounts (auth_user_id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Other'
    CHECK (label IN ('Home', 'Office', 'Other')),
  full_name text NOT NULL,
  phone text NOT NULL,
  district text,
  area text,
  address text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS storefront_addresses_auth_user_id_idx
  ON public.storefront_addresses (auth_user_id)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS storefront_addresses_one_default_uidx
  ON public.storefront_addresses (auth_user_id)
  WHERE deleted_at IS NULL AND is_default = true;

CREATE TRIGGER storefront_addresses_set_updated_at
  BEFORE UPDATE ON public.storefront_addresses
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.storefront_addresses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS storefront_addresses_select_own ON public.storefront_addresses;
CREATE POLICY storefront_addresses_select_own
  ON public.storefront_addresses FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = auth_user_id AND deleted_at IS NULL);

DROP POLICY IF EXISTS storefront_addresses_insert_own ON public.storefront_addresses;
CREATE POLICY storefront_addresses_insert_own
  ON public.storefront_addresses FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = auth_user_id);

DROP POLICY IF EXISTS storefront_addresses_update_own ON public.storefront_addresses;
CREATE POLICY storefront_addresses_update_own
  ON public.storefront_addresses FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = auth_user_id)
  WITH CHECK ((SELECT auth.uid()) = auth_user_id);

GRANT SELECT, INSERT, UPDATE ON public.storefront_addresses TO authenticated;
GRANT ALL ON public.storefront_addresses TO service_role;

--------------------------------------------------------------------------------
-- Auth-owned wishlist
--------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.customer_wishlist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations (id),
  auth_user_id uuid NOT NULL REFERENCES public.customer_auth_accounts (auth_user_id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products (id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT customer_wishlist_items_auth_product_uidx UNIQUE (auth_user_id, product_id)
);

CREATE INDEX IF NOT EXISTS customer_wishlist_items_auth_user_id_idx
  ON public.customer_wishlist_items (auth_user_id);

ALTER TABLE public.customer_wishlist_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS customer_wishlist_items_select_own ON public.customer_wishlist_items;
CREATE POLICY customer_wishlist_items_select_own
  ON public.customer_wishlist_items FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = auth_user_id);

DROP POLICY IF EXISTS customer_wishlist_items_insert_own ON public.customer_wishlist_items;
CREATE POLICY customer_wishlist_items_insert_own
  ON public.customer_wishlist_items FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = auth_user_id);

DROP POLICY IF EXISTS customer_wishlist_items_delete_own ON public.customer_wishlist_items;
CREATE POLICY customer_wishlist_items_delete_own
  ON public.customer_wishlist_items FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = auth_user_id);

GRANT SELECT, INSERT, DELETE ON public.customer_wishlist_items TO authenticated;
GRANT ALL ON public.customer_wishlist_items TO service_role;

--------------------------------------------------------------------------------
-- Sales ownership for website accounts
--------------------------------------------------------------------------------

ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS website_auth_user_id uuid REFERENCES auth.users (id);

CREATE INDEX IF NOT EXISTS sales_website_auth_user_id_idx
  ON public.sales (website_auth_user_id)
  WHERE website_auth_user_id IS NOT NULL AND deleted_at IS NULL;

--------------------------------------------------------------------------------
-- Lookup: website auth account existence only (no ERP PII)
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.storefront_lookup_auth_account(p_identifier text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org uuid := public._storefront_org_id();
  v_raw text := btrim(coalesce(p_identifier, ''));
  v_phone text;
  v_email text;
  v_exists boolean := false;
  v_kind text;
  v_ip text := coalesce(current_setting('request.headers', true)::jsonb->>'x-forwarded-for', 'unknown');
BEGIN
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Storefront organization not configured';
  END IF;

  IF NOT public._storefront_auth_rate_limit('lookup:' || left(v_ip, 64), 30, 60) THEN
    RAISE EXCEPTION 'Too many attempts. Please try again later.';
  END IF;

  IF v_raw = '' THEN
    RAISE EXCEPTION 'Phone number or email is required';
  END IF;

  v_phone := public._normalize_bd_phone(v_raw);
  v_email := public._normalize_email(v_raw);

  IF v_phone IS NOT NULL THEN
    v_kind := 'phone';
    SELECT EXISTS (
      SELECT 1
      FROM public.customer_auth_accounts a
      WHERE a.organization_id = v_org
        AND a.phone_normalized = v_phone
    ) INTO v_exists;
  ELSIF v_email IS NOT NULL AND position('@' in v_raw) > 1 THEN
    v_kind := 'email';
    SELECT EXISTS (
      SELECT 1
      FROM public.customer_auth_accounts a
      WHERE a.organization_id = v_org
        AND a.email_normalized = v_email
    ) INTO v_exists;
  ELSE
    RAISE EXCEPTION 'Enter a valid Bangladesh phone number or email address';
  END IF;

  -- Intentionally no ERP names, IDs, or order data.
  RETURN jsonb_build_object(
    'has_account', v_exists,
    'identifier_kind', v_kind
  );
END;
$$;

REVOKE ALL ON FUNCTION public.storefront_lookup_auth_account(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.storefront_lookup_auth_account(text) TO anon, authenticated, service_role;

--------------------------------------------------------------------------------
-- Resolve login email for password sign-in (after account exists)
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.resolve_customer_login_email(p_identifier text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org uuid := public._storefront_org_id();
  v_raw text := btrim(coalesce(p_identifier, ''));
  v_phone text := public._normalize_bd_phone(v_raw);
  v_email text := public._normalize_email(v_raw);
  v_found text;
  v_ip text := coalesce(current_setting('request.headers', true)::jsonb->>'x-forwarded-for', 'unknown');
BEGIN
  IF v_org IS NULL THEN
    RETURN NULL;
  END IF;

  IF NOT public._storefront_auth_rate_limit('resolve:' || left(v_ip, 64), 30, 60) THEN
    RAISE EXCEPTION 'Too many attempts. Please try again later.';
  END IF;

  IF v_phone IS NOT NULL THEN
    SELECT a.email_normalized INTO v_found
    FROM public.customer_auth_accounts a
    WHERE a.organization_id = v_org
      AND a.phone_normalized = v_phone
    LIMIT 1;
  ELSIF v_email IS NOT NULL AND position('@' in v_raw) > 1 THEN
    SELECT a.email_normalized INTO v_found
    FROM public.customer_auth_accounts a
    WHERE a.organization_id = v_org
      AND a.email_normalized = v_email
    LIMIT 1;
  END IF;

  RETURN v_found;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_customer_login_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_customer_login_email(text) TO anon, authenticated, service_role;

--------------------------------------------------------------------------------
-- Provision / resume storefront account after Auth user creation
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.provision_storefront_customer_account(
  p_auth_user_id uuid,
  p_display_name text,
  p_phone text,
  p_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org uuid := public._storefront_org_id();
  v_branch uuid;
  v_name text := NULLIF(btrim(coalesce(p_display_name, '')), '');
  v_phone text := public._normalize_bd_phone(p_phone);
  v_email text := public._normalize_email(p_email);
  v_existing public.customer_auth_accounts%ROWTYPE;
  v_phone_customer uuid;
  v_email_customer uuid;
  v_customer_id uuid;
  v_pending uuid;
  v_link_status text;
  v_conflict boolean := false;
BEGIN
  IF p_auth_user_id IS NULL THEN
    RAISE EXCEPTION 'auth_user_id required';
  END IF;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Storefront organization not configured';
  END IF;
  IF v_name IS NULL OR length(v_name) < 2 THEN
    RAISE EXCEPTION 'Username is required';
  END IF;
  IF v_phone IS NULL THEN
    RAISE EXCEPTION 'Valid Bangladesh phone number is required';
  END IF;
  IF v_email IS NULL OR position('@' in v_email) < 2 THEN
    RAISE EXCEPTION 'Valid email is required';
  END IF;

  -- Never allow staff Auth users to become storefront customers via this path.
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_auth_user_id AND p.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Staff accounts cannot register as website customers';
  END IF;

  SELECT * INTO v_existing
  FROM public.customer_auth_accounts a
  WHERE a.auth_user_id = p_auth_user_id
  FOR UPDATE;

  IF FOUND AND v_existing.provisioning_status = 'complete' THEN
    RETURN jsonb_build_object(
      'auth_user_id', v_existing.auth_user_id,
      'customer_id', v_existing.customer_id,
      'link_status', v_existing.link_status,
      'provisioning_status', v_existing.provisioning_status,
      'resumed', true
    );
  END IF;

  -- Duplicate website identity checks (other auth users)
  IF EXISTS (
    SELECT 1 FROM public.customer_auth_accounts a
    WHERE a.organization_id = v_org
      AND a.phone_normalized = v_phone
      AND a.auth_user_id IS DISTINCT FROM p_auth_user_id
  ) THEN
    RAISE EXCEPTION 'A website account already exists for this phone number';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.customer_auth_accounts a
    WHERE a.organization_id = v_org
      AND a.email_normalized = v_email
      AND a.auth_user_id IS DISTINCT FROM p_auth_user_id
  ) THEN
    RAISE EXCEPTION 'A website account already exists for this email address';
  END IF;

  SELECT b.id INTO v_branch
  FROM public.branches b
  WHERE b.organization_id = v_org
    AND b.deleted_at IS NULL
    AND b.is_active = true
  ORDER BY b.is_central DESC, b.created_at ASC
  LIMIT 1;

  -- ERP matches by normalized phone digits / case-insensitive email (no auto-merge)
  SELECT c.id INTO v_phone_customer
  FROM public.customers c
  WHERE c.organization_id = v_org
    AND c.deleted_at IS NULL
    AND public._normalize_bd_phone(c.phone) = v_phone
  ORDER BY c.created_at ASC
  LIMIT 1;

  SELECT c.id INTO v_email_customer
  FROM public.customers c
  WHERE c.organization_id = v_org
    AND c.deleted_at IS NULL
    AND public._normalize_email(c.email) = v_email
  ORDER BY c.created_at ASC
  LIMIT 1;

  IF v_phone_customer IS NOT NULL
     AND v_email_customer IS NOT NULL
     AND v_phone_customer IS DISTINCT FROM v_email_customer THEN
    v_conflict := true;
    v_link_status := 'identity_conflict';
    v_customer_id := NULL;
    v_pending := NULL;
  ELSIF v_phone_customer IS NOT NULL OR v_email_customer IS NOT NULL THEN
    -- Existing ERP customer without verified ownership (OTP unavailable) → pending link
    v_link_status := 'pending_historical';
    v_customer_id := NULL;
    v_pending := coalesce(v_phone_customer, v_email_customer);
  ELSE
    -- Completely new customer
    INSERT INTO public.customers (
      organization_id, branch_id, name, phone, email, preferred_channel, status
    ) VALUES (
      v_org, v_branch, v_name, v_phone, v_email, 'ecommerce', 'active'
    )
    RETURNING id INTO v_customer_id;
    v_link_status := 'linked';
    v_pending := NULL;
  END IF;

  INSERT INTO public.customer_auth_accounts (
    auth_user_id, organization_id, customer_id, pending_historical_customer_id,
    phone_conflict_customer_id, email_conflict_customer_id,
    link_status, provisioning_status, display_name, phone_normalized, email_normalized,
    identity_conflict
  ) VALUES (
    p_auth_user_id, v_org, v_customer_id, v_pending,
    CASE WHEN v_conflict THEN v_phone_customer ELSE NULL END,
    CASE WHEN v_conflict THEN v_email_customer ELSE NULL END,
    v_link_status, 'complete', v_name, v_phone, v_email,
    v_conflict
  )
  ON CONFLICT (auth_user_id) DO UPDATE
    SET
      customer_id = coalesce(public.customer_auth_accounts.customer_id, EXCLUDED.customer_id),
      pending_historical_customer_id = coalesce(
        public.customer_auth_accounts.pending_historical_customer_id,
        EXCLUDED.pending_historical_customer_id
      ),
      phone_conflict_customer_id = EXCLUDED.phone_conflict_customer_id,
      email_conflict_customer_id = EXCLUDED.email_conflict_customer_id,
      link_status = EXCLUDED.link_status,
      provisioning_status = 'complete',
      display_name = EXCLUDED.display_name,
      phone_normalized = EXCLUDED.phone_normalized,
      email_normalized = EXCLUDED.email_normalized,
      identity_conflict = EXCLUDED.identity_conflict,
      updated_at = timezone('utc', now());

  RETURN jsonb_build_object(
    'auth_user_id', p_auth_user_id,
    'customer_id', v_customer_id,
    'pending_historical_customer_id', v_pending,
    'link_status', v_link_status,
    'provisioning_status', 'complete',
    'identity_conflict', v_conflict,
    'resumed', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.provision_storefront_customer_account(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.provision_storefront_customer_account(uuid, text, text, text) TO service_role;

-- Authenticated resume for incomplete provisioning (Scenario E)
CREATE OR REPLACE FUNCTION public.resume_my_storefront_provisioning()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.customer_auth_accounts%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_row
  FROM public.customer_auth_accounts a
  WHERE a.auth_user_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Website account not found';
  END IF;

  IF v_row.provisioning_status = 'complete' THEN
    RETURN public.get_my_storefront_account();
  END IF;

  RETURN public.provision_storefront_customer_account(
    v_uid,
    v_row.display_name,
    v_row.phone_normalized,
    v_row.email_normalized
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resume_my_storefront_provisioning() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resume_my_storefront_provisioning() TO authenticated;

--------------------------------------------------------------------------------
-- Authenticated self-service RPCs
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_my_storefront_account()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.customer_auth_accounts%ROWTYPE;
  v_code text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_row
  FROM public.customer_auth_accounts a
  WHERE a.auth_user_id = v_uid;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_row.customer_id IS NOT NULL THEN
    SELECT c.barcode INTO v_code
    FROM public.customers c
    WHERE c.id = v_row.customer_id;
  END IF;

  RETURN jsonb_build_object(
    'auth_user_id', v_row.auth_user_id,
    'customer_id', v_row.customer_id,
    'customer_code', v_code,
    'link_status', v_row.link_status,
    'provisioning_status', v_row.provisioning_status,
    'identity_conflict', v_row.identity_conflict,
    'display_name', v_row.display_name,
    'phone', v_row.phone_normalized,
    'email', v_row.email_normalized,
    'district', v_row.district,
    'address', v_row.address,
    'historical_orders_visible', v_row.link_status = 'linked'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_storefront_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_storefront_account() TO authenticated;

CREATE OR REPLACE FUNCTION public.update_my_storefront_profile(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.customer_auth_accounts%ROWTYPE;
  v_name text := NULLIF(btrim(coalesce(payload->>'display_name', payload->>'name', '')), '');
  v_district text := NULLIF(btrim(coalesce(payload->>'district', '')), '');
  v_address text := NULLIF(btrim(coalesce(payload->>'address', '')), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_row
  FROM public.customer_auth_accounts a
  WHERE a.auth_user_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Website account not found';
  END IF;

  -- Phone/email identity changes require stronger re-auth; blocked in this version.
  IF payload ? 'phone' OR payload ? 'email' THEN
    IF public._normalize_bd_phone(payload->>'phone') IS DISTINCT FROM v_row.phone_normalized
       OR public._normalize_email(payload->>'email') IS DISTINCT FROM v_row.email_normalized THEN
      RAISE EXCEPTION 'Phone or email changes require additional verification and are not available yet';
    END IF;
  END IF;

  UPDATE public.customer_auth_accounts
  SET
    display_name = coalesce(v_name, display_name),
    district = coalesce(v_district, district),
    address = coalesce(v_address, address),
    updated_at = timezone('utc', now())
  WHERE auth_user_id = v_uid
  RETURNING * INTO v_row;

  -- Sync ERP only when ownership is verified (linked). Never overwrite pending historical.
  IF v_row.link_status = 'linked' AND v_row.customer_id IS NOT NULL THEN
    UPDATE public.customers
    SET
      name = v_row.display_name,
      district = coalesce(v_row.district, district),
      address = coalesce(v_row.address, address),
      updated_at = timezone('utc', now())
    WHERE id = v_row.customer_id
      AND deleted_at IS NULL;
  END IF;

  RETURN public.get_my_storefront_account();
END;
$$;

REVOKE ALL ON FUNCTION public.update_my_storefront_profile(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_my_storefront_profile(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_storefront_orders()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_acct public.customer_auth_accounts%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_acct
  FROM public.customer_auth_accounts a
  WHERE a.auth_user_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Website account not found';
  END IF;

  RETURN coalesce((
    SELECT jsonb_agg(row_to_json(x)::jsonb ORDER BY x.created_at DESC)
    FROM (
      SELECT
        s.id,
        s.invoice_no,
        s.status,
        s.fulfilment_status,
        s.payment_status,
        s.grand_total,
        s.due_total,
        s.discount,
        s.shipping,
        s.delivery_address,
        s.delivery_district,
        s.created_at,
        s.completed_at,
        s.channel,
        s.order_source,
        (
          SELECT coalesce(jsonb_agg(jsonb_build_object(
            'sale_item_id', si.id,
            'variant_id', si.variant_id,
            'qty', si.qty,
            'unit_price', si.unit_price,
            'line_total', si.line_total,
            'product_name', p.name,
            'image_url', (
              SELECT pi.storage_path
              FROM public.product_images pi
              WHERE pi.product_id = p.id
                AND pi.deleted_at IS NULL
              ORDER BY pi.sort_order NULLS LAST, pi.created_at
              LIMIT 1
            )
          )), '[]'::jsonb)
          FROM public.sale_items si
          JOIN public.product_variants pv ON pv.id = si.variant_id
          JOIN public.products p ON p.id = pv.product_id
          WHERE si.sale_id = s.id
            AND si.deleted_at IS NULL
        ) AS items
      FROM public.sales s
      WHERE s.deleted_at IS NULL
        AND coalesce(s.channel, '') IN ('ecommerce', 'online', 'moderator')
        AND (
          s.website_auth_user_id = v_uid
          OR (
            v_acct.link_status = 'linked'
            AND v_acct.customer_id IS NOT NULL
            AND s.customer_id = v_acct.customer_id
          )
        )
      ORDER BY s.created_at DESC
      LIMIT 100
    ) x
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_storefront_orders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_storefront_orders() TO authenticated;

--------------------------------------------------------------------------------
-- Patch place_online_order: auth ownership + no PII overwrite on pending links
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.place_online_order(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_org public.organizations%ROWTYPE;
  v_branch_id uuid;
  v_client_txn_key text;
  v_phone text;
  v_name text;
  v_email text;
  v_address text;
  v_district text;
  v_notes text;
  v_shipping numeric(14, 2);
  v_customer_id uuid;
  v_existing public.sales%ROWTYPE;
  v_sale_id uuid;
  v_invoice_no text;
  v_item jsonb;
  v_variant public.product_variants%ROWTYPE;
  v_qty numeric(14, 3);
  v_unit_price numeric(14, 2);
  v_line_total numeric(14, 2);
  v_subtotal numeric(14, 2) := 0;
  v_grand_total numeric(14, 2);
  v_location_id uuid;
  v_sale_item_id uuid;
  v_expires_at timestamptz;
  v_profile_id uuid;
  v_actor uuid;
  v_website_auth uuid := auth.uid();
  v_acct public.customer_auth_accounts%ROWTYPE;
  v_can_update_customer boolean := true;
BEGIN
  v_client_txn_key := NULLIF(btrim(payload->>'client_txn_key'), '');
  IF v_client_txn_key IS NULL THEN
    RAISE EXCEPTION 'client_txn_key is required';
  END IF;

  SELECT * INTO v_org
  FROM public.organizations o
  WHERE o.slug = NULLIF(btrim(coalesce(payload->>'organization_slug', payload->>'org_slug')), '')
    AND o.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization not found';
  END IF;

  SELECT b.id INTO v_branch_id
  FROM public.branches b
  WHERE b.organization_id = v_org.id
    AND b.deleted_at IS NULL
    AND b.is_active = true
  ORDER BY b.is_central DESC, b.created_at ASC
  LIMIT 1;

  IF v_branch_id IS NULL THEN
    RAISE EXCEPTION 'No active branch for organization';
  END IF;

  v_phone := public._normalize_bd_phone(coalesce(payload->>'phone', ''));
  IF v_phone IS NULL THEN
    -- fallback to legacy digit strip for non-BD edge cases already in flight
    v_phone := regexp_replace(coalesce(payload->>'phone', ''), '[^0-9+]', '', 'g');
    IF v_phone ~ '01[3-9][0-9]{8}$' THEN
      v_phone := substring(v_phone from length(v_phone) - 10);
    END IF;
  END IF;
  IF v_phone IS NULL OR length(regexp_replace(v_phone, '\D', '', 'g')) < 10 THEN
    RAISE EXCEPTION 'Valid customer phone is required';
  END IF;

  v_name := NULLIF(btrim(coalesce(payload->>'customer_name', '')), '');
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'customer_name is required';
  END IF;
  v_email := public._normalize_email(coalesce(payload->>'email', ''));
  v_address := NULLIF(btrim(coalesce(payload->>'address', payload->>'delivery_address', '')), '');
  v_district := NULLIF(btrim(coalesce(payload->>'district', '')), '');
  v_notes := NULLIF(btrim(coalesce(payload->>'notes', payload->>'note', '')), '');
  v_shipping := coalesce((payload->>'shipping')::numeric, 0);
  IF v_shipping < 0 THEN RAISE EXCEPTION 'shipping cannot be negative'; END IF;

  IF jsonb_typeof(payload->'items') IS DISTINCT FROM 'array'
     OR jsonb_array_length(payload->'items') < 1 THEN
    RAISE EXCEPTION 'At least one item is required';
  END IF;

  SELECT * INTO v_existing
  FROM public.sales s
  WHERE s.organization_id = v_org.id
    AND s.client_txn_key = v_client_txn_key
    AND s.deleted_at IS NULL
  FOR UPDATE;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'sale_id', v_existing.id,
      'invoice_no', v_existing.invoice_no,
      'customer_id', v_existing.customer_id,
      'grand_total', v_existing.grand_total,
      'due_total', v_existing.due_total,
      'shipping', v_existing.shipping,
      'public_share_token', v_existing.public_share_token,
      'fulfilment_status', v_existing.fulfilment_status,
      'idempotent', true
    );
  END IF;

  BEGIN
    SELECT p.id INTO v_profile_id
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.organization_id = v_org.id
      AND p.deleted_at IS NULL
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_profile_id := NULL;
  END;
  v_actor := v_profile_id;

  IF v_website_auth IS NOT NULL THEN
    SELECT * INTO v_acct
    FROM public.customer_auth_accounts a
    WHERE a.auth_user_id = v_website_auth
      AND a.organization_id = v_org.id;
  END IF;

  IF v_acct.auth_user_id IS NOT NULL AND v_acct.link_status = 'linked' AND v_acct.customer_id IS NOT NULL THEN
    v_customer_id := v_acct.customer_id;
    v_can_update_customer := true;
  ELSE
    SELECT c.id INTO v_customer_id
    FROM public.customers c
    WHERE c.organization_id = v_org.id
      AND c.deleted_at IS NULL
      AND (
        c.phone = v_phone
        OR public._normalize_bd_phone(c.phone) = public._normalize_bd_phone(v_phone)
      )
    LIMIT 1;

    -- Pending / conflict website accounts must not overwrite historical ERP PII
    IF v_acct.auth_user_id IS NOT NULL
       AND v_acct.link_status IN ('pending_historical', 'identity_conflict') THEN
      v_can_update_customer := false;
    END IF;
  END IF;

  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (
      organization_id, branch_id, name, phone, email, address, district,
      preferred_channel, status, created_by, updated_by
    ) VALUES (
      v_org.id, v_branch_id, v_name, v_phone, v_email, v_address, v_district,
      'ecommerce', 'active', v_actor, v_actor
    )
    RETURNING id INTO v_customer_id;

    IF v_acct.auth_user_id IS NOT NULL AND v_acct.customer_id IS NULL AND v_acct.link_status = 'new' THEN
      UPDATE public.customer_auth_accounts
      SET customer_id = v_customer_id, link_status = 'linked', updated_at = timezone('utc', now())
      WHERE auth_user_id = v_website_auth;
    END IF;
  ELSIF v_can_update_customer THEN
    UPDATE public.customers
    SET name = coalesce(NULLIF(name, ''), v_name),
        email = coalesce(v_email, email),
        address = coalesce(v_address, address),
        district = coalesce(v_district, district),
        updated_by = v_actor
    WHERE id = v_customer_id;
  END IF;

  v_location_id := public._saleable_location(v_org.id, v_branch_id);
  IF v_location_id IS NULL THEN
    RAISE EXCEPTION 'No saleable stock location for branch';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(payload->'items')
  LOOP
    v_qty := coalesce((v_item->>'qty')::numeric, (v_item->>'quantity')::numeric);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid item qty';
    END IF;

    SELECT * INTO v_variant
    FROM public.product_variants pv
    WHERE pv.id = (v_item->>'variant_id')::uuid
      AND pv.organization_id = v_org.id
      AND pv.deleted_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Variant not found: %', v_item->>'variant_id';
    END IF;

    v_unit_price := v_variant.selling_price;
    v_line_total := round(v_qty * v_unit_price, 2);
    v_subtotal := v_subtotal + v_line_total;
  END LOOP;

  v_grand_total := round(v_subtotal + v_shipping, 2);
  v_expires_at := timezone('utc', now()) + interval '48 hours';
  v_invoice_no := public.next_online_order_invoice(v_org.id);

  INSERT INTO public.sales (
    organization_id, branch_id, invoice_no, customer_id,
    status, payment_status, channel,
    subtotal, discount, tax, shipping, grand_total,
    paid_total, due_total, change_amount, client_txn_key,
    fulfilment_status, delivery_address, delivery_district,
    reservation_expires_at, note, created_by, updated_by,
    website_auth_user_id
  ) VALUES (
    v_org.id, v_branch_id, v_invoice_no, v_customer_id,
    'draft', 'unpaid', 'ecommerce',
    v_subtotal, 0, 0, v_shipping, v_grand_total,
    0, v_grand_total, 0, v_client_txn_key,
    'new', v_address, v_district,
    v_expires_at, v_notes, v_actor, v_actor,
    CASE WHEN v_acct.auth_user_id IS NOT NULL THEN v_website_auth ELSE NULL END
  )
  RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(payload->'items')
  LOOP
    v_qty := coalesce((v_item->>'qty')::numeric, (v_item->>'quantity')::numeric);

    SELECT * INTO v_variant
    FROM public.product_variants pv
    WHERE pv.id = (v_item->>'variant_id')::uuid;

    v_unit_price := v_variant.selling_price;
    v_line_total := round(v_qty * v_unit_price, 2);

    INSERT INTO public.sale_items (
      organization_id, sale_id, variant_id, qty, unit_price,
      line_discount, line_total, created_by, updated_by
    ) VALUES (
      v_org.id, v_sale_id, v_variant.id, v_qty, v_unit_price,
      0, v_line_total, v_actor, v_actor
    )
    RETURNING id INTO v_sale_item_id;

    PERFORM public._reserve_inventory(
      v_org.id, v_branch_id, v_variant.id, v_location_id, v_qty,
      v_sale_id, v_sale_item_id, v_actor, v_expires_at,
      v_client_txn_key || ':' || v_variant.id::text
    );
  END LOOP;

  PERFORM public.write_audit_log(
    v_org.id, v_branch_id, v_actor,
    'online_order.place', 'sale', v_sale_id,
    NULL,
    jsonb_build_object(
      'invoice_no', v_invoice_no,
      'grand_total', v_grand_total,
      'client_txn_key', v_client_txn_key,
      'reserved', true,
      'website_auth_user_id', v_website_auth
    ),
    v_notes,
    jsonb_build_object('source', 'place_online_order')
  );

  RETURN jsonb_build_object(
    'sale_id', v_sale_id,
    'invoice_no', v_invoice_no,
    'customer_id', v_customer_id,
    'grand_total', v_grand_total,
    'due_total', v_grand_total,
    'shipping', v_shipping,
    'public_share_token', (
      SELECT public_share_token FROM public.sales WHERE id = v_sale_id
    ),
    'fulfilment_status', 'new',
    'idempotent', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.place_online_order(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_online_order(jsonb) TO anon, authenticated, service_role;

--------------------------------------------------------------------------------
-- Address + wishlist helpers (avoid relying on organizations RLS for customers)
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.list_my_storefront_addresses()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.customer_auth_accounts WHERE auth_user_id = v_uid) THEN
    RAISE EXCEPTION 'Website account not found';
  END IF;

  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'id', a.id,
      'fullName', a.full_name,
      'phone', a.phone,
      'district', a.district,
      'area', a.area,
      'address', a.address,
      'label', a.label,
      'isDefault', a.is_default
    ) ORDER BY a.is_default DESC, a.created_at ASC)
    FROM public.storefront_addresses a
    WHERE a.auth_user_id = v_uid
      AND a.deleted_at IS NULL
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.list_my_storefront_addresses() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_my_storefront_addresses() TO authenticated;

CREATE OR REPLACE FUNCTION public.upsert_my_storefront_address(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org uuid := public._storefront_org_id();
  v_id uuid := NULLIF(payload->>'id', '')::uuid;
  v_default boolean := coalesce((payload->>'isDefault')::boolean, false);
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.customer_auth_accounts WHERE auth_user_id = v_uid) THEN
    RAISE EXCEPTION 'Website account not found';
  END IF;
  IF v_org IS NULL THEN RAISE EXCEPTION 'Storefront organization not configured'; END IF;

  IF v_default THEN
    UPDATE public.storefront_addresses
    SET is_default = false
    WHERE auth_user_id = v_uid AND deleted_at IS NULL;
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO public.storefront_addresses (
      organization_id, auth_user_id, label, full_name, phone, district, area, address, is_default
    ) VALUES (
      v_org, v_uid,
      coalesce(NULLIF(payload->>'label', ''), 'Other'),
      NULLIF(btrim(payload->>'fullName'), ''),
      NULLIF(btrim(payload->>'phone'), ''),
      NULLIF(btrim(payload->>'district'), ''),
      NULLIF(btrim(payload->>'area'), ''),
      NULLIF(btrim(payload->>'address'), ''),
      v_default
    )
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.storefront_addresses
    SET
      label = coalesce(NULLIF(payload->>'label', ''), label),
      full_name = coalesce(NULLIF(btrim(payload->>'fullName'), ''), full_name),
      phone = coalesce(NULLIF(btrim(payload->>'phone'), ''), phone),
      district = coalesce(NULLIF(btrim(payload->>'district'), ''), district),
      area = coalesce(NULLIF(btrim(payload->>'area'), ''), area),
      address = coalesce(NULLIF(btrim(payload->>'address'), ''), address),
      is_default = CASE WHEN payload ? 'isDefault' THEN v_default ELSE is_default END,
      updated_at = timezone('utc', now())
    WHERE id = v_id AND auth_user_id = v_uid AND deleted_at IS NULL;
  END IF;

  RETURN public.list_my_storefront_addresses();
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_my_storefront_address(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_my_storefront_address(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_my_storefront_address(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  UPDATE public.storefront_addresses
  SET deleted_at = timezone('utc', now())
  WHERE id = p_id AND auth_user_id = v_uid AND deleted_at IS NULL;

  -- Ensure a default remains
  IF NOT EXISTS (
    SELECT 1 FROM public.storefront_addresses
    WHERE auth_user_id = v_uid AND deleted_at IS NULL AND is_default
  ) THEN
    UPDATE public.storefront_addresses
    SET is_default = true
    WHERE id = (
      SELECT id FROM public.storefront_addresses
      WHERE auth_user_id = v_uid AND deleted_at IS NULL
      ORDER BY created_at ASC
      LIMIT 1
    );
  END IF;

  RETURN public.list_my_storefront_addresses();
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_storefront_address(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_my_storefront_address(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_my_wishlist_product_ids()
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  RETURN coalesce(ARRAY(
    SELECT w.product_id
    FROM public.customer_wishlist_items w
    WHERE w.auth_user_id = v_uid
  ), ARRAY[]::uuid[]);
END;
$$;

REVOKE ALL ON FUNCTION public.list_my_wishlist_product_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_my_wishlist_product_ids() TO authenticated;

CREATE OR REPLACE FUNCTION public.add_my_wishlist_product(p_product_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org uuid := public._storefront_org_id();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.customer_auth_accounts WHERE auth_user_id = v_uid) THEN
    RAISE EXCEPTION 'Website account not found';
  END IF;
  INSERT INTO public.customer_wishlist_items (organization_id, auth_user_id, product_id)
  VALUES (v_org, v_uid, p_product_id)
  ON CONFLICT (auth_user_id, product_id) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.add_my_wishlist_product(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_my_wishlist_product(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_my_wishlist_product(p_product_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  DELETE FROM public.customer_wishlist_items
  WHERE auth_user_id = v_uid AND product_id = p_product_id;
END;
$$;

REVOKE ALL ON FUNCTION public.remove_my_wishlist_product(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.remove_my_wishlist_product(uuid) TO authenticated;
