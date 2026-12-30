# AOT Canonical Dataset Compiler (`scripts/`)

`scripts/build-thirumanthiram-json.mjs` transforms `data/thirumanthiram.json` (`3.97 MB`) into compact, browser-ready static artifacts while keeping the canonical dataset immutable and byte-identical.

## Running the Compiler

```bash
# Cached run (exits quickly when inputs and outputs match .cache/tm-build.json)
npm run parse:data

# Force full rebuild
node scripts/build-thirumanthiram-json.mjs --force
```

`npm run dev` and `npm run build` (`prebuild`) both invoke the compiler automatically.

## Incremental Content-Addressable Cache (`.cache/tm-build.json`)

The compiler computes a composite SHA-256 hash (`node:crypto`) across four inputs:

1. `data/thirumanthiram.json`
2. `data/thirumanthiram.schema.json`
3. `scripts/build-thirumanthiram-json.mjs`
4. `scripts/lib/tamil-utils.mjs`

If the hash matches `.cache/tm-build.json` and all expected outputs exist (`public/thirumanthiram-songs.json`, `public/data/manifest.json`, `public/data/search-index.json`, and all `122` chunk files), the compiler logs `[tm-build] Cache hit` and exits `0`. Pass `--force` to bypass the cache.

## Three Compiler Passes

### Pass 0 — Strict Schema Validation
Validates `data/thirumanthiram.json` against `data/thirumanthiram.schema.json` using `ajv/dist/2020` and `ajv-formats` (`date-time`). Fails fast with the first 5 validation errors if the dataset diverges from the schema.

### Pass 1 — Normalization & Tamil Numerals
- Enforces `.normalize('NFC')` on titles, lines, text, and variant readings without modifying archaic Sandhi (`புணர்ச்சி`).
- Uses lookup-table helpers from `scripts/lib/tamil-utils.mjs` (zero regex allocations):
  - `TAMIL_DIGITS = ['௦', '௧', '௨', '௩', '௪', '௫', '௬', '௭', '௮', '௯']`
  - `toTamilNumber(1155)` → `'௧௧௫௫'`
  - `fromTamilNumber('௧௧௫௫')` → `1155` (also accepts Arabic `'1155'`; returns `null` for invalid inputs)
- Assigns `chunkIndex = Math.floor((verse_number - 1) / 25)`.

### Pass 2 — Single-Pass Grammar & Audit Analyzer
Runs `analyzeVerseGrammar(verse)` on raw original lines (before NFC normalization so NFD warnings are never masked). All trigger sets and regular expressions are hoisted to module scope.

| Issue `type` | Detection Rule | Canonical Dataset Hits |
|--------------|----------------|------------------------|
| `non-four-line` | `lines.length !== 4` | `16` verses |
| `ocr-latin` | Any whitespace token matching `/[A-Za-z]/` (catches embedded letters like `ஔiயினுள்` and standalone `f`) | `11` verses |
| `encoding-warning` | Line differs from `line.normalize('NFC')` or matches `/[\uFFFD\u200B-\u200D\uFEFF\uE000-\uF8FF]/` | `0` verses |
| `missing-vallinam` | Trigger word (`அந்த`, `இந்த`, `எந்த`, `அங்கு`, `இங்கு`, `எங்கு`, `அப்படி`, `இப்படி`, `எப்படி`) followed by Vallinam initial (`க`, `ச`, `த`, `ப`) without doubling | `2` verses (`tm-1378`, `tm-2169`) |

Total flagged verses: **`29`**. Each cue emits `{ lineNumber, tamilLineNumber, type, token, note }` non-destructively.

### Pass 3 — Code Splitting, Bitmasks & Search Index

All writes are atomic (`*.<pid>.tmp` followed by `fs.renameSync`).

#### Bitmask Flags (`manifest.flags[]` & `verse.flags`)

| Constant | Bit Value | Meaning | Count (3,047) |
|----------|-----------|---------|---------------|
| `FLAG_HAS_THIRUMURAI_REF` | `1` | `thirumuraiRef` is non-null | `122` |
| `FLAG_HAS_GRAMMAR_ISSUE` | `2` | `missingGrammar.length > 0` | `29` |
| `FLAG_HAS_VARIANT_READINGS` | `4` | `variantReadings.length > 0` | `231` |
| `FLAG_NON_FOUR_LINE` | `8` | `lines.length !== 4` | `16` |
| `FLAG_HAS_MISSING_FIELDS` | `16` | `missingFields.length > 0` | `2,982` |

#### Emitted Files

1. `public/thirumanthiram-songs.json` — exact byte-for-byte copy of `data/thirumanthiram.json`.
2. `public/data/manifest.json` (`71.8 KB` raw) — interned tables (`sources[]`, `tantrams[]`, `chapters[]`), flat parallel arrays (`flags[]`, `tantramIdx[]`, `chapterIdx[]`, `sourceIdx[]`, `grammarCount[]`), grammar summary totals, and multi-verse `thirumuraiRefs: Record<string, number[]>` (`38` unique refs → `122` 0-based verse indices).
3. `public/data/chunks/chunk-0.json`..`chunk-121.json` (`122` shards, `25` verses per chunk) — full normalized verse records with `missingGrammar[]`, `tamilVerseNumber`, and `flags`.
4. `public/data/search-index.json` (`1.83 MB` raw) — `tokens[]` (`28,113` sorted unique NFC Tamil tokens), `postings[][]` (sorted 0-based verse indices), `tanglish` (`25,629` phonetic-folded ASCII keys mapped to token IDs), and `firstLines[]` (`3,047` snippets for instant drawer rendering without fetching chunks).

#### Phonetic Tanglish Folding & Scholarly Aliases

`foldTanglish` normalizes common spelling variants (`th→t`, `dh→d`, `zh→l`, `sh/ch→s`, `ndr/ntr→nr`, `mb→mp`, `ng→nk`, `nd→nt`, `aa→a`, `ee/ii→i`, `oo/uu→u`, `g→k`, `b→p`, `d→t`, collapsing repeated letters) so queries like `thirumanthiram` / `tirumantiram`, `ondravan` / `onravan`, `kadavul`, `anbe`, and `shivam` resolve immediately.

Curated aliases in `SCHOLARLY_ALIASES` cover `payiram`, `kadavul`, `anbe`, `sivam`, `ashtanga`, `attanga`, `yogam`, `pranayamam`, `panchaksharam`, `mantiram`, `manthiram`, `thirumanthiram` (maps to inflected token `திருமந்திரத்`), `tirumantiram`, `guru`, and `agamas`.

## Tests

```bash
npm test
# equivalent: node --test tests/compiler.test.mjs
```

`tests/compiler.test.mjs` shares `scripts/lib/tamil-utils.mjs` directly and verifies numeral round-trips, grammar detectors (real and synthetic), Tanglish folding, cache hits on repeat invocations, byte-identical copy checksum, `tm-0001..tm-3047` completeness, NFC invariance, bitmask parity, and multi-verse `thirumuraiRefs`.
