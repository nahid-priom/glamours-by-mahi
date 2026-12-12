from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
STAGING = ROOT / "migration" / "amar-solution"
REPORTS = STAGING / "reports"
ORG_ID = os.environ.get("MIGRATION_ORG_ID", "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa")
SOURCE_SYSTEM = "amar_solution"
DEFAULT_BASE = "https://app.amarsolution.net"

BRANCHES = {
    942: ("HQ", "Head Office Glamorous Gallery By Mahi"),
    969: ("B01", "Branch 01 Glamorous Gallery By Mahi"),
    1150: ("B02", "Branch 02 Glamorous Gallery By Mahi"),
    1530: ("B03", "Branch 03 Glamorous Gallery By Mahi"),
    1893: ("B04", "Glamorous Gallery By Mahi (Branch 04)"),
}


def load_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.lstrip().startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def bootstrap_env() -> dict[str, str]:
    merged: dict[str, str] = {}
    merged.update(load_env_file(ROOT / ".env.local"))
    merged.update(load_env_file(ROOT / ".env.e2e.local"))
    for key, value in merged.items():
        os.environ.setdefault(key, value)
    return merged


def branch_mapping() -> dict[str, Any]:
    path = STAGING / "BRANCH_MAPPING.json"
    return json.loads(path.read_text(encoding="utf-8"))


def branch_id_for_amar(business_id: int | str) -> str:
    mapping = branch_mapping()["mapping"]
    entry = mapping[str(business_id)]
    return entry["branch_id"]
