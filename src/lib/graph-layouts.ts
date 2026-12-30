import { CONCEPT_COLORS, CONCEPT_RULES, detectPanchakshara } from './tamil-prosody';
import { TANTRA_REFERENCE } from './thirumanthiram-adapter';
import type { SearchIndexData } from './types';
import type {
  BootIndex,
  ChapterHull2D,
  GraphEdge,
  LayoutResult,
  MenuView,
  NodePosition3D,
  VerseBootNode,
} from './universe-types';

// Deterministic hash jitter so layouts never shift between reloads
function seededHash(n: number, salt: number): number {
  let x = (n * 374761393 + salt * 668265263) | 0;
  x = ((x ^ (x >> 13)) * 1274126177) | 0;
  return ((x ^ (x >> 16)) >>> 0) / 4294967295;
}

// Monotone chain 2D convex hull projected on XZ plane
function convexHullXZ(
  pts: Array<{ x: number; y: number; z: number }>,
): Array<{ x: number; y: number; z: number }> {
  if (pts.length <= 3) return pts;
  const sorted = [...pts].sort((a, b) => (a.x === b.x ? a.z - b.z : a.x - b.x));
  const cross = (
    o: { x: number; z: number },
    a: { x: number; z: number },
    b: { x: number; z: number },
  ) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);

  const lower: typeof sorted = [];
  for (const p of sorted) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0
    ) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: typeof sorted = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]!;
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0
    ) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

export function computeGalaxyLayout(bootIndex: BootIndex): LayoutResult {
  const positions: NodePosition3D[] = [];
  const positionByVerse = new Map<number, NodePosition3D>();
  const chapterGroups = new Map<
    string,
    { tantra: number; adhikaram: string; pts: Array<{ x: number; y: number; z: number }>; color: string }
  >();

  const perTantraCounter = new Map<number, number>();
  const perTantraTotal = new Map<number, number>();
  for (const n of bootIndex.nodes) {
    perTantraTotal.set(n.tantra, (perTantraTotal.get(n.tantra) ?? 0) + 1);
  }

  for (let i = 0; i < bootIndex.nodes.length; i++) {
    const node = bootIndex.nodes[i]!;
    const idx = perTantraCounter.get(node.tantra) ?? 0;
    perTantraCounter.set(node.tantra, idx + 1);
    const total = Math.max(1, perTantraTotal.get(node.tantra) ?? 1);
    const tNorm = idx / total;
    const meta = TANTRA_REFERENCE[node.tantra] ?? TANTRA_REFERENCE[0]!;

    let x = 0;
    let y = 0;
    let z = 0;
    let radius = 2.0;

    if (node.tantra === 0) {
      // Payiram central glowing core (Fibonacci sphere)
      const phi = Math.acos(1 - 2 * (idx + 0.5) / total);
      const theta = Math.PI * (1 + Math.sqrt(5)) * idx;
      const r = 0.08 + 0.11 * Math.cbrt(tNorm);
      x = r * Math.sin(phi) * Math.cos(theta);
      y = r * Math.cos(phi) * 0.75;
      z = r * Math.sin(phi) * Math.sin(theta);
      radius = 2.6;
    } else {
      // 9 logarithmic spiral arms (Tantras 1..9)
      const armBaseAngle = ((node.tantra - 1) / 9) * Math.PI * 2;
      const spiralTwist = tNorm * Math.PI * 1.45;
      const jitterAngle = (seededHash(node.verse_number, 11) - 0.5) * 0.22;
      const r = 0.24 + tNorm * 0.88 + (seededHash(node.verse_number, 17) - 0.5) * 0.06;
      const angle = armBaseAngle + spiralTwist + jitterAngle;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      y =
        ((node.chapter_number ?? 0) % 7 - 3) * 0.032 +
        (seededHash(node.verse_number, 23) - 0.5) * 0.08;
      radius =
        node.verse_number === 270 || node.verse_number === 491
          ? 4.4
          : node.is_panchakshara
            ? 3.4
            : node.has_thirumurai_ref
              ? 2.8
              : 1.9;
    }

    const pos: NodePosition3D = {
      verse_number: node.verse_number,
      x,
      y,
      z,
      radius,
      color: meta.color,
      strand: node.tantra === 0 ? 'core' : undefined,
    };
    positions.push(pos);
    positionByVerse.set(node.verse_number, pos);

    if (node.adhikaram && node.tantra > 0) {
      const key = `${node.tantra}:${node.adhikaram}`;
      let grp = chapterGroups.get(key);
      if (!grp) {
        grp = {
          tantra: node.tantra,
          adhikaram: node.adhikaram,
          pts: [],
          color: meta.color,
        };
        chapterGroups.set(key, grp);
      }
      grp.pts.push({ x, y, z });
    }
  }

  // Emit convex hulls for larger chapter clusters so galaxy stays uncluttered
  const hulls: ChapterHull2D[] = [];
  for (const grp of chapterGroups.values()) {
    if (grp.pts.length >= 12) {
      hulls.push({
        tantra: grp.tantra,
        adhikaram: grp.adhikaram,
        points: convexHullXZ(grp.pts),
        color: grp.color,
      });
    }
  }

  return { positions, positionByVerse, hulls, ringRadius: 1.15 };
}

export function computeHelixLayout(bootIndex: BootIndex): LayoutResult {
  const positions: NodePosition3D[] = [];
  const positionByVerse = new Map<number, NodePosition3D>();

  const total = Math.max(1, bootIndex.nodes.length);
  const sorted = [...bootIndex.nodes].sort(
    (a, b) => a.verse_number - b.verse_number,
  );

  // Separate Panchakshara core verses and Tantra 4 mantra cluster to shine along inner rungs
  let panchCounter = 0;
  for (let i = 0; i < sorted.length; i++) {
    const node = sorted[i]!;
    const t = i / total;
    const isT4 = node.tantra === 4;
    const isPanch = node.is_panchakshara;
    const strand: 'sthula' | 'sukshma' =
      node.panchakshara_pattern?.startsWith('சி') || node.verse_number % 2 === 1
        ? 'sukshma'
        : 'sthula';
    const phase = strand === 'sthula' ? 0 : Math.PI;
    const turns = 5.5;
    const theta = t * Math.PI * 2 * turns + phase;

    const rBase = isPanch
      ? 0.24
      : isT4
        ? 0.38
        : 0.56 + (seededHash(node.verse_number, 31) - 0.5) * 0.14;
    const ySpan = isPanch ? (panchCounter++ / 16 - 0.5) * 1.1 : (t - 0.5) * 1.55;

    const pos: NodePosition3D = {
      verse_number: node.verse_number,
      x: Math.cos(theta) * rBase,
      y: ySpan,
      z: Math.sin(theta) * rBase,
      radius: isPanch ? 4.4 : isT4 ? 2.5 : 1.55,
      color: isPanch
        ? '#D4AF37'
        : strand === 'sthula'
          ? '#22D3EE'
          : isT4
            ? '#A78BFA'
            : '#D4AF37',
      strand,
    };
    positions.push(pos);
    positionByVerse.set(node.verse_number, pos);
  }

  return { positions, positionByVerse };
}

export function computeVeilLayout(bootIndex: BootIndex): LayoutResult {
  const positions: NodePosition3D[] = [];
  const positionByVerse = new Map<number, NodePosition3D>();

  for (let i = 0; i < bootIndex.nodes.length; i++) {
    const node = bootIndex.nodes[i]!;
    const isOuter =
      node.primary_category === 'body' ||
      node.primary_category === 'breath' ||
      node.tantra === 1 ||
      node.tantra === 2;
    const isInner =
      node.primary_category === 'mantra' ||
      node.primary_category === 'cosmos' ||
      node.tantra === 4 ||
      node.tantra === 5 ||
      node.tantra === 9;

    const plane: 'outer' | 'inner' | 'veil' =
      isOuter && !isInner ? 'outer' : isInner && !isOuter ? 'inner' : 'veil';

    const angle =
      (node.tantra / 10) * Math.PI * 2 +
      (seededHash(node.verse_number, 41) - 0.5) * 0.55;
    const rad = 0.14 + seededHash(node.verse_number, 43) * 0.85;

    const y =
      plane === 'outer'
        ? 0.44 + seededHash(node.verse_number, 47) * 0.16
        : plane === 'inner'
          ? -0.44 - seededHash(node.verse_number, 53) * 0.16
          : (seededHash(node.verse_number, 59) - 0.5) * 0.12;

    const pos: NodePosition3D = {
      verse_number: node.verse_number,
      x: Math.cos(angle) * rad,
      y,
      z: Math.sin(angle) * rad,
      radius:
        node.verse_number === 270 || node.verse_number === 491
          ? 4.4
          : plane === 'veil'
            ? 2.0
            : 2.3,
      color:
        plane === 'outer'
          ? '#F59E0B'
          : plane === 'inner'
            ? '#22D3EE'
            : CONCEPT_COLORS[node.primary_category],
      plane,
    };
    positions.push(pos);
    positionByVerse.set(node.verse_number, pos);
  }

  return { positions, positionByVerse };
}

export function computeCubeLayout(bootIndex: BootIndex): LayoutResult {
  const positions: NodePosition3D[] = [];
  const positionByVerse = new Map<number, NodePosition3D>();

  const categoryToY: Record<string, number> = {
    body: -0.62,
    breath: -0.2,
    mantra: 0.22,
    cosmos: 0.65,
    untagged: 0.0,
  };

  for (let i = 0; i < bootIndex.nodes.length; i++) {
    const node = bootIndex.nodes[i]!;
    // X = Tantra (0..9)
    const x = (node.tantra / 9) * 1.4 - 0.7 + (seededHash(node.verse_number, 61) - 0.5) * 0.11;
    // Y = Concept cluster
    const y =
      (categoryToY[node.primary_category] ?? 0) +
      (seededHash(node.verse_number, 67) - 0.5) * 0.18;
    // Z = Metadata completeness / source provenance
    const zBase =
      node.record_type === 'complete'
        ? 0.62
        : node.source === 'tamil_wikisource'
          ? -0.58
          : -0.14;
    const z = zBase + (seededHash(node.verse_number, 71) - 0.5) * 0.24;

    const meta = TANTRA_REFERENCE[node.tantra] ?? TANTRA_REFERENCE[0]!;
    const pos: NodePosition3D = {
      verse_number: node.verse_number,
      x,
      y,
      z,
      radius:
        node.verse_number === 270 || node.verse_number === 491
          ? 4.4
          : node.record_type === 'complete'
            ? 2.8
            : 1.9,
      color: meta.color,
    };
    positions.push(pos);
    positionByVerse.set(node.verse_number, pos);
  }

  return { positions, positionByVerse };
}

export function computeLayoutForView(
  view: MenuView,
  bootIndex: BootIndex,
): LayoutResult {
  switch (view) {
    case 'galaxy':
      return computeGalaxyLayout(bootIndex);
    case 'helix':
      return computeHelixLayout(bootIndex);
    case 'veil':
      return computeVeilLayout(bootIndex);
    case 'cube':
      return computeCubeLayout(bootIndex);
  }
}

/**
 * Computes deterministic verified edges (lexical overlap, chapter hierarchy,
 * Panchakshara permutation matches) and isolates interpretive analogies strictly
 * behind status: 'curated_analogy'. Never mutates source data.
 */
export function buildGraphEdges(
  bootIndex: BootIndex,
  searchIndex: SearchIndexData | null,
): GraphEdge[] {
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();

  const pushUnique = (edge: GraphEdge) => {
    const a = Math.min(edge.source_verse, edge.target_verse);
    const b = Math.max(edge.source_verse, edge.target_verse);
    if (a === b) return;
    if (!bootIndex.nodeByVerse.has(a) || !bootIndex.nodeByVerse.has(b)) return;
    const key = `${a}-${b}-${edge.type}-${edge.status}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push(edge);
  };

  // Fallback demo edges if workspace JSON is absent
  if (bootIndex.origin === 'fallback') {
    pushUnique({
      source_verse: 269,
      target_verse: 270,
      type: 'hierarchy',
      status: 'assumed',
      label: 'demo_neighbor',
      provenance: 'Fallback sample adjacency',
      isPrimaryBridge: true,
    });
    pushUnique({
      source_verse: 270,
      target_verse: 271,
      type: 'hierarchy',
      status: 'assumed',
      label: 'demo_neighbor',
      provenance: 'Fallback sample adjacency',
      isPrimaryBridge: true,
    });
    pushUnique({
      source_verse: 270,
      target_verse: 903,
      type: 'analogy',
      status: 'curated_analogy',
      label: 'Anbe Sivam <-> Panchakshara',
      category: 'cosmos',
      provenance: 'curated_analogy (fallback overlay)',
      isPrimaryBridge: true,
    });
    return edges;
  }

  // 1. Deterministic cross-Tantra lexical bridges using real search-index postings
  if (searchIndex) {
    const tokenToIdx = new Map<string, number>();
    for (let i = 0; i < searchIndex.tokens.length; i++) {
      tokenToIdx.set(searchIndex.tokens[i]!, i);
    }

    let primaryBridgeCount = 0;
    const bridgeConcepts = CONCEPT_RULES.slice(0, 18);
    for (let ci = 0; ci < bridgeConcepts.length; ci++) {
      const rule = bridgeConcepts[ci]!;
      const tokIdx = tokenToIdx.get(rule.term);
      if (tokIdx === undefined) continue;
      const postings = searchIndex.postings[tokIdx] ?? [];
      if (postings.length < 2) continue;

      // Pick first representative verse per distinct Tantra (guaranteed cross-Tantra)
      const byTantra = new Map<number, number>();
      for (let pi = 0; pi < postings.length; pi++) {
        const vNum = postings[pi]! + 1;
        const node = bootIndex.nodeByVerse.get(vNum);
        if (!node) continue;
        if (!byTantra.has(node.tantra)) {
          byTantra.set(node.tantra, vNum);
        }
      }
      const reps = Array.from(byTantra.values());
      for (let r = 0; r < reps.length - 1; r++) {
        const isPrimary = primaryBridgeCount < 12;
        if (isPrimary) primaryBridgeCount += 1;
        pushUnique({
          source_verse: reps[r]!,
          target_verse: reps[r + 1]!,
          type: 'lexical',
          status: 'verified',
          label: rule.term,
          category: rule.category,
          provenance: `exact Tamil root match: "${rule.term}"`,
          isPrimaryBridge: isPrimary,
        });
      }
    }
  }

  // 2. Deterministic Panchakshara cyclic shift permutation rungs
  const panchNodes: VerseBootNode[] = [];
  for (const node of bootIndex.nodes) {
    if (node.is_panchakshara || detectPanchakshara(node.first_line)) {
      panchNodes.push(node);
    }
  }
  panchNodes.sort((a, b) => a.verse_number - b.verse_number);
  for (let i = 0; i < panchNodes.length - 1; i++) {
    pushUnique({
      source_verse: panchNodes[i]!.verse_number,
      target_verse: panchNodes[i + 1]!.verse_number,
      type: 'permutation',
      status: 'verified',
      label: panchNodes[i]!.panchakshara_pattern ?? 'பஞ்சாக்கரம்',
      category: 'mantra',
      provenance: 'deterministic Panchakshara regex match',
      isPrimaryBridge: i < 4,
    });
  }

  // 3. Curated interpretive analogies (isolated behind mode='analogy' ONLY)
  const analogies: Array<[number, number, string, string]> = [
    [
      491,
      270,
      'crystallization <-> non-dual love',
      'curated_analogy (pinda–anda metaphor; not literal)',
    ],
    [
      491,
      1419,
      'embodiment <-> Suddha Shaivam',
      'curated_analogy (Tantra 2 <-> Tantra 5)',
    ],
    [
      270,
      2649,
      'Anbe Sivam <-> final union',
      'curated_analogy (Tantra 1 <-> Tantra 9)',
    ],
    [
      550,
      903,
      'Ashtanga Yoga <-> Panchakshara',
      'curated_analogy (Tantra 3 <-> Tantra 4)',
    ],
    [
      491,
      903,
      'embryology form <-> mantra helix',
      'curated_analogy (poetic symmetry only; NOT DNA claim)',
    ],
  ];
  for (const [a, b, label, provenance] of analogies) {
    pushUnique({
      source_verse: a,
      target_verse: b,
      type: 'analogy',
      status: 'curated_analogy',
      label,
      category: 'cosmos',
      provenance,
    });
  }

  return edges;
}
