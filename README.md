# திருமந்திரம் · Thirumanthiram Knowledge Graph & Reading Instrument

A static-exported **Next.js (App Router, TypeScript, Tailwind CSS v4)** application for all **3,047 canonical Tamil verses** of **Thirumoolar's Thirumanthiram (திருமந்திரம்)** — the Tenth Thirumurai (`பத்தாம் திருமுறை`), spanning Tantram 0 (`பாயிரம்`) and Tantrams `1–9` — featuring a **4-Menu 3D Knowledge Graph Universe** (`/galaxy`, `/helix`, `/veil`, `/cube`) and a preserved **Split-Folio Reader** (`/reader`).

## Overview

```mermaid
flowchart LR
  DATA["data/thirumanthiram.json (3,047 verses, 3.97 MB)"] --> AOT["AOT Compiler (scripts/build-thirumanthiram-json.mjs)"]
  AOT --> MAN["public/data/manifest.json (71.8 KB)"]
  AOT --> CHK["public/data/chunks/chunk-0..121.json"]
  AOT --> IDX["public/data/search-index.json (lazy)"]
  MAN --> NEXT["Next.js Static Export (./out)"]
  CHK --> NEXT
  IDX --> NEXT
```

## Routes & Key Features

- **`/` & `/galaxy/` — Spiral Galaxy**: 9 logarithmic spiral arms (`Tantras 1–9`) orbiting the `Payiram` core, Agama floor plates (`unassigned_agama` on `T3, T4, T7, T8, T9`), chapter convex hulls, void rings, and top `12` cross-Tantra verified lexical bridges.
- **`/helix/` — Mantra Helix**: 3D rotating double helix visualizing cyclic Panchakshara (`நமசிவாய` / `சிவாயநம`) permutations (`17` deterministic regex hits) with `pranayama=1` pulse mode.
- **`/veil/` — Twilight Veil**: *Sandhyabhasha* split-plane graph separating outer literal imagery from inner contemplative meaning, isolating interpretive metaphors strictly behind `mode=analogy`.
- **`/cube/` — Projection Cube**: 3D orthogonal cube mapping **X = Tantra (`0–9`)**, **Y = Concept Cluster**, **Z = Metadata Completeness / Source**, with shadow lattice planes and camera presets (`Iso`, `Front`, `Top`, `Side`).
- **`/reader/` — Split-Folio Reader**: four themes (`dark`, `light`, `abyss`, `paper`), `Noto Sans Tamil` / `Space Grotesk` / `JetBrains Mono` typography, DPR-scaled `<canvas>` timeline scrubber, native `<dialog>` Command & Filter drawer (`Ctrl+K` / `⌘K`), Tamil/Tanglish search, non-destructive grammar/OCR overlay, and optional `ta-IN` Web Speech read-aloud.
- **Bidirectional Song ↔ JSON Inspector & Gaps Detector**: `side` / `stacked` / `diff` layouts, *kuril*/*nedil*/*mey* syllable strip (`derived`), clickable inline Tamil root chips, mirrored dashed Ghost Slots, accessible 2D table toggle, and shareable URL hash state (`#view=galaxy&v=270&mode=verified`).

## Quick Start

### Prerequisites

- **Node.js** `>= 20` (`.nvmrc` pins `20`)

> **Windows PowerShell note**: If script execution policy blocks `npm.ps1`, run `npm.cmd` in place of `npm`.

### 1. Run Development Server

```bash
npm install
npm run dev
```

`npm run dev` runs the AOT dataset compiler (`scripts/build-thirumanthiram-json.mjs`) before starting Next.js.

### 2. Build and Preview Production Static Export

```bash
npm run build
npx --yes serve@latest out
```

## Commands Reference

| Command | Purpose |
|---------|---------|
| `npm run dev` | Run AOT compiler (cached) and start Next.js dev server |
| `npm run parse:data` | Run AOT compiler (`scripts/build-thirumanthiram-json.mjs`) |
| `node scripts/build-thirumanthiram-json.mjs --force` | Force full AOT rebuild ignoring `.cache/tm-build.json` |
| `npm test` | Run Node unit and integrity tests (`node --test`) |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run lint` | Run ESLint across app and config files |
| `npm run verify` | Run `typecheck`, `lint`, and `test` in sequence |
| `npm run build` | Run `prebuild` compiler + Next.js static export to `./out` |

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

`public/thirumanthiram-songs.json` is an exact byte-for-byte copy of `data/thirumanthiram.json`. Canonical files are checksum-tracked in `data/checksums.sha256` (`3/3` files).

## Documentation Map

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design, directory map, and runtime performance budgets
- [docs/AOT_COMPILER.md](docs/AOT_COMPILER.md) — Build cache, Tamil numerals, grammar analyzer, bitmasks, chunks, and search index
- [docs/FRONTEND_AND_DESIGN.md](docs/FRONTEND_AND_DESIGN.md) — Theme tokens, WCAG contrast audit, typography, accessibility, and browser storage
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — GitHub Pages CI/CD, subpath testing, and troubleshooting
- [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [CHANGELOG.md](CHANGELOG.md) · [LICENSE](LICENSE)

## Attribution & License

Source code is licensed under the [MIT License](LICENSE). Thirumanthiram itself is classical public-domain Tamil literature; digital source editions are attributed to **Project Madurai** (`projectmadurai.org`), **Shaivam.org** (`shaivam.org`), and **Tamil Wikisource** (`ta.wikisource.org`).
