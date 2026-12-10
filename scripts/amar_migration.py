#!/usr/bin/env python3
"""Stage AmarSolution data and seed the compatible Supabase ERP masters.

Credentials are supplied only through environment variables at runtime. The
source export is retained as compressed JSONL so the import can be resumed and
audited without repeatedly querying AmarSolution.
"""
from __future__ import annotations

import argparse
import gzip
import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Any, Iterable

import requests
from bs4 import BeautifulSoup

SOURCE = "https://app.amarsolution.net"
ORG_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
BRANCHES = {
    942: ("HQ", "Head Office Glamorous Gallery By Mahi", True),
    969: ("B01", "Branch 01 Glamorous Gallery By Mahi", False),
    1150: ("B02", "Branch 02 Glamorous Gallery By Mahi", False),
    1530: ("B03", "Branch 03 Glamorous Gallery By Mahi", False),
    1893: ("B04", "Glamorous Gallery By Mahi (Branch 04)", False),
}


def env_file(path: str) -> dict[str, str]:
    values: dict[str, str] = {}
    for line in Path(path).read_text().splitlines():
        if not line or line.lstrip().startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def source_login(session: requests.Session) -> None:
    username = os.environ.get("AMAR_USERNAME")
    password = os.environ.get("AMAR_PASSWORD")
    if not username or not password:
        raise SystemExit("AMAR_USERNAME and AMAR_PASSWORD are required")
    page = session.get(f"{SOURCE}/login", timeout=60)
    page.raise_for_status()
    token = re.search(r'name="_token" value="([^"]+)', page.text)
    if not token:
        raise RuntimeError("source login CSRF token not found")
    response = session.post(
        f"{SOURCE}/login",
        data={"_token": token.group(1), "email": username, "password": password},
        allow_redirects=True,
        timeout=60,
    )
    if not response.ok:
        raise RuntimeError(f"RPC {name} failed ({response.status_code}): {response.text}")
    if "/login" in response.url or "Continue to AmarSolution" in response.text:
        raise RuntimeError("source login failed")


def get_json(session: requests.Session, path: str, params: dict[str, Any] | None = None) -> Any:
    response = session.get(f"{SOURCE}{path}", params=params, timeout=120)
    if not response.ok:
        raise RuntimeError(f"RPC {name} failed ({response.status_code}): {response.text}")
    return response.json()


def pages(session: requests.Session, path: str, params: dict[str, Any], shape: str = "data") -> Iterable[dict[str, Any]]:
    page = 1
    while True:
        current = dict(params)
        current["page"] = page
        payload = get_json(session, path, current)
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


def export_source(session: requests.Session, out: Path) -> dict[str, int]:
    counts: dict[str, int] = {}
    counts["products"] = write_jsonl(
        out / "products.jsonl.gz",
        pages(session, "/products-all", {"perpage": 500, "sort": "id_desc", "bussiness_id": 942, "status": 1}),
    )
    counts["inactive_products"] = write_jsonl(
        out / "inactive-products.jsonl.gz",
        pages(session, "/products-all", {"perpage": 500, "sort": "id_desc", "bussiness_id": 942, "status": 0}),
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
        sales = pages(session, "/order-list", {
            "type": "Regular", "show_normal_order": 1, "perpage": 500,
            "bussiness_id": business_id, "date_search_type": "sale_date_wise",
            "start_date": "2010-01-01", "end_date": "2099-12-31",
        })
        counts[f"sales_{business_id}"] = write_jsonl(out / f"sales-{business_id}.jsonl.gz", sales)
        counts["sales"] += counts[f"sales_{business_id}"]
        returns = pages(session, "/sale/return/data", {"perpage": 500, "bussiness_id": business_id})
        counts[f"returns_{business_id}"] = write_jsonl(out / f"returns-{business_id}.jsonl.gz", returns)
        counts["returns"] += counts[f"returns_{business_id}"]
    (out / "source-counts.json").write_text(json.dumps(counts, indent=2), encoding="utf-8")
    return counts


def target_client() -> tuple[str, str, str]:
    local = env_file(".env.local")
    e2e = env_file(".env.e2e.local")
    base = local["VITE_SUPABASE_URL"]
    key = local.get("VITE_SUPABASE_ANON_KEY", local["VITE_SUPABASE_PUBLISHABLE_KEY"])
    auth = requests.post(
        f"{base}/auth/v1/token?grant_type=password",
        headers={"apikey": key, "Content-Type": "application/json"},
        json={"email": e2e["E2E_ADMIN_EMAIL"], "password": e2e["E2E_ADMIN_PASSWORD"]},
        timeout=60,
    )
    auth.raise_for_status()
    return base, key, auth.json()["access_token"]


def target_rpc(base: str, key: str, token: str, name: str, payload: dict[str, Any]) -> Any:
    response = requests.post(
        f"{base}/rest/v1/rpc/{name}",
        headers={"apikey": key, "Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json={"payload": payload}, timeout=180,
    )
    if not response.ok:
        raise RuntimeError(f"RPC {name} failed ({response.status_code}): {response.text}")
    return response.json()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--export", action="store_true")
    parser.add_argument("--preview-reset", action="store_true")
    parser.add_argument("--execute-reset", action="store_true")
    args = parser.parse_args()
    out = Path("migration/amar-solution")
    session = requests.Session()
    source_login(session)
    if args.export:
        print(json.dumps(export_source(session, out), indent=2))
    if args.preview_reset or args.execute_reset:
        base, key, token = target_client()
        payload = {"reset_level": "full", "delete_parties": True, "reset_inventory": True}
        if args.preview_reset:
            print(json.dumps(target_rpc(base, key, token, "preview_data_reset", payload), indent=2))
        if args.execute_reset:
            payload.update({"confirm": "RESET", "confirm_phrase": "RESET full"})
            print(json.dumps(target_rpc(base, key, token, "execute_data_reset", payload), indent=2))


if __name__ == "__main__":
    main()
