export type MenuView = 'galaxy' | 'helix' | 'veil' | 'cube';
export type HonestyMode = 'verified' | 'analogy';
export type InspectorMode = 'side' | 'stacked' | 'diff';
export type RecordType =
  | 'complete'
  | 'partial_fields'
  | 'missing_slot'
  | 'assumed_demo';

export type EdgeType = 'lexical' | 'hierarchy' | 'permutation' | 'analogy';
export type EdgeStatus = 'verified' | 'curated_analogy' | 'assumed';

export type ConceptCategory = 'body' | 'breath' | 'mantra' | 'cosmos' | 'untagged';

export type DataSourceOrigin = 'live' | 'fallback';

export type CameraPreset = 'iso' | 'front' | 'top' | 'side';

export interface GraphEdge {
  source_verse: number;
  target_verse: number;
  type: EdgeType;
  status: EdgeStatus;
  label: string;
  category?: ConceptCategory;
  provenance: string;
  isPrimaryBridge?: boolean;
}

export interface LensFlags {
  layout: boolean;
  bridges: boolean;
  lattice: boolean;
  veil: boolean;
  pranayama: boolean;
}

export interface UniverseHashState {
  view: MenuView;
  v: number;
  mode: HonestyMode;
  tantra: number | null;
  inspector: InspectorMode;
  lens: LensFlags;
}

export interface TantraReferenceMeta {
  tantra: number;
  nameTa: string;
  nameEn: string;
  summary: string;
  agama: string; // 'unassigned_agama' when not mapped in reference
  color: string;
}

export interface VerifiedTermHit {
  term: string;
  category: Exclude<ConceptCategory, 'untagged'>;
  lineIndex: number;
  linkedVerses: number[];
}

export interface AnalogyLens {
  id: string;
  title: string;
  badge: 'curated_analogy' | 'poetic_metaphor';
  description: string;
  sourceNote: string;
}

export interface VerseBootNode {
  id: string;
  verse_number: number;
  tamil_verse_number: string;
  tantra: number;
  tantra_title: string | null;
  chapter_number: number | null;
  adhikaram: string | null;
  source: string | null;
  source_status: 'verified' | 'partial_fields' | 'missing_slot' | 'assumed_demo';
  record_type: RecordType;
  missing_fields: string[];
  agama: string;
  flags: number;
  grammar_count: number;
  has_thirumurai_ref: boolean;
  has_variants: boolean;
  is_non_four_line: boolean;
  primary_category: ConceptCategory;
  concept_mask: number;
  is_panchakshara: boolean;
  panchakshara_pattern: string | null;
  first_line: string;
}

export interface VerseViewModel {
  id: string;
  verse_number: number;
  tamil_verse_number: string;
  chapter_verse_number: number | null;
  thirumurai_ref: string | null;
  tantra: number;
  tantra_title: string | null;
  chapter_number: number | null;
  adhikaram: string | null;
  padal: string[] | null;
  meaning: string | null;
  tags: string[] | null;
  links: GraphEdge[];
  source: string | null;
  source_ref: string | null;
  source_status: 'verified' | 'partial_fields' | 'missing_slot' | 'assumed_demo';
  record_type: RecordType;
  variant_readings: string[];
  missing_fields: string[];
  derived_keys: string[];
  verified_terms: VerifiedTermHit[];
  analogy_lenses: AnalogyLens[];
  missing_grammar: Array<{
    lineNumber: number;
    tamilLineNumber: string;
    type: string;
    token: string;
    note: string;
  }>;
  raw_json: Record<string, unknown>;
}

export interface NodePosition3D {
  verse_number: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  color: string;
  strand?: 'sthula' | 'sukshma' | 'core';
  plane?: 'outer' | 'inner' | 'veil';
}

export interface ChapterHull2D {
  tantra: number;
  adhikaram: string;
  points: Array<{ x: number; y: number; z: number }>;
  color: string;
}

export interface LayoutResult {
  positions: NodePosition3D[];
  positionByVerse: Map<number, NodePosition3D>;
  hulls?: ChapterHull2D[];
  ringRadius?: number;
}

export interface CoverageReport {
  total_observed: number;
  min_verse: number;
  max_verse: number;
  missing_slot_numbers: number[];
  partial_field_count: number;
  complete_count: number;
  absent_schema_keys: string[];
  unassigned_agama_tantras: number[];
  non_four_line_count: number;
  ocr_latin_count: number;
  missing_vallinam_count: number;
  void_samples: number[];
  partial_samples: number[];
}

export interface BootIndex {
  origin: DataSourceOrigin;
  total_verses: number;
  nodes: VerseBootNode[];
  nodeByVerse: Map<number, VerseBootNode>;
  tantraSummary: Array<{
    tantra: number;
    title: string | null;
    startVerse: number;
    endVerse: number;
    count: number;
    agama: string;
    color: string;
  }>;
  coverage: CoverageReport;
}
