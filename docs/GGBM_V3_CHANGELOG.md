# GGBM V3 — Changelog

## 2026-12-13 — SSOT + mobile stabilization (feature branch)

- Branch SSOT: All Branches persists via `__ALL__` sentinel; no silent `default_branch_id` coalesce.
- POS: server `p_category_id`, distinct error/empty states, categories from catalog RPC.
- Products: available stock prefers valuation saleable available.
- Dashboard: dues branch-scoped with directory; advances exposed; date bar Today | Last Week | Last Month | Custom.
- Suppliers: page-scoped directory cards RPC; dues list no longer swallows errors.
- Ledgers: default All Time; migration note sanitization; PDF print route `/print/parties/:type/:id/ledger`.
- Design tokens aligned in `src/index.css`.
