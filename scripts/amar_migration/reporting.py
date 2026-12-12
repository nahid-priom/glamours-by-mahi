from __future__ import annotations

import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import ORG_ID, REPORTS, STAGING, ROOT


def run_node(script: str, *args: str) -> dict[str, Any]:
    cmd = ["node", str(ROOT / "scripts" / script), *args]
    proc = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr or proc.stdout or f"{script} failed")
    text = proc.stdout.strip().splitlines()[-1] if proc.stdout.strip() else "{}"
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return {"raw": proc.stdout}


def write_json(name: str, payload: Any) -> Path:
    REPORTS.mkdir(parents=True, exist_ok=True)
    path = REPORTS / name
    path.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
    return path


def snapshot_validation_from_pg() -> dict[str, Any]:
    """Delegate count snapshot to Node using DATABASE_URL."""
    return run_node("amar_migration_validate_target.mjs")


def final_summary(extra: dict[str, Any] | None = None) -> Path:
    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "organization_id": ORG_ID,
        "staging": str(STAGING),
        **(extra or {}),
    }
    source = STAGING / "source-counts.json"
    if source.exists():
        payload["source_counts"] = json.loads(source.read_text(encoding="utf-8"))
    return write_json("final-migration-summary.json", payload)
