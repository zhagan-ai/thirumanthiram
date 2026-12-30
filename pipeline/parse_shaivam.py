"""Crawler & parser for Shaivam.org Tenth Thirumurai (Next.js SSR __NEXT_DATA__)."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any

from bs4 import BeautifulSoup

from pipeline.http_cache import HttpCache
from pipeline.parse_pm import has_tamil, nfc

SHAIVAM_BASE_URL = "https://www.shaivam.org"
SHAIVAM_INDEX_URL = f"{SHAIVAM_BASE_URL}/thirumurai/tenth-thirumurai"
SHAIVAM_SITEMAP_URL = f"{SHAIVAM_BASE_URL}/sitemap.xml"

_REF_RE = re.compile(r"\b(10\.\d{2}\.\d{2,3})\b")
_GLOBAL_REF_RE = re.compile(r"^\s*10\.(\d{3,4})\b")
_LOC_RE = re.compile(r"<loc>([^<]+)</loc>")
_EXCLUDED_SLUGS = {
    "thirumanthiram-brief-of-the-tantras",
    "thirumanthiram-introduction",
}


@dataclass
class ShaivamVerse:
    thirumurai_ref: str | None
    chapter_title: str | None
    chapter_verse_number: int | None
    title_song_ref: str | None
    lines: list[str]
    source_ref: str
    slug: str


def extract_next_data(html: str) -> dict[str, Any] | None:
    soup = BeautifulSoup(html, "html.parser")
    tag = soup.find("script", id="__NEXT_DATA__")
    if not tag or not tag.string:
        return None
    try:
        return json.loads(tag.string)
    except json.JSONDecodeError:
        return None


def _slug_from_url(url: str) -> str:
    return url.rstrip("/").split("/")[-1]


def _extract_sidebar_slugs(data: dict[str, Any]) -> list[str]:
    pp = data.get("props", {}).get("pageProps", {})
    sidebar = pp.get("initialSidebarList") or []
    slugs: list[str] = []
    for item in sidebar:
        attrs = item.get("attributes") if isinstance(item, dict) else None
        if not attrs:
            continue
        slug = attrs.get("Thirumurai_url")
        if isinstance(slug, str) and slug.strip() and slug not in _EXCLUDED_SLUGS:
            slugs.append(slug.strip())
    return slugs


def _is_tamil_song(raw_song: str) -> bool:
    if not raw_song or not has_tamil(raw_song):
        return False
    # Reject entries dominated by non-Tamil Indic scripts
    tamil_count = sum(1 for ch in raw_song if "\u0b80" <= ch <= "\u0bff")
    other_indic = sum(1 for ch in raw_song if 0x0900 <= ord(ch) <= 0x0DFF and not ("\u0b80" <= ch <= "\u0bff"))
    return tamil_count > 0 and tamil_count >= other_indic


def parse_shaivam_chapter(html: str, slug: str) -> tuple[list[ShaivamVerse], dict[str, Any]]:
    """Extract Tamil songs and 10.XX.YY refs from one Shaivam.org SSR chapter HTML page."""
    data = extract_next_data(html)
    if not data:
        return [], {"slug": slug, "next_data": False, "total_entries": 0, "tamil_entries": 0, "truncated": False}

    pp = data.get("props", {}).get("pageProps", {})
    songs = pp.get("initialThirumuraiSongs") or []
    page_title = pp.get("initialTitle") or ""
    page_ref_match = _REF_RE.search(page_title)
    page_ref = page_ref_match.group(1) if page_ref_match else None

    out: list[ShaivamVerse] = []
    for item in songs:
        attrs = item.get("attributes") if isinstance(item, dict) else None
        if not attrs:
            continue
        raw_song = attrs.get("rawSong") or ""
        if not _is_tamil_song(raw_song):
            continue
        lines = [nfc(re.sub(r"\s+", " ", ln).strip()) for ln in raw_song.replace("\r\n", "\n").splitlines() if ln.strip()]
        if not lines:
            continue

        tm_data = (attrs.get("thirumurai") or {}).get("data") or {}
        tm_attrs = tm_data.get("attributes") or {}
        tm_title = nfc((tm_attrs.get("Thirumurai_title") or page_title).strip()) or None
        ref_m = _REF_RE.search(tm_title or "")
        ref = ref_m.group(1) if ref_m else page_ref

        song_no_raw = attrs.get("songNo")
        try:
            song_no = int(song_no_raw) if song_no_raw is not None else None
        except (TypeError, ValueError):
            song_no = None

        title_str = nfc(str(attrs.get("title") or "").strip())
        gm = _GLOBAL_REF_RE.match(title_str)
        title_song_ref = f"10.{gm.group(1)}" if gm else None

        out.append(
            ShaivamVerse(
                thirumurai_ref=ref,
                chapter_title=tm_title,
                chapter_verse_number=song_no,
                title_song_ref=title_song_ref,
                lines=lines,
                source_ref=f"{slug}.html",
                slug=slug,
            )
        )

    meta = {
        "slug": slug,
        "next_data": True,
        "ref": page_ref,
        "total_entries": len(songs),
        "tamil_entries": len(out),
        # Shaivam.org SSR caps initialThirumuraiSongs at 50 rows across scripts
        "truncated": len(songs) >= 50,
    }
    return out, meta


def discover_shaivam_slugs(cache: HttpCache) -> tuple[list[str], list[dict[str, str]]]:
    """Union chapter slugs from tenth-thirumurai sidebar and sitemap.xml."""
    slugs: list[str] = []
    seen: set[str] = set()
    errors: list[dict[str, str]] = []

    def add(slug: str) -> None:
        if slug and slug not in seen and slug not in _EXCLUDED_SLUGS:
            seen.add(slug)
            slugs.append(slug)

    try:
        idx_html, _ = cache.fetch_text(SHAIVAM_INDEX_URL, "shaivam/_index_tenth_thirumurai.html")
        idx_data = extract_next_data(idx_html)
        if idx_data:
            for s in _extract_sidebar_slugs(idx_data):
                add(s)
    except Exception as exc:
        errors.append({"slug": "_index", "url": SHAIVAM_INDEX_URL, "error": str(exc)})

    try:
        sm_xml, _ = cache.fetch_text(SHAIVAM_SITEMAP_URL, "shaivam/_sitemap.xml")
        for url in _LOC_RE.findall(sm_xml):
            if "/thirumurai/tenth-thirumurai/" in url:
                add(_slug_from_url(url))
    except Exception as exc:
        errors.append({"slug": "_sitemap", "url": SHAIVAM_SITEMAP_URL, "error": str(exc)})

    return slugs, errors


def fetch_and_parse_shaivam(
    cache: HttpCache,
    target_tantrams: set[int] | None = None,
) -> tuple[list[ShaivamVerse], dict[str, Any]]:
    """Crawl & cache Shaivam.org Tenth Thirumurai chapter pages and parse Tamil verses."""
    discovered, errors = discover_shaivam_slugs(cache)
    queue = list(discovered)
    seen = set(discovered)

    verses: list[ShaivamVerse] = []
    chapter_meta: list[dict[str, Any]] = []
    truncated_chapters: list[str] = []

    i = 0
    while i < len(queue):
        slug = queue[i]
        i += 1
        if target_tantrams is not None:
            m = re.search(r"tantiram-(\d+)-", slug)
            if m and int(m.group(1)) not in target_tantrams:
                continue
        url = f"{SHAIVAM_BASE_URL}/thirumurai/tenth-thirumurai/{slug}"
        try:
            html, _ = cache.fetch_text(url, f"shaivam/{slug}.html")
        except Exception as exc:
            errors.append({"slug": slug, "url": url, "error": str(exc)})
            continue

        # Merge any newly discovered sidebar slugs
        data = extract_next_data(html)
        if data:
            for extra in _extract_sidebar_slugs(data):
                if extra not in seen and extra not in _EXCLUDED_SLUGS:
                    seen.add(extra)
                    queue.append(extra)

        parsed, meta = parse_shaivam_chapter(html, slug)
        verses.extend(parsed)
        chapter_meta.append(meta)
        if meta.get("truncated"):
            truncated_chapters.append(f"{meta.get('ref') or slug} ({slug})")

    report = {
        "discovered_slugs": len(seen),
        "fetched_chapters": len(chapter_meta),
        "tamil_verses_extracted": len(verses),
        "truncated_ssr_chapters_count": len(truncated_chapters),
        "truncated_ssr_chapters": truncated_chapters,
        "errors": errors,
    }
    return verses, report
