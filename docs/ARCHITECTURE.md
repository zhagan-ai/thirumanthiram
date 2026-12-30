# System Architecture

The Thirumanthiram repository is a pure **Node.js + Next.js (TypeScript) static web architecture** separated into **ahead-of-time (AOT) compilation** and **client runtime rendering**. No runtime backend, database, or Python toolchain is required.

## End-to-End Architecture

```mermaid
flowchart TD
  subgraph S1["Stage 1: Canonical Dataset (read-only)"]
    CANON["data/thirumanthiram.json (3.97 MB)"]
    SCHEMA["data/thirumanthiram.schema.json"]
    REP["data/validation_report.json"]
    SUM["data/checksums.sha256 (3 entries)"]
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
    MANIFEST --> UNIVERSE["/ , /galaxy/ , /helix/ , /veil/ , /cube/"]
    MANIFEST --> READER["/reader/ (Split-Folio Reader)"]
    SEARCH --> UNIVERSE
    CHUNKS --> UNIVERSE
    CHUNKS --> READER
  end
```

## Directory Map

| Path | Tracked in Git | Role |
|------|----------------|------|
| `data/` | Yes | Verified canonical dataset (`thirumanthiram.json`), Draft 2020-12 schema, validation report, and SHA-256 checksums (`3` entries) |
| `scripts/` | Yes | AOT Node compiler (`build-thirumanthiram-json.mjs`) and shared pure Tamil helpers (`lib/tamil-utils.mjs`) |
| `.cache/` | No (gitignored) | Content-addressable AOT build cache (`tm-build.json`) |
| `public/data/` | No (gitignored) | Rebuilt deterministically on `npm run parse:data` / `prebuild` |
| `public/thirumanthiram-songs.json` | No (gitignored) | Exact byte-for-byte copy of `data/thirumanthiram.json` emitted on build |
| `public/.nojekyll` | Yes | Disables Jekyll processing on GitHub Pages so `_next/` assets serve properly |
| `public/manifest.webmanifest` | Yes | Web App Manifest metadata |
| `public/robots.txt` | Yes | Static crawler policy |
| `src/app/` | Yes | Next.js App Router pages (`/`, `/galaxy`, `/helix`, `/veil`, `/cube`, `/reader`, `not-found.tsx`, `icon.svg`) |
| `src/components/` | Yes | Shared split-folio reader (`ReaderCockpit`, etc.) and 4-menu `universe/` shell (`UniverseTopBar`, `UniverseCanvas`, `AccessibleVerseTable`, `BidirectionalInspector`, `GapsDetectorDrawer`, `UniverseShell`) |
| `src/lib/` | Yes | Shared utilities (`types`, `paths`, `tamil`, `storage`, `data-client`, `search`, `universe-types`, `thirumanthiram-adapter`, `tamil-prosody`, `graph-layouts`, `graph-engine`, `url-hash-state`) |
| `tests/` | Yes | `compiler.test.mjs` and `universe.test.mjs` (`node --test`) |
| `docs/` | Yes | Technical reference guides |
| `.github/` | Yes | GitHub Pages deploy workflow, Dependabot config (`npm`, `github-actions`), issue/PR templates |
| `out/` | No (gitignored) | Final static HTML/CSS/JS/JSON deployment artifact |

## Performance & Payload Budgets

| Artifact | Size (Raw) | Load Strategy |
|----------|------------|---------------|
| `public/data/manifest.json` | `71.8 KB` | Fetched once on mount; Boot Index, bitmasks, Tantram/chapter offsets, and sparse `10.XX.YY` lookup |
| `public/data/chunks/chunk-<n>.json` | ~`27.6 KB` (`chunk-0`) | On-demand 25-verse shards with adjacent prefetch and bounded **6-chunk LRU `Map`** |
| `public/data/search-index.json` | `1.83 MB` | Lazy-loaded on idle or drawer open; powers Tamil/Tanglish search and lexical graph edges |
| `public/thirumanthiram-songs.json` | `3.97 MB` | Never fetched by UI; exposed solely for external scholarly download |
