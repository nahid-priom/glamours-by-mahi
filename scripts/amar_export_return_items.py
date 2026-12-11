#!/usr/bin/env python3
"""Export actual AmarSolution sale-return line items from /sale/return/{id}/details HTML.

Resumable. Writes:
  migration/amar-solution/return-items-{business_id}.jsonl.gz
  migration/amar-solution/reports/return-items-export.json
"""
from __future__ import annotations

import gzip
import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from amar_migration.config import BRANCHES, STAGING, bootstrap_env  # noqa: E402
from amar_migration.auth import source_login  # noqa: E402

bootstrap_env()

CHECKPOINT = STAGING / "reports" / "return-items-export-checkpoint.json"
REPORT = STAGING / "reports" / "return-items-export.json"
SLEEP = 0.04
MAX_RETRIES = 5


def read_returns(business_id: int) -> list[dict]:
    path = STAGING / f"returns-{business_id}.jsonl.gz"
    if not path.exists():
        return []
    rows = []
    with gzip.open(path, "rt", encoding="utf-8") as handle:
        for line in handle:
            if not line.strip():
                continue
            row = json.loads(line)
            rows.append(row)
    return rows


def parse_return_html(html: str) -> list[dict]:
    items: list[dict] = []
    # Product table rows: #, Product Name, Return Quantity, Unit Price, Total
    body = re.search(r"<tbody>(.*?)</tbody>", html, re.S | re.I)
    if not body:
        return items
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", body.group(1), re.S | re.I):
        cells = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S | re.I)
        cells = [re.sub(r"<[^>]+>", "", c).strip() for c in cells]
        if len(cells) < 5:
            continue
        try:
            qty = float(str(cells[2]).replace(",", "") or 0)
            unit = float(str(cells[3]).replace(",", "") or 0)
            total = float(str(cells[4]).replace(",", "") or 0)
        except ValueError:
            continue
        if qty <= 0:
            continue
        items.append(
            {
                "line_no": cells[0],
                "product_name": cells[1],
                "quantity": qty,
                "unit_price": unit,
                "line_total": total,
            }
        )
    return items


def fetch_details(session, return_id: int) -> dict:
    import os
    from amar_migration.config import DEFAULT_BASE

    base = os.environ.get("AMAR_BASE_URL", DEFAULT_BASE).rstrip("/")
    path = f"/sale/return/{return_id}/details"
    last_err = None
    for attempt in range(MAX_RETRIES):
        try:
            response = session.get(
                f"{base}{path}",
                headers={"Accept": "text/html", "X-Requested-With": "XMLHttpRequest"},
                timeout=60,
            )
            if response.status_code in (429, 500, 502, 503, 504):
                time.sleep(min(2**attempt, 20))
                continue
            if not response.ok:
                raise RuntimeError(f"HTTP {response.status_code}")
            html = response.text or ""
            items = parse_return_html(html)
            return {"html_len": len(html), "items": items}
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(min(2**attempt, 20))
    raise RuntimeError(f"return {return_id} details failed: {last_err}")


def load_checkpoint() -> dict:
    if CHECKPOINT.exists():
        return json.loads(CHECKPOINT.read_text(encoding="utf-8"))
    return {"done": {}, "errors": []}


def save_checkpoint(cp: dict) -> None:
    CHECKPOINT.parent.mkdir(parents=True, exist_ok=True)
    CHECKPOINT.write_text(json.dumps(cp), encoding="utf-8")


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
        "returns_scanned": 0,
        "details_fetched": 0,
        "items_exported": 0,
        "empty_detail": 0,
        "skipped_done": 0,
        "errors": 0,
        "by_branch": {},
    }

    for business_id in BRANCHES:
        if business_filter is not None and business_id != business_filter:
            continue
        returns = read_returns(business_id)
        out_path = STAGING / f"return-items-{business_id}.jsonl.gz"
        done_key = str(business_id)
        done_ids = set(cp["done"].get(done_key, []))
        branch_stats = {"source_headers": len(returns), "fetched": 0, "items": 0, "empty": 0, "errors": 0}

        existing_by_id: dict[str, dict] = {}
        if out_path.exists():
            with gzip.open(out_path, "rt", encoding="utf-8") as handle:
                for line in handle:
                    if not line.strip():
                        continue
                    row = json.loads(line)
                    existing_by_id[str(row.get("return_id"))] = row

        to_fetch = []
        for row in returns:
            rid = str(row["id"])
            stats["returns_scanned"] += 1
            if rid in done_ids and rid in existing_by_id:
                stats["skipped_done"] += 1
                branch_stats["fetched"] += 1
                branch_stats["items"] += len(existing_by_id[rid].get("items") or [])
                continue
            to_fetch.append(row)

        if limit is not None:
            remaining = max(0, limit - stats["details_fetched"])
            to_fetch = to_fetch[:remaining]

        for row in to_fetch:
            rid = row["id"]
            try:
                detail = fetch_details(session, int(rid))
                items = detail["items"]
                sale = row.get("sale") if isinstance(row.get("sale"), dict) else {}
                record = {
                    "return_id": int(rid),
                    "business_id": business_id,
                    "invoice_no": row.get("invoice_no"),
                    "return_date": row.get("return_date"),
                    "total_amount": row.get("total_amount"),
                    "paying_amount": row.get("paying_amount"),
                    "due": row.get("due"),
                    "sale_id": sale.get("id"),
                    "sale_invoice_no": sale.get("invoice_no"),
                    "items": items,
                    "source_endpoint": f"/sale/return/{rid}/details",
                    "recovery_method": "AUTHORIZED_HTML_DETAIL",
                    "availability_status": "FULL_DETAIL_AVAILABLE" if items else "PARTIAL_DETAIL_AVAILABLE",
                }
                existing_by_id[str(rid)] = record
                done_ids.add(str(rid))
                stats["details_fetched"] += 1
                stats["items_exported"] += len(items)
                branch_stats["fetched"] += 1
                branch_stats["items"] += len(items)
                if not items:
                    stats["empty_detail"] += 1
                    branch_stats["empty"] += 1
                if stats["details_fetched"] % 50 == 0:
                    cp["done"][done_key] = sorted(done_ids)
                    save_checkpoint(cp)
                    with gzip.open(out_path, "wt", encoding="utf-8") as handle:
                        for rec in existing_by_id.values():
                            handle.write(json.dumps(rec, ensure_ascii=False, separators=(",", ":")) + "\n")
                    print(
                        f"progress business={business_id} fetched={stats['details_fetched']} items={stats['items_exported']}",
                        flush=True,
                    )
                time.sleep(SLEEP)
            except Exception as exc:  # noqa: BLE001
                stats["errors"] += 1
                branch_stats["errors"] += 1
                cp.setdefault("errors", []).append(
                    {"return_id": rid, "business_id": business_id, "error": str(exc)[:300]}
                )
                print(f"ERROR return={rid}: {exc}", flush=True)

        cp["done"][done_key] = sorted(done_ids)
        save_checkpoint(cp)
        with gzip.open(out_path, "wt", encoding="utf-8") as handle:
            for rec in existing_by_id.values():
                handle.write(json.dumps(rec, ensure_ascii=False, separators=(",", ":")) + "\n")
        stats["by_branch"][str(business_id)] = branch_stats
        print(json.dumps({"business_id": business_id, **branch_stats}), flush=True)

    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(stats, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, **stats}, indent=2))


if __name__ == "__main__":
    main()
