-- Keep the deployed data-reset RPC compatible with the unified finance table.
-- The reset function records the actor on financial transaction soft-deletes.
ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS updated_by uuid;
