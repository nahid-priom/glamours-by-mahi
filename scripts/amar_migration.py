#!/usr/bin/env python3
"""AmarSolution → Mahi ERP migration CLI (V3).

Credentials via environment / .env.local only. Never defaults to production cutover.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from amar_migration.config import REPORTS, STAGING, bootstrap_env  # noqa: E402
from amar_migration.auth import source_login  # noqa: E402
from amar_migration.discovery import write_discovery  # noqa: E402
from amar_migration.exporter import export_source  # noqa: E402
from amar_migration.reporting import final_summary, run_node, write_json  # noqa: E402


def need_login(args: argparse.Namespace) -> bool:
    return bool(args.export or args.discover or args.export_money or args.run_all)


def main() -> None:
    bootstrap_env()
    parser = argparse.ArgumentParser(description="AmarSolution migration engine V3")
    parser.add_argument("--environment", default="development")
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--audit", action="store_true")
    parser.add_argument("--discover", action="store_true")
    parser.add_argument("--export", action="store_true")
    parser.add_argument("--validate-source", action="store_true")
    parser.add_argument("--reconcile-existing", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--import-master", action="store_true")
    parser.add_argument("--import-sales", action="store_true")
    parser.add_argument("--recover-sales", action="store_true")
    parser.add_argument("--import-returns", action="store_true")
    parser.add_argument("--export-money", action="store_true")
    parser.add_argument("--import-purchases", action="store_true")
    parser.add_argument("--export-purchase-items", action="store_true")
    parser.add_argument("--import-purchase-items", action="store_true")
    parser.add_argument("--export-return-items", action="store_true")
    parser.add_argument("--verify-return-items", action="store_true")
    parser.add_argument("--recover-purchase-suppliers", action="store_true")
    parser.add_argument("--import-images", action="store_true")
    parser.add_argument("--import-inventory-opening", action="store_true")
    parser.add_argument("--backfill-sale-map", action="store_true")
    parser.add_argument("--backfill-sale-items", action="store_true")
    parser.add_argument("--conflict-audit", action="store_true")
    parser.add_argument("--retry-failed", action="store_true")
    parser.add_argument("--validate-target", action="store_true")
    parser.add_argument("--reconcile", action="store_true")
    parser.add_argument("--report", action="store_true")
    parser.add_argument("--finalize-all", action="store_true", help="Orchestrate remaining recoverable finalize steps")
    parser.add_argument("--run-all", action="store_true")
    args = parser.parse_args()
    if args.finalize_all:
        args.recover_purchase_suppliers = True
        args.export_purchase_items = True
        args.import_purchase_items = True
        args.export_return_items = True
        args.verify_return_items = True
        args.import_inventory_opening = True
        args.backfill_sale_items = True
        args.conflict_audit = True
        args.validate_target = True
        args.report = True

    if args.environment != "development" and args.run_all:
        raise SystemExit("Refusing --run-all outside development without explicit cutover controls")

    REPORTS.mkdir(parents=True, exist_ok=True)
    results: dict = {"environment": args.environment, "steps": []}

    session = None
    if need_login(args):
        session = source_login()

    def step(name: str, fn):
        print(f"==> {name}", flush=True)
        out = fn()
        results["steps"].append({"name": name, "result": out})
        return out

    def retry_failed_step():
        failed_path = REPORTS / "failed-records.jsonl"
        if not failed_path.exists():
            return {"skipped": True, "reason": "no failed-records.jsonl"}
        codes = set()
        for line in failed_path.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            try:
                codes.add(json.loads(line).get("error_code") or "")
            except json.JSONDecodeError:
                continue
        out: dict = {"error_codes": sorted(codes), "actions": []}
        # Recoverable: missing parents → recover sales then re-import returns
        if "UNLINKED_SALE" in codes:
            recover = subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "amar_recover_return_sales.py")],
                cwd=str(ROOT),
                check=False,
                capture_output=True,
                text=True,
            )
            out["actions"].append({"recover_export": recover.returncode, "stderr": recover.stderr[-500:]})
            out["actions"].append({"seed_recovered": run_node("seed_amar_recovered_sales.mjs")})
            out["actions"].append({"seed_returns": run_node("seed_amar_returns.mjs")})
        elif codes:
            out["actions"].append({"seed_returns": run_node("seed_amar_returns.mjs")})
        else:
            out["skipped"] = True
            out["reason"] = "no recoverable error codes"
        return out

    if args.audit or args.run_all:
        step("audit", lambda: run_node("amar_migration_validate_target.mjs"))

    if args.discover or args.run_all:
        assert session is not None
        step("discover", lambda: str(write_discovery(session)))

    if args.export or args.run_all:
        assert session is not None
        step("export", lambda: export_source(session, STAGING))

    if args.validate_source or args.run_all:
        step(
            "validate_source",
            lambda: json.loads((STAGING / "source-counts.json").read_text())
            if (STAGING / "source-counts.json").exists()
            else {"error": "missing source-counts.json"},
        )

    if args.dry_run:
        step("dry_run", lambda: {"ok": True, "note": "no writes"})

    if args.import_master or args.run_all:
        step("import_master_reconcile", lambda: run_node("amar_reconcile_masters.mjs"))

    if args.import_sales or args.run_all:
        # Sales already complete; reconcile counts only unless gaps detected
        def sales_step():
            counts = run_node("amar_migration_validate_target.mjs")
            amar = counts.get("counts", {}).get("sales_amar", 0)
            source = json.loads((STAGING / "source-counts.json").read_text()).get("sales", 0)
            if amar < source:
                return run_node("seed_amar_sales.mjs")
            return {"skipped": True, "sales_amar": amar, "source": source}

        step("import_sales", sales_step)

    if args.recover_sales or args.run_all:
        def recover_step():
            recover = subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "amar_recover_return_sales.py")],
                cwd=str(ROOT),
                check=False,
                capture_output=True,
                text=True,
            )
            seeded = run_node("seed_amar_recovered_sales.mjs")
            return {
                "recover_export_code": recover.returncode,
                "recover_stdout": (recover.stdout or "")[-1000:],
                "seed": seeded,
            }

        step("recover_sales", recover_step)

    if args.backfill_sale_map or args.run_all:
        step("backfill_sale_map", lambda: run_node("amar_backfill_sale_id_map.mjs"))

    if args.import_returns or args.run_all:
        step("import_returns", lambda: run_node("seed_amar_returns.mjs"))

    if args.retry_failed:
        step("retry_failed", retry_failed_step)

    if args.export_money:
        assert session is not None
        from amar_migration.exporter import export_money

        step("export_money", lambda: export_money(session, STAGING))

    if args.import_purchases or args.run_all:
        step("import_purchases", lambda: run_node("seed_amar_purchases.mjs"))

    if args.recover_purchase_suppliers or args.finalize_all:
        step("recover_purchase_suppliers", lambda: run_node("seed_amar_missing_purchase_suppliers.mjs"))

    if args.export_purchase_items or args.finalize_all:
        def export_purchase_items():
            return subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "amar_export_purchase_items.py")],
                cwd=str(ROOT),
                check=False,
                capture_output=True,
                text=True,
            ).stdout[-2000:]

        step("export_purchase_items", export_purchase_items)

    if args.import_purchase_items or args.finalize_all:
        step("import_purchase_items", lambda: run_node("seed_amar_purchase_items.mjs"))

    if args.export_return_items or args.finalize_all:
        def export_return_items():
            return subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "amar_export_return_items.py")],
                cwd=str(ROOT),
                check=False,
                capture_output=True,
                text=True,
            ).stdout[-2000:]

        step("export_return_items", export_return_items)

    if args.verify_return_items or args.finalize_all:
        step("verify_return_items", lambda: run_node("amar_verify_return_items.mjs"))

    if args.import_images or args.run_all:
        step("import_images", lambda: run_node("seed_amar_product_images.mjs"))

    if args.import_inventory_opening or args.run_all or args.finalize_all:
        step("import_inventory_opening", lambda: run_node("amar_mode_b_opening_stock.mjs"))

    if args.backfill_sale_items or args.finalize_all:
        step("backfill_sale_items", lambda: run_node("amar_backfill_sale_items.mjs"))

    if args.conflict_audit or args.run_all or args.finalize_all:
        step("conflict_audit", lambda: run_node("amar_conflict_audit.mjs"))

    if args.validate_target or args.reconcile or args.report or args.run_all or args.finalize_all:
        step("validate_target", lambda: run_node("amar_migration_validate_target.mjs"))

    if args.report or args.run_all or args.finalize_all:
        step("report", lambda: str(final_summary(results)))

    write_json("cli-last-run.json", results)
    print(json.dumps({"ok": True, "steps": [s["name"] for s in results["steps"]]}, indent=2))


if __name__ == "__main__":
    main()
