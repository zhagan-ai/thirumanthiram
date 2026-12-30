# System Architecture

The Thirumanthiram repository separates **canonical data acquisition**, **ahead-of-time (AOT) compilation**, and **client runtime rendering** into three deterministic stages. No runtime backend or database is required.

## End-to-End Architecture

```mermaid
flowchart TD
  subgraph S1["Stage 1: Canonical Data Pipeline (Python >= 3.10)"]
    PM["Project Madurai (7 UTF-8 HTML files)"]
    SH["Shaivam.org (SSR __NEXT_DATA__)"]
    WS["Tamil Wikisource (MediaWiki API)"]
    PM --> RUN["run_pipeline.py"]
    SH --> RUN
    WS --> RUN
    RUN --> CACHE_PY["cache/ (gitignored, 19.3 MB)"]
    RUN --> CANON["data/thirumanthiram.json (3.97 MB)"]
    RUN --> SCHEMA["data/thirumanthiram.schema.json"]
    RUN --> REP["data/validation_report.json"]
    RUN --> SUM["data/checksums.sha256"]
  end

  subgraph S2["Stage 2: AOT Compiler (Node.js >= 20)"]
    CANON --> BUILD["scripts/build-thirumanthiram-json.mjs"]
    SCHEMA --> BUILD
    UTILS["scripts/lib/tamil-utils.mjs"] --> BUILD
    BUILD <--> BCACHE[".cache/tm-build.json (SHA-256)"]
    BUILD --> FULL["public/thirumanthiram-songs.json"]
    BUILD --> MANIFEST["public/data/manifest.json (71.8 KB)"]
    BUILD --> CHUNKS["public/data/chunks/chunk-0..121.json"]
    BUILD --> SEARCH["public/data/search-index.json (1.83 MB)"]
  end

  subgraph S3["Stage 3: Next.js Static Export (./out)"]
    MANIFEST --> PAGE["src/app/page.tsx (RSC)"]
    CHUNKS --> PAGE
    LAYOUT["src/app/layout.tsx (RSC + pre-hydration script)"] --> PAGE
    PAGE --> COCKPIT["ReaderCockpit ('use client')"]
    COCKPIT --> TOP["TopCommandBar"]
    COCKPIT --> ERR["ErrorBoundary"] --> FOLIO["SplitFolioStage (React.memo panes)"]
    COCKPIT --> DOCK["ScrubberDock (DPR canvas)"]
    COCKPIT --> DRAWER["CommandDrawer (native dialog)"]
    COCKPIT --> LRU["data-client.ts (LRU max 6 chunks)"]
    LRU --> CHUNKS
    DRAWER --> SEARCH
    DOCK --> MANIFEST
  end
```

## Directory Map

| Path | Tracked in Git | Role |
|------|----------------|------|
| `run_pipeline.py` | Yes | CLI entry point for upstream scraping, reconciliation, validation, and checksum generation |
| `pipeline/` | Yes | 7 Python modules (`http_cache`, `parse_pm`, `parse_shaivam`, `parse_wikisource`, `reconcile`, `schema`, `validate`) |
| `cache/` | No (gitignored) | Raw downloaded HTML/JSON snapshots (`19.31 MB`, 59 files) for offline `--skip-network` runs |
| `data/` | Yes | Verified canonical dataset (`thirumanthiram.json`), Draft 2020-12 schema, validation report, and SHA-256 checksums |
| `scripts/` | Yes | AOT Node compiler (`build-thirumanthiram-json.mjs`) and shared pure Tamil helpers (`lib/tamil-utils.mjs`) |
| `.cache/` | No (gitignored) | Content-addressable AOT build cache (`tm-build.json`) |
| `public/data/` | No (gitignored) | Rebuilt deterministically on `npm run parse:data` / `prebuild` |
| `public/thirumanthiram-songs.json` | No (gitignored) | Exact byte-for-byte copy of `data/thirumanthiram.json` emitted on build |
| `public/.nojekyll` | Yes | Disables Jekyll processing on GitHub Pages so `_next/` assets serve properly |
| `public/manifest.webmanifest` | Yes | Web App Manifest metadata |
| `public/robots.txt` | Yes | Static crawler policy |
| `src/app/` | Yes | Next.js App Router shell (`layout.tsx`, `page.tsx`, `globals.css`, `icon.svg`, `not-found.tsx`) |
| `src/components/` | Yes | Interactive reader components (`ReaderCockpit`, `TopCommandBar`, `SplitFolioStage`, `ScrubberDock`, `CommandDrawer`, `ErrorBoundary`) |
| `src/lib/` | Yes | Shared client utilities (`types`, `paths`, `tamil`, `storage`, `data-client`, `search`) |
| `tests/` | Yes | `test_pipeline.py` (`unittest`) and `compiler.test.mjs` (`node --test`) |
| `docs/` | Yes | Technical reference guides |
| `.github/` | Yes | GitHub Pages deploy workflow, Dependabot config, issue/PR templates |
| `out/` | No (gitignored) | Final static HTML/CSS/JS/JSON deployment artifact |

## Performance & Payload Budgets

Rather than forcing the browser to download and parse the full `3.97 MB` JSON file before displaying Verse 1:

| Artifact | Size (Raw) | Load Strategy |
|----------|------------|---------------|
| SSR HTML (`index.html`) | Embeds `tm-0001` only | `0 ms` initial verse render with zero loading spinner |
| `public/data/manifest.json` | `71.8 KB` | Fetched once on mount; holds interned string tables, 3,047-byte-ready bitmask flags, Tantram/chapter offsets, and sparse `10.XX.YY` lookup |
| `public/data/chunks/chunk-<n>.json` | ~`27.6 KB` (`chunk-0`) | Loaded on demand (25 verses/chunk), adjacent chunks (`n-1`, `n+1`) prefetched silently, cached in a bounded **6-chunk LRU `Map`** |
| `public/data/search-index.json` | `1.83 MB` | Deferred until browser idle (`requestIdleCallback`) or first Command Drawer open |
| `public/thirumanthiram-songs.json` | `3.97 MB` | Never fetched by the reader app; exposed solely for external scholarly download |

## Key Engineering Invariants

1. **Non-destructive canonical fidelity**: Neither the AOT compiler nor the UI mutates Tamil verse text or archaic Sandhi. Grammar cues annotate non-destructively.
2. **No `useSearchParams()` bailout**: Deep links (`?page=<n>`) are parsed in `useEffect` and written back with `window.history.replaceState` so static export requires no Suspense fallback flicker.
3. **Subpath portability**: Every client `fetch()` and web manifest link uses `withBasePath()` (`src/lib/paths.ts`) driven by `NEXT_PUBLIC_BASE_PATH`.
4. **Event-driven `<canvas>` rendering**: The 3,047-tick scrubber redraws strictly on state, resize, or theme changes with zero idle `requestAnimationFrame` loops.
5. **Single source of truth for compiler & tests**: `scripts/lib/tamil-utils.mjs` is imported directly by both `build-thirumanthiram-json.mjs` and `tests/compiler.test.mjs`.
