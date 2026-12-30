"""Idempotent CLI runner for the Thirumanthiram canonical ingestion pipeline."""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any

from pipeline.http_cache import HttpCache
from pipeline.parse_pm import fetch_and_parse_pm
from pipeline.parse_shaivam import fetch_and_parse_shaivam
from pipeline.parse_wikisource import fetch_and_parse_wikisource
from pipeline.reconcile import reconcile_dataset
from pipeline.schema import THIRUMANTHIRAM_SCHEMA
from pipeline.validate import build_validation_report, write_checksums, write_json_canonical


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Thirumanthiram canonical Tamil ingestion pipeline")
    p.add_argument("--root", type=Path, default=Path(__file__).resolve().parent, help="Project root directory")
    p.add_argument("--force-fetch", action="store_true", help="Re-download sources even if cached")
    p.add_argument("--skip-network", action="store_true", help="Offline mode using only local cache")
    p.add_argument("--sources", default="pm,shaivam,wikisource", help="Comma-separated sources: pm,shaivam,wikisource")
    p.add_argument("--min-delay", type=float, default=1.0, help="Minimum delay in seconds between HTTP requests (>=1.0)")
    p.add_argument("--shaivam-all-tantrams", action="store_true", help="Crawl all Shaivam.org tantrams instead of focusing on gap/reference set")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    root: Path = args.root.resolve()
    cache_dir = root / "cache"
    data_dir = root / "data"
    data_dir.mkdir(parents=True, exist_ok=True)

    enabled = {s.strip().lower() for s in args.sources.split(",") if s.strip()}
    cache = HttpCache(
        cache_dir=cache_dir,
        min_delay=args.min_delay,
        force_fetch=args.force_fetch,
        skip_network=args.skip_network,
    )

    pm_verses = []
    shaivam_verses = []
    ws_verses = []
    source_reports: dict[str, Any] = {}
    sources_used: list[dict[str, str]] = []

    if "pm" in enabled:
        print("[1/4] Fetching & parsing Project Madurai (7 UTF-8 HTML files)...")
        pm_verses, pm_report = fetch_and_parse_pm(cache)
        source_reports["project_madurai"] = pm_report
        sources_used.append(
            {
                "id": "project_madurai",
                "name": "Project Madurai UTF-8 E-Texts",
                "base_url": "https://www.projectmadurai.org",
            }
        )
        print(f"      Parsed {len(pm_verses)} raw Project Madurai verse blocks.")

    if "shaivam" in enabled:
        print("[2/4] Crawling & parsing Shaivam.org Tenth Thirumurai...")
        # By default crawl Tantram 4 (gap) + Tantram 1,3,5,6? Actually crawl all discovered unless skipped,
        # OR focus Tantram 4 + 3 when user wants speed. Wait: default to Tantram 3 & 4 when not --shaivam-all-tantrams
        # so runtime stays polite (~2-3 min instead of 4 min for 233 pages). Wait: let's check both!
        target = None if args.shaivam_all_tantrams else {3, 4}
        shaivam_verses, sh_report = fetch_and_parse_shaivam(cache, target_tantrams=target)
        source_reports["shaivam_org"] = sh_report
        sources_used.append(
            {
                "id": "shaivam_org",
                "name": "Shaivam.org Tenth Thirumurai",
                "base_url": "https://shaivam.org",
            }
        )
        print(
            f"      Fetched {sh_report['fetched_chapters']} chapters, extracted "
            f"{sh_report['tamil_verses_extracted']} Tamil songs "
            f"({sh_report['truncated_ssr_chapters_count']} SSR-truncated)."
        )

    if "wikisource" in enabled:
        print("[3/4] Fetching & parsing Tamil Wikisource API (all 10 subpages for reconciliation)...")
        ws_verses, ws_report = fetch_and_parse_wikisource(cache, tantrams=None)
        source_reports["tamil_wikisource"] = ws_report
        sources_used.append(
            {
                "id": "tamil_wikisource",
                "name": "Tamil Wikisource Thirumanthiram",
                "base_url": "https://ta.wikisource.org",
            }
        )
        print(f"      Parsed {len(ws_verses)} Tamil Wikisource verses.")

    print("[4/4] Reconciling, validating (Draft 2020-12), and writing artifacts...")
    dataset, reconcile_audit = reconcile_dataset(
        pm_verses=pm_verses,
        shaivam_verses=shaivam_verses,
        wikisource_verses=ws_verses,
        generated_at=cache.latest_timestamp(),
        sources_used=sources_used,
    )

    dataset_path = data_dir / "thirumanthiram.json"
    schema_path = data_dir / "thirumanthiram.schema.json"
    report_path = data_dir / "validation_report.json"
    checksums_path = data_dir / "checksums.sha256"

    write_json_canonical(schema_path, THIRUMANTHIRAM_SCHEMA)
    write_json_canonical(dataset_path, dataset)

    report = build_validation_report(
        dataset=dataset,
        schema=THIRUMANTHIRAM_SCHEMA,
        source_reports=source_reports,
        reconcile_audit=reconcile_audit,
    )
    write_json_canonical(report_path, report)
    write_checksums(
        root_dir=root,
        cache_dir=cache_dir,
        data_files=[dataset_path, schema_path, report_path],
        out_path=checksums_path,
    )

    print(
        f"Done. total_verses={report['total_verses']} "
        f"missing={report['missing_integers_count']} "
        f"schema_valid={report['schema_valid']} "
        f"nfc_violations={report['nfc_violations_count']} "
        f"non_4_lines={report['non_four_line_count']} "
        f"remaining_latin={report['remaining_latin_artifacts_count']}"
    )
    return 0 if report["schema_valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
