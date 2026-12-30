import type { ConceptCategory } from './universe-types';

export type SyllableWeight = 'kuril' | 'nedil' | 'mey' | 'other';

export interface TamilSyllable {
  glyph: string;
  weight: SyllableWeight;
  category: ConceptCategory;
}

export interface ConceptRule {
  term: string;
  category: Exclude<ConceptCategory, 'untagged'>;
  bit: number;
  plane: 'outer' | 'inner';
}

// Deterministic concept taxonomy (exact Tamil root substrings, zero fabrication)
export const CONCEPT_RULES: ReadonlyArray<ConceptRule> = [
  { term: 'உடம்பு', category: 'body', bit: 1, plane: 'outer' },
  { term: 'காய', category: 'body', bit: 1, plane: 'outer' },
  { term: 'உப்பு', category: 'body', bit: 1, plane: 'outer' },
  { term: 'திரைக்கடல்', category: 'body', bit: 1, plane: 'outer' },
  { term: 'பிராண', category: 'breath', bit: 2, plane: 'outer' },
  { term: 'வாசி', category: 'breath', bit: 2, plane: 'outer' },
  { term: 'மூச்சு', category: 'breath', bit: 2, plane: 'outer' },
  { term: 'நமசிவாய', category: 'mantra', bit: 4, plane: 'inner' },
  { term: 'சிவாயநம', category: 'mantra', bit: 4, plane: 'inner' },
  { term: 'சிவாய', category: 'mantra', bit: 4, plane: 'inner' },
  { term: 'வயநம', category: 'mantra', bit: 4, plane: 'inner' },
  { term: 'மந்திர', category: 'mantra', bit: 4, plane: 'inner' },
  { term: 'சக்கர', category: 'mantra', bit: 4, plane: 'inner' },
  { term: 'ஆதார', category: 'mantra', bit: 4, plane: 'inner' },
  { term: 'அன்ப', category: 'cosmos', bit: 8, plane: 'inner' },
  { term: 'சிவம்', category: 'cosmos', bit: 8, plane: 'inner' },
  { term: 'சிவமா', category: 'cosmos', bit: 8, plane: 'inner' },
  { term: 'சிவன்', category: 'cosmos', bit: 8, plane: 'inner' },
  { term: 'விந்து', category: 'cosmos', bit: 8, plane: 'inner' },
  { term: 'நாதம்', category: 'cosmos', bit: 8, plane: 'inner' },
  { term: 'தத்துவ', category: 'cosmos', bit: 8, plane: 'inner' },
  { term: 'உயிர்', category: 'cosmos', bit: 8, plane: 'inner' },
  { term: 'குரு', category: 'cosmos', bit: 8, plane: 'outer' },
];

export const CONCEPT_COLORS: Record<ConceptCategory, string> = {
  body: '#F59E0B',
  breath: '#22D3EE',
  mantra: '#D4AF37',
  cosmos: '#A78BFA',
  untagged: '#64748B',
};

export const PANCHAKSHARA_PATTERNS: ReadonlyArray<{
  pattern: string;
  strand: 'sthula' | 'sukshma';
}> = [
  { pattern: 'நமசிவாய', strand: 'sthula' },
  { pattern: 'நமசிவய', strand: 'sthula' },
  { pattern: 'மசிவாயந', strand: 'sthula' },
  { pattern: 'சிவாயநம', strand: 'sukshma' },
  { pattern: 'சிவாயந', strand: 'sukshma' },
  { pattern: 'சிவயநம', strand: 'sukshma' },
  { pattern: 'வாயநமசி', strand: 'sukshma' },
  { pattern: 'யநமசிவா', strand: 'sukshma' },
  { pattern: 'வயநம', strand: 'sukshma' },
];

const LONG_VOWELS = new Set(['ஆ', 'ஈ', 'ஊ', 'ஏ', 'ஐ', 'ஓ', 'ஔ']);
const LONG_SIGNS = new Set(['ா', 'ீ', 'ூ', 'ே', 'ை', 'ோ', 'ௌ']);
const SHORT_VOWELS = new Set(['அ', 'இ', 'உ', 'எ', 'ஒ']);
const SHORT_SIGNS = new Set(['ி', 'ு', 'ெ', 'ொ']);
const PULLI = '்';
const TAMIL_CHAR_RE = /[\u0B80-\u0BFF]/;
const WS_STRIP_RE = /\s+/g;

export function detectPanchakshara(
  text: string,
): { pattern: string; strand: 'sthula' | 'sukshma' } | null {
  const compact = text.replace(WS_STRIP_RE, '');
  for (let i = 0; i < PANCHAKSHARA_PATTERNS.length; i++) {
    const entry = PANCHAKSHARA_PATTERNS[i]!;
    if (compact.includes(entry.pattern)) return entry;
  }
  return null;
}

export function computeConceptProfile(text: string): {
  mask: number;
  primary: ConceptCategory;
  terms: Array<{ term: string; category: Exclude<ConceptCategory, 'untagged'> }>;
} {
  let mask = 0;
  const counts: Record<Exclude<ConceptCategory, 'untagged'>, number> = {
    body: 0,
    breath: 0,
    mantra: 0,
    cosmos: 0,
  };
  const terms: Array<{ term: string; category: Exclude<ConceptCategory, 'untagged'> }> =
    [];

  for (let i = 0; i < CONCEPT_RULES.length; i++) {
    const rule = CONCEPT_RULES[i]!;
    if (text.includes(rule.term)) {
      mask |= rule.bit;
      counts[rule.category] += 1;
      terms.push({ term: rule.term, category: rule.category });
    }
  }

  let primary: ConceptCategory = 'untagged';
  let best = 0;
  (['mantra', 'breath', 'body', 'cosmos'] as const).forEach((cat) => {
    if (counts[cat] > best) {
      best = counts[cat];
      primary = cat;
    }
  });

  return { mask, primary, terms };
}

function splitGraphemes(text: string): string[] {
  const nfc = text.normalize('NFC');
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter('ta', { granularity: 'grapheme' });
    return Array.from(seg.segment(nfc), (s) => s.segment);
  }
  // Combining-mark fallback for older runtimes
  const out: string[] = [];
  for (const ch of nfc) {
    const code = ch.charCodeAt(0);
    if (code >= 0x0bbe && code <= 0x0bcd && out.length > 0) {
      out[out.length - 1] += ch;
    } else {
      out.push(ch);
    }
  }
  return out;
}

function classifyGrapheme(glyph: string): SyllableWeight {
  if (!TAMIL_CHAR_RE.test(glyph)) return 'other';
  if (glyph.includes(PULLI)) return 'mey';
  for (const ch of glyph) {
    if (LONG_VOWELS.has(ch) || LONG_SIGNS.has(ch)) return 'nedil';
  }
  for (const ch of glyph) {
    if (SHORT_VOWELS.has(ch) || SHORT_SIGNS.has(ch)) return 'kuril';
  }
  // Bare Tamil consonant carries inherent short 'a' (kuril)
  return 'kuril';
}

/**
 * Estimates per-grapheme Tamil prosodic weight (kuril / nedil / mey) and
 * tints characters belonging to matched verified concept tokens.
 * Output is strictly labeled 'derived' in the inspector UI.
 */
export function analyzeLineSyllables(line: string): TamilSyllable[] {
  const nfc = line.normalize('NFC');
  const charCategory: ConceptCategory[] = new Array(nfc.length).fill('untagged');

  for (let i = 0; i < CONCEPT_RULES.length; i++) {
    const rule = CONCEPT_RULES[i]!;
    let from = 0;
    while (from < nfc.length) {
      const idx = nfc.indexOf(rule.term, from);
      if (idx === -1) break;
      for (let k = idx; k < idx + rule.term.length; k++) {
        charCategory[k] = rule.category;
      }
      from = idx + rule.term.length;
    }
  }

  const graphemes = splitGraphemes(nfc);
  const out: TamilSyllable[] = [];
  let cursor = 0;
  for (let i = 0; i < graphemes.length; i++) {
    const glyph = graphemes[i]!;
    const cat = charCategory[cursor] ?? 'untagged';
    cursor += glyph.length;
    if (glyph.trim().length === 0) continue;
    out.push({
      glyph,
      weight: classifyGrapheme(glyph),
      category: cat,
    });
  }
  return out;
}
