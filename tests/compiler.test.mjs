import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import {
  FLAG_HAS_GRAMMAR_ISSUE,
  FLAG_HAS_MISSING_FIELDS,
  FLAG_HAS_THIRUMURAI_REF,
  FLAG_HAS_VARIANT_READINGS,
  FLAG_NON_FOUR_LINE,
  analyzeVerseGrammar,
  fromTamilNumber,
  toTamilNumber,
  toTanglishKey,
} from '../scripts/lib/tamil-utils.mjs';

const ROOT = process.cwd();
const DATA_PATH = path.join(ROOT, 'data', 'thirumanthiram.json');
const FULL_OUT = path.join(ROOT, 'public', 'thirumanthiram-songs.json');
const MANIFEST_OUT = path.join(ROOT, 'public', 'data', 'manifest.json');
const SEARCH_OUT = path.join(ROOT, 'public', 'data', 'search-index.json');
const CHUNKS_DIR = path.join(ROOT, 'public', 'data', 'chunks');

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

test('toTamilNumber and fromTamilNumber round-trip cleanly', () => {
  const cases = [
    [0, '௦'],
    [1, '௧'],
    [9, '௯'],
    [10, '௧௦'],
    [112, '௧௧௨'],
    [1155, '௧௧௫௫'],
    [3047, '௩௦௪௭'],
  ];
  for (const [arabic, tamil] of cases) {
    assert.equal(toTamilNumber(arabic), tamil);
    assert.equal(fromTamilNumber(tamil), arabic);
    assert.equal(fromTamilNumber(String(arabic)), arabic);
    assert.equal(fromTamilNumber(`  ${tamil}  `), arabic);
  }
  assert.equal(fromTamilNumber(''), null);
  assert.equal(fromTamilNumber('abc'), null);
  assert.equal(fromTamilNumber('12a'), null);
  assert.equal(fromTamilNumber(-5), null);
  assert.throws(() => toTamilNumber(-1), RangeError);
});

test('analyzeVerseGrammar detects missing-vallinam, ocr-latin, encoding-warning, and non-four-line non-destructively', () => {
  const cleanVerse = {
    lines: [
      'அந்தக் கண் பார்த்த இடம்',
      'இரண்டாவது வரி இங்கே',
      'மூன்றாவது வரி இங்கே',
      'நான்காவது வரி இங்கே',
    ],
  };
  assert.equal(analyzeVerseGrammar(cleanVerse).length, 0);

  const vallinamVerse = {
    lines: ['அந்த கண்', 'அப்படி சூழ', 'இந்த தமிழ்', 'எந்த பொருள்'],
  };
  const vIssues = analyzeVerseGrammar(vallinamVerse);
  assert.equal(vIssues.filter((i) => i.type === 'missing-vallinam').length, 4);

  const ocrVerse = {
    lines: ['ஒன்றவன் f தானே', 'நின்றனன் Yமூவயின்', 'ஔiயினுள் ஒன்றிடும்', 'சென்றனன்'],
  };
  const oIssues = analyzeVerseGrammar(ocrVerse);
  assert.equal(oIssues.filter((i) => i.type === 'ocr-latin').length, 3);

  const nfdLine = 'கொம்பு'.normalize('NFD');
  const encVerse = {
    lines: [nfdLine, 'இரண்டு\uFFFD', 'மூன்று'],
  };
  const eIssues = analyzeVerseGrammar(encVerse);
  assert.equal(eIssues.filter((i) => i.type === 'encoding-warning').length, 2);
  assert.equal(eIssues.filter((i) => i.type === 'non-four-line').length, 1);
});

test('Tanglish phonetic folding aligns common scholarly spellings', () => {
  assert.equal(toTanglishKey('திருமந்திரம்'), toTanglishKey('thirumanthiram'));
  assert.equal(toTanglishKey('திருமந்திரம்'), toTanglishKey('tirumantiram'));
  assert.equal(toTanglishKey('ஒன்றவன்'), toTanglishKey('ondravan'));
  assert.equal(toTanglishKey('ஒன்றவன்'), toTanglishKey('onravan'));
  assert.equal(toTanglishKey('கடவுள்'), toTanglishKey('kadavul'));
  assert.equal(toTanglishKey('அன்பே'), toTanglishKey('anbe'));
  assert.equal(toTanglishKey('சிவம்'), toTanglishKey('shivam'));
});

test('AOT compiler emits complete verified artifacts and caches repeat runs', () => {
  execFileSync(process.execPath, ['scripts/build-thirumanthiram-json.mjs', '--force'], {
    cwd: ROOT,
    stdio: 'pipe',
  });

  // Repeat without --force must hit cache cleanly
  const cachedOut = execFileSync(
    process.execPath,
    ['scripts/build-thirumanthiram-json.mjs'],
    { cwd: ROOT, encoding: 'utf8' },
  );
  assert.match(cachedOut, /Cache hit/);

  // Verbatim canonical copy check
  assert.equal(sha256(FULL_OUT), sha256(DATA_PATH));

  const canonical = readJson(DATA_PATH);
  const manifest = readJson(MANIFEST_OUT);
  const search = readJson(SEARCH_OUT);

  assert.equal(manifest.totalVerses, 3047);
  assert.equal(manifest.chunkSize, 25);
  assert.equal(manifest.chunkCount, 122);
  assert.equal(manifest.tantrams.length, 10);
  assert.equal(manifest.chapters.length, 226);
  assert.equal(manifest.flags.length, 3047);
  const refTotal = Object.values(manifest.thirumuraiRefs).reduce(
    (sum, arr) => sum + arr.length,
    0,
  );
  assert.equal(refTotal, 122);
  assert.ok(manifest.thirumuraiRefs['10.00.01'].includes(0));
  assert.equal(manifest.grammarTotals['encoding-warning'], 0);
  assert.equal(manifest.grammarTotals['non-four-line'], 16);
  assert.equal(manifest.grammarTotals['missing-vallinam'], 2);
  assert.ok(manifest.grammarTotals['ocr-latin'] >= 11);
  assert.equal(
    manifest.flags.filter((f) => Boolean(f & FLAG_HAS_GRAMMAR_ISSUE)).length,
    manifest.grammarVerseCount,
  );

  // Verify every chunk and tm-0001..tm-3047 completeness + NFC + bitmask parity
  const seenIds = new Set();
  const canonicalByNum = new Map();
  for (const t of canonical.tantrams) {
    for (const c of t.chapters) {
      for (const v of c.verses) {
        canonicalByNum.set(v.verse_number, v);
      }
    }
  }

  for (let ci = 0; ci < manifest.chunkCount; ci++) {
    const chunk = readJson(path.join(CHUNKS_DIR, `chunk-${ci}.json`));
    for (const v of chunk.verses) {
      assert.ok(!seenIds.has(v.id), `Duplicate id ${v.id}`);
      seenIds.add(v.id);
      const orig = canonicalByNum.get(v.verseNumber);
      assert.ok(orig, `Missing original verse ${v.verseNumber}`);
      assert.equal(v.id, `tm-${String(v.verseNumber).padStart(4, '0')}`);
      assert.equal(v.tamilVerseNumber, toTamilNumber(v.verseNumber));
      assert.deepEqual(v.lines, orig.lines);
      for (const line of v.lines) {
        assert.equal(line, line.normalize('NFC'));
      }
      const mFlag = manifest.flags[v.verseNumber - 1];
      assert.equal(mFlag, v.flags);
      assert.equal(Boolean(mFlag & FLAG_HAS_THIRUMURAI_REF), Boolean(v.thirumuraiRef));
      assert.equal(Boolean(mFlag & FLAG_HAS_VARIANT_READINGS), v.variantReadings.length > 0);
      assert.equal(Boolean(mFlag & FLAG_NON_FOUR_LINE), v.lines.length !== 4);
      assert.equal(Boolean(mFlag & FLAG_HAS_MISSING_FIELDS), v.missingFields.length > 0);
      assert.equal(Boolean(mFlag & FLAG_HAS_GRAMMAR_ISSUE), v.missingGrammar.length > 0);
    }
  }
  assert.equal(seenIds.size, 3047);

  // Spot-check search index lookups
  assert.equal(search.firstLines.length, 3047);
  const onravanIdx = search.tokens.indexOf('ஒன்றவன்');
  assert.ok(onravanIdx >= 0);
  assert.ok(search.postings[onravanIdx].includes(0));
  for (const term of ['thirumanthiram', 'ondravan', 'kadavul', 'anbe', 'sivam']) {
    const key = toTanglishKey(term);
    assert.ok(
      Array.isArray(search.tanglish[key]) && search.tanglish[key].length > 0,
      `Missing Tanglish key for ${term} (${key})`,
    );
  }
});
