# Backup and rollback

## Before bulk writes

1. Confirm Supabase project `vahqinuminrcjpussimn` has PITR / daily backups enabled in dashboard.
2. Record `migration_runs` id and git commit before each import phase.
3. Prefer idempotent upserts (`client_txn_key` / `migration_id_map`) so re-runs do not duplicate.

## Rollback strategy

- **Do not** restore by truncating business tables.
- Soft-delete migration-owned rows by `client_txn_key` prefix (`AMAR-S-%`, `AMAR-R-%`) or `migration_id_map` target ids for the run.
- Preserve non-Amar ERP rows (any row without Amar identity keys).
- Storage: remove only objects under org paths created by Amar image migrator if a run must be undone.

## Forbidden

- `execute_data_reset`
- Dropping RLS
- Force-pushing git history to remove already-tracked export files (report exposure separately; keep `.gitignore` going forward)
