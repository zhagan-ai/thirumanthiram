import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  analyzeLineSyllables,
  computeConceptProfile,
  detectPanchakshara,
} from '../src/lib/tamil-prosody.ts';
import {
  parseUniverseHash,
  serializeUniverseHash,
} from '../src/lib/url-hash-state.ts';

const ROOT = process.cwd();
const DATA_PATH = path.join(ROOT, 'data', 'thirumanthiram.json');
const MANIFEST_PATH = path.join(ROOT, 'public', 'data', 'manifest.json');

test('URL hash parser & serializer round-trip cleanly and clamp invalid inputs', () => {
  const hash =
    '#view=galaxy&v=270&mode=analogy&tantra=2&inspector=diff&layout=1&bridges=1&lattice=0&veil=1&pranayama=1';
  const parsed = parseUniverseHash(hash, 'galaxy');
  assert.equal(parsed.view, 'galaxy');
  assert.equal(parsed.v, 270);
  assert.equal(parsed.mode, 'analogy');
  assert.equal(parsed.tantra, 2);
  assert.equal(parsed.inspector, 'diff');
  assert.equal(parsed.lens.bridges, true);
  assert.equal(parsed.lens.lattice, false);
  assert.equal(parsed.lens.pranayama, true);
  assert.equal(serializeUniverseHash(parsed), hash);

  const clamped = parseUniverseHash('#view=invalid&v=99999&mode=bogus&tantra=99', 'cube');
  assert.equal(clamped.view, 'cube');
  assert.equal(clamped.v, 270);
  assert.equal(clamped.mode, 'verified');
  assert.equal(clamped.tantra, null);
});

test('Tamil prosody engine classifies kuril, nedil, and mey and tints concept roots', () => {
  const syllables = analyzeLineSyllables('அன்பே சிவமாவது ஆரும் அறிகிலார்');
  assert.ok(syllables.length > 0);
  assert.ok(syllables.some((s) => s.weight === 'kuril'));
  assert.ok(syllables.some((s) => s.weight === 'nedil'));
  assert.ok(syllables.some((s) => s.weight === 'mey'));
  assert.ok(syllables.some((s) => s.category === 'cosmos'));

  const profile = computeConceptProfile('திரைக்கடல் உப்புத் திரண்டது போலத் பிராண மந்திர');
  assert.ok((profile.mask & 1) !== 0); // body
  assert.ok((profile.mask & 2) !== 0); // breath
  assert.ok((profile.mask & 4) !== 0); // mantra
});

test('Canonical dataset verifies tm-0270, tm-0491, 17 Panchakshara hits, and exact missing coverage', () => {
  const dataset = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

  assert.equal(manifest.totalVerses, 3047);
  assert.equal(manifest.tantrams.length, 10);

  let v270 = null;
  let v491 = null;
  let panchCount = 0;
  let partialCount = 0;
  const seen = new Set();

  for (const t of dataset.tantrams) {
    for (const c of t.chapters) {
      for (const v of c.verses) {
        seen.add(v.verse_number);
        if (v.verse_number === 270) v270 = { t: t.tantram_number, ct: c.title, ...v };
        if (v.verse_number === 491) v491 = { t: t.tantram_number, ct: c.title, ...v };
        if (v.missing_fields.length > 0) partialCount += 1;
        if (detectPanchakshara(v.lines.join(' '))) panchCount += 1;
      }
    }
  }

  assert.equal(seen.size, 3047);
  assert.ok(v270);
  assert.equal(v270.t, 1);
  assert.equal(v270.ct, 'அன்புடைமை');
  assert.equal(v270.lines[0], 'அன்பு சிவம் இரண்டு என்பர் அறிவிலார்');
  assert.ok(v491);
  assert.equal(v491.t, 2);
  assert.equal(v491.ct, 'கர்ப்பக்கிரியை');
  assert.ok(v491.lines.some((l) => l.includes('திரைக்கடல் உப்பு')));
  assert.equal(panchCount, 17);
  assert.equal(partialCount, 2982);
  assert.equal(manifest.flags.filter((f) => f & 16).length, 2982);
});
