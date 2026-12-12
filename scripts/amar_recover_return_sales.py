#!/usr/bin/env python3
"""Recover original sales referenced by returns via GET /order/{id}, then write JSONL."""
from __future__ import annotations

import gzip
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from amar_migration.auth import get_json, source_login  # noqa: E402
from amar_migration.config import STAGING, bootstrap_env  # noqa: E402


def return_sale_ids() -> dict[int, dict]:
    """Map amar sale id -> {processing_branch, return_meta}."""
    out: dict[int, dict] = {}
    for bid in ["942", "969", "1150", "1530", "1893"]:
        path = STAGING / f"returns-{bid}.jsonl.gz"
        if not path.exists():
            continue
        with gzip.open(path, "rt", encoding="utf-8") as handle:
            for line in handle:
                if not line.strip():
                    continue
                row = json.loads(line)
                sale = row.get("sale") or {}
                sid = sale.get("id")
                if sid is None:
                    continue
                sid = int(sid)
                if sid not in out:
                    out[sid] = {
                        "processing_branch": int(bid),
                        "selling_business": sale.get("bussiness_id") or int(bid),
                        "return_invoice": row.get("invoice_no"),
                        "return_id": row.get("id"),
                    }
    return out


def exported_sale_ids() -> set[int]:
    ids: set[int] = set()
    for bid in ["942", "969", "1150", "1530", "1893"]:
        path = STAGING / f"sales-{bid}.jsonl.gz"
        if not path.exists():
            continue
        with gzip.open(path, "rt", encoding="utf-8") as handle:
            for line in handle:
                if line.strip():
                    ids.add(int(json.loads(line)["id"]))
    return ids


def fetch_order(session, sale_id: int) -> dict | None:
    try:
        payload = get_json(session, f"/order/{sale_id}", retries=4)
        if isinstance(payload, dict) and isinstance(payload.get("data"), dict):
            return payload["data"]
    except Exception as exc:  # noqa: BLE001
        return {"_error": str(exc), "id": sale_id}
    return None


def main() -> None:
    bootstrap_env()
    session = source_login()
    refs = return_sale_ids()
    exported = exported_sale_ids()
    missing = sorted(set(refs) - exported)
    print(json.dumps({"return_sale_refs": len(refs), "exported": len(exported), "missing": len(missing)}))

    out_path = STAGING / "recovered-sales-from-returns.jsonl.gz"
    err_path = STAGING / "reports" / "recovered-sales-errors.jsonl"
    err_path.parent.mkdir(parents=True, exist_ok=True)

    recovered = 0
    errors = 0
    with gzip.open(out_path, "wt", encoding="utf-8") as out, err_path.open("w", encoding="utf-8") as err:
        # sequential with light pacing to respect source; threaded fetch in small batches
        batch_size = 20
        for i in range(0, len(missing), batch_size):
            chunk = missing[i : i + batch_size]
            with ThreadPoolExecutor(max_workers=4) as pool:
                futs = {pool.submit(fetch_order, session, sid): sid for sid in chunk}
                for fut in as_completed(futs):
                    sid = futs[fut]
                    data = fut.result()
                    if not data or data.get("_error"):
                        errors += 1
                        err.write(json.dumps({"sale_id": sid, "error": (data or {}).get("_error", "empty")}) + "\n")
                        continue
                    meta = refs[sid]
                    data["_migration"] = meta
                    # Normalize list shape expected by importer
                    if not data.get("saleProducts") and isinstance(data.get("cart"), list):
                        data["saleProducts"] = [
                            {
                                "id": line.get("id"),
                                "qty": line.get("qty"),
                                "price": line.get("price"),
                                "barcode": {"barcode": line.get("barcode")},
                                "product_id": line.get("product_id"),
                                "product_name": line.get("product_name"),
                            }
                            for line in data["cart"]
                        ]
                    out.write(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
                    recovered += 1
            print(f"progress {min(i + batch_size, len(missing))}/{len(missing)} recovered={recovered} errors={errors}", flush=True)
            time.sleep(0.2)

    summary = {"missing": len(missing), "recovered": recovered, "errors": errors, "out": str(out_path)}
    (STAGING / "reports" / "recovered-sales-summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
