/**
 * Shared pure Tamil numeral, grammar-audit, normalization, and Tanglish helpers.
 * Used by both scripts/build-thirumanthiram-json.mjs and tests/compiler.test.mjs.
 */

export const TAMIL_DIGITS = Object.freeze([
  '௦',
  '௧',
  '௨',
  '௩',
  '௪',
  '௫',
  '௬',
  '௭',
  '௮',
  '௯',
]);

const TAMIL_DIGIT_TO_VALUE = new Map(
  TAMIL_DIGITS.map((glyph, index) => [glyph, index]),
);

// Bitmask flags shared with src/lib/types.ts
export const FLAG_HAS_THIRUMURAI_REF = 1;
export const FLAG_HAS_GRAMMAR_ISSUE = 2;
export const FLAG_HAS_VARIANT_READINGS = 4;
export const FLAG_NON_FOUR_LINE = 8;
export const FLAG_HAS_MISSING_FIELDS = 16;

// Module-scope hoisted trigger sets and regular expressions (zero allocations per verse)
export const VALLINAM_TRIGGERS = new Set([
  'அந்த',
  'இந்த',
  'எந்த',
  'அங்கு',
  'இங்கு',
  'எங்கு',
  'அப்படி',
  'இப்படி',
  'எப்படி',
]);

export const VALLINAM_INITIALS = new Set(['க', 'ச', 'த', 'ப']);

export const OCR_LATIN_RE = /[A-Za-z]/;
export const ENCODING_BAD_RE = /[\uFFFD\u200B-\u200D\uFEFF\uE000-\uF8FF]/;
export const EDGE_PUNCT_RE =
  /^[.,;:!?"'()[\]{}«»“”‘’—–-]+|[.,;:!?"'()[\]{}«»“”‘’—–-]+$/g;
export const WS_SPLIT_RE = /\s+/;
export const NON_SEARCH_TOKEN_RE = /^[\s.,;:!?"'()[\]{}«»“”‘’—–\-/\\]+$/;
export const MULTI_EDGE_RE =
  /^[\s.,;:!?"'()[\]{}«»“”‘’—–\-/\\]+|[\s.,;:!?"'()[\]{}«»“”‘’—–\-/\\]+$/g;
export const INLINE_NUM_NOTE_RE = /\.\(\d+\)\./g;
export const HAS_TAMIL_RE = /[\u0B80-\u0BFF]/;

const TAMIL_IND_VOWELS = new Map([
  ['அ', 'a'],
  ['ஆ', 'a'],
  ['இ', 'i'],
  ['ஈ', 'i'],
  ['உ', 'u'],
  ['ஊ', 'u'],
  ['எ', 'e'],
  ['ஏ', 'e'],
  ['ஐ', 'ai'],
  ['ஒ', 'o'],
  ['ஓ', 'o'],
  ['ஔ', 'au'],
]);

const TAMIL_CONSONANTS = new Map([
  ['க', 'k'],
  ['ங', 'n'],
  ['ச', 's'],
  ['ஞ', 'n'],
  ['ட', 't'],
  ['ண', 'n'],
  ['த', 't'],
  ['ந', 'n'],
  ['ப', 'p'],
  ['ம', 'm'],
  ['ய', 'y'],
  ['ர', 'r'],
  ['ல', 'l'],
  ['வ', 'v'],
  ['ழ', 'l'],
  ['ள', 'l'],
  ['ற', 'r'],
  ['ன', 'n'],
  ['ஜ', 's'],
  ['ஷ', 's'],
  ['ஸ', 's'],
  ['ஹ', 'h'],
  ['ஶ', 's'],
]);

const TAMIL_VOWEL_SIGNS = new Map([
  ['ா', 'a'],
  ['ி', 'i'],
  ['ீ', 'i'],
  ['ு', 'u'],
  ['ூ', 'u'],
  ['ெ', 'e'],
  ['ே', 'e'],
  ['ை', 'ai'],
  ['ொ', 'o'],
  ['ோ', 'o'],
  ['ௌ', 'au'],
]);

const PULLI = '்';
const REPEAT_CHAR_RE = /([a-z])\1+/g;
const NON_ALNUM_RE = /[^a-z0-9]/g;

/**
 * Converts a non-negative integer into Tamil Unicode digits without regex allocations.
 * @param {number} num
 * @returns {string}
 */
export function toTamilNumber(num) {
  if (!Number.isInteger(num) || num < 0) {
    throw new RangeError(`Expected non-negative integer, received: ${num}`);
  }
  if (num === 0) return TAMIL_DIGITS[0];
  let value = num;
  let out = '';
  while (value > 0) {
    const digit = value % 10;
    out = TAMIL_DIGITS[digit] + out;
    value = Math.floor(value / 10);
  }
  return out;
}

/**
 * Parses Arabic digits (0-9) or Tamil digits (௦-௯) into a non-negative integer.
 * Returns null for empty or invalid input.
 * @param {string | number} input
 * @returns {number | null}
 */
export function fromTamilNumber(input) {
  if (typeof input === 'number') {
    return Number.isInteger(input) && input >= 0 ? input : null;
  }
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;

  let result = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    const code = ch.charCodeAt(0);
    if (code >= 48 && code <= 57) {
      result = result * 10 + (code - 48);
      continue;
    }
    const tamilValue = TAMIL_DIGIT_TO_VALUE.get(ch);
    if (tamilValue !== undefined) {
      result = result * 10 + tamilValue;
      continue;
    }
    return null;
  }
  return Number.isSafeInteger(result) ? result : null;
}

/**
 * Strips leading and trailing punctuation without altering interior Tamil characters.
 * @param {string} raw
 * @returns {string}
 */
export function stripEdgePunct(raw) {
  EDGE_PUNCT_RE.lastIndex = 0;
  return raw.replace(EDGE_PUNCT_RE, '');
}

/**
 * Single-pass, non-destructive Tamil grammar and digitization audit analyzer.
 * Preserves canonical archaic Sandhi (புணர்ச்சி) untouched.
 *
 * @param {{ lines: string[] }} verse
 * @returns {Array<{ lineNumber: number, tamilLineNumber: string, type: 'missing-vallinam' | 'ocr-latin' | 'encoding-warning' | 'non-four-line', token: string, note: string }>}
 */
export function analyzeVerseGrammar(verse) {
  const issues = [];
  const lines = Array.isArray(verse?.lines) ? verse.lines : [];

  if (lines.length !== 4) {
    const targetLine = lines.length > 4 ? 5 : Math.max(lines.length, 1);
    issues.push({
      lineNumber: targetLine,
      tamilLineNumber: toTamilNumber(targetLine),
      type: 'non-four-line',
      token: `${lines.length} lines`,
      note:
        lines.length > 4
          ? `Has ${lines.length} lines instead of classical 4-line கலிவிருத்தம் (possible trailing editorial label).`
          : `Has ${lines.length} lines instead of classical 4-line கலிவிருத்தம் (check source line breaks).`,
    });
  }

  for (let li = 0; li < lines.length; li++) {
    const rawLine = typeof lines[li] === 'string' ? lines[li] : '';
    const lineNumber = li + 1;
    const tamilLineNumber = toTamilNumber(lineNumber);

    const nfcLine = rawLine.normalize('NFC');
    if (rawLine !== nfcLine || ENCODING_BAD_RE.test(rawLine)) {
      const badToken = rawLine.match(ENCODING_BAD_RE)?.[0] ?? 'NFD';
      issues.push({
        lineNumber,
        tamilLineNumber,
        type: 'encoding-warning',
        token: badToken,
        note:
          rawLine !== nfcLine
            ? 'Line is not in Unicode NFC normalization.'
            : 'Line contains replacement, zero-width, BOM, or private-use codepoint.',
      });
    }

    const words = nfcLine.split(WS_SPLIT_RE);
    for (let wi = 0; wi < words.length; wi++) {
      const word = words[wi];
      if (!word) continue;

      if (OCR_LATIN_RE.test(word)) {
        issues.push({
          lineNumber,
          tamilLineNumber,
          type: 'ocr-latin',
          token: word,
          note: 'Contains embedded or stray ASCII/Latin character from digitization (e.g., legacy font artifact).',
        });
      }

      if (wi < words.length - 1) {
        const cur = stripEdgePunct(word);
        if (VALLINAM_TRIGGERS.has(cur)) {
          const next = stripEdgePunct(words[wi + 1] ?? '');
          if (next.length > 0 && VALLINAM_INITIALS.has(next[0])) {
            const expectedHard =
              next[0] === 'க'
                ? 'க்'
                : next[0] === 'ச'
                  ? 'ச்'
                  : next[0] === 'த'
                    ? 'த்'
                    : 'ப்';
            issues.push({
              lineNumber,
              tamilLineNumber,
              type: 'missing-vallinam',
              token: `${cur} ${next}`,
              note: `Modern prose inserts வல்லினம் '${expectedHard}' after '${cur}' before '${next}'; preserved verbatim for archaic Sandhi fidelity.`,
            });
          }
        }
      }
    }
  }

  return issues;
}

/**
 * Normalizes a whitespace token for search indexing.
 * @param {string} raw
 * @returns {string}
 */
export function normalizeSearchToken(raw) {
  if (!raw) return '';
  const cleaned = raw
    .normalize('NFC')
    .replace(INLINE_NUM_NOTE_RE, '')
    .replace(MULTI_EDGE_RE, '')
    .toLowerCase();
  if (!cleaned || NON_SEARCH_TOKEN_RE.test(cleaned)) return '';
  return cleaned;
}

/**
 * Folds Latin/Tanglish spelling variations to a canonical phonetic skeleton.
 * @param {string} raw
 * @returns {string}
 */
export function foldTanglish(raw) {
  let s = raw.toLowerCase();
  s = s
    .replaceAll('th', 't')
    .replaceAll('dh', 'd')
    .replaceAll('zh', 'l')
    .replaceAll('sh', 's')
    .replaceAll('ch', 's')
    .replaceAll('ph', 'p')
    .replaceAll('bh', 'b')
    .replaceAll('gh', 'g')
    .replaceAll('kh', 'k')
    .replaceAll('ndr', 'nr')
    .replaceAll('ntr', 'nr')
    .replaceAll('mb', 'mp')
    .replaceAll('ng', 'nk')
    .replaceAll('nd', 'nt')
    .replaceAll('nj', 'ns')
    .replaceAll('nc', 'ns')
    .replaceAll('aa', 'a')
    .replaceAll('ee', 'i')
    .replaceAll('ii', 'i')
    .replaceAll('oo', 'u')
    .replaceAll('uu', 'u')
    .replaceAll('ou', 'au')
    .replaceAll('ay', 'ai')
    .replaceAll('g', 'k')
    .replaceAll('b', 'p')
    .replaceAll('d', 't')
    .replaceAll('j', 's')
    .replaceAll('z', 's')
    .replaceAll('c', 's')
    .replaceAll('w', 'v');
  s = s.replace(NON_ALNUM_RE, '');
  s = s.replace(REPEAT_CHAR_RE, '$1');
  return s;
}

/**
 * Converts a Tamil or Latin string to a phonetic-folded Tanglish key.
 * @param {string} input
 * @returns {string}
 */
export function toTanglishKey(input) {
  if (!input) return '';
  const nfc = input.normalize('NFC');
  if (!HAS_TAMIL_RE.test(nfc)) {
    return foldTanglish(nfc);
  }

  let out = '';
  for (let i = 0; i < nfc.length; i++) {
    const ch = nfc[i];
    const indVowel = TAMIL_IND_VOWELS.get(ch);
    if (indVowel !== undefined) {
      out += indVowel;
      continue;
    }
    const consonant = TAMIL_CONSONANTS.get(ch);
    if (consonant !== undefined) {
      out += consonant;
      const next = nfc[i + 1];
      if (next === PULLI) {
        i += 1;
      } else if (next !== undefined && TAMIL_VOWEL_SIGNS.has(next)) {
        out += TAMIL_VOWEL_SIGNS.get(next);
        i += 1;
      } else {
        out += 'a';
      }
      continue;
    }
    const sign = TAMIL_VOWEL_SIGNS.get(ch);
    if (sign !== undefined) {
      out += sign;
      continue;
    }
    if (ch === PULLI || ch === 'ஃ') {
      continue;
    }
    const code = ch.charCodeAt(0);
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) || (code >= 48 && code <= 57)) {
      out += ch.toLowerCase();
    }
  }
  return foldTanglish(out);
}

/**
 * Computes the compact 5-bit verse metadata flag bitmask.
 * @param {{ thirumurai_ref: string | null, variant_readings: string[], missing_fields: string[], lines: string[] }} verse
 * @param {Array<unknown>} grammarIssues
 * @returns {number}
 */
export function computeBitmask(verse, grammarIssues) {
  let mask = 0;
  if (verse.thirumurai_ref) mask |= FLAG_HAS_THIRUMURAI_REF;
  if (grammarIssues.length > 0) mask |= FLAG_HAS_GRAMMAR_ISSUE;
  if (Array.isArray(verse.variant_readings) && verse.variant_readings.length > 0) {
    mask |= FLAG_HAS_VARIANT_READINGS;
  }
  if (!Array.isArray(verse.lines) || verse.lines.length !== 4) {
    mask |= FLAG_NON_FOUR_LINE;
  }
  if (Array.isArray(verse.missing_fields) && verse.missing_fields.length > 0) {
    mask |= FLAG_HAS_MISSING_FIELDS;
  }
  return mask;
}
