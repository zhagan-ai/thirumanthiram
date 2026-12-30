export type ThemeId = 'dark' | 'light' | 'abyss' | 'paper';
export type FontScale = 'S' | 'M' | 'L' | 'XL';
export type LineSpacing = 'normal' | 'airy';
export type SourceId = 'project_madurai' | 'tamil_wikisource' | 'shaivam_org';
export type MobileTab = 'verse' | 'meta' | 'grammar';

export type GrammarIssueType =
  | 'missing-vallinam'
  | 'ocr-latin'
  | 'encoding-warning'
  | 'non-four-line';

export const FLAG_HAS_THIRUMURAI_REF = 1;
export const FLAG_HAS_GRAMMAR_ISSUE = 2;
export const FLAG_HAS_VARIANT_READINGS = 4;
export const FLAG_NON_FOUR_LINE = 8;
export const FLAG_HAS_MISSING_FIELDS = 16;

export interface MissingGrammarIssue {
  lineNumber: number;
  tamilLineNumber: string;
  type: GrammarIssueType;
  token: string;
  note: string;
}

export interface VerseRecord {
  id: string;
  verseNumber: number;
  tamilVerseNumber: string;
  chapterVerseNumber: number | null;
  tamilChapterVerseNumber: string | null;
  thirumuraiRef: string | null;
  lines: string[];
  text: string | null;
  source: SourceId;
  sourceRef: string;
  variantReadings: string[];
  missingFields: string[];
  missingGrammar: MissingGrammarIssue[];
  tantramIdx: number;
  chapterIdx: number;
  sourceIdx: number;
  flags: number;
  chunkIndex: number;
}

export interface ManifestSource {
  id: SourceId;
  name: string;
  baseUrl: string;
  count: number;
  refMatches: number;
}

export interface ManifestTantram {
  number: number;
  title: string | null;
  startVerse: number;
  endVerse: number;
  verseCount: number;
  chapterIndices: number[];
}

export interface ManifestChapter {
  tantramIndex: number;
  number: number;
  title: string | null;
  startVerse: number;
  endVerse: number;
  verseCount: number;
}

export interface ManifestData {
  schemaVersion: string;
  work: string;
  workTranslit: string;
  author: string;
  thirumurai: number;
  meter: string;
  normalization: string;
  numberingNotes: string;
  totalVerses: number;
  chunkSize: number;
  chunkCount: number;
  checksum: string;
  sources: ManifestSource[];
  tantrams: ManifestTantram[];
  chapters: ManifestChapter[];
  flags: number[];
  tantramIdx: number[];
  chapterIdx: number[];
  sourceIdx: number[];
  grammarCount: number[];
  grammarVerseCount: number;
  grammarTotals: Record<GrammarIssueType, number>;
  thirumuraiRefs: Record<string, number[]>;
}

export interface ChunkData {
  chunkIndex: number;
  startVerse: number;
  endVerse: number;
  verses: VerseRecord[];
}

export interface SearchIndexData {
  totalVerses: number;
  tokens: string[];
  postings: number[][];
  tanglish: Record<string, number[]>;
  firstLines: string[];
}

export interface FilterState {
  query: string;
  tantram: number | null;
  chapter: number | null;
  source: SourceId | null;
  hasThirumuraiRef: boolean;
  hasVariants: boolean;
  nonFourLineOnly: boolean;
  grammarOnly: boolean;
  bookmarkedOnly: boolean;
}

export interface ReaderPreferences {
  theme: ThemeId;
  fontScale: FontScale;
  lineSpacing: LineSpacing;
  lastPage: number;
  showGrammar: boolean;
  showMeta: boolean;
}

export interface InitialVersePayload {
  verse: VerseRecord;
  tantramTitle: string | null;
  tantramNumber: number;
  chapterTitle: string | null;
  totalVerses: number;
}
