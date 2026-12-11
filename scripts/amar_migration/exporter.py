from __future__ import annotations

import gzip
import json
from pathlib import Path
from typing import Any, Iterable

import requests

from .auth import get_json
from .config import BRANCHES, STAGING


def pages(
    session: requests.Session,
    path: str,
    params: dict[str, Any],
    shape: str = "data",
) -> Iterable[dict[str, Any]]:
    page = 1
    while True:
        current = dict(params)
        current["page"] = page
        payload = get_json(session, path, current)
        assert isinstance(payload, dict)
        data = payload.get(shape, payload)
        if isinstance(data, dict):
            rows = data.get("data", [])
            last = int(data.get("last_page", page))
        else:
            rows = data
            last = int(payload.get("meta", {}).get("last_page", page))
        for row in rows or []:
            yield row
        if page >= last:
            break
        page += 1


def write_jsonl(path: Path, rows: Iterable[dict[str, Any]]) -> int:
    count = 0
    path.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(path, "wt", encoding="utf-8") as handle:
        for row in rows:
            handle.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
            count += 1
    return count


def export_money(session: requests.Session, out: Path | None = None) -> dict[str, int]:
    """Export purchases + party due payments/collections (JSON Accept endpoints)."""
    out = out or STAGING
    counts: dict[str, int] = {}
    counts["purchases"] = 0
    counts["purchase_returns"] = 0
    for business_id in BRANCHES:
        purchases = pages(
            session,
            "/purchase",
            {"perpage": 200, "bussiness_id": business_id},
        )
        n = write_jsonl(out / f"purchases-{business_id}.jsonl.gz", purchases)
        counts[f"purchases_{business_id}"] = n
        counts["purchases"] += n

        pret = pages(
            session,
            "/purchase-return",
            {"perpage": 200, "bussiness_id": business_id},
        )
        rn = write_jsonl(out / f"purchase-returns-{business_id}.jsonl.gz", pret)
        counts[f"purchase_returns_{business_id}"] = rn
        counts["purchase_returns"] += rn

    # Contact due lists are org-wide (filter via bussiness_id when supported)
    counts["supplier_payments"] = write_jsonl(
        out / "supplier-due-pay.jsonl.gz",
        pages(session, "/contact/supplier-due-pay", {"perpage": 200}),
    )
    counts["supplier_due_receive"] = write_jsonl(
        out / "supplier-due-receive.jsonl.gz",
        pages(session, "/contact/supplier-due-receive", {"perpage": 200}),
    )
    counts["customer_collections"] = write_jsonl(
        out / "customer-due-receive.jsonl.gz",
        pages(session, "/contact/customer-due-receive", {"perpage": 200}),
    )
    counts["customer_due_pay"] = write_jsonl(
        out / "customer-due-pay.jsonl.gz",
        pages(session, "/contact/customer-due-pay", {"perpage": 200}),
    )
    (out / "money-source-counts.json").write_text(json.dumps(counts, indent=2), encoding="utf-8")
    return counts


def export_source(session: requests.Session, out: Path | None = None) -> dict[str, int]:
    out = out or STAGING
    counts: dict[str, int] = {}
    counts["products"] = write_jsonl(
        out / "products.jsonl.gz",
        pages(
            session,
            "/products-all",
            {"perpage": 500, "sort": "id_desc", "bussiness_id": 942, "status": 1},
        ),
    )
    counts["inactive_products"] = write_jsonl(
        out / "inactive-products.jsonl.gz",
        pages(
            session,
            "/products-all",
            {"perpage": 500, "sort": "id_desc", "bussiness_id": 942, "status": 0},
        ),
    )
    counts["customers"] = write_jsonl(
        out / "customers.jsonl.gz",
        pages(session, "/contact/customer-list-ajax", {"perpage": 500, "sort": "id_desc"}),
    )
    counts["suppliers"] = write_jsonl(
        out / "suppliers.jsonl.gz",
        pages(session, "/supplier-list-ajax", {"perpage": 500, "bussiness_id": 942}),
    )
    counts["sales"] = 0
    counts["returns"] = 0
    for business_id in BRANCHES:
        sales = pages(
            session,
            "/order-list",
            {
                "type": "Regular",
                "show_normal_order": 1,
                "perpage": 500,
                "bussiness_id": business_id,
                "date_search_type": "sale_date_wise",
                "start_date": "2010-01-01",
                "end_date": "2099-12-31",
            },
        )
        counts[f"sales_{business_id}"] = write_jsonl(out / f"sales-{business_id}.jsonl.gz", sales)
        counts["sales"] += counts[f"sales_{business_id}"]
        returns = pages(session, "/sale/return/data", {"perpage": 500, "bussiness_id": business_id})
        counts[f"returns_{business_id}"] = write_jsonl(
            out / f"returns-{business_id}.jsonl.gz", returns
        )
        counts["returns"] += counts[f"returns_{business_id}"]
    counts.update(export_money(session, out))
    (out / "source-counts.json").write_text(json.dumps(counts, indent=2), encoding="utf-8")
    return counts
