"""Polite HTTP client with atomic local caching, retries, and strict decoding."""

from __future__ import annotations

import hashlib
import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

USER_AGENT = "ThirumanthiramCanonicalPipeline/1.0"
DEFAULT_MIN_DELAY = 1.0
DEFAULT_MAX_RETRIES = 3
RETRY_STATUS_CODES = {429, 500, 502, 503, 504}
_META_CHARSET_RE = re.compile(
    rb"<meta[^>]+charset=['\"]?([a-zA-Z0-9._-]+)['\"]?", re.IGNORECASE
)
_HTTP_EQUIV_RE = re.compile(
    rb"<meta[^>]+http-equiv=['\"]?content-type['\"]?[^>]+content=['\"][^'\"]*charset=([a-zA-Z0-9._-]+)",
    re.IGNORECASE,
)


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def detect_charset(raw: bytes, content_type: str | None = None) -> str:
    """Detect charset from HTTP Content-Type header or HTML <meta> tags."""
    if content_type:
        m = re.search(r"charset=([a-zA-Z0-9._-]+)", content_type, re.IGNORECASE)
        if m:
            return m.group(1).strip()
    head = raw[:4096]
    m = _META_CHARSET_RE.search(head) or _HTTP_EQUIV_RE.search(head)
    if m:
        return m.group(1).decode("ascii", errors="strict").strip()
    return "utf-8"


def decode_strict(raw: bytes, content_type: str | None = None) -> str:
    """Decode bytes strictly without silently dropping characters."""
    if raw.startswith(b"\xef\xbb\xbf"):
        return raw.decode("utf-8-sig", errors="strict")
    charset = detect_charset(raw, content_type).lower()
    if charset in ("utf8", "utf-8"):
        return raw.decode("utf-8", errors="strict")
    # Try declared charset strictly first.
    return raw.decode(charset, errors="strict")


def atomic_write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(data)
    os.replace(tmp, path)


def atomic_write_text(path: Path, text: str) -> None:
    atomic_write_bytes(path, text.encode("utf-8"))


class HttpCache:
    """Rate-limited, retrying HTTP fetcher backed by cache/manifest.json."""

    def __init__(
        self,
        cache_dir: Path,
        min_delay: float = DEFAULT_MIN_DELAY,
        max_retries: int = DEFAULT_MAX_RETRIES,
        timeout: int = 30,
        force_fetch: bool = False,
        skip_network: bool = False,
        session: requests.Session | None = None,
    ) -> None:
        if min_delay < 1.0:
            raise ValueError("min_delay must be >= 1.0 seconds for polite crawling")
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.min_delay = min_delay
        self.max_retries = max_retries
        self.timeout = timeout
        self.force_fetch = force_fetch
        self.skip_network = skip_network
        self.manifest_path = self.cache_dir / "manifest.json"
        self.manifest: dict[str, dict[str, Any]] = self._load_manifest()
        self.session = session or requests.Session()
        self.session.headers["User-Agent"] = USER_AGENT
        self._last_request_ts = 0.0

    def _load_manifest(self) -> dict[str, dict[str, Any]]:
        if self.manifest_path.exists():
            return json.loads(self.manifest_path.read_text(encoding="utf-8"))
        return {}

    def save_manifest(self) -> None:
        ordered = {k: self.manifest[k] for k in sorted(self.manifest)}
        payload = json.dumps(ordered, ensure_ascii=False, indent=2) + "\n"
        atomic_write_text(self.manifest_path, payload)

    def _wait_polite(self) -> None:
        now = time.monotonic()
        elapsed = now - self._last_request_ts
        if self._last_request_ts > 0 and elapsed < self.min_delay:
            time.sleep(self.min_delay - elapsed)
        self._last_request_ts = time.monotonic()

    def _request_with_retry(self, url: str, params: dict[str, Any] | None = None) -> requests.Response:
        last_err: Exception | None = None
        for attempt in range(self.max_retries + 1):
            self._wait_polite()
            try:
                resp = self.session.get(url, params=params, timeout=self.timeout)
            except requests.RequestException as exc:
                last_err = exc
                if attempt < self.max_retries:
                    time.sleep(2**attempt)
                    continue
                raise
            if resp.status_code in RETRY_STATUS_CODES and attempt < self.max_retries:
                retry_after = resp.headers.get("Retry-After")
                wait_sec = float(retry_after) if (retry_after and retry_after.isdigit()) else float(2**attempt)
                time.sleep(wait_sec)
                last_err = RuntimeError(f"HTTP {resp.status_code} for {url}")
                continue
            resp.raise_for_status()
            return resp
        raise RuntimeError(f"Failed to fetch {url}: {last_err}")

    def fetch_text(
        self,
        url: str,
        rel_path: str,
        params: dict[str, Any] | None = None,
    ) -> tuple[str, Path]:
        """Fetch URL into cache/rel_path (or read cached copy) and decode strictly."""
        rel_posix = rel_path.replace("\\", "/")
        dest = self.cache_dir / rel_posix
        meta = self.manifest.get(rel_posix)

        if dest.exists() and dest.stat().st_size > 0 and not self.force_fetch:
            raw = dest.read_bytes()
            ct = meta.get("content_type") if meta else None
            return decode_strict(raw, ct), dest

        if self.skip_network:
            raise FileNotFoundError(f"Cache miss in --skip-network mode: {dest} ({url})")

        resp = self._request_with_retry(url, params=params)
        raw = resp.content
        ct = resp.headers.get("Content-Type", "")
        text = decode_strict(raw, ct)
        atomic_write_bytes(dest, raw)

        self.manifest[rel_posix] = {
            "url": resp.url,
            "status_code": resp.status_code,
            "content_type": ct,
            "bytes": len(raw),
            "sha256": sha256_bytes(raw),
            "fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        self.save_manifest()
        return text, dest

    def latest_timestamp(self) -> str:
        """Return deterministic ISO-8601 UTC timestamp from cached manifest."""
        timestamps = [
            entry["fetched_at"]
            for entry in self.manifest.values()
            if isinstance(entry.get("fetched_at"), str)
        ]
        if timestamps:
            return max(timestamps)
        return "2026-01-01T00:00:00Z"
