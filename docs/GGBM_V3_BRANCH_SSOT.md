# GGBM V3 — Branch Context SSOT

## Rules

| Concept | Meaning |
|---------|---------|
| `activeBranchId` | Selected filter scope. `null` = explicit **All Branches**. Never silently replaced by `default_branch_id`. |
| `operationalBranchId` | Posting fallback when All Branches is selected (`default_branch_id`). Used only where a concrete branch is required and the surface allows fallback. |
| Persistence | `localStorage` key `glamourous_active_branch`; All Branches stored as `__ALL__`. |

## Consumers

- Header `BranchSwitcher` writes SSOT and `removeQueries` on switch.
- POS uses **`activeBranchId` only** — refuses to sell when All Branches (no silent HQ).
- Dashboard, directories, reports, staff pages filter by `activeBranchId`.
- Unauthorized URL `branch_id` must not stick; resolve names from DB (MTJ = Mirpur Taj Tower).
