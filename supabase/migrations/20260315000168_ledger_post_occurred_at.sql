-- Optional occurred_at on party ledger post helpers (historical backfill / dated imports).
-- Live collect/pay continue to default to now().

DROP FUNCTION IF EXISTS public._post_customer_ledger_entry(uuid, uuid, uuid, text, numeric, numeric, text, uuid, text, uuid, numeric, numeric, boolean);
DROP FUNCTION IF EXISTS public._post_supplier_ledger_entry(uuid, uuid, uuid, text, numeric, numeric, text, uuid, text, uuid, boolean);

CREATE OR REPLACE FUNCTION public._post_customer_ledger_entry(
  p_org_id uuid,
  p_branch_id uuid,
  p_customer_id uuid,
  p_entry_type text,
  p_debit numeric,
  p_credit numeric,
  p_reference_type text,
  p_reference_id uuid,
  p_notes text,
  p_actor uuid,
  p_total_paid_delta numeric DEFAULT 0,
  p_total_spent_delta numeric DEFAULT 0,
  p_skip_party_update boolean DEFAULT false,
  p_occurred_at timestamptz DEFAULT NULL
) RETURNS numeric
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_balance numeric(14, 2);
  v_occurred timestamptz := coalesce(p_occurred_at, timezone('utc', now()));
BEGIN
  IF p_debit < 0 OR p_credit < 0 THEN
    RAISE EXCEPTION 'Ledger debit/credit cannot be negative';
  END IF;
  IF (p_debit > 0 AND p_credit > 0) OR (p_debit = 0 AND p_credit = 0) THEN
    RAISE EXCEPTION 'Ledger entry must have debit OR credit';
  END IF;

  PERFORM 1 FROM public.customers c
  WHERE c.id = p_customer_id
    AND c.organization_id = p_org_id
    AND c.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found';
  END IF;

  IF p_skip_party_update THEN
    SELECT coalesce(sum(cl.debit - cl.credit), 0)
    INTO v_balance
    FROM public.customer_ledger cl
    WHERE cl.customer_id = p_customer_id
      AND cl.deleted_at IS NULL;
    v_balance := v_balance + p_debit - p_credit;
  ELSE
    UPDATE public.customers
    SET current_due = current_due + p_debit - p_credit,
        total_paid = total_paid + coalesce(p_total_paid_delta, 0),
        total_spent = total_spent + coalesce(p_total_spent_delta, 0),
        updated_by = p_actor
    WHERE id = p_customer_id
    RETURNING current_due INTO v_balance;
  END IF;

  INSERT INTO public.customer_ledger (
    organization_id, branch_id, customer_id, entry_type,
    debit, credit, balance_after, reference_type, reference_id,
    notes, occurred_at, created_by, updated_by
  ) VALUES (
    p_org_id, p_branch_id, p_customer_id, p_entry_type,
    p_debit, p_credit, v_balance, p_reference_type, p_reference_id,
    p_notes, v_occurred, p_actor, p_actor
  );

  RETURN v_balance;
END;
$$;

CREATE OR REPLACE FUNCTION public._post_supplier_ledger_entry(
  p_org_id uuid,
  p_branch_id uuid,
  p_supplier_id uuid,
  p_entry_type text,
  p_debit numeric,
  p_credit numeric,
  p_reference_type text,
  p_reference_id uuid,
  p_notes text,
  p_actor uuid,
  p_skip_party_update boolean DEFAULT false,
  p_occurred_at timestamptz DEFAULT NULL
) RETURNS numeric
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_balance numeric(14, 2);
  v_occurred timestamptz := coalesce(p_occurred_at, timezone('utc', now()));
BEGIN
  IF p_debit < 0 OR p_credit < 0 THEN
    RAISE EXCEPTION 'Ledger debit/credit cannot be negative';
  END IF;
  IF (p_debit > 0 AND p_credit > 0) OR (p_debit = 0 AND p_credit = 0) THEN
    RAISE EXCEPTION 'Ledger entry must have debit OR credit';
  END IF;

  PERFORM 1 FROM public.suppliers s
  WHERE s.id = p_supplier_id
    AND s.organization_id = p_org_id
    AND s.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supplier not found';
  END IF;

  IF p_skip_party_update THEN
    SELECT coalesce(sum(sl.debit - sl.credit), 0)
    INTO v_balance
    FROM public.supplier_ledger sl
    WHERE sl.supplier_id = p_supplier_id
      AND sl.deleted_at IS NULL;
    v_balance := v_balance + p_debit - p_credit;
  ELSE
    UPDATE public.suppliers
    SET current_due = current_due + p_debit - p_credit,
        updated_by = p_actor
    WHERE id = p_supplier_id
    RETURNING current_due INTO v_balance;
  END IF;

  INSERT INTO public.supplier_ledger (
    organization_id, branch_id, supplier_id, entry_type,
    debit, credit, balance_after, reference_type, reference_id,
    notes, occurred_at, created_by, updated_by
  ) VALUES (
    p_org_id, p_branch_id, p_supplier_id, p_entry_type,
    p_debit, p_credit, v_balance, p_reference_type, p_reference_id,
    p_notes, v_occurred, p_actor, p_actor
  );

  RETURN v_balance;
END;
$$;

REVOKE ALL ON FUNCTION public._post_customer_ledger_entry(uuid, uuid, uuid, text, numeric, numeric, text, uuid, text, uuid, numeric, numeric, boolean, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public._post_supplier_ledger_entry(uuid, uuid, uuid, text, numeric, numeric, text, uuid, text, uuid, boolean, timestamptz) FROM PUBLIC, anon;
