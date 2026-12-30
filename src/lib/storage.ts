import type { FontScale, LineSpacing, ReaderPreferences, ThemeId } from './types';

const PREFS_KEY = 'tm-prefs-v1';
const BOOKMARKS_KEY = 'tm-bookmarks-v1';

const VALID_THEMES = new Set<ThemeId>(['dark', 'light', 'abyss', 'paper']);
const VALID_SCALES = new Set<FontScale>(['S', 'M', 'L', 'XL']);
const VALID_SPACING = new Set<LineSpacing>(['normal', 'airy']);

export const DEFAULT_PREFS: ReaderPreferences = {
  theme: 'dark',
  fontScale: 'M',
  lineSpacing: 'normal',
  lastPage: 1,
  showGrammar: false,
  showMeta: true,
};

export function loadPreferences(maxVerse = 3047): ReaderPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<ReaderPreferences>;
    const theme =
      parsed.theme && VALID_THEMES.has(parsed.theme) ? parsed.theme : 'dark';
    const fontScale =
      parsed.fontScale && VALID_SCALES.has(parsed.fontScale)
        ? parsed.fontScale
        : 'M';
    const lineSpacing =
      parsed.lineSpacing && VALID_SPACING.has(parsed.lineSpacing)
        ? parsed.lineSpacing
        : 'normal';
    const lastPage =
      typeof parsed.lastPage === 'number' &&
      Number.isInteger(parsed.lastPage) &&
      parsed.lastPage >= 1 &&
      parsed.lastPage <= maxVerse
        ? parsed.lastPage
        : 1;
    return {
      theme,
      fontScale,
      lineSpacing,
      lastPage,
      showGrammar: Boolean(parsed.showGrammar),
      showMeta: parsed.showMeta === undefined ? true : Boolean(parsed.showMeta),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePreferences(prefs: ReaderPreferences): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function loadBookmarks(maxVerse = 3047): number[] {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const valid = new Set<number>();
    for (const item of parsed) {
      if (
        typeof item === 'number' &&
        Number.isInteger(item) &&
        item >= 1 &&
        item <= maxVerse
      ) {
        valid.add(item);
      }
    }
    return Array.from(valid).sort((a, b) => a - b);
  } catch {
    return [];
  }
}

export function saveBookmarks(bookmarks: number[]): void {
  try {
    window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}
