# திருமந்திரம் · Thirumanthiram Reading Instrument

A static-exported **Next.js (App Router, TypeScript, Tailwind CSS v4)** reading instrument for all **3,047 canonical Tamil verses** of **Thirumoolar's Thirumanthiram (திருமந்திரம்)** — the Tenth Thirumurai (`பத்தாம் திருமுறை`), spanning Tantram 0 (`பாயிரம்`) and Tantrams `1–9` — paired with its reproducible **Python acquisition/reconciliation pipeline** and **Ahead-of-Time (AOT) Node.js dataset compiler**.

## Overview

```mermaid
flowchart LR
  SRC["Project Madurai / Shaivam.org / Tamil Wikisource"] --> PY["Python Pipeline (run_pipeline.py)"]
  PY --> DATA["data/thirumanthiram.json (3,047 verses, 3.97 MB)"]
  DATA --> AOT["AOT Compiler (scripts/build-thirumanthiram-json.mjs)"]
  AOT --> MAN["public/data/manifest.json (71.8 KB)"]
  AOT --> CHK["public/data/chunks/chunk-0..121.json"]
  AOT --> IDX["public/data/search-index.json (lazy)"]
  MAN --> NEXT["Next.js Static Export (./out)"]
  CHK --> NEXT
  IDX --> NEXT
```

## Key Features

- **Four exact themes** (`dark`, `light`, `abyss`, `paper`) with a static inline pre-hydration script preventing flash of wrong theme and zero React hydration mismatch.
- **Tamil script fidelity**: `Noto Sans Tamil`, `Space Grotesk`, and `JetBrains Mono` via `next/font/google` (`display: 'swap'`), `1.95×` / `2.22×` unitless line-height, `S`/`M`/`L`/`XL` scaling, and verbatim Unicode NFC archaic Sandhi (`புணர்ச்சி`) preservation.
- **Asymmetric split-folio stage**: 7/5 desktop split (`பாடல்` + provenance, `variant_readings[]`, `thirumurai_ref`, non-destructive grammar/OCR audit overlay) plus focus mode toggle and mobile/tablet segmented tabs (`பாடல்` | `தரவு` | `இலக்கணம்`) with horizontal swipe.
- **Precision `<canvas>` timeline scrubber**: DPR-scaled timeline plotting all 3,047 verses, Tantram `0..9` boundaries, amber grammar/OCR ticks, hollow missing-field ticks, cyan bookmark dots, hover preview tooltip, and direct Arabic/Tamil jump (`1155` or `௧௧௫௫`).
- **Command & Filter Drawer (`Ctrl+K` / `⌘K`)**: native modal `<dialog>` with lazy-loaded inverted postings-list search across Tamil tokens, phonetic-folded Tanglish, `tm-XXXX`, `10.XX.YY`, and Arabic/Tamil numerals, bitmask filter chips, and `Export Audit JSON`.
- **Optional Tamil read-aloud**: Web Speech API (`ta-IN`) with graceful fallback when no Tamil voice is installed and cleanup on navigation or unmount.
- **Compiler-grade static delivery**: SHA-256 content-addressable build cache (`.cache/tm-build.json`), JSON Schema Draft 2020-12 validation, 25-verse shards (`122` chunks, bounded 6-chunk LRU cache), zero-wait RSC Verse 1 initial render, and GitHub Pages subpath safety via `NEXT_PUBLIC_BASE_PATH`.

## Quick Start

### Prerequisites

- **Node.js** `>= 20` (`.nvmrc` pins `20`)
- **Python** `>= 3.10` (only required if reproducing `data/thirumanthiram.json` from upstream sources or running Python tests)

> **Windows PowerShell note**: If script execution policy blocks `npm.ps1`, run `npm.cmd` in place of `npm`.

### 1. Run the Web Reading Instrument

```bash
npm install
npm run dev
```

`npm run dev` automatically runs the AOT dataset compiler (`scripts/build-thirumanthiram-json.mjs`) before starting Next.js.

### 2. Build and Preview the Production Static Export

```bash
npm run build
python -m http.server 4173 --bind 127.0.0.1 --directory out
```

Open `http://127.0.0.1:4173/`.

### 3. Reproduce the Canonical Dataset (Optional)

```bash
pip install -r requirements.txt
python run_pipeline.py
```

Raw upstream downloads are cached in `/cache/` (gitignored, `19.3 MB`, 59 files). Re-running `python run_pipeline.py --skip-network` rebuilds `data/*` offline when `/cache/` is present. See [docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md) for all flags.

## Commands Reference

| Command | Purpose |
|---------|---------|
| `npm run dev` | Run AOT compiler (cached) and start Next.js dev server |
| `npm run parse:data` | Run AOT compiler (`scripts/build-thirumanthiram-json.mjs`) |
| `node scripts/build-thirumanthiram-json.mjs --force` | Force full AOT rebuild ignoring `.cache/tm-build.json` |
| `npm test` | Run Node unit and artifact integrity tests (`node --test`) |
| `npm run test:py` | Run Python ingestion pipeline unit tests (`unittest`) |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run lint` | Run ESLint across app and config files |
| `npm run verify` | Run `typecheck`, `lint`, and `test` in sequence |
| `npm run build` | Run `prebuild` compiler + Next.js static export to `./out` |

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `ArrowLeft` / `ArrowRight` | Previous / next song (ignored inside inputs or open drawer) |
| `Ctrl+K` / `Cmd+K` | Toggle Command & Filter drawer |
| `Escape` | Close drawer or typography menu |
| `Home` / `End` / `PageUp` / `PageDown` | Move the timeline scrubber slider when focused |

## Canonical Dataset Summary

| Metric | Value |
|--------|-------|
| Total verses | `3,047` (`tm-0001` through `tm-3047`, zero missing integers) |
| Tantrams / Chapters | `10` Tantrams (`0..9`) · `226` chapters |
| Sources (primary verses) | `project_madurai`: `2,665` · `tamil_wikisource`: `382` · `shaivam_org`: `0` (contributed `122` `10.XX.YY` refs across `38` unique section refs) |
| Variant readings | `231` verses |
| Missing fields | `thirumurai_ref`: `2,925` · `chapter_verse_number`: `642` |
| Audit cues (non-destructive) | `29` flagged verses (`16` non-4-line · `11` OCR Latin · `2` missing-vallinam · `0` encoding warnings) |
| Normalization | Unicode NFC (`0` violations) |

`public/thirumanthiram-songs.json` is an exact byte-for-byte copy of `data/thirumanthiram.json`. Canonical files are checksum-tracked in `data/checksums.sha256`.

## Documentation Map

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design, directory map, and runtime performance budgets
- [docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md) — Python ingestion, reconciliation, schema, checksums, and upstream caveats
- [docs/AOT_COMPILER.md](docs/AOT_COMPILER.md) — Build cache, Tamil numerals, grammar analyzer, bitmasks, chunks, and search index
- [docs/FRONTEND_AND_DESIGN.md](docs/FRONTEND_AND_DESIGN.md) — Theme tokens, WCAG contrast audit, typography, accessibility, and browser storage
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Git init, GitHub Pages CI/CD, subpath testing, and troubleshooting
- [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [CHANGELOG.md](CHANGELOG.md) · [LICENSE](LICENSE)

## Attribution & License

Source code is licensed under the [MIT License](LICENSE). Thirumanthiram itself is classical public-domain Tamil literature; digital source editions are attributed to **Project Madurai** (`projectmadurai.org`), **Shaivam.org** (`shaivam.org`), and **Tamil Wikisource** (`ta.wikisource.org`).
