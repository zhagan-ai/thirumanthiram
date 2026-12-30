#!/usr/bin/env node
/**
 * Ahead-of-Time (AOT) canonical dataset compiler for Thirumanthiram.
 *
 * Pass 1: Validate against JSON Schema, enforce NFC, attach Tamil numerals & chunk IDs.
 * Pass 2: Single-pass non-destructive Tamil grammar & digitization audit.
 * Pass 3: Emit verbatim full copy, interned manifest with bitmask arrays,
 *         25-verse chunks, and compact inverted Tamil/Tanglish search index.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import {
  WS_SPLIT_RE,
  analyzeVerseGrammar,
  computeBitmask,
  normalizeSearchToken,
  toTamilNumber,
  toTanglishKey,
} from './lib/tamil-utils.mjs';

const ROOT = process.cwd();
const DATA_PATH = path.join(ROOT, 'data', 'thirumanthiram.json');
const SCHEMA_PATH = path.join(ROOT, 'data', 'thirumanthiram.schema.json');
const SCRIPT_PATH = path.join(ROOT, 'scripts', 'build-thirumanthiram-json.mjs');
const UTILS_PATH = path.join(ROOT, 'scripts', 'lib', 'tamil-utils.mjs');
const CACHE_DIR = path.join(ROOT, '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'tm-build.json');

const PUBLIC_DIR = path.join(ROOT, 'public');
const FULL_OUT_PATH = path.join(PUBLIC_DIR, 'thirumanthiram-songs.json');
const OUT_DATA_DIR = path.join(PUBLIC_DIR, 'data');
const CHUNKS_DIR = path.join(OUT_DATA_DIR, 'chunks');
const MANIFEST_OUT_PATH = path.join(OUT_DATA_DIR, 'manifest.json');
const SEARCH_INDEX_OUT_PATH = path.join(OUT_DATA_DIR, 'search-index.json');

const CHUNK_SIZE = 25;
const FORCE = process.argv.includes('--force');

// Curated scholarly aliases mapped to normalized Tamil keywords for drawer UX
const SCHOLARLY_ALIASES = Object.freeze({
  payiram: ['பாயிரம்'],
  kadavul: ['கடவுள்'],
  anbe: ['அன்பே', 'அன்பு'],
  sivam: ['சிவம்', 'சிவன்'],
  ashtanga: ['அட்டாங்க'],
  attanga: ['அட்டாங்க'],
  yogam: ['யோகம்'],
  pranayamam: ['பிராணாயாமம்'],
  panchaksharam: ['பஞ்சாக்கரம்', 'அஞ்செழுத்து'],
  mantiram: ['மந்திரம்'],
  manthiram: ['மந்திரம்'],
  thirumanthiram: ['திருமந்திரத்'],
  tirumantiram: ['திருமந்திரத்'],
  guru: ['குரு'],
  agamas: ['ஆகமம்', 'ஆகம'],
});

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function writeJsonAtomic(targetPath, data) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

function computeCompositeHash() {
  const hash = crypto.createHash('sha256');
  hash.update(sha256File(DATA_PATH));
  hash.update(sha256File(SCHEMA_PATH));
  hash.update(sha256File(SCRIPT_PATH));
  hash.update(sha256File(UTILS_PATH));
  return hash.digest('hex');
}

function allOutputsExist(chunkCount) {
  if (
    !fs.existsSync(FULL_OUT_PATH) ||
    !fs.existsSync(MANIFEST_OUT_PATH) ||
    !fs.existsSync(SEARCH_INDEX_OUT_PATH)
  ) {
    return false;
  }
  for (let i = 0; i < chunkCount; i++) {
    if (!fs.existsSync(path.join(CHUNKS_DIR, `chunk-${i}.json`))) {
      return false;
    }
  }
  return true;
}

function main() {
  const startMs = Date.now();
  const inputHash = computeCompositeHash();

  if (!FORCE && fs.existsSync(CACHE_FILE)) {
    try {
      const cached = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
      if (
        cached?.inputHash === inputHash &&
        typeof cached?.chunkCount === 'number' &&
        allOutputsExist(cached.chunkCount)
      ) {
        console.log(
          `[tm-build] Cache hit (${inputHash.slice(0, 12)}). ${cached.totalVerses} verses across ${cached.chunkCount} chunks up to date.`,
        );
        return;
      }
    } catch {
      // Corrupt cache — proceed with deterministic rebuild
    }
  }

  // Load & strictly validate canonical dataset against JSON Schema Draft 2020-12
  const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8'));
  const rawJson = fs.readFileSync(DATA_PATH, 'utf8');
  const dataset = JSON.parse(rawJson);

  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const validate = ajv.compile(schema);
  if (!validate(dataset)) {
    const sampleErrors = (validate.errors ?? []).slice(0, 5);
    throw new Error(
      `[tm-build] Canonical dataset failed schema validation: ${JSON.stringify(sampleErrors)}`,
    );
  }

  // Prepare interned string tables
  const sourceIndexMap = new Map();
  const sources = dataset.sources.map((src, index) => {
    sourceIndexMap.set(src.id, index);
    return {
      id: src.id,
      name: src.name,
      baseUrl: src.base_url,
      count: 0,
      refMatches: 0,
    };
  });

  const tantrams = [];
  const chapters = [];
  const totalVerses = dataset.total_verses;

  // Flat typed-ready manifest arrays (indexed by verse_number - 1)
  const flags = new Array(totalVerses).fill(0);
  const tantramIdxArr = new Array(totalVerses).fill(0);
  const chapterIdxArr = new Array(totalVerses).fill(0);
  const sourceIdxArr = new Array(totalVerses).fill(0);
  const grammarCountArr = new Array(totalVerses).fill(0);
  const thirumuraiRefs = {};
  const firstLines = new Array(totalVerses).fill('');

  // Normalized flat verse records for chunk emission
  const flatVerses = new Array(totalVerses);
  const tokenPostingsMap = new Map();
  const grammarTotals = {
    'missing-vallinam': 0,
    'ocr-latin': 0,
    'encoding-warning': 0,
    'non-four-line': 0,
  };
  let grammarVerseCount = 0;

  function addPosting(token, verseZeroIdx) {
    if (!token || token.length < 1) return;
    let list = tokenPostingsMap.get(token);
    if (!list) {
      list = [verseZeroIdx];
      tokenPostingsMap.set(token, list);
      return;
    }
    if (list[list.length - 1] !== verseZeroIdx) {
      list.push(verseZeroIdx);
    }
  }

  // Passes 1 & 2: Normalize NFC, attach Tamil numerals, audit grammar non-destructively
  for (let ti = 0; ti < dataset.tantrams.length; ti++) {
    const t = dataset.tantrams[ti];
    const tantramTitle =
      typeof t.title === 'string' ? t.title.normalize('NFC') : null;
    const chapterIndices = [];
    let tStart = Infinity;
    let tEnd = -1;
    let tVerseCount = 0;

    for (let ci = 0; ci < t.chapters.length; ci++) {
      const c = t.chapters[ci];
      const chapterTitle =
        typeof c.title === 'string' ? c.title.normalize('NFC') : null;
      const chapterIndex = chapters.length;
      chapterIndices.push(chapterIndex);
      let cStart = Infinity;
      let cEnd = -1;

      for (let vi = 0; vi < c.verses.length; vi++) {
        const v = c.verses[vi];
        const zeroIdx = v.verse_number - 1;
        if (zeroIdx < 0 || zeroIdx >= totalVerses) {
          throw new Error(`[tm-build] Out-of-bounds verse_number: ${v.verse_number}`);
        }
        if (flatVerses[zeroIdx] !== undefined) {
          throw new Error(`[tm-build] Duplicate verse_number: ${v.verse_number}`);
        }

        const nfcLines = v.lines.map((line) => line.normalize('NFC'));
        const nfcText = typeof v.text === 'string' ? v.text.normalize('NFC') : null;
        const nfcVariants = v.variant_readings.map((vr) => vr.normalize('NFC'));

        // Grammar audit runs on original raw lines so NFD warnings are never masked
        const missingGrammar = analyzeVerseGrammar(v);
        if (missingGrammar.length > 0) {
          grammarVerseCount += 1;
          for (let gi = 0; gi < missingGrammar.length; gi++) {
            grammarTotals[missingGrammar[gi].type] += 1;
          }
        }

        const bitmask = computeBitmask(
          {
            thirumurai_ref: v.thirumurai_ref,
            variant_readings: nfcVariants,
            missing_fields: v.missing_fields,
            lines: nfcLines,
          },
          missingGrammar,
        );

        let sIdx = sourceIndexMap.get(v.source);
        if (sIdx === undefined) {
          sIdx = sources.length;
          sourceIndexMap.set(v.source, sIdx);
          sources.push({
            id: v.source,
            name: v.source,
            baseUrl: '',
            count: 0,
            refMatches: 0,
          });
        }
        sources[sIdx].count += 1;

        if (v.thirumurai_ref) {
          if (!thirumuraiRefs[v.thirumurai_ref]) {
            thirumuraiRefs[v.thirumurai_ref] = [zeroIdx];
          } else {
            thirumuraiRefs[v.thirumurai_ref].push(zeroIdx);
          }
          const shaivamIdx = sourceIndexMap.get('shaivam_org');
          if (shaivamIdx !== undefined) {
            sources[shaivamIdx].refMatches += 1;
          }
        }

        flags[zeroIdx] = bitmask;
        tantramIdxArr[zeroIdx] = ti;
        chapterIdxArr[zeroIdx] = chapterIndex;
        sourceIdxArr[zeroIdx] = sIdx;
        grammarCountArr[zeroIdx] = missingGrammar.length;
        firstLines[zeroIdx] = nfcLines[0] ?? '';

        const chunkIndex = Math.floor(zeroIdx / CHUNK_SIZE);
        const tamilVerseNumber = toTamilNumber(v.verse_number);

        flatVerses[zeroIdx] = {
          id: v.id,
          verseNumber: v.verse_number,
          tamilVerseNumber,
          chapterVerseNumber: v.chapter_verse_number,
          tamilChapterVerseNumber:
            v.chapter_verse_number !== null
              ? toTamilNumber(v.chapter_verse_number)
              : null,
          thirumuraiRef: v.thirumurai_ref,
          lines: nfcLines,
          text: nfcText,
          source: v.source,
          sourceRef: v.source_ref,
          variantReadings: nfcVariants,
          missingFields: v.missing_fields,
          missingGrammar,
          tantramIdx: ti,
          chapterIdx: chapterIndex,
          sourceIdx: sIdx,
          flags: bitmask,
          chunkIndex,
        };

        // Populate inverted postings list from verse lines, tantram title, chapter title
        for (let li = 0; li < nfcLines.length; li++) {
          const parts = nfcLines[li].split(WS_SPLIT_RE);
          for (let pi = 0; pi < parts.length; pi++) {
            const norm = normalizeSearchToken(parts[pi]);
            if (norm) addPosting(norm, zeroIdx);
          }
        }
        if (chapterTitle) {
          const parts = chapterTitle.split(WS_SPLIT_RE);
          for (let pi = 0; pi < parts.length; pi++) {
            const norm = normalizeSearchToken(parts[pi]);
            if (norm) addPosting(norm, zeroIdx);
          }
        }
        if (tantramTitle) {
          const parts = tantramTitle.split(WS_SPLIT_RE);
          for (let pi = 0; pi < parts.length; pi++) {
            const norm = normalizeSearchToken(parts[pi]);
            if (norm) addPosting(norm, zeroIdx);
          }
        }

        if (v.verse_number < cStart) cStart = v.verse_number;
        if (v.verse_number > cEnd) cEnd = v.verse_number;
        if (v.verse_number < tStart) tStart = v.verse_number;
        if (v.verse_number > tEnd) tEnd = v.verse_number;
        tVerseCount += 1;
      }

      chapters.push({
        tantramIndex: ti,
        number: c.chapter_number,
        title: chapterTitle,
        startVerse: cStart === Infinity ? 1 : cStart,
        endVerse: cEnd === -1 ? 0 : cEnd,
        verseCount: c.verses.length,
      });
    }

    tantrams.push({
      number: t.tantram_number,
      title: tantramTitle,
      startVerse: tStart === Infinity ? 1 : tStart,
      endVerse: tEnd === -1 ? 0 : tEnd,
      verseCount: tVerseCount,
      chapterIndices,
    });
  }

  for (let i = 0; i < totalVerses; i++) {
    if (!flatVerses[i]) {
      throw new Error(`[tm-build] Missing verse at index ${i} (verse_number ${i + 1})`);
    }
  }

  // Pass 3: Code splitting, verbatim copy, manifest & search index emission
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  fs.copyFileSync(DATA_PATH, FULL_OUT_PATH);

  // Clean stale chunks before emitting deterministic shards
  fs.rmSync(CHUNKS_DIR, { recursive: true, force: true });
  fs.mkdirSync(CHUNKS_DIR, { recursive: true });

  const chunkCount = Math.ceil(totalVerses / CHUNK_SIZE);
  for (let ci = 0; ci < chunkCount; ci++) {
    const start = ci * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, totalVerses);
    const verses = flatVerses.slice(start, end);
    writeJsonAtomic(path.join(CHUNKS_DIR, `chunk-${ci}.json`), {
      chunkIndex: ci,
      startVerse: start + 1,
      endVerse: end,
      verses,
    });
  }

  // Sort unique vocabulary for O(log V) prefix binary search in browser
  const tokens = Array.from(tokenPostingsMap.keys()).sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  const postings = new Array(tokens.length);
  const tanglishMap = new Map();
  const tokenToId = new Map();

  for (let id = 0; id < tokens.length; id++) {
    const tok = tokens[id];
    tokenToId.set(tok, id);
    postings[id] = tokenPostingsMap.get(tok);

    const key = toTanglishKey(tok);
    if (key.length >= 2) {
      let arr = tanglishMap.get(key);
      if (!arr) {
        arr = [id];
        tanglishMap.set(key, arr);
      } else {
        arr.push(id);
      }
    }
  }

  // Merge curated scholarly aliases into Tanglish lookup
  for (const [alias, tamilTerms] of Object.entries(SCHOLARLY_ALIASES)) {
    const key = toTanglishKey(alias);
    const matchedIds = new Set(tanglishMap.get(key) ?? []);
    for (const term of tamilTerms) {
      const exactId = tokenToId.get(term);
      if (exactId !== undefined) matchedIds.add(exactId);
      const tKey = toTanglishKey(term);
      const familyIds = tanglishMap.get(tKey);
      if (familyIds) {
        for (const fid of familyIds) matchedIds.add(fid);
      }
    }
    if (matchedIds.size > 0) {
      tanglishMap.set(key, Array.from(matchedIds).sort((a, b) => a - b));
    }
  }

  const tanglish = Object.fromEntries(
    Array.from(tanglishMap.entries()).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );

  const manifest = {
    schemaVersion: dataset.schema_version,
    work: dataset.work.normalize('NFC'),
    workTranslit: dataset.work_translit,
    author: dataset.author.normalize('NFC'),
    thirumurai: dataset.thirumurai,
    meter: dataset.meter.normalize('NFC'),
    normalization: dataset.metadata.normalization,
    numberingNotes: dataset.metadata.numbering_notes,
    totalVerses,
    chunkSize: CHUNK_SIZE,
    chunkCount,
    checksum: sha256File(DATA_PATH),
    sources,
    tantrams,
    chapters,
    flags,
    tantramIdx: tantramIdxArr,
    chapterIdx: chapterIdxArr,
    sourceIdx: sourceIdxArr,
    grammarCount: grammarCountArr,
    grammarVerseCount,
    grammarTotals,
    thirumuraiRefs,
  };

  writeJsonAtomic(MANIFEST_OUT_PATH, manifest);
  writeJsonAtomic(SEARCH_INDEX_OUT_PATH, {
    totalVerses,
    tokens,
    postings,
    tanglish,
    firstLines,
  });

  writeJsonAtomic(CACHE_FILE, {
    inputHash,
    totalVerses,
    chunkCount,
    tokenCount: tokens.length,
    tanglishKeyCount: tanglishMap.size,
    grammarVerseCount,
    grammarTotals,
    builtAt: new Date().toISOString(),
  });

  const elapsedMs = Date.now() - startMs;
  console.log(
    `[tm-build] Built ${totalVerses} verses -> ${chunkCount} chunks, ${tokens.length} tokens, ${tanglishMap.size} Tanglish keys, ${grammarVerseCount} grammar-flagged verses in ${elapsedMs}ms.`,
  );
}

main();
