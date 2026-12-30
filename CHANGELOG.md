# Changelog

All notable changes to this project are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- **4-Menu Knowledge Graph Universe** on branch `feat/knowledge-graph-universe` (`/`, `/galaxy`, `/helix`, `/veil`, `/cube`) with zero-dependency 3D-projected HTML5 `<canvas>` engine, pure read-only adapter, *kuril*/*nedil*/*mey* syllable strip, bidirectional Song ↔ JSON inspector (`side`, `stacked`, `diff`), Gaps Detector, and accessible 2D table; preserved split-folio reader at `/reader`.

### Removed
- Removed the legacy Python acquisition/reconciliation pipeline (`pipeline/`, `run_pipeline.py`, `requirements.txt`, `pyproject.toml`, `tests/test_pipeline.py`, `docs/DATA_PIPELINE.md`, local `cache/`), `tsconfig.tsbuildinfo`, and Python references across configs/docs; trimmed `data/checksums.sha256` to the `3` canonical `data/*` digests.

## [1.0.0] - 2026-12-30

### Added
- **Canonical Dataset Pipeline (`run_pipeline.py`, `pipeline/`)**: polite cached scraper and reconciler merging Project Madurai (`2,665`), Tamil Wikisource (`382`), and Shaivam.org (`122` enriched `10.XX.YY` references across `38` unique section refs) into `3,047` NFC-normalized verses validated against Draft 2020-12 JSON Schema (`data/thirumanthiram.schema.json`).
- **AOT Compiler (`scripts/build-thirumanthiram-json.mjs`)**: SHA-256 content-addressable build cache (`.cache/tm-build.json`), Tamil numeral helpers, non-destructive grammar/OCR/line-count analyzer (`29` flagged verses), `122` 25-verse chunks, bitmask manifest (`71.8 KB`), and inverted Tamil + phonetic-folded Tanglish search index (`28,113` tokens, `25,629` Tanglish keys).
- **Next.js Static Reading Instrument (`src/`)**: 4 themes (`dark`, `light`, `abyss`, `paper`) with zero-flash pre-hydration script, WCAG AA companion token (`--accent-secondary-text`), `Noto Sans Tamil` / `Space Grotesk` / `JetBrains Mono` typography, asymmetric 7/5 split-folio stage with mobile swipe tabs, DPR-scaled `<canvas>` timeline scrubber, native modal `<dialog>` Command & Filter drawer (`Ctrl+K`), audit JSON export, optional `ta-IN` Web Speech read-aloud, and Error Boundary.
- **CI/CD & Testing**: `.github/workflows/deploy.yml` for GitHub Pages (`actions/configure-pages@v5`, `NEXT_PUBLIC_BASE_PATH`), `tests/compiler.test.mjs` (`node --test`), and `tests/test_pipeline.py` (`unittest`).
- **Repository Hygiene, Docs & Web Assets**: hardened `.gitignore`, `.gitattributes`, `.editorconfig`, `.nvmrc`, `.env.example`, `requirements.txt`, `pyproject.toml`, `docs/` suite (5 technical guides), `LICENSE`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, GitHub issue/PR templates, `dependabot.yml`, `src/app/icon.svg`, `src/app/not-found.tsx`, `public/manifest.webmanifest`, and `public/robots.txt`.

### Fixed
- Preserved colliding Shaivam.org `10.XX.YY` references via `Record<string, number[]>` instead of single-value overwrite.
- Detected standalone ASCII `f` OCR artifacts (`tm-0800`, `tm-0823`) in addition to multi-character Latin tokens.
- Added Tanglish aliases for inflected `திருமந்திரத்` (`thirumanthiram`, `tirumantiram`).
- Resolved React 19 `react-hooks/set-state-in-effect` warnings in `ReaderCockpit.tsx`.
