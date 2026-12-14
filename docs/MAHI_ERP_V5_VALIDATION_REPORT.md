# Mahi ERP V5 — Validation Report

**Branch:** `feat/mahi-erp-v5-dashboard`  
**Route:** `/dashboard`  
**Design reference:** `mahi-dashboard-assets/reference/selected-dashboard.webp`

## Paths changed

| Area | Path |
|------|------|
| Audit | `docs/MAHI_ERP_V5_AUDIT_MANIFEST.md` |
| P0 stock | `docs/MAHI_ERP_V5_P0_STOCK_AUDIT.md` |
| Tokens | `src/index.css` (`--dash-*`) |
| Primitives | `MetricCard`, `QuickActionCard`, `DashboardPanel`, `dashboard-quick-actions.ts` |
| Page | `src/features/dashboard/DashboardPage.tsx` (reorder + Today/7/30/Custom) |
| Panels | Alerts, Slow-moving, Variant, Flash, AI Brief; wired Top Selling + Courier |
| Mapper | `dashboard.repository.ts` (net/ops KPIs + key mismatch tolerance) |
| RPC | `supabase/migrations/20261215000020_mahi_erp_v5_dashboard_overview.sql` |
| Quarantine | `dashboard.service.ts` / `dashboard.data.ts` — mock only, not imported by page |

## RPCs

- **Reused/extended:** `get_dashboard_overview(uuid, timestamptz, timestamptz)` — same signature
- **Semantics:** `todaySales` = net (posted − completed returns); collection = `paid_total`; balances as-of; parcels sent = dispatch statuses only
- **Rollback:** re-apply body from `20261213000013_ggbm_v3_dashboard_due_branch_scope.sql`
- **Production apply:** **blocked pending explicit approval**

## Blockers (honest)

| Item | Status |
|------|--------|
| Flash sale ledger tables | Missing → panel shows unavailable (not fake ৳0) |
| POS vs reserved stock | POS checks on-hand qty only — see P0 audit |
| AI Studio text model brief | Deterministic KPI summary; full LLM brief not wired |
| Production migration | Not applied without approval |

## Reconciliation notes (procedure)

For one Amar branch (e.g. HQ) and presets Today / Last 7 / Last 30:

1. Dashboard Net Sales ≈ Σ completed `sales.grand_total` − Σ completed `sale_returns.total` in Asia/Dhaka bounds
2. Collection ≈ Σ `sales.paid_total` same filter
3. Expenses ≈ posted `expense_entries` by `entry_date`
4. Customer/Supplier due ≈ directory `current_due` as-of (branch-scoped parties)

Record actuals after migration is applied to the target environment; do not mark pass without numbers.

## UAT checklist

- [ ] Responsive: 360 / 768 / 1024 / 1440 vs reference composition (Quick actions first)
- [ ] Failed overview shows Retry — never fabricated zeros on error
- [ ] BranchSwitcher remains SSOT (HQ + Showroom 01–04)
- [ ] Quick actions permission-gated
- [ ] Negative stock metric links to inventory negative filter

## Commands run (2026-12-15)

| Command | Result |
|---------|--------|
| `npm run typecheck` | Pass |
| `npm run lint` | Pass (pre-existing warnings only) |
| `npm run build` | Pass (`tsc -b` + vite + integrity) |
| Linked DB apply of `20261215000020_…` | Applied for verification (production still gated) |

## Sample reconciliation (Amar HQ `bbbb…bbb1` · Asia/Dhaka · linked DB)

| Preset | Gross | Returns | Net sales | Collection | Expenses |
|--------|------:|--------:|----------:|-----------:|---------:|
| Today | 0 | 0 | 0 | 0 | 0 |
| Last 7 | 23,828,737.10 | 526,896.59 | 23,301,840.51 | 4,731,957.10 | 0 |
| Last 30 | 23,828,737.10 | 745,074.99 | 23,083,662.11 | 4,731,957.10 | 500 |

Customer due (as-of, branch-scoped parties): **195,375,896.45**

Dashboard `todaySales` must match **Net sales** for the same preset after RPC apply. Screenshots vs `mahi-dashboard-assets/reference/selected-dashboard.webp` at 360/768/1024/1440 remain manual UAT after login.
