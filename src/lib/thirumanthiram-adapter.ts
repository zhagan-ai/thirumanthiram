import { loadVerseByPage } from './data-client';
import { formatVerseId, toTamilNumber } from './tamil';
import {
  CONCEPT_RULES,
  computeConceptProfile,
  detectPanchakshara,
} from './tamil-prosody';
import {
  FLAG_HAS_GRAMMAR_ISSUE,
  FLAG_HAS_THIRUMURAI_REF,
  FLAG_HAS_VARIANT_READINGS,
  FLAG_NON_FOUR_LINE,
  type ManifestData,
  type SearchIndexData,
  type VerseRecord,
} from './types';
import type {
  AnalogyLens,
  BootIndex,
  CoverageReport,
  GraphEdge,
  TantraReferenceMeta,
  VerifiedTermHit,
  VerseBootNode,
  VerseViewModel,
} from './universe-types';

// Canonical reference metadata strictly labeled as overlays when absent in source JSON
export const TANTRA_REFERENCE: Readonly<Record<number, TantraReferenceMeta>> = {
  0: {
    tantra: 0,
    nameTa: 'பாயிரம்',
    nameEn: 'Payiram',
    summary:
      'Introductory praise of Shiva, Vedas, Agamas, and guru lineage through Nandi (112 stanzas).',
    agama: 'unassigned_agama',
    color: '#D4AF37',
  },
  1: {
    tantra: 1,
    nameTa: 'முதல் தந்திரம்',
    nameEn: 'Tantra 1',
    summary:
      'Impermanence of body, youth, wealth; ethics (kollamai), love, learning, and charity.',
    agama: 'Karana Agama',
    color: '#F59E0B',
  },
  2: {
    tantra: 2,
    nameTa: 'இரண்டாம் தந்திரம்',
    nameEn: 'Tantra 2',
    summary:
      'Five cosmic acts, Puranic episodes, embryology (Karpa Kriyai / v.491), and body as temple.',
    agama: 'Kamika Agama',
    color: '#22D3EE',
  },
  3: {
    tantra: 3,
    nameTa: 'மூன்றாம் தந்திரம்',
    nameEn: 'Tantra 3',
    summary:
      'Ashtanga Yoga (yama through samadhi), kayasiddhi longevity, and yogic attainments.',
    agama: 'unassigned_agama',
    color: '#38BDF8',
  },
  4: {
    tantra: 4,
    nameTa: 'நான்காம் தந்திரம்',
    nameEn: 'Tantra 4',
    summary:
      'Mantras including Panchakshara (Na-Ma-Si-Va-Ya), six Adhara chakras, and sacred yantras.',
    agama: 'unassigned_agama',
    color: '#A78BFA',
  },
  5: {
    tantra: 5,
    nameTa: 'ஐந்தாம் தந்திரம்',
    nameEn: 'Tantra 5',
    summary:
      'Core Shaiva Siddhanta doctrines and spiritual stages opening with Suddha Shaivam.',
    agama: 'Vathula Agama',
    color: '#34D399',
  },
  6: {
    tantra: 6,
    nameTa: 'ஆறாம் தந்திரம்',
    nameEn: 'Tantra 6',
    summary:
      'Shiva appearing as guru and granting diksha via look, touch, word, posture, scripture, yoga, or fragrance.',
    agama: 'Viyamala Agama',
    color: '#FB7185',
  },
  7: {
    tantra: 7,
    nameTa: 'ஏழாம் தந்திரம்',
    nameEn: 'Tantra 7',
    summary: 'Higher contemplation and inner subtle worship.',
    agama: 'unassigned_agama',
    color: '#FBBF24',
  },
  8: {
    tantra: 8,
    nameTa: 'எட்டாம் தந்திரம்',
    nameEn: 'Tantra 8',
    summary: 'Stages of inner realization, grace, and self-inquiry.',
    agama: 'unassigned_agama',
    color: '#60A5FA',
  },
  9: {
    tantra: 9,
    nameTa: 'ஒன்பதாம் தந்திரம்',
    nameEn: 'Tantra 9',
    summary: 'Union of soul (jiva) with Shiva (2649–3047 in Natarajan edition).',
    agama: 'unassigned_agama',
    color: '#E879F9',
  },
};

// Keys absent in the canonical dataset JSON (tracked transparently in view model)
export const ABSENT_CANONICAL_KEYS = [
  'meaning',
  'tags',
  'links',
  'source_status',
] as const;

export const FALLBACK_VERSE_270 = Object.freeze({
  id: 'tm-0270',
  verse_number: 270,
  tantra: 1,
  adhikaram: 'அன்புடைமை',
  padal: [
    'அன்பும் சிவமும் இரண்டென்பர் அறிவிலார்',
    'அன்பே சிவமாவது ஆரும் அறிகிலார்',
    'அன்பே சிவமாவது ஆரும் அறிந்தபின்',
    'அன்பே சிவமாய் அமர்ந்திருந் தாரே',
  ],
  meaning:
    'Those without wisdom say love and Shiva are two; none realize love itself is Shiva. Once known, they abide as love itself.',
});

// Curated interpretive/analogy overlays (NEVER presented as literal claims in verified mode)
export function getAnalogyLensesForVerse(verseNumber: number, tantra: number): AnalogyLens[] {
  const out: AnalogyLens[] = [];
  if (verseNumber === 491) {
    out.push({
      id: 'v491-crystal',
      title: 'Sea-Water Crystallization <-> Molecular Self-Assembly',
      badge: 'poetic_metaphor',
      description:
        'Verse 491 uses sea water precipitating into salt crystals as imagery for embodiment. Comparing this to modern molecular self-assembly or embryological morphogenesis is a poetic analogy, not a literal scientific claim by Tirumular.',
      sourceNote: 'curated_analogy (not in source JSON)',
    });
  }
  if (verseNumber === 270) {
    out.push({
      id: 'v270-nonduality',
      title: 'Love-Shiva Identity <-> Non-Dual Field Metaphor',
      badge: 'curated_analogy',
      description:
        'Interpreting Anbe Sivam (love is Shiva) as an undivided relational field is a philosophical analogy overlay, kept separate from the verbatim Tamil verse.',
      sourceNote: 'curated_analogy (not in source JSON)',
    });
  }
  if (tantra === 2) {
    out.push({
      id: 't2-pinda-anda',
      title: 'Pinda–Anda (Microcosm / Macrocosm) Mirror',
      badge: 'poetic_metaphor',
      description:
        'Tantra 2 depicts the human body as a temple mirroring the cosmos. Any comparison to galaxies or DNA helices belongs strictly in analogy mode.',
      sourceNote: 'curated_analogy (Tantra 2 overlay)',
    });
  }
  if (tantra === 4) {
    out.push({
      id: 't4-helix-symmetry',
      title: 'Cyclic Mantra Symmetry <-> Double-Helix Lattice',
      badge: 'curated_analogy',
      description:
        'Visualizing shifted Panchakshara orders (Na-Ma-Si-Va-Ya / Si-Va-Ya-Na-Ma) as a twin helix is a structural visualization metaphor, not a literal claim about genetics.',
      sourceNote: 'curated_analogy (Tantra 4 overlay)',
    });
  }
  return out;
}

export function buildCoverageReport(nodes: VerseBootNode[]): CoverageReport {
  let minVerse = Infinity;
  let maxVerse = -1;
  const presentSet = new Set<number>();
  let partialCount = 0;
  let completeCount = 0;
  let nonFourCount = 0;
  let ocrLatinHint = 0;
  let vallinamHint = 0;
  const partialSamples: number[] = [];

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!;
    presentSet.add(n.verse_number);
    if (n.verse_number < minVerse) minVerse = n.verse_number;
    if (n.verse_number > maxVerse) maxVerse = n.verse_number;
    if (n.record_type === 'partial_fields') {
      partialCount += 1;
      if (partialSamples.length < 60) partialSamples.push(n.verse_number);
    } else if (n.record_type === 'complete') {
      completeCount += 1;
    }
    if (n.is_non_four_line) nonFourCount += 1;
    if (n.grammar_count > 0 && !n.is_non_four_line) ocrLatinHint += 1;
  }

  const missingSlots: number[] = [];
  if (minVerse !== Infinity && maxVerse >= minVerse) {
    for (let v = minVerse; v <= maxVerse; v++) {
      if (!presentSet.has(v)) missingSlots.push(v);
    }
  }

  const unassignedAgama = [3, 4, 7, 8, 9];

  // Exact compiler vallinam count tracked separately via manifest.grammarTotals when available
  vallinamHint = 0;

  return {
    total_observed: nodes.length,
    min_verse: minVerse === Infinity ? 0 : minVerse,
    max_verse: maxVerse === -1 ? 0 : maxVerse,
    missing_slot_numbers: missingSlots,
    partial_field_count: partialCount,
    complete_count: completeCount,
    absent_schema_keys: [...ABSENT_CANONICAL_KEYS],
    unassigned_agama_tantras: unassignedAgama,
    non_four_line_count: nonFourCount,
    ocr_latin_count: ocrLatinHint,
    missing_vallinam_count: vallinamHint,
    void_samples: missingSlots.slice(0, 60),
    partial_samples: partialSamples,
  };
}

/**
 * Builds the lightweight in-memory Boot Index for all 3,047 verses from
 * public/data/manifest.json + optional lazy search-index first lines.
 * Never mutates any source JSON file.
 */
export function buildBootIndexFromManifest(
  manifest: ManifestData,
  searchIndex?: SearchIndexData | null,
): BootIndex {
  const nodes: VerseBootNode[] = [];
  const nodeByVerse = new Map<number, VerseBootNode>();

  for (let i = 0; i < manifest.totalVerses; i++) {
    const verseNumber = i + 1;
    const tIdx = manifest.tantramIdx[i] ?? 0;
    const cIdx = manifest.chapterIdx[i] ?? 0;
    const sIdx = manifest.sourceIdx[i] ?? 0;
    const flags = manifest.flags[i] ?? 0;

    const tantram = manifest.tantrams[tIdx];
    const chapter = manifest.chapters[cIdx];
    const source = manifest.sources[sIdx];
    const tantraNum = tantram?.number ?? tIdx;
    const refMeta = TANTRA_REFERENCE[tantraNum];

    const hasRef = Boolean(flags & FLAG_HAS_THIRUMURAI_REF);
    const hasVariants = Boolean(flags & FLAG_HAS_VARIANT_READINGS);
    const isNonFour = Boolean(flags & FLAG_NON_FOUR_LINE);
    const grammarCount = manifest.grammarCount[i] ?? 0;

    const missingFields: string[] = [];
    if (!hasRef) missingFields.push('thirumurai_ref');
    if (flags & 16 && !missingFields.includes('chapter_verse_number') && !hasRef) {
      // Exact chapter_verse_number null status is finalized on chunk load; keep manifest-accurate indicator
    } else if (flags & 16 && hasRef) {
      missingFields.push('chapter_verse_number');
    }

    const firstLine = searchIndex?.firstLines[i] ?? '';
    const profile = computeConceptProfile(`${firstLine} ${chapter?.title ?? ''}`);
    const panch = detectPanchakshara(firstLine);

    const recordType = flags & 16 ? 'partial_fields' : 'complete';

    const node: VerseBootNode = {
      id: formatVerseId(verseNumber),
      verse_number: verseNumber,
      tamil_verse_number: toTamilNumber(verseNumber),
      tantra: tantraNum,
      tantra_title: tantram?.title ?? refMeta?.nameTa ?? null,
      chapter_number: chapter?.number ?? null,
      adhikaram: chapter?.title ?? null,
      source: source?.id ?? null,
      source_status: recordType === 'complete' ? 'verified' : 'partial_fields',
      record_type: recordType,
      missing_fields: missingFields,
      agama: refMeta?.agama ?? 'unassigned_agama',
      flags,
      grammar_count: grammarCount,
      has_thirumurai_ref: hasRef,
      has_variants: hasVariants,
      is_non_four_line: isNonFour,
      primary_category: profile.primary,
      concept_mask: profile.mask,
      is_panchakshara: Boolean(panch),
      panchakshara_pattern: panch?.pattern ?? null,
      first_line: firstLine,
    };

    nodes.push(node);
    nodeByVerse.set(verseNumber, node);
  }

  const coverage = buildCoverageReport(nodes);
  // Populate exact compiler grammar totals straight from manifest
  coverage.non_four_line_count = manifest.grammarTotals['non-four-line'] ?? coverage.non_four_line_count;
  coverage.ocr_latin_count = manifest.grammarTotals['ocr-latin'] ?? 0;
  coverage.missing_vallinam_count = manifest.grammarTotals['missing-vallinam'] ?? 0;

  // Include explicit missing_slot ghost nodes if dataset ever has integer gaps
  for (const missingNum of coverage.missing_slot_numbers) {
    const voidNode: VerseBootNode = {
      id: formatVerseId(missingNum),
      verse_number: missingNum,
      tamil_verse_number: toTamilNumber(missingNum),
      tantra: 0,
      tantra_title: null,
      chapter_number: null,
      adhikaram: null,
      source: null,
      source_status: 'missing_slot',
      record_type: 'missing_slot',
      missing_fields: ['padal', 'tantra', 'adhikaram', 'meaning', 'tags', 'links'],
      agama: 'unassigned_agama',
      flags: 0,
      grammar_count: 0,
      has_thirumurai_ref: false,
      has_variants: false,
      is_non_four_line: false,
      primary_category: 'untagged',
      concept_mask: 0,
      is_panchakshara: false,
      panchakshara_pattern: null,
      first_line: '',
    };
    nodes.push(voidNode);
    nodeByVerse.set(missingNum, voidNode);
  }

  const tantraSummary = manifest.tantrams.map((t) => {
    const meta = TANTRA_REFERENCE[t.number];
    return {
      tantra: t.number,
      title: t.title ?? meta?.nameTa ?? null,
      startVerse: t.startVerse,
      endVerse: t.endVerse,
      count: t.verseCount,
      agama: meta?.agama ?? 'unassigned_agama',
      color: meta?.color ?? '#94A3B8',
    };
  });

  return {
    origin: 'live',
    total_verses: manifest.totalVerses,
    nodes,
    nodeByVerse,
    tantraSummary,
    coverage,
  };
}

/**
 * Grounded fallback sample used ONLY when live workspace JSON cannot be loaded.
 * Flags synthetic neighbor stubs explicitly with record_type: 'assumed_demo'.
 */
export function buildFallbackBootIndex(): BootIndex {
  const demoNumbers = [269, 270, 271, 491, 903];
  const nodes: VerseBootNode[] = demoNumbers.map((num) => {
    const isReal = num === 270;
    const tantra = num === 491 ? 2 : num === 903 ? 4 : 1;
    const meta = TANTRA_REFERENCE[tantra]!;
    return {
      id: formatVerseId(num),
      verse_number: num,
      tamil_verse_number: toTamilNumber(num),
      tantra,
      tantra_title: meta.nameTa,
      chapter_number: isReal ? 18 : null,
      adhikaram: isReal ? FALLBACK_VERSE_270.adhikaram : null,
      source: isReal ? 'fallback_sample' : null,
      source_status: isReal ? 'verified' : 'assumed_demo',
      record_type: isReal ? 'complete' : 'assumed_demo',
      missing_fields: isReal
        ? ['thirumurai_ref', 'tags', 'links']
        : ['padal', 'meaning', 'tags', 'links', 'thirumurai_ref'],
      agama: meta.agama,
      flags: isReal ? 0 : FLAG_HAS_GRAMMAR_ISSUE,
      grammar_count: 0,
      has_thirumurai_ref: false,
      has_variants: false,
      is_non_four_line: false,
      primary_category: num === 903 ? 'mantra' : num === 491 ? 'body' : 'cosmos',
      concept_mask: num === 903 ? 4 : num === 491 ? 1 : 8,
      is_panchakshara: num === 903,
      panchakshara_pattern: num === 903 ? 'சிவாயநம' : null,
      first_line: isReal ? FALLBACK_VERSE_270.padal[0]! : '',
    };
  });

  const nodeByVerse = new Map(nodes.map((n) => [n.verse_number, n]));
  const coverage = buildCoverageReport(nodes);

  return {
    origin: 'fallback',
    total_verses: nodes.length,
    nodes,
    nodeByVerse,
    tantraSummary: [1, 2, 4].map((t) => ({
      tantra: t,
      title: TANTRA_REFERENCE[t]!.nameTa,
      startVerse: t === 1 ? 269 : t === 2 ? 491 : 903,
      endVerse: t === 1 ? 271 : t === 2 ? 491 : 903,
      count: t === 1 ? 3 : 1,
      agama: TANTRA_REFERENCE[t]!.agama,
      color: TANTRA_REFERENCE[t]!.color,
    })),
    coverage,
  };
}

function buildVerifiedTermHits(
  padal: string[],
  verseNumber: number,
  allEdges: GraphEdge[],
): VerifiedTermHit[] {
  const hits: VerifiedTermHit[] = [];
  const connected = new Set<number>();
  for (const edge of allEdges) {
    if (edge.status !== 'verified') continue;
    if (edge.source_verse === verseNumber) connected.add(edge.target_verse);
    if (edge.target_verse === verseNumber) connected.add(edge.source_verse);
  }
  const linkedList = Array.from(connected).sort((a, b) => a - b);

  for (let li = 0; li < padal.length; li++) {
    const line = padal[li]!;
    for (let ri = 0; ri < CONCEPT_RULES.length; ri++) {
      const rule = CONCEPT_RULES[ri]!;
      if (line.includes(rule.term)) {
        hits.push({
          term: rule.term,
          category: rule.category,
          lineIndex: li,
          linkedVerses: linkedList.slice(0, 8),
        });
      }
    }
  }
  return hits;
}

/**
 * Lazy-resolves a full VerseViewModel when a verse is selected or inspected.
 * Preserves every null field verbatim and keeps verified_terms strictly
 * separate from analogy_lenses.
 */
export async function loadVerseViewModel(
  verseNumber: number,
  bootIndex: BootIndex,
  edges: GraphEdge[],
  chunkSize = 25,
  chunkCount = 122,
): Promise<VerseViewModel> {
  const bootNode = bootIndex.nodeByVerse.get(verseNumber);
  const verseEdges = edges.filter(
    (e) => e.source_verse === verseNumber || e.target_verse === verseNumber,
  );

  // Fallback sample mode
  if (bootIndex.origin === 'fallback') {
    if (verseNumber === 270) {
      const rawJson: Record<string, unknown> = {
        verse_number: 270,
        tantra: 1,
        adhikaram: FALLBACK_VERSE_270.adhikaram,
        padal: [...FALLBACK_VERSE_270.padal],
        meaning: FALLBACK_VERSE_270.meaning,
        thirumurai_ref: null,
        tags: null,
        links: null,
        source_status: 'verified',
        missing_fields: ['thirumurai_ref', 'tags', 'links'],
      };
      return {
        id: 'tm-0270',
        verse_number: 270,
        tamil_verse_number: toTamilNumber(270),
        chapter_verse_number: 1,
        thirumurai_ref: null,
        tantra: 1,
        tantra_title: 'முதல் தந்திரம்',
        chapter_number: 18,
        adhikaram: FALLBACK_VERSE_270.adhikaram,
        padal: [...FALLBACK_VERSE_270.padal],
        meaning: FALLBACK_VERSE_270.meaning,
        tags: null,
        links: verseEdges,
        source: 'fallback_sample',
        source_ref: 'embedded_sample',
        source_status: 'verified',
        record_type: 'complete',
        variant_readings: [],
        missing_fields: ['thirumurai_ref', 'tags', 'links'],
        derived_keys: ['verified_terms', 'analogy_lenses', 'syllable_weights'],
        verified_terms: buildVerifiedTermHits(
          [...FALLBACK_VERSE_270.padal],
          270,
          verseEdges,
        ),
        analogy_lenses: getAnalogyLensesForVerse(270, 1),
        missing_grammar: [],
        raw_json: rawJson,
      };
    }

    return {
      id: formatVerseId(verseNumber),
      verse_number: verseNumber,
      tamil_verse_number: toTamilNumber(verseNumber),
      chapter_verse_number: null,
      thirumurai_ref: null,
      tantra: bootNode?.tantra ?? 0,
      tantra_title: bootNode?.tantra_title ?? null,
      chapter_number: null,
      adhikaram: null,
      padal: null,
      meaning: null,
      tags: null,
      links: verseEdges,
      source: null,
      source_ref: null,
      source_status: 'assumed_demo',
      record_type: 'assumed_demo',
      variant_readings: [],
      missing_fields: ['padal', 'meaning', 'tags', 'links', 'thirumurai_ref'],
      derived_keys: ['record_type', 'source_status'],
      verified_terms: [],
      analogy_lenses: getAnalogyLensesForVerse(verseNumber, bootNode?.tantra ?? 0),
      missing_grammar: [],
      raw_json: {
        verse_number: verseNumber,
        tantra: bootNode?.tantra ?? null,
        adhikaram: null,
        padal: null,
        meaning: null,
        tags: null,
        links: null,
        source_status: 'assumed_demo',
        record_type: 'assumed_demo',
        missing_fields: ['padal', 'meaning', 'tags', 'links', 'thirumurai_ref'],
      },
    };
  }

  // Live workspace JSON chunk load (reuses bounded 6-chunk LRU cache)
  const record: VerseRecord = await loadVerseByPage(
    verseNumber,
    chunkSize,
    chunkCount,
  );

  // Preserve every null and append absent canonical keys without mutating source record
  const missingFields = new Set<string>(record.missingFields);
  if (record.thirumuraiRef === null) missingFields.add('thirumurai_ref');
  if (record.chapterVerseNumber === null) missingFields.add('chapter_verse_number');
  for (const absent of ABSENT_CANONICAL_KEYS) {
    missingFields.add(absent);
  }

  const recordType =
    record.missingFields.length > 0 ? 'partial_fields' : 'complete';
  const sourceStatus =
    recordType === 'complete' ? 'verified' : 'partial_fields';

  const tantra = bootNode?.tantra ?? record.tantramIdx;
  const rawJson: Record<string, unknown> = {
    id: record.id,
    verse_number: record.verseNumber,
    chapter_verse_number: record.chapterVerseNumber,
    thirumurai_ref: record.thirumuraiRef,
    tantra,
    adhikaram: bootNode?.adhikaram ?? null,
    padal: record.lines,
    meaning: null,
    tags: null,
    links: null,
    source: record.source,
    source_ref: record.sourceRef,
    source_status: sourceStatus,
    variant_readings: record.variantReadings,
    missing_fields: Array.from(missingFields),
  };

  return {
    id: record.id,
    verse_number: record.verseNumber,
    tamil_verse_number: record.tamilVerseNumber,
    chapter_verse_number: record.chapterVerseNumber,
    thirumurai_ref: record.thirumuraiRef,
    tantra,
    tantra_title: bootNode?.tantra_title ?? null,
    chapter_number: bootNode?.chapter_number ?? null,
    adhikaram: bootNode?.adhikaram ?? null,
    padal: record.lines,
    meaning: null,
    tags: null,
    links: verseEdges,
    source: record.source,
    source_ref: record.sourceRef,
    source_status: sourceStatus,
    record_type: recordType,
    variant_readings: record.variantReadings,
    missing_fields: Array.from(missingFields),
    derived_keys: ['source_status', 'verified_terms', 'analogy_lenses', 'syllable_weights'],
    verified_terms: buildVerifiedTermHits(record.lines, record.verseNumber, verseEdges),
    analogy_lenses: getAnalogyLensesForVerse(record.verseNumber, tantra),
    missing_grammar: record.missingGrammar,
    raw_json: rawJson,
  };
}
