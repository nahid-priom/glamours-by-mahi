# Dead Code Audit (P10)

Confirmed **not mounted** by `src/app/routes` / `lazy.tsx`:

- `src/services/*.service.ts` (IndexedDB / deprecated)
- `src/features/erp/*` + `ErpRoutes.tsx`
- Legacy `SalesListPage` / `SalesPosPage` / mock dashboard services

**Action this pass:** left in tree to avoid breaking obscure imports/tests. Remove in a dedicated cleanup PR with dependency CI.

Live POS uses repository-based customer select — `CustomerSearchSelect` (services) is only referenced from unrouted `SalesPosPage`.
