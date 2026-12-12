# Amar package exact alignment

**Script:** `scripts/align_amar_packages.mjs`  
**Sources:** `MAHI_ERP_151_LEDGERS_45_SUMMARIES_HOLD(1)/` + `amarsolution_migration_data/` (01–05)

## What it does

1. Ensures system parties `AMAR-S-MISSING` / `AMAR-C-MISSING` named **Missing data in Amar Solutions**
2. Optionally re-runs customer merge (01) and supplier XLSX (151)
3. Upserts **45** summary-only suppliers (`AMAR-S-PEND-{branch}-{row}`) with due; **no invented ledger lines**
4. Cross-checks `05_core_entities` counts (report)
5. Stock sync via `_adjust_inventory` only (no sale/purchase money RPCs)
6. Relinks orphan Amar purchases/sales to MISSING parties; tags `MISSING_AMAR_DATA` (amounts kept)
7. Tags `ITEMS_SOURCE_404` purchases with `MISSING_AMAR_DATA` for UI

## UI

Banner/badge: **Missing data in Amar Solutions** on supplier/customer profiles and purchase detail when notes contain `MISSING_AMAR_DATA`, `ITEMS_SOURCE_404`, or `PENDING_LEDGER_SUMMARY_ONLY`.

## Flags

```bash
node scripts/align_amar_packages.mjs
node scripts/align_amar_packages.mjs --skip-customers --skip-suppliers --use-cached-stock
node scripts/align_amar_packages.mjs --dry-run
```

## Evidence

- `migration/amar-solution/private-reports/align-amar-packages-summary.json`
- `migration/amar-solution/private-reports/align-amar-missing-links.csv`
