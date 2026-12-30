# Canonical Data Pipeline (`pipeline/`)

The Python pipeline acquires, normalizes, reconciles, validates, and checksums all **3,047 canonical verses** of Thirumanthiram into `data/thirumanthiram.json`.

## Requirements

- Python `>= 3.10`
- Dependencies in `requirements.txt`: `requests`, `beautifulsoup4`, `jsonschema`

```bash
pip install -r requirements.txt
```

## CLI Usage (`run_pipeline.py`)

```bash
# Default run (fetches/uses cache for PM, Shaivam Tantrams 3 & 4, and all Wikisource subpages)
python run_pipeline.py

# Offline rebuild using only local cache/
python run_pipeline.py --skip-network

# Re-download upstream pages even if cached
python run_pipeline.py --force-fetch

# Crawl all Shaivam.org chapters instead of just Tantrams 3 and 4
python run_pipeline.py --shaivam-all-tantrams

# Run specific sources with custom polite crawl delay (>= 1.0s enforced)
python run_pipeline.py --sources pm,wikisource --min-delay 1.5
```

| Flag | Default | Description |
|------|---------|-------------|
| `--root` | Repo root | Project root holding `cache/` and `data/` |
| `--force-fetch` | `false` | Ignore existing `cache/` entries and re-download |
| `--skip-network` | `false` | Strict offline mode reading exclusively from `cache/` |
| `--sources` | `pm,shaivam,wikisource` | Comma-separated source subset |
| `--min-delay` | `1.0` | Minimum delay in seconds between HTTP requests (`< 1.0` raises `ValueError`) |
| `--shaivam-all-tantrams` | `false` | Crawl all discovered Shaivam.org chapters instead of focusing on Tantrams `{3, 4}` |

## Module Breakdown

| Module | Responsibility |
|--------|----------------|
| `pipeline/http_cache.py` | Polite rate-limited HTTP client (`HttpCache`) backed by `cache/manifest.json`. Enforces `min_delay >= 1.0s`, retries `429`/`500`/`502`/`503`/`504` up to 3 times, performs strict charset decoding (never silently drops invalid bytes), and uses atomic temp-file writes (`os.replace`). |
| `pipeline/parse_pm.py` | Parses 7 Project Madurai UTF-8 HTML files (`pmuni0004.html`, `pmuni0009_01..03.html`, `pmuni0010_01..03.html`), maps Payiram (`பாயிரம்`) to Tantram `0`, handles all three numbering formats (`1154.`, `.550..`, `1421`), extracts trailing chapter verse numbers and `(1). ...` variant footnotes, and flags legacy ASCII-inside-Tamil artifacts. |
| `pipeline/parse_shaivam.py` | Extracts JSON from Next.js SSR `<script id="__NEXT_DATA__">` on Shaivam.org Tenth Thirumurai pages, filters out non-Tamil Indic scripts, and captures `10.XX.YY` references. |
| `pipeline/parse_wikisource.py` | Calls the Tamil Wikisource MediaWiki API for all 10 subpages (`திருமந்திரம்/பாயிரம்` and Tantrams `1–9`), strips templates/wikilinks/HTML tags, and emits normalized `RawVerse` records. |
| `pipeline/reconcile.py` | Deduplicates Project Madurai primary verses (preferring 4-line verses with fewer missing fields and fewer Latin artifacts), checks boundary alignment against Wikisource (`1150–1154` and `1419–1425`), fills the PM gap (`1155–1418`) from Wikisource, replaces legacy ASCII-corrupted PM verses with clean Wikisource text (`93` replacements), and enriches `thirumurai_ref` from Shaivam.org via strict Tamil first-line prefix matching. |
| `pipeline/schema.py` | Defines `THIRUMANTHIRAM_SCHEMA` (JSON Schema Draft 2020-12), exported verbatim to `data/thirumanthiram.schema.json`. |
| `pipeline/validate.py` | Runs Draft 2020-12 schema validation, recursive Unicode NFC check, duplicate ID/number check, `text == "\n".join(lines)` check, line-count check, Latin artifact scan, gap check, writes `data/validation_report.json`, and generates `data/checksums.sha256`. |

## Why Shaivam.org Has `0` Primary Verses

Shaivam.org's Next.js SSR HTML caps `initialThirumuraiSongs` at **50 multi-script entries** (~3 Tamil songs per chapter). Because of this cap, Project Madurai (`2,665` verses) serves as primary source and Tamil Wikisource (`382` verses) reconciles missing/corrupted verses including gap `1155–1418`. Shaivam.org still contributes **122 enriched `thirumurai_ref` labels** across **38 unique section refs** (for example, `10.00.01` matches verses `1, 2, 3, 24, 2041`).

## Canonical JSON Schema Highlights (`data/thirumanthiram.schema.json`)

Top-level required keys (`additionalProperties: false`):

- `schema_version` (`^\d+\.\d+\.\d+$`), `work`, `work_translit`, `author`, `thirumurai` (`const: 10`), `meter`, `generated_at` (`date-time`)
- `sources[]` (`id`, `name`, `base_url`)
- `metadata` (`normalization: "Unicode NFC"`, `numbering_notes`)
- `total_verses` (`3047`), `tantrams[]` (`tantram_number` `0..9` → `chapters[]` → `verses[]`), `unresolved_gaps[]` (`[]`)

Per-verse required keys: `id` (`tm-0001..tm-3047`), `verse_number`, `chapter_verse_number` (`int | null`), `thirumurai_ref` (`^10\.\d{2}\.\d{2,3}$ | null`), `lines[]`, `text` (`string | null`), `source` (`project_madurai | shaivam_org | tamil_wikisource`), `source_ref`, `variant_readings[]`, `missing_fields[]`.

## Checksums (`data/checksums.sha256`)

`data/checksums.sha256` stores `62` SHA-256 digests:
- `3` tracked canonical files: `data/thirumanthiram.json`, `data/thirumanthiram.schema.json`, `data/validation_report.json`
- `59` local pipeline cache files: `cache/*` (gitignored)

Verify the tracked `data/*` digests on any clone with Node:

```bash
node -e "const c=require('crypto'),fs=require('fs');for(const l of fs.readFileSync('data/checksums.sha256','utf8').trim().split(/\r?\n/)){const [h,p]=l.split(/\s+/);if(!p.startsWith('data/'))continue;const a=c.createHash('sha256').update(fs.readFileSync(p)).digest('hex');if(a!==h)throw new Error('Mismatch: '+p);console.log('OK',p);}"
```

## Known Upstream Caveats

- **Non-contiguous chapter numbers**: e.g., Tantram 0 (`பாயிரம்`) contains chapter numbers `1, 3, 4`. Code must index by Tantram+Chapter slot rather than assuming `chapter_number === index + 1`.
- **16 non-4-line verses**: 3-line Wikisource verses (`tm-1241`, `tm-1323`, `tm-1325`, `tm-1358`, `tm-1400`, `tm-1406`) and 5-line Project Madurai verses containing trailing editorial headings (e.g., `பிராணாயாமம்` on `tm-0634`).
- **11 remaining OCR Latin verses**: 9 multi-character tokens reported in `data/validation_report.json` (`tm-0767`, `tm-0790`, `tm-0839`, `tm-2158`, `tm-2375`, `tm-2419`, `tm-2474`, `tm-2714`, `tm-2931`) plus 2 standalone ASCII `f` tokens (`tm-0800`, `tm-0823`) caught by the AOT compiler.
- **2 missing-vallinam cues**: `tm-1378` line 2 (`அப்படி சூழ`) and `tm-2169` line 1 (`அந்த கண்`), preserved verbatim for archaic Sandhi fidelity.
- **Missing optional metadata**: `thirumurai_ref` is `null` on `2,925` verses; `chapter_verse_number` is `null` on `642` verses.

## Testing

```bash
npm run test:py
# equivalent: python -m unittest discover -s tests -p "test_*.py"
```
