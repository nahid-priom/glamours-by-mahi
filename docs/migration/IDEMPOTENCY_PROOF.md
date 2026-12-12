# Idempotency proof (finalize run)

Controlled second runs (no concurrent native ERP writes assumed for these scripts):

| Operation | Second-run result |
| --- | --- |
| Purchase item import | inserted=0, idempotent=8,735 |
| Return item verify | already_verified=7,148, inserted=0, soft_deleted=0 |
| Opening stock (`AMAR-OPEN:*`) | already_posted path via idempotency_key |

Unintended duplicate purchase/return/sale business inserts on rerun: **0** for tested importers.
