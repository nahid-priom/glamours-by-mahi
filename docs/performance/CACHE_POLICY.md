# Cache Policy

Global QueryClient (`src/app/App.tsx`):

- `staleTime`: 60s default
- `gcTime`: 10 minutes
- `refetchOnWindowFocus`: false
- `retry`: transient only (`shouldRetryQuery`)
- Mutations: `retry: false`

| Domain | staleTime |
|--------|-----------|
| Dashboard overview | 30s |
| POS catalogue / payment methods | 30–60s |
| Branches / categories | 60s+ |
| Inventory operational | short; invalidate on stock mutations |

## Branch switch

`BranchSwitcher` uses `removeQueries` for branch-scoped prefixes so previous-branch financial/stock data cannot flash under the new branch.
