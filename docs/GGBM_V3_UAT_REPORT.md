# GGBM V3 — UAT Report

**Status:** IMPLEMENTED — VERIFICATION PENDING

## Automated / read-only checks run

| Check | Result |
|-------|--------|
| Feature branch created | `refactor/ggbm-erp-v3-ssot-mobile` |
| Baseline DB counts captured | `GGBM_V3_DATABASE_AUDIT.md` |
| Per-branch saleable POS eligibility | HQ 793 / BNG 751 / JAM 441 / GP 694 / MTJ 418 variants |
| Migrations 00013/00014 pushed to linked prod | Applied |
| Typecheck (`npm run typecheck`) | Pass (2026-12-13) |

## Manual UAT still required (not marked passed)

- [ ] POS catalogue loads for HQ, BNG, JAM, GP, MTJ with explicit branch selected
- [ ] All Branches does not silently sell on default branch
- [ ] Dashboard Customer/Supplier Due matches directory under same branch
- [ ] Supplier list loads without timeout
- [ ] Ledger opens All Time; PDF/CSV export
- [ ] No production mutating POS/purchase test without approval

## Mutating E2E

Blocked pending explicit authorization on production.
