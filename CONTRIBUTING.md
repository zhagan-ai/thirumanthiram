# Contributing to Thirumanthiram Reading Instrument

Thank you for helping improve this Tamil literary reading instrument and its reproducible dataset pipeline.

## Prerequisites

- Node.js `>= 20` (`.nvmrc` pins `20`)
- Python `>= 3.10` (`pip install -r requirements.txt` for pipeline work)
- On Windows PowerShell, use `npm.cmd` if `npm.ps1` is blocked by execution policy.

## Local Development Workflow

```bash
npm install
npm run dev
```

Before opening a pull request, run:

```bash
npm run verify      # typecheck + lint + node --test
npm run test:py     # Python unittest suite (if touching pipeline/ or data/)
npm run build       # static export to ./out
```

## Rules for Canonical Dataset Changes (`data/`)

1. **Never hand-edit `data/thirumanthiram.json` without upstream provenance.** Classical archaic Sandhi (`புணர்ச்சி`) must be preserved verbatim.
2. **Use the Data Correction issue template** to report OCR Latin characters (such as `ஔiயினுள்` or standalone `f`), missing vallinam cues, or line-count anomalies, citing an authoritative edition.
3. **Preserve checksums**: Any sanctioned change via `run_pipeline.py` must regenerate `data/validation_report.json` and `data/checksums.sha256` with `schema_valid: true` and `nfc_violations_count: 0`.
4. **Keep grammar annotations non-destructive**: Audit rules belong in `scripts/lib/tamil-utils.mjs` and must annotate rather than rewrite verse lines.

## UI & Accessibility Expectations

- Verify contrast (`>= 4.5:1` for text) across all four themes: `dark`, `light`, `abyss`, and `paper`.
- Keep keyboard focus indicators visible (`:focus-visible`) and respect `prefers-reduced-motion`.
- Avoid root `overflow: hidden` scroll locking on modals and keep `content-visibility: auto` off the initial above-the-fold folio card.
- Ensure subpath portability by wrapping asset/data fetches with `withBasePath()`.

## Pull Requests

- Keep changes focused and small.
- Update relevant guides under `docs/` when behavior, schema fields, or commands change.
- Complete the checklist in `.github/PULL_REQUEST_TEMPLATE.md`.
