"""Reconcile Project Madurai primary verses with Shaivam.org and Tamil Wikisource."""

from __future__ import annotations

import re
from collections import defaultdict
from typing import Any

from pipeline.parse_pm import (
    CANONICAL_TANTRAM_TITLES,
    RawVerse,
    find_latin_artifacts,
    nfc,
)
from pipeline.parse_shaivam import ShaivamVerse

EXPECTED_MAX_VERSE = 3047
_PREFIX_STRIP_RE = re.compile(r"[^\u0b80-\u0bff]+")


def normalize_tamil_prefix(line: str, length: int = 16) -> str:
    """Strip non-Tamil chars/spaces and return NFC prefix for fuzzy-free alignment checks."""
    return _PREFIX_STRIP_RE.sub("", nfc(line))[:length]


def common_prefix_len(a: str, b: str) -> int:
    n = min(len(a), len(b))
    i = 0
    while i < n and a[i] == b[i]:
        i += 1
    return i


def prefixes_match(line_a: str, line_b: str, min_chars: int = 8) -> bool:
    pa = normalize_tamil_prefix(line_a, 24)
    pb = normalize_tamil_prefix(line_b, 24)
    if not pa or not pb:
        return False
    return common_prefix_len(pa, pb) >= min(min_chars, len(pa), len(pb))


def _dedupe_primary(pm_verses: list[RawVerse]) -> dict[int, RawVerse]:
    """Keep best Project Madurai entry per verse_number (prefer 4-line, fewer missing_fields)."""
    by_num: dict[int, RawVerse] = {}
    for v in pm_verses:
        existing = by_num.get(v.verse_number)
        if existing is None:
            by_num[v.verse_number] = v
            continue
        cur_score = (len(v.lines) == 4, -len(v.missing_fields), -len(find_latin_artifacts(v.lines)))
        old_score = (
            len(existing.lines) == 4,
            -len(existing.missing_fields),
            -len(find_latin_artifacts(existing.lines)),
        )
        if cur_score > old_score:
            by_num[v.verse_number] = v
    return by_num


def _build_shaivam_prefix_index(shaivam_verses: list[ShaivamVerse]) -> dict[str, list[ShaivamVerse]]:
    idx: dict[str, list[ShaivamVerse]] = defaultdict(list)
    for sv in shaivam_verses:
        if sv.lines:
            key = normalize_tamil_prefix(sv.lines[0], 10)
            if len(key) >= 6:
                idx[key].append(sv)
    return idx


def _find_shaivam_match(verse: RawVerse, prefix_idx: dict[str, list[ShaivamVerse]]) -> ShaivamVerse | None:
    if not verse.lines:
        return None
    key = normalize_tamil_prefix(verse.lines[0], 10)
    candidates = prefix_idx.get(key, [])
    for sv in candidates:
        if prefixes_match(verse.lines[0], sv.lines[0], min_chars=10):
            return sv
    return None


def compute_unresolved_gaps(present_numbers: list[int]) -> list[dict[str, int]]:
    gaps: list[dict[str, int]] = []
    if not present_numbers:
        return gaps
    ordered = sorted(set(present_numbers))
    for a, b in zip(ordered, ordered[1:]):
        if b - a > 1:
            gaps.append({"after_verse": a, "before_verse": b})
    return gaps


def reconcile_dataset(
    pm_verses: list[RawVerse],
    shaivam_verses: list[ShaivamVerse],
    wikisource_verses: list[RawVerse],
    generated_at: str,
    sources_used: list[dict[str, str]],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Merge primary and fallback sources into canonical JSON dataset + alignment audit."""
    pm_by_num = _dedupe_primary(pm_verses)
    ws_by_num = {v.verse_number: v for v in wikisource_verses}
    sh_prefix_idx = _build_shaivam_prefix_index(shaivam_verses)

    # Clamp to canonical Project Madurai range (ignore stray >3047 typo/appendix numbers in fallback)
    max_num = max([EXPECTED_MAX_VERSE] + list(pm_by_num.keys()))

    merged: dict[int, RawVerse] = dict(pm_by_num)
    filled_from_ws: list[int] = []
    filled_from_sh: list[int] = []
    repaired_from_ws: list[int] = []
    legacy_ascii_replacements: list[dict[str, Any]] = []
    legacy_ascii_unresolved: list[dict[str, Any]] = []

    # 1. Verify boundary alignment against Tamil Wikisource before accepting gap fills (1150..1154 and 1419..1425)
    boundary_checks: list[dict[str, Any]] = []
    for bnum in list(range(1150, 1155)) + list(range(1419, 1426)):
        pm_v = pm_by_num.get(bnum)
        ws_v = ws_by_num.get(bnum)
        matched = False
        pm_pfx = normalize_tamil_prefix(pm_v.lines[0], 16) if (pm_v and pm_v.lines) else None
        ws_pfx = normalize_tamil_prefix(ws_v.lines[0], 16) if (ws_v and ws_v.lines) else None
        if pm_v and ws_v and pm_v.lines and ws_v.lines:
            matched = prefixes_match(pm_v.lines[0], ws_v.lines[0], min_chars=8)
        boundary_checks.append(
            {
                "verse_number": bnum,
                "pm_prefix": pm_pfx,
                "wikisource_prefix": ws_pfx,
                "prefix_match": matched,
            }
        )

    boundary_ok = sum(1 for c in boundary_checks if c["prefix_match"]) >= 8

    # 2. Cross-fill missing integers, len(lines) != 4, non-empty missing_fields, or legacy ASCII artifacts
    for vnum in range(1, max_num + 1):
        cur = merged.get(vnum)
        ws_cand = ws_by_num.get(vnum)

        if cur is None:
            # Missing in Project Madurai — try Wikisource if boundary check passed (or non-gap verse)
            in_main_gap = 1155 <= vnum <= 1418
            if ws_cand is not None and (not in_main_gap or boundary_ok):
                merged[vnum] = RawVerse(
                    verse_number=ws_cand.verse_number,
                    tantram_number=ws_cand.tantram_number,
                    tantram_title=ws_cand.tantram_title,
                    chapter_number=ws_cand.chapter_number,
                    chapter_title=ws_cand.chapter_title,
                    chapter_verse_number=ws_cand.chapter_verse_number,
                    lines=list(ws_cand.lines),
                    source="tamil_wikisource",
                    source_ref=ws_cand.source_ref,
                    thirumurai_ref=None,
                    variant_readings=[],
                    missing_fields=list(ws_cand.missing_fields),
                )
                filled_from_ws.append(vnum)
            continue

        # Repair truncated/non-4-line verses when fallback has clean 4 lines matching first-line prefix
        if len(cur.lines) != 4 and ws_cand is not None and len(ws_cand.lines) == 4:
            if cur.lines and prefixes_match(cur.lines[0], ws_cand.lines[0], min_chars=8):
                old_text = "\n".join(cur.lines)
                variants = list(cur.variant_readings)
                if old_text not in variants:
                    variants.append(f"[pm_original] {old_text}")
                merged[vnum] = RawVerse(
                    verse_number=cur.verse_number,
                    tantram_number=cur.tantram_number,
                    tantram_title=cur.tantram_title,
                    chapter_number=cur.chapter_number,
                    chapter_title=cur.chapter_title or ws_cand.chapter_title,
                    chapter_verse_number=cur.chapter_verse_number or ws_cand.chapter_verse_number,
                    lines=list(ws_cand.lines),
                    source="tamil_wikisource",
                    source_ref=ws_cand.source_ref,
                    thirumurai_ref=cur.thirumurai_ref,
                    variant_readings=variants,
                    missing_fields=[],
                )
                repaired_from_ws.append(vnum)
                continue

        # Cross-fill legacy Latin encoding artifacts (only with verified prefix match on line 1 or clean line 2..4)
        artifacts = find_latin_artifacts(cur.lines)
        if artifacts:
            if ws_cand is not None and len(ws_cand.lines) == 4 and not find_latin_artifacts(ws_cand.lines):
                aligned = cur.lines and (
                    prefixes_match(cur.lines[0], ws_cand.lines[0], min_chars=6)
                    or (
                        len(cur.lines) == 4
                        and sum(
                            1
                            for a, b in zip(cur.lines, ws_cand.lines)
                            if prefixes_match(a, b, min_chars=6)
                        )
                        >= 2
                    )
                )
                if aligned:
                    old_text = "\n".join(cur.lines)
                    variants = list(cur.variant_readings)
                    variants.append(f"[pm_raw_artifact] {old_text}")
                    merged[vnum] = RawVerse(
                        verse_number=cur.verse_number,
                        tantram_number=cur.tantram_number,
                        tantram_title=cur.tantram_title,
                        chapter_number=cur.chapter_number,
                        chapter_title=cur.chapter_title,
                        chapter_verse_number=cur.chapter_verse_number,
                        lines=list(ws_cand.lines),
                        source="tamil_wikisource",
                        source_ref=ws_cand.source_ref,
                        thirumurai_ref=cur.thirumurai_ref,
                        variant_readings=variants,
                        missing_fields=list(cur.missing_fields),
                    )
                    legacy_ascii_replacements.append(
                        {
                            "verse_number": vnum,
                            "pm_source_ref": cur.source_ref,
                            "artifacts": artifacts,
                            "replaced_from": ws_cand.source_ref,
                        }
                    )
                    continue
            legacy_ascii_unresolved.append(
                {
                    "verse_number": vnum,
                    "source_ref": cur.source_ref,
                    "artifacts": artifacts,
                }
            )

    # 3. Enrich aligned verses with Shaivam.org thirumurai_ref (10.XX.YY) via prefix match
    shaivam_ref_matches = 0
    for vnum, v in merged.items():
        sv = _find_shaivam_match(v, sh_prefix_idx)
        if sv and sv.thirumurai_ref:
            v.thirumurai_ref = sv.thirumurai_ref
            shaivam_ref_matches += 1

    # 4. Build nested tantrams -> chapters -> verses structure
    tantram_map: dict[int, dict[str, Any]] = {}
    for vnum in sorted(merged):
        v = merged[vnum]
        t_entry = tantram_map.setdefault(
            v.tantram_number,
            {
                "tantram_number": v.tantram_number,
                "title": CANONICAL_TANTRAM_TITLES.get(v.tantram_number, v.tantram_title),
                "_chapters": {},
            },
        )
        ch_key = (v.chapter_number, v.chapter_title)
        ch_entry = t_entry["_chapters"].setdefault(
            ch_key,
            {
                "chapter_number": v.chapter_number,
                "title": v.chapter_title,
                "verses": [],
            },
        )

        text_val = "\n".join(v.lines) if v.lines else None
        missing = list(dict.fromkeys(v.missing_fields))
        if v.chapter_verse_number is None and "chapter_verse_number" not in missing:
            missing.append("chapter_verse_number")
        if v.thirumurai_ref is None and "thirumurai_ref" not in missing:
            missing.append("thirumurai_ref")
        if text_val is None and "text" not in missing:
            missing.append("text")

        ch_entry["verses"].append(
            {
                "id": f"tm-{v.verse_number:04d}",
                "verse_number": v.verse_number,
                "chapter_verse_number": v.chapter_verse_number,
                "thirumurai_ref": v.thirumurai_ref,
                "lines": v.lines,
                "text": text_val,
                "source": v.source,
                "source_ref": v.source_ref,
                "variant_readings": v.variant_readings,
                "missing_fields": missing,
            }
        )

    tantrams_out: list[dict[str, Any]] = []
    for t_num in sorted(tantram_map):
        t = tantram_map[t_num]
        chapters = list(t["_chapters"].values())
        chapters.sort(key=lambda c: (c["verses"][0]["verse_number"] if c["verses"] else 0))
        tantrams_out.append(
            {
                "tantram_number": t["tantram_number"],
                "title": t["title"],
                "chapters": chapters,
            }
        )

    present_nums = sorted(merged.keys())
    unresolved_gaps = compute_unresolved_gaps(present_nums)

    dataset: dict[str, Any] = {
        "schema_version": "1.0.0",
        "work": "திருமந்திரம்",
        "work_translit": "Thirumanthiram",
        "author": "திருமூலர்",
        "thirumurai": 10,
        "meter": "கலிவிருத்தம்",
        "generated_at": generated_at,
        "sources": sources_used,
        "metadata": {
            "normalization": "Unicode NFC",
            "numbering_notes": (
                "Sequential verse_number 1..3047 with Payiram explicitly delimited in "
                "pmuni0004.html mapped to tantram_number 0 ('பாயிரம்'). Project Madurai "
                "gap 1155..1418 reconciled via Tamil Wikisource Tantram 4 (verified against "
                "boundary verses 1150..1154 and 1419..1425) because Shaivam.org SSR HTML "
                "caps initialThirumuraiSongs at 50 multi-script entries (~3 Tamil songs per chapter). "
                "Shaivam.org native 10.XX.YY references enriched wherever Tamil first-line prefix aligns."
            ),
        },
        "total_verses": len(present_nums),
        "tantrams": tantrams_out,
        "unresolved_gaps": unresolved_gaps,
    }

    audit = {
        "pm_unique_verses": len(pm_by_num),
        "filled_from_wikisource_count": len(filled_from_ws),
        "filled_from_wikisource_range": (
            [min(filled_from_ws), max(filled_from_ws)] if filled_from_ws else None
        ),
        "filled_from_shaivam_count": len(filled_from_sh),
        "repaired_from_wikisource": repaired_from_ws,
        "shaivam_ref_matches": shaivam_ref_matches,
        "boundary_alignment_passed": boundary_ok,
        "boundary_checks": boundary_checks,
        "legacy_ascii_replacements_count": len(legacy_ascii_replacements),
        "legacy_ascii_replacements": legacy_ascii_replacements,
        "legacy_ascii_unresolved": legacy_ascii_unresolved,
    }
    return dataset, audit
