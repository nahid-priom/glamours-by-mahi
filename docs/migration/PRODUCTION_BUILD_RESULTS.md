# Production build results

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | **PASS** |
| Lint | `npm run lint` | **PASS** (pre-existing warnings only; no errors) |
| Production build | `npm run build` | **PASS** (`Build integrity passed`) |
| Full UAT suite | `npm run test` / Playwright business UAT | **NOT_RUN** in this execution window (isolated UAT environment / owner window required for POS money flows) |

Logs: `migration/amar-solution/reports/typecheck.log`, `lint.log`, `build.log`
