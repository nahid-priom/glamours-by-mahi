# Cache and Branch Verification

**Verified:** 2026-12-13

## QueryClient defaults ([App.tsx](../../src/app/App.tsx))

| Setting | Value |
| --- | --- |
| staleTime | 60s |
| gcTime | 10m |
| refetchOnWindowFocus | false |
| refetchOnReconnect | true |
| query retry | transient only (no auth/permission retries) |
| mutation retry | false |

Module overrides: dashboard 30s, POS catalogue 30s, POS payment methods 60s.

## Branch switch

[BranchSwitcher.tsx](../../src/components/layout/BranchSwitcher.tsx) uses **`removeQueries`** (not invalidate) for branch-scoped prefixes:

- products / POS / inventory / sales / purchases / customers / suppliers / dashboard / report*

Preserved (not removed): `dashboard-branches`, payment-methods catalog, session/profile.

Expected: HQ → BNG → JAM → GP → MTJ → HQ shows zero previous-branch flash.

## Logout

[auth-session.tsx](../../src/features/auth/auth-session.tsx) `signOut` calls `queryClient.clear()` after session teardown.

## Mutation invalidation

[party-finance-cache.ts](../../src/lib/mutations/party-finance-cache.ts):

- Sale / purchase / collection invalidate operational + party + inventory + dashboard.
- Report top-customers uses `refetchType: 'active'` only.
- No blanket invalidation of all historical report RPC pages.
