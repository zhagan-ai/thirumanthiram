"""Draft 2020-12 schema validation, automated QA audit, and SHA-256 checksum writer."""

from __future__ import annotations

import json
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

from pipeline.http_cache import atomic_write_text, sha256_file
from pipeline.parse_pm import find_latin_artifacts


def _iter_verses(dataset: dict[str, Any]):
    for tantram in dataset.get("tantrams", []):
        for chapter in tantram.get("chapters", []):
            for verse in chapter.get("verses", []):
                yield tantram["tantram_number"], chapter["chapter_number"], verse


def _check_nfc_recursive(obj: Any, path: str, violations: list[str]) -> None:
    if isinstance(obj, str):
        if obj != unicodedata.normalize("NFC", obj):
            violations.append(path)
    elif isinstance(obj, list):
        for i, item in enumerate(obj):
            _check_nfc_recursive(item, f"{path}[{i}]", violations)
    elif isinstance(obj, dict):
        for k, v in obj.items():
            if k != unicodedata.normalize("NFC", k):
                violations.append(f"{path}.<key:{k}>")
            _check_nfc_recursive(v, f"{path}.{k}", violations)


def build_validation_report(
    dataset: dict[str, Any],
    schema: dict[str, Any],
    source_reports: dict[str, Any],
    reconcile_audit: dict[str, Any],
    expected_max_verse: int = 3047,
) -> dict[str, Any]:
    """Validate dataset against Draft 2020-12 schema and run automated QA checks."""
    validator = Draft202012Validator(schema)
    schema_errors = [
        {"path": list(err.path), "message": err.message}
        for err in sorted(validator.iter_errors(dataset), key=lambda e: list(e.path))
    ]

    nfc_violations: list[str] = []
    _check_nfc_recursive(dataset, "$", nfc_violations)

    source_counts: Counter[str] = Counter()
    tantram_counts: Counter[int] = Counter()
    missing_field_counts: Counter[str] = Counter()
    non_four_line_verses: list[dict[str, Any]] = []
    text_mismatches: list[int] = []
    remaining_latin_artifacts: list[dict[str, Any]] = []

    seen_ids: set[str] = set()
    duplicate_ids: list[str] = []
    seen_nums: set[int] = set()
    duplicate_nums: list[int] = []
    all_nums: list[int] = []

    for t_num, _ch_num, verse in _iter_verses(dataset):
        vnum = verse["verse_number"]
        vid = verse["id"]
        all_nums.append(vnum)
        tantram_counts[t_num] += 1
        source_counts[verse["source"]] += 1

        if vid in seen_ids:
            duplicate_ids.append(vid)
        seen_ids.add(vid)

        if vnum in seen_nums:
            duplicate_nums.append(vnum)
        seen_nums.add(vnum)

        lines = verse["lines"]
        if len(lines) != 4:
            non_four_line_verses.append(
                {
                    "id": vid,
                    "verse_number": vnum,
                    "line_count": len(lines),
                    "source": verse["source"],
                    "source_ref": verse["source_ref"],
                }
            )
        expected_text = "\n".join(lines) if lines else None
        if verse["text"] != expected_text:
            text_mismatches.append(vnum)

        for mf in verse["missing_fields"]:
            missing_field_counts[mf] += 1

        hits = find_latin_artifacts(lines)
        if hits:
            remaining_latin_artifacts.append(
                {"id": vid, "verse_number": vnum, "source": verse["source"], "tokens": hits}
            )

    missing_integers = sorted(set(range(1, expected_max_verse + 1)) - seen_nums)

    return {
        "schema_valid": len(schema_errors) == 0,
        "schema_error_count": len(schema_errors),
        "schema_errors": schema_errors[:50],
        "total_verses": dataset["total_verses"],
        "counted_verses": len(all_nums),
        "total_matches_counted": dataset["total_verses"] == len(all_nums),
        "expected_max_verse": expected_max_verse,
        "min_verse": min(all_nums) if all_nums else None,
        "max_verse": max(all_nums) if all_nums else None,
        "missing_integers_count": len(missing_integers),
        "missing_integers": missing_integers,
        "unresolved_gaps": dataset["unresolved_gaps"],
        "duplicate_ids": duplicate_ids,
        "duplicate_verse_numbers": duplicate_nums,
        "nfc_violations_count": len(nfc_violations),
        "nfc_violations": nfc_violations[:50],
        "text_mismatch_count": len(text_mismatches),
        "text_mismatches": text_mismatches[:50],
        "non_four_line_count": len(non_four_line_verses),
        "non_four_line_verses": non_four_line_verses[:100],
        "remaining_latin_artifacts_count": len(remaining_latin_artifacts),
        "remaining_latin_artifacts": remaining_latin_artifacts[:100],
        "source_counts": dict(sorted(source_counts.items())),
        "tantram_counts": {str(k): v for k, v in sorted(tantram_counts.items())},
        "missing_field_counts": dict(sorted(missing_field_counts.items())),
        "reconciliation": reconcile_audit,
        "sources": source_reports,
    }


def write_checksums(root_dir: Path, cache_dir: Path, data_files: list[Path], out_path: Path) -> None:
    """Write deterministic SHA-256 digest file for cached inputs and generated outputs."""
    targets: list[Path] = []
    if cache_dir.exists():
        for p in cache_dir.rglob("*"):
            if p.is_file() and not p.name.endswith(".tmp"):
                targets.append(p)
    for df in data_files:
        if df.exists():
            targets.append(df)

    # Sort deterministically by POSIX path relative to root_dir
    unique_sorted = sorted(set(targets), key=lambda p: p.relative_to(root_dir).as_posix())
    lines = [
        f"{sha256_file(p)}  {p.relative_to(root_dir).as_posix()}"
        for p in unique_sorted
    ]
    atomic_write_text(out_path, "\n".join(lines) + "\n")


def write_json_canonical(path: Path, payload: dict[str, Any]) -> None:
    """Write UTF-8 JSON with ensure_ascii=False, indent=2, and deterministic LF newlines."""
    text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    atomic_write_text(path, text)
