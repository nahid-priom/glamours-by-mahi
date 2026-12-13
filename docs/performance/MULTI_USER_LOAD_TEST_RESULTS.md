# Multi-User Load Test Results

**Status:** NOT RUN (staging clone unavailable)

## Blocker

Controlled concurrent load against live `vahqinuminrcjpussimn` is **not** approved (active POS / client data risk).

Script prepared: [`load/mahi-read-only.js`](../../load/mahi-read-only.js)

## Concurrent user matrix

| Concurrent Users | p95 | p99 | Error Rate | DB CPU | Status |
| ---: | --- | --- | --- | --- | --- |
| 10 | — | — | — | — | NOT RUN |
| 25 | — | — | — | — | NOT RUN |
| 50 | — | — | — | — | NOT RUN |
| 100 | — | — | — | — | NOT RUN |

## Required to execute

1. Staging Supabase project or DB clone.
2. Service/auth tokens for staging only.
3. No synthetic seed into live Mahi ERP.
