"""Parser for Tamil Wikisource Thirumanthiram subpages via MediaWiki API."""

from __future__ import annotations

import json
import re
from typing import Any

from pipeline.http_cache import HttpCache
from pipeline.parse_pm import CANONICAL_TANTRAM_TITLES, RawVerse, has_tamil, nfc

WIKISOURCE_API_URL = "https://ta.wikisource.org/w/api.php"

WIKISOURCE_PAGES: list[tuple[int, str, str]] = [
    (0, "payiram.json", "திருமந்திரம்/பாயிரம்"),
    (1, "tantram_1.json", "திருமந்திரம்/முதலாம் தந்திரம்"),
    (2, "tantram_2.json", "திருமந்திரம்/இரண்டாம் தந்திரம்"),
    (3, "tantram_3.json", "திருமந்திரம்/மூன்றாம் தந்திரம்"),
    (4, "tantram_4.json", "திருமந்திரம்/நான்காம் தந்திரம்"),
    (5, "tantram_5.json", "திருமந்திரம்/ஐந்தாம் தந்திரம்"),
    (6, "tantram_6.json", "திருமந்திரம்/ஆறாம் தந்திரம்"),
    (7, "tantram_7.json", "திருமந்திரம்/ஏழாம் தந்திரம்"),
    (8, "tantram_8.json", "திருமந்திரம்/எட்டாம் தந்திரம்"),
    (9, "tantram_9.json", "திருமந்திரம்/ஒன்பதாம் தந்திரம்"),
]

_CH_HEADER_RE = re.compile(r"^===\s*(.+?)\s*===\s*$")
_CH_NUM_TITLE_RE = re.compile(r"^(\d{1,3})\s*\.?\s*(.+)$")
_VERSE_START_RE = re.compile(r"^\s*(\d{1,4})\s*(?:\.|<br\s*/?>\s*\.?)\s*(.*)$", re.IGNORECASE)
_BR_RE = re.compile(r"<br\s*/?>", re.IGNORECASE)
_TEMPLATE_RE = re.compile(r"\{\{[^{}]*\}\}")
_WIKILINK_RE = re.compile(r"\[\[(?:[^|\]]*\|)?([^\]]+)\]\]")
_HTML_TAG_RE = re.compile(r"<[^>]+>")


def _strip_markup(text: str) -> str:
    prev = None
    cur = text
    while prev != cur:
        prev = cur
        cur = _TEMPLATE_RE.sub("", cur)
    cur = _WIKILINK_RE.sub(r"\1", cur)
    cur = _HTML_TAG_RE.sub("", cur)
    cur = cur.replace("'''", "").replace("''", "")
    return cur


def _split_lines(body: str) -> list[str]:
    text = _BR_RE.sub("\n", body)
    text = _strip_markup(text)
    lines: list[str] = []
    for raw in text.splitlines():
        cleaned = nfc(re.sub(r"\s+", " ", raw.replace("\xa0", " ")).strip())
        if not cleaned or cleaned.startswith("[[Category") or cleaned.startswith("==") or cleaned.startswith("|"):
            continue
        if has_tamil(cleaned):
            lines.append(cleaned)
    return lines


def parse_wikisource_wikitext(wikitext: str, tantram_num: int, source_ref: str) -> list[RawVerse]:
    """Parse one Tamil Wikisource Thirumanthiram tantram wikitext page."""
    tantram_title = CANONICAL_TANTRAM_TITLES[tantram_num]
    chapter_num = 0
    chapter_title: str | None = None
    chapter_verse_counter = 0

    verses: list[RawVerse] = []
    cur_num: int | None = None
    cur_buf: list[str] = []

    def flush() -> None:
        nonlocal cur_num, cur_buf, chapter_verse_counter
        if cur_num is None:
            return
        lines = _split_lines("\n".join(cur_buf))
        if lines:
            chapter_verse_counter += 1
            missing: list[str] = []
            if chapter_title is None:
                missing.append("chapter_title")
            verses.append(
                RawVerse(
                    verse_number=cur_num,
                    tantram_number=tantram_num,
                    tantram_title=tantram_title,
                    chapter_number=chapter_num if chapter_num > 0 else 1,
                    chapter_title=chapter_title,
                    chapter_verse_number=chapter_verse_counter,
                    lines=lines,
                    source="tamil_wikisource",
                    source_ref=source_ref,
                    thirumurai_ref=None,
                    variant_readings=[],
                    missing_fields=missing,
                )
            )
        cur_num = None
        cur_buf = []

    for raw_line in wikitext.splitlines():
        line = raw_line.strip()
        if not line:
            if cur_num is not None:
                flush()
            continue

        # Skip header templates and level-2 headings
        if line.startswith("{{") or line.startswith("|") or line.startswith("}}"):
            continue
        if line.startswith("==") and not line.startswith("==="):
            flush()
            continue

        # Chapter heading: ===1.அசபை===
        mch = _CH_HEADER_RE.match(line)
        if mch:
            flush()
            raw_ch = nfc(_strip_markup(mch.group(1)).strip())
            mn = _CH_NUM_TITLE_RE.match(raw_ch)
            if mn and has_tamil(mn.group(2)):
                chapter_num = int(mn.group(1))
                chapter_title = nfc(mn.group(2).strip())
            else:
                chapter_num += 1
                chapter_title = raw_ch or None
            chapter_verse_counter = 0
            continue

        # Verse start: "1155.<br />line1 <br />..."
        mv = _VERSE_START_RE.match(line)
        if mv and int(mv.group(1)) >= 1:
            flush()
            cur_num = int(mv.group(1))
            rest = mv.group(2).strip()
            if rest:
                cur_buf.append(rest)
            continue

        if cur_num is not None:
            cur_buf.append(line)

    flush()
    return verses


def fetch_and_parse_wikisource(
    cache: HttpCache,
    tantrams: set[int] | None = None,
) -> tuple[list[RawVerse], dict[str, Any]]:
    """Fetch & cache Tamil Wikisource API JSON payloads and parse verses."""
    all_verses: list[RawVerse] = []
    page_stats: list[dict[str, Any]] = []

    for t_num, filename, title in WIKISOURCE_PAGES:
        if tantrams is not None and t_num not in tantrams:
            continue
        params = {
            "action": "query",
            "prop": "revisions",
            "titles": title,
            "rvprop": "content",
            "rvslots": "main",
            "format": "json",
        }
        payload_text, _ = cache.fetch_text(
            WIKISOURCE_API_URL,
            f"wikisource/{filename}",
            params=params,
        )
        data = json.loads(payload_text)
        pages = data.get("query", {}).get("pages", {})
        page = next(iter(pages.values()), {})
        revs = page.get("revisions") or []
        wikitext = revs[0]["slots"]["main"]["*"] if revs else ""
        source_ref = f"wikisource/{filename}"
        parsed = parse_wikisource_wikitext(wikitext, t_num, source_ref)
        all_verses.extend(parsed)
        nums = [v.verse_number for v in parsed]
        page_stats.append(
            {
                "tantram": t_num,
                "title": title,
                "file": source_ref,
                "verse_count": len(parsed),
                "min_verse": min(nums) if nums else None,
                "max_verse": max(nums) if nums else None,
            }
        )

    return all_verses, {"pages": page_stats}
