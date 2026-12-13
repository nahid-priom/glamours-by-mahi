# RLS Performance Audit

- New report RPCs: `SECURITY DEFINER` + `search_path = public, pg_temp` + `user_has_permission` + optional `user_has_branch_access` when `p_branch_id` set.
- Intentionally avoid per-row `user_has_branch_access` in large aggregates (match `get_profit_loss_report` pattern) after org-scope auth.
- RLS not removed or bypassed.
- Frontend branch selection is not a security boundary.
