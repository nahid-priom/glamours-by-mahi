#!/usr/bin/env python3
"""Export AmarSolution purchase line items via /purchase/{id}/details.

Resumable, rate-limited, never invents lines. Writes:
  migration/amar-solution/purchase-items-{business_id}.jsonl.gz
  migration/amar-solution/reports/purchase-items-export.json
"""
from __future__ import annotations

import gzip
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from amar_migration.auth import JSON_HEADERS, source_login  # noqa: E402
from amar_migration.config import BRANCHES, STAGING, bootstrap_env  # noqa: E402

bootstrap_env()

CHECKPOINT = STAGING / "reports" / "purchase-items-export-checkpoint.json"
REPORT = STAGING / "reports" / "purchase-items-export.json"
SLEEP = 0.05
MAX_RETRIES = 5


def read_purchase_ids(business_id: int) -> list[dict]:
    path = STAGING / f"purchases-{business_id}.jsonl.gz"
    if not path.exists():
        return []
    rows = []
    with gzip.open(path, "rt", encoding="utf-8") as handle:
        for line in handle:
            if not line.strip():
                continue
            row = json.loads(line)
            rows.append({"id": row["id"], "invoice_no": row.get("invoice_no"), "products": row.get("products")})
    return rows


def load_checkpoint() -> dict:
    if CHECKPOINT.exists():
        return json.loads(CHECKPOINT.read_text(encoding="utf-8"))
    return {"done": {}, "errors": []}


def save_checkpoint(cp: dict) -> None:
    CHECKPOINT.parent.mkdir(parents=True, exist_ok=True)
    CHECKPOINT.write_text(json.dumps(cp), encoding="utf-8")


def fetch_details(session, purchase_id: int) -> dict | None:
    import os
    from amar_migration.config import DEFAULT_BASE

    base = os.environ.get("AMAR_BASE_URL", DEFAULT_BASE).rstrip("/")
    path = f"/purchase/{purchase_id}/details"
    last_err = None
    for attempt in range(MAX_RETRIES):
        try:
            response = session.get(
                f"{base}{path}",
                headers=JSON_HEADERS,
                timeout=60,
            )
            if response.status_code == 404:
                raise RuntimeError("HTTP 404")
            if response.status_code in (429, 500, 502, 503, 504):
                time.sleep(min(2**attempt, 20))
                continue
            if not response.ok:
                raise RuntimeError(f"HTTP {response.status_code}")
            payload = response.json()
            data = payload.get("data") if isinstance(payload, dict) else None
            if not isinstance(data, dict):
                raise RuntimeError("missing data object")
            return data
        except RuntimeError as exc:
            if "404" in str(exc):
                raise
            last_err = exc
            time.sleep(min(2**attempt, 20))
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(min(2**attempt, 20))
    raise RuntimeError(f"purchase {purchase_id} details failed: {last_err}")


def main() -> None:
    limit = None
    if "--limit" in sys.argv:
        limit = int(sys.argv[sys.argv.index("--limit") + 1])
    business_filter = None
    if "--business" in sys.argv:
        business_filter = int(sys.argv[sys.argv.index("--business") + 1])

    session = source_login()
    cp = load_checkpoint()
    stats = {
        "purchases_scanned": 0,
        "details_fetched": 0,
        "items_exported": 0,
        "skipped_done": 0,
        "errors": 0,
        "by_branch": {},
    }

    for business_id in BRANCHES:
        if business_filter is not None and business_id != business_filter:
            continue
        purchases = read_purchase_ids(business_id)
        out_path = STAGING / f"purchase-items-{business_id}.jsonl.gz"
        done_key = str(business_id)
        done_ids = set(cp["done"].get(done_key, []))
        branch_stats = {"source_headers": len(purchases), "fetched": 0, "items": 0, "errors": 0}

        # Append mode via rewrite of remaining; keep existing lines for done ids
        existing_by_id: dict[str, dict] = {}
        if out_path.exists():
            with gzip.open(out_path, "rt", encoding="utf-8") as handle:
                for line in handle:
                    if not line.strip():
                        continue
                    row = json.loads(line)
                    existing_by_id[str(row.get("purchase_id") or row.get("id"))] = row

        to_fetch = []
        for purchase in purchases:
            pid = str(purchase["id"])
            stats["purchases_scanned"] += 1
            if pid in done_ids and pid in existing_by_id:
                stats["skipped_done"] += 1
                branch_stats["fetched"] += 1
                branch_stats["items"] += len(existing_by_id[pid].get("items") or [])
                continue
            to_fetch.append(purchase)

        if limit is not None:
            to_fetch = to_fetch[: max(0, limit - stats["details_fetched"])]

        for purchase in to_fetch:
            pid = purchase["id"]
            try:
                data = fetch_details(session, int(pid))
                record = {
                    "purchase_id": int(pid),
                    "business_id": business_id,
                    "invoice_no": data.get("invoice_no") or purchase.get("invoice_no"),
                    "purchase_date": data.get("purchase_date"),
                    "supplier": data.get("supplier"),
                    "sub_total": data.get("sub_total"),
                    "discount": data.get("discount"),
                    "total": data.get("total"),
                    "paid": data.get("paid"),
                    "due": data.get("due"),
                    "items": data.get("items") or [],
                    "qty_totals": data.get("qty_totals"),
                    "source_endpoint": f"/purchase/{pid}/details",
                    "recovery_method": "AUTHORIZED_DETAIL_API",
                }
                existing_by_id[str(pid)] = record
                done_ids.add(str(pid))
                stats["details_fetched"] += 1
                stats["items_exported"] += len(record["items"])
                branch_stats["fetched"] += 1
                branch_stats["items"] += len(record["items"])
                if stats["details_fetched"] % 25 == 0:
                    cp["done"][done_key] = sorted(done_ids)
                    save_checkpoint(cp)
                    with gzip.open(out_path, "wt", encoding="utf-8") as handle:
                        for row in existing_by_id.values():
                            handle.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
                    print(
                        f"progress business={business_id} fetched={stats['details_fetched']} items={stats['items_exported']}",
                        flush=True,
                    )
                time.sleep(SLEEP)
            except Exception as exc:  # noqa: BLE001
                stats["errors"] += 1
                branch_stats["errors"] += 1
                cp.setdefault("errors", []).append({"purchase_id": pid, "business_id": business_id, "error": str(exc)[:300]})
                print(f"ERROR purchase={pid}: {exc}", flush=True)

        cp["done"][done_key] = sorted(done_ids)
        save_checkpoint(cp)
        with gzip.open(out_path, "wt", encoding="utf-8") as handle:
            for row in existing_by_id.values():
                handle.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
        stats["by_branch"][str(business_id)] = branch_stats
        print(json.dumps({"business_id": business_id, **branch_stats}), flush=True)

    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(stats, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, **stats}, indent=2))


if __name__ == "__main__":
    main()
