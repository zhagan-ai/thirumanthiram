export const TAMIL_DIGITS = [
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
] as const;

const TAMIL_DIGIT_TO_VALUE = new Map<string, number>(
  TAMIL_DIGITS.map((glyph, index) => [glyph, index]),
);

const HAS_TAMIL_RE = /[\u0B80-\u0BFF]/;
const INLINE_NUM_NOTE_RE = /\.\(\d+\)\./g;
const MULTI_EDGE_RE =
  /^[\s.,;:!?"'()[\]{}«»“”‘’—–\-/\\]+|[\s.,;:!?"'()[\]{}«»“”‘’—–\-/\\]+$/g;
const REPEAT_CHAR_RE = /([a-z])\1+/g;
const NON_ALNUM_RE = /[^a-z0-9]/g;
const PULLI = '்';

const TAMIL_IND_VOWELS = new Map<string, string>([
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

const TAMIL_CONSONANTS = new Map<string, string>([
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

const TAMIL_VOWEL_SIGNS = new Map<string, string>([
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

export function toTamilNumber(num: number): string {
  if (!Number.isInteger(num) || num < 0) return String(num);
  if (num === 0) return TAMIL_DIGITS[0];
  let value = num;
  let out = '';
  while (value > 0) {
    out = TAMIL_DIGITS[value % 10]! + out;
    value = Math.floor(value / 10);
  }
  return out;
}

export function fromTamilNumber(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;

  let result = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]!;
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

export function normalizeSearchToken(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(INLINE_NUM_NOTE_RE, '')
    .replace(MULTI_EDGE_RE, '')
    .toLowerCase();
}

export function foldTanglish(raw: string): string {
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
  return s.replace(NON_ALNUM_RE, '').replace(REPEAT_CHAR_RE, '$1');
}

export function toTanglishKey(input: string): string {
  if (!input) return '';
  const nfc = input.normalize('NFC');
  if (!HAS_TAMIL_RE.test(nfc)) {
    return foldTanglish(nfc);
  }
  let out = '';
  for (let i = 0; i < nfc.length; i++) {
    const ch = nfc[i]!;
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
    if (ch === PULLI || ch === 'ஃ') continue;
    const code = ch.charCodeAt(0);
    if (
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      (code >= 48 && code <= 57)
    ) {
      out += ch.toLowerCase();
    }
  }
  return foldTanglish(out);
}

export function hasTamilScript(input: string): boolean {
  return HAS_TAMIL_RE.test(input);
}

export function formatVerseId(page: number): string {
  return `tm-${String(page).padStart(4, '0')}`;
}
