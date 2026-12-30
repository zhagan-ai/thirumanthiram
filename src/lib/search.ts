import { fromTamilNumber, hasTamilScript, normalizeSearchToken, toTanglishKey } from './tamil';
import {
  FLAG_HAS_GRAMMAR_ISSUE,
  FLAG_HAS_THIRUMURAI_REF,
  FLAG_HAS_VARIANT_READINGS,
  FLAG_NON_FOUR_LINE,
  type FilterState,
  type ManifestData,
  type SearchIndexData,
} from './types';

const TM_ID_RE = /^tm-(\d{1,4})$/i;
const REF_RE = /^10\.\d{2}\.\d{2,3}$/;
const WS_RE = /\s+/;
const MAX_PREFIX_EXPANSIONS = 32;

function lowerBound(arr: string[], target: string): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid]! < target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

function unionSorted(lists: number[][]): number[] {
  if (lists.length === 0) return [];
  if (lists.length === 1) return lists[0]!;
  const merged = new Set<number>();
  for (let i = 0; i < lists.length; i++) {
    const list = lists[i]!;
    for (let j = 0; j < list.length; j++) {
      merged.add(list[j]!);
    }
  }
  return Array.from(merged).sort((a, b) => a - b);
}

function intersectSorted(a: number[], b: number[]): number[] {
  const out: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const va = a[i]!;
    const vb = b[j]!;
    if (va === vb) {
      out.push(va);
      i += 1;
      j += 1;
    } else if (va < vb) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return out;
}

function resolveTermPostings(
  rawTerm: string,
  manifest: ManifestData,
  index: SearchIndexData,
): number[] | null {
  const trimmed = rawTerm.trim();
  if (!trimmed) return null;

  // Direct tm-XXXX lookup
  const tmMatch = TM_ID_RE.exec(trimmed);
  if (tmMatch) {
    const num = Number.parseInt(tmMatch[1]!, 10);
    return num >= 1 && num <= manifest.totalVerses ? [num - 1] : [];
  }

  // Direct 10.XX.YY thirumurai_ref lookup
  if (REF_RE.test(trimmed)) {
    const hits = manifest.thirumuraiRefs[trimmed];
    return hits ? [...hits] : [];
  }

  // Direct Arabic or Tamil numeral lookup
  const directNum = fromTamilNumber(trimmed);
  if (directNum !== null) {
    return directNum >= 1 && directNum <= manifest.totalVerses
      ? [directNum - 1]
      : [];
  }

  const candidateLists: number[][] = [];
  const norm = normalizeSearchToken(trimmed);
  if (!norm) return null;

  if (hasTamilScript(norm)) {
    // O(log V) prefix scan on sorted Tamil vocabulary
    const start = lowerBound(index.tokens, norm);
    let expanded = 0;
    for (let i = start; i < index.tokens.length && expanded < MAX_PREFIX_EXPANSIONS; i++) {
      const tok = index.tokens[i]!;
      if (!tok.startsWith(norm)) break;
      const list = index.postings[i];
      if (list) candidateLists.push(list);
      expanded += 1;
    }
    return unionSorted(candidateLists);
  }

  // Tanglish phonetic lookup (exact + lightweight prefix match over cached keys)
  const key = toTanglishKey(norm);
  if (key.length < 2) return null;

  const exactIds = index.tanglish[key];
  if (exactIds) {
    for (let i = 0; i < exactIds.length; i++) {
      const list = index.postings[exactIds[i]!];
      if (list) candidateLists.push(list);
    }
  }

  if (candidateLists.length === 0) {
    let matched = 0;
    for (const [k, tokenIds] of Object.entries(index.tanglish)) {
      if (k.startsWith(key)) {
        for (let i = 0; i < tokenIds.length; i++) {
          const list = index.postings[tokenIds[i]!];
          if (list) candidateLists.push(list);
        }
        matched += 1;
        if (matched >= 16) break;
      }
    }
  }

  return unionSorted(candidateLists);
}

export function buildSourceIndexMap(manifest: ManifestData): Map<string, number> {
  const map = new Map<string, number>();
  manifest.sources.forEach((s, idx) => map.set(s.id, idx));
  return map;
}

export function filterVerses(
  manifest: ManifestData,
  flagsBytes: Uint8Array,
  searchIndex: SearchIndexData | null,
  filters: FilterState,
  bookmarksSet: Set<number>,
  sourceIndexMap: Map<string, number>,
): number[] {
  const trimmedQuery = filters.query.trim();
  let candidates: number[] | null = null;

  if (trimmedQuery.length > 0) {
    // Allow direct numeric/ID/ref navigation even before search-index finishes loading
    const tmMatch = TM_ID_RE.exec(trimmedQuery);
    if (tmMatch) {
      const num = Number.parseInt(tmMatch[1]!, 10);
      candidates = num >= 1 && num <= manifest.totalVerses ? [num - 1] : [];
    } else if (REF_RE.test(trimmedQuery)) {
      const hits = manifest.thirumuraiRefs[trimmedQuery];
      candidates = hits ? [...hits] : [];
    } else {
      const directNum = fromTamilNumber(trimmedQuery);
      if (directNum !== null) {
        candidates =
          directNum >= 1 && directNum <= manifest.totalVerses
            ? [directNum - 1]
            : [];
      } else if (searchIndex) {
        const terms = trimmedQuery.split(WS_RE).filter(Boolean);
        for (let i = 0; i < terms.length; i++) {
          const list = resolveTermPostings(terms[i]!, manifest, searchIndex);
          if (list === null) continue;
          candidates =
            candidates === null ? list : intersectSorted(candidates, list);
          if (candidates.length === 0) break;
        }
      }
    }
  }

  let requiredMask = 0;
  if (filters.hasThirumuraiRef) requiredMask |= FLAG_HAS_THIRUMURAI_REF;
  if (filters.hasVariants) requiredMask |= FLAG_HAS_VARIANT_READINGS;
  if (filters.nonFourLineOnly) requiredMask |= FLAG_NON_FOUR_LINE;
  if (filters.grammarOnly) requiredMask |= FLAG_HAS_GRAMMAR_ISSUE;

  const targetSourceIdx =
    filters.source !== null ? (sourceIndexMap.get(filters.source) ?? -1) : null;

  const matches = (idx: number): boolean => {
    if (requiredMask !== 0 && (flagsBytes[idx]! & requiredMask) !== requiredMask) {
      return false;
    }
    if (filters.tantram !== null && manifest.tantramIdx[idx] !== filters.tantram) {
      return false;
    }
    if (filters.chapter !== null && manifest.chapterIdx[idx] !== filters.chapter) {
      return false;
    }
    if (targetSourceIdx !== null && manifest.sourceIdx[idx] !== targetSourceIdx) {
      return false;
    }
    if (filters.bookmarkedOnly && !bookmarksSet.has(idx + 1)) {
      return false;
    }
    return true;
  };

  const out: number[] = [];
  if (candidates !== null) {
    for (let i = 0; i < candidates.length; i++) {
      const idx = candidates[i]!;
      if (matches(idx)) out.push(idx);
    }
    return out;
  }

  for (let idx = 0; idx < manifest.totalVerses; idx++) {
    if (matches(idx)) out.push(idx);
  }
  return out;
}
