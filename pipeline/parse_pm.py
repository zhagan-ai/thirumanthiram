"""Parser for the 7 Project Madurai UTF-8 HTML files of Thirumanthiram."""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from typing import Any

from bs4 import BeautifulSoup

from pipeline.http_cache import HttpCache

PM_BASE_URL = "https://www.projectmadurai.org/pm_etexts/utf8"

PM_FILES: list[dict[str, Any]] = [
    {"filename": "pmuni0004.html", "default_tantram": 0, "expected_range": (1, 548)},
    {"filename": "pmuni0009_01.html", "default_tantram": 3, "expected_range": (549, 883)},
    {"filename": "pmuni0009_02.html", "default_tantram": 4, "expected_range": (884, 1154)},
    {"filename": "pmuni0009_03.html", "default_tantram": 5, "expected_range": (1419, 1703)},
    {"filename": "pmuni0010_01.html", "default_tantram": 7, "expected_range": (1704, 2121)},
    {"filename": "pmuni0010_02.html", "default_tantram": 8, "expected_range": (2122, 2648)},
    {"filename": "pmuni0010_03.html", "default_tantram": 9, "expected_range": (2649, 3047)},
]

CANONICAL_TANTRAM_TITLES: dict[int, str] = {
    0: "பாயிரம்",
    1: "முதல் தந்திரம்",
    2: "இரண்டாம் தந்திரம்",
    3: "மூன்றாம் தந்திரம்",
    4: "நான்காம் தந்திரம்",
    5: "ஐந்தாம் தந்திரம்",
    6: "ஆறாம் தந்திரம்",
    7: "ஏழாம் தந்திரம்",
    8: "எட்டாம் தந்திரம்",
    9: "ஒன்பதாம் தந்திரம்",
}

_TANTRAM_ORDINALS: dict[str, int] = {
    "பாயிரம்": 0,
    "முதல்": 1,
    "முதலாம்": 1,
    "இரண்டாம்": 2,
    "இரண்டாந்": 2,
    "மூன்றாம்": 3,
    "மூன்றாந்": 3,
    "நான்காம்": 4,
    "நான்காந்": 4,
    "ஐந்தாம்": 5,
    "ஐந்தாந்": 5,
    "ஆறாம்": 6,
    "ஆறாந்": 6,
    "ஏழாம்": 7,
    "ஏழாந்": 7,
    "எட்டாம்": 8,
    "எட்டாந்": 8,
    "ஒன்பதாம்": 9,
    "ஒன்பதாந்": 9,
}

# Match standalone verse numbers in all 3 Project Madurai styles:
#   "1154."   ".550.."   "1421"   ". 550."   "1423.."   "1."
_VERSE_NUM_RE = re.compile(r"^\.*\s*(\d{1,4})\s*\.*$")

# Match inline verse number + line1 or short subheading:
#   "526..தெளிவுறு ஞானத்துச் சிந்தையின் உள்ளே"   "997.   தம்பனம்"
_INLINE_VERSE_NUM_RE = re.compile(r"^\.*\s*(\d{1,4})\s*\.+\s*(.+)$")

# Match chapter headings:
#   "1. உபதேசம்"   ".2.. இயமம்"   ".(2). பிரைச்சதம்"   "2.  அசுத்த சைவம்"
_CHAPTER_RE = re.compile(r"^\.*\s*\(?(\d{1,3})\)?\s*\.+\s+(.+)$")

# Variant footnote line below a verse:
#   "(1). ஞாலத்துள்"   ".(1). யாக்கத்திற்"   "(2) ..."
_VARIANT_LINE_RE = re.compile(r"^\.*\s*\(\d+\)\s*\.?\s*(.+)$")

# Trailing chapter-verse number at the end of the final verse line:
#   "நித்தம் பரஞ்சுத்த சைவர்க்கு நேயமே.               2"
_TRAILING_CH_VERSE_RE = re.compile(r"^(.*\S)\s{2,}(\d{1,3})\s*$")

# Stray ASCII letter adjacent to Tamil characters (legacy font artifact)
_TAMIL_LATIN_ARTIFACT_RE = re.compile(r"[\u0b80-\u0bff]+[A-Za-z]+[\u0b80-\u0bff]*|[A-Za-z]+[\u0b80-\u0bff]+")

_TAMIL_CHAR_RE = re.compile(r"[\u0b80-\u0bff]")
_SEPARATOR_RE = re.compile(r"^[-_=*#\s.]{3,}$")
_END_MARKER_RE = re.compile(r"முற்றிற்று")
_ENGLISH_FOOTER_RE = re.compile(
    r"(This etext|This file|This unicode|Please send|Feel free|Webmaster|Copyright|Project Madurai)",
    re.IGNORECASE,
)


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def clean_ws(text: str) -> str:
    # Preserve archaic Tamil verbatim; only normalize Unicode NFC and collapse horizontal spaces.
    return nfc(re.sub(r"[\t\xa0]+", " ", text).strip())


def has_tamil(text: str) -> bool:
    return bool(_TAMIL_CHAR_RE.search(text))


def find_latin_artifacts(lines: list[str]) -> list[str]:
    hits: list[str] = []
    for line in lines:
        hits.extend(_TAMIL_LATIN_ARTIFACT_RE.findall(line))
    return hits


@dataclass
class RawVerse:
    verse_number: int
    tantram_number: int
    tantram_title: str | None
    chapter_number: int
    chapter_title: str | None
    chapter_verse_number: int | None
    lines: list[str]
    source: str
    source_ref: str
    thirumurai_ref: str | None = None
    variant_readings: list[str] = field(default_factory=list)
    missing_fields: list[str] = field(default_factory=list)


def _detect_tantram_heading(line: str, in_content: bool = False) -> int | None:
    stripped = clean_ws(line)
    if _END_MARKER_RE.search(stripped):
        return None
    if len(stripped) > 75 or _VERSE_NUM_RE.match(stripped):
        return None
    # Match "திருமந்திரம் - ஆறாம் தந்திரம் (1573-1703)" inside body (e.g. pmuni0009_03.html)
    if in_content:
        mt = re.match(r"^திருமந்திரம்\s*[-–]\s*(\S+)\s+தந்திரம்(?:\s*\(\s*\d+\s*[-–]\s*\d+\s*\))?\s*$", stripped)
        if mt and mt.group(1) in _TANTRAM_ORDINALS:
            return _TANTRAM_ORDINALS[mt.group(1)]
    # Skip preamble range lines such as "நான்காம் தந்திரம் (884- 1154)"
    if re.search(r"\(\s*\d+\s*[-–]\s*\d+", stripped):
        return None
    if stripped == "பாயிரம்" or stripped.startswith("பாயிரம் "):
        return 0
    for word, num in _TANTRAM_ORDINALS.items():
        if num == 0:
            continue
        if re.match(rf"^{re.escape(word)}\s+தந்திரம்\s*$", stripped):
            return num
    return None


def _is_end_of_tantram_header(line: str) -> bool:
    return bool(_END_MARKER_RE.search(line) and ("தந்திரம்" in line or "பாயிரம்" in line))


def _is_noise_line(line: str) -> bool:
    if not line:
        return True
    if _SEPARATOR_RE.match(line):
        return True
    if _ENGLISH_FOOTER_RE.search(line):
        return True
    if not has_tamil(line) and not _VERSE_NUM_RE.match(line):
        return True
    return False


def _finalize_verse(
    verse_num: int,
    tantram_num: int,
    tantram_title: str,
    chapter_num: int,
    chapter_title: str | None,
    raw_lines: list[str],
    variants: list[str],
    source_ref: str,
) -> RawVerse:
    lines: list[str] = []
    ch_verse_num: int | None = None

    for i, line in enumerate(raw_lines):
        cleaned = nfc(line.replace("\xa0", " ").rstrip())
        # Check trailing chapter-verse number on the last poetic line (two or more spaces before digits)
        if i == len(raw_lines) - 1:
            m = _TRAILING_CH_VERSE_RE.match(cleaned)
            if m:
                cleaned = m.group(1).rstrip()
                ch_verse_num = int(m.group(2))
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        if cleaned:
            lines.append(cleaned)

    missing: list[str] = []
    if ch_verse_num is None:
        missing.append("chapter_verse_number")
    if chapter_title is None:
        missing.append("chapter_title")
    if not lines:
        missing.append("lines")
        missing.append("text")

    return RawVerse(
        verse_number=verse_num,
        tantram_number=tantram_num,
        tantram_title=nfc(tantram_title),
        chapter_number=chapter_num,
        chapter_title=nfc(chapter_title) if chapter_title else None,
        chapter_verse_number=ch_verse_num,
        lines=lines,
        source="project_madurai",
        source_ref=source_ref,
        thirumurai_ref=None,
        variant_readings=[nfc(v) for v in variants],
        missing_fields=missing,
    )


def parse_pm_html(html: str, filename: str, default_tantram: int) -> list[RawVerse]:
    """Parse one Project Madurai UTF-8 HTML file into RawVerse objects."""
    soup = BeautifulSoup(html, "html.parser")
    raw_text = soup.get_text("\n")
    raw_lines = raw_text.splitlines()

    tantram_num = default_tantram
    tantram_title = CANONICAL_TANTRAM_TITLES.get(tantram_num, f"தந்திரம் {tantram_num}")
    chapter_num = 0
    chapter_title: str | None = None
    in_content = False

    verses: list[RawVerse] = []
    cur_verse_num: int | None = None
    cur_lines: list[str] = []
    cur_variants: list[str] = []

    def flush() -> None:
        nonlocal cur_verse_num, cur_lines, cur_variants
        if cur_verse_num is not None and (cur_lines or cur_variants):
            verses.append(
                _finalize_verse(
                    verse_num=cur_verse_num,
                    tantram_num=tantram_num,
                    tantram_title=tantram_title,
                    chapter_num=chapter_num if chapter_num > 0 else 1,
                    chapter_title=chapter_title,
                    raw_lines=cur_lines,
                    variants=cur_variants,
                    source_ref=filename,
                )
            )
        cur_verse_num = None
        cur_lines = []
        cur_variants = []

    for orig_line in raw_lines:
        stripped = clean_ws(orig_line)
        if not stripped:
            continue

        # Stop processing at English colophon/footer after content has started
        if in_content and _ENGLISH_FOOTER_RE.search(stripped):
            flush()
            break

        # Detect verse number marker (starts content even if header was odd)
        mv = _VERSE_NUM_RE.match(stripped)
        if mv:
            num = int(mv.group(1))
            # Avoid mistaking stray small standalone numbers in intro metadata before content starts
            if in_content or (1 <= num <= 3100):
                # Extra guard: ignore bare single/double digit inside HTML preamble before Tamil starts
                if not in_content and num < 5 and filename != "pmuni0004.html":
                    continue
                flush()
                in_content = True
                cur_verse_num = num
                continue

        # Detect explicit tantram end markers
        if in_content and _is_end_of_tantram_header(stripped):
            flush()
            continue

        # Detect Payiram / Tantram headings
        t_num = _detect_tantram_heading(stripped, in_content=in_content)
        if t_num is not None:
            flush()
            tantram_num = t_num
            tantram_title = CANONICAL_TANTRAM_TITLES[t_num]
            chapter_num = 0
            chapter_title = None
            in_content = True
            continue

        if _SEPARATOR_RE.match(stripped):
            continue

        # Detect inline verse number + text BEFORE chapter heading (e.g., "526..தெளிவுறு..." or "997.   தம்பனம்")
        miv = _INLINE_VERSE_NUM_RE.match(stripped)
        if miv and in_content and not stripped.startswith("(") and not stripped.startswith(".("):
            cand_num = int(miv.group(1))
            rest = clean_ws(miv.group(2))
            if (
                has_tamil(rest)
                and (
                    (cur_verse_num is not None and cur_verse_num + 1 <= cand_num <= cur_verse_num + 5)
                    or (cur_verse_num is None and cand_num >= 100)
                )
            ):
                flush()
                cur_verse_num = cand_num
                # Subheading (1-2 words, e.g. "997.   தம்பனம்") vs real poetic line 1 (>=3 words)
                if len(rest.split()) >= 3:
                    cur_lines.append(rest)
                continue

        # Detect chapter headings (only when Tamil text follows)
        mc = _CHAPTER_RE.match(stripped)
        if mc and has_tamil(mc.group(2)):
            cand_num = int(mc.group(1))
            cand_title = clean_ws(mc.group(2))
            # Ignore numbered English instruction lines or variant lines like "(1). ஞாலத்துள்"
            if (
                not stripped.startswith("(")
                and not stripped.startswith(".(")
                and not _VARIANT_LINE_RE.match(stripped)
                and len(cand_title) <= 65
                and (in_content or cand_num == 1)
            ):
                flush()
                in_content = True
                chapter_num = cand_num
                chapter_title = cand_title
                continue

        # Variant footnote lines belong to current verse (only AFTER 4 poetic lines, never swallowing lines 1..4)
        if cur_verse_num is not None:
            mvar = _VARIANT_LINE_RE.match(stripped)
            if (mvar and has_tamil(mvar.group(1))) or (re.match(r"^\.\(\d+\)\.", stripped) and has_tamil(stripped)):
                if len(cur_lines) >= 4:
                    cur_variants.append(stripped)
                    continue
                # Inline variant marker inside poetic line 1..4 (e.g. ".(1). உரைத்தன வற்கரி ஒன்று மூடிய")
                cur_lines.append(orig_line.rstrip())
                continue

        if not in_content:
            continue

        if _is_noise_line(stripped):
            continue

        # Check chapter heading formatted specifically as ".(N). title" in pmuni0009_01
        mch_paren = re.match(r"^\.\((\d+)\)\.\s+(.+)$", stripped)
        if mch_paren and cur_verse_num is None and has_tamil(mch_paren.group(2)):
            chapter_num = int(mch_paren.group(1))
            chapter_title = clean_ws(mch_paren.group(2))
            continue

        if cur_verse_num is not None:
            # Skip 1-word section subheadings after a completed 4-line verse (e.g., "மந்ததரம்" after 1517)
            if len(cur_lines) >= 4 and len(stripped.split()) == 1 and _TRAILING_CH_VERSE_RE.match(nfc(cur_lines[-1].replace("\xa0", " ").rstrip())):
                continue
            # Keep raw spacing (only strip leading whitespace) so trailing chapter-verse number stays detectable
            cur_lines.append(orig_line.rstrip())

    flush()
    # Repair isolated single-verse source-HTML numbering typos (e.g. 3018, 3219, 3020 -> 3019)
    # without altering any Tamil verse text.
    for i in range(1, len(verses) - 1):
        prev_n = verses[i - 1].verse_number
        cur_n = verses[i].verse_number
        next_n = verses[i + 1].verse_number
        if next_n - prev_n == 2 and cur_n != prev_n + 1:
            verses[i].verse_number = prev_n + 1
    return verses


def fetch_and_parse_pm(cache: HttpCache) -> tuple[list[RawVerse], dict[str, Any]]:
    """Download/cache all 7 Project Madurai HTML files and parse verses."""
    all_verses: list[RawVerse] = []
    file_stats: list[dict[str, Any]] = []

    for spec in PM_FILES:
        fn = spec["filename"]
        url = f"{PM_BASE_URL}/{fn}"
        html, _path = cache.fetch_text(url, f"project_madurai/{fn}")
        parsed = parse_pm_html(html, fn, spec["default_tantram"])
        all_verses.extend(parsed)
        nums = [v.verse_number for v in parsed]
        file_stats.append(
            {
                "filename": fn,
                "url": url,
                "verse_count": len(parsed),
                "min_verse": min(nums) if nums else None,
                "max_verse": max(nums) if nums else None,
                "expected_range": list(spec["expected_range"]),
                "non_four_line_count": sum(1 for v in parsed if len(v.lines) != 4),
            }
        )

    return all_verses, {"files": file_stats}
