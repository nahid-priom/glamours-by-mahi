# GGBM V3 — Branch Context SSOT

## Rules

| Concept | Meaning |
|---------|---------|
| `activeBranchId` | Selected Amar branch UUID. Header switcher never offers **All Branches**; coerces unset/`__ALL__` to Head Office (or grant fallback). |
| `operationalBranchId` | Same as `activeBranchId`, else `default_branch_id` / HQ. |
| Persistence | `localStorage` key `glamourous_active_branch`. Legacy `__ALL__` is cleared by `BranchSwitcher`. |
| Order / labels | Amar 1–5 from `src/config/amar-branches.ts`: Head Office → Showroom 01–04. IDs: 942/969/1150/1530/1893 → `bbbb…b1`–`bbbb…b5`. |

## Consumers

- Header `BranchSwitcher` writes SSOT and `removeQueries` on switch.
- POS uses **`activeBranchId` only** — requires a concrete Amar branch.
- Dashboard, directories, reports, staff pages filter by `activeBranchId`.
- Unauthorized URL `branch_id` must not stick; resolve labels from Amar SSOT / DB.
