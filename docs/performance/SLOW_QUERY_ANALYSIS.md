# Slow Query Analysis

From `pg_stat_statements` at baseline:

- Sales inserts dominate total time (expected transactional / migration history).
- PostgREST RPC wrappers show means from ~140ms to multi-second for heavy report/dashboard calls.
- Client fetch-all patterns (now removed) were the primary user-facing latency source for reports.

After indexes + RPC reports, re-sample `pg_stat_statements` during UAT to confirm mean RPC times drop for sales/due/product performance workloads.
