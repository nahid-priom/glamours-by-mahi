# Query Key Standard

Factory: `src/lib/query/keys.ts`

Rules:

1. Include branch / filter / pagination objects that change the result set.
2. Normalize dates to ISO bounds before keying.
3. Prefer `queryKeys.*` over ad-hoc string arrays for new code.
4. On logout / branch change: remove or invalidate scoped prefixes — never show prior branch money.
5. Do not call bare `queryClient.invalidateQueries()` with no key.
