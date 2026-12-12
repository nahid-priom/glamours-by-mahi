from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

from .auth import get_json
from .config import BRANCHES, REPORTS


CANDIDATE_ENDPOINTS: list[dict[str, Any]] = [
    # Purchases (SPA JSON via Accept: application/json)
    {"entity": "purchases", "path": "/purchase", "params": {"perpage": 1, "bussiness_id": 942}},
    {"entity": "purchases_list_ajax", "path": "/purchase-list-ajax", "params": {"perpage": 1, "bussiness_id": 942}},
    {"entity": "purchases_list", "path": "/purchase-list", "params": {"perpage": 1, "bussiness_id": 942}},
    {"entity": "purchase_returns", "path": "/purchase-return", "params": {"perpage": 1, "bussiness_id": 942}},
    {"entity": "purchase_return_data", "path": "/purchase/return/data", "params": {"perpage": 1, "bussiness_id": 942}},
    {"entity": "purchase_orders", "path": "/purchase-order", "params": {"perpage": 1, "bussiness_id": 942}},
    {"entity": "report_purchase", "path": "/report/purchase", "params": {"bussiness_id": 942, "perpage": 1}},
    # Customer collections / payments
    {"entity": "customer_collections", "path": "/contact/customer-due-receive", "params": {"perpage": 1}},
    {"entity": "customer_payment_list", "path": "/customer-payment-list", "params": {"perpage": 1}},
    {"entity": "customer_due_pay", "path": "/contact/customer-due-pay", "params": {"perpage": 1}},
    {"entity": "customer_due_dismiss", "path": "/contact/customer-due-dismiss", "params": {"perpage": 1}},
    {"entity": "customer_advance_pay", "path": "/customer-advance-pay", "params": {"perpage": 1}},
    {"entity": "customer_due_report", "path": "/report/customer-due", "params": {"perpage": 1}},
    # Supplier payments
    {"entity": "supplier_payments", "path": "/contact/supplier-due-pay", "params": {"perpage": 1, "bussiness_id": 942}},
    {"entity": "supplier_payment_list", "path": "/supplier-payment-list", "params": {"perpage": 1, "bussiness_id": 942}},
    {"entity": "supplier_due_receive", "path": "/contact/supplier-due-receive", "params": {"perpage": 1, "bussiness_id": 942}},
    {"entity": "supplier_due_dismiss", "path": "/contact/supplier-due-dismiss", "params": {"perpage": 1, "bussiness_id": 942}},
    {"entity": "supplier_due_report", "path": "/report/supplier-due", "params": {"perpage": 1}},
    # Stock / inventory
    {"entity": "stock_report", "path": "/report/stock", "params": {"bussiness_id": 942}},
    {"entity": "product_stock", "path": "/product-stock", "params": {"bussiness_id": 942, "perpage": 1}},
    {"entity": "stock_list_ajax", "path": "/stock-list-ajax", "params": {"bussiness_id": 942, "perpage": 1}},
    {"entity": "inventory_report", "path": "/report/inventory", "params": {"bussiness_id": 942}},
    # Other
    {"entity": "expenses", "path": "/expense-list", "params": {"perpage": 1, "bussiness_id": 942}},
    {"entity": "cash_transactions", "path": "/account/cashbook", "params": {"bussiness_id": 942}},
    {"entity": "journal", "path": "/account/journal", "params": {"bussiness_id": 942, "perpage": 1}},
]


def _probe_one(session: requests.Session, item: dict[str, Any]) -> dict[str, Any]:
    entry = {
        "entity": item["entity"],
        "source_endpoint_or_report": item["path"],
        "source_scope": "probe",
        "branch": item.get("params", {}).get("bussiness_id"),
        "availability_status": "unknown",
        "http_status": None,
        "missing_fields": [],
        "notes": "",
        "last_exported_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        payload = get_json(session, item["path"], item.get("params"), retries=2)
        entry["availability_status"] = "available"
        entry["http_status"] = 200
        if isinstance(payload, dict):
            entry["notes"] = f"keys={sorted(payload.keys())[:12]}"
            # Capture pagination hint when present
            meta = payload.get("meta") if isinstance(payload.get("meta"), dict) else {}
            data = payload.get("data")
            if isinstance(data, dict) and "total" in data:
                entry["notes"] += f" total={data.get('total')}"
            elif meta.get("total") is not None:
                entry["notes"] += f" total={meta.get('total')}"
        else:
            entry["notes"] = type(payload).__name__
    except Exception as exc:  # noqa: BLE001
        msg = str(exc)
        entry["availability_status"] = "blocked_or_missing"
        entry["notes"] = msg[:300]
        if "404" in msg:
            entry["http_status"] = 404
        elif "401" in msg or "403" in msg:
            entry["http_status"] = 403
        else:
            # Fallback: raw GET to capture status for HTML/non-JSON
            try:
                from .config import DEFAULT_BASE
                import os

                base = os.environ.get("AMAR_BASE_URL", DEFAULT_BASE).rstrip("/")
                response = session.get(f"{base}{item['path']}", params=item.get("params"), timeout=30)
                entry["http_status"] = response.status_code
                ctype = (response.headers.get("content-type") or "")[:40]
                entry["notes"] = f"raw_status={response.status_code}; ctype={ctype}; {msg[:180]}"
                if response.ok and "json" in ctype:
                    entry["availability_status"] = "available"
            except Exception:  # noqa: BLE001
                pass
    return entry


def probe(session: requests.Session) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = [_probe_one(session, item) for item in CANDIDATE_ENDPOINTS]

    for business_id in BRANCHES:
        results.append(
            {
                "entity": "sales",
                "source_endpoint_or_report": "/order-list",
                "source_scope": "branch",
                "branch": business_id,
                "availability_status": "exported",
                "notes": "Baseline JSONL present; re-export via --export",
            }
        )
        results.append(
            {
                "entity": "sale_returns",
                "source_endpoint_or_report": "/sale/return/data",
                "source_scope": "branch",
                "branch": business_id,
                "availability_status": "exported",
                "notes": "Baseline JSONL present; line items not nested in list payload",
            }
        )
    return results


def write_discovery(session: requests.Session) -> Path:
    REPORTS.mkdir(parents=True, exist_ok=True)
    path = REPORTS / "source-discovery.json"
    matrix = probe(session)
    path.write_text(json.dumps(matrix, indent=2), encoding="utf-8")
    return path


def available_money_endpoints(matrix: list[dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    if matrix is None:
        path = REPORTS / "source-discovery.json"
        if not path.exists():
            return []
        matrix = json.loads(path.read_text(encoding="utf-8"))
    money_prefixes = (
        "purchase",
        "supplier_payment",
        "customer_collection",
        "customer_payment",
        "receive_payment",
        "pay_supplier",
        "contact_supplier_payment",
        "contact_purchase",
    )
    out = []
    for row in matrix:
        if row.get("availability_status") != "available":
            continue
        entity = str(row.get("entity") or "")
        if any(entity.startswith(p) or p in entity for p in money_prefixes):
            out.append(row)
    return out
