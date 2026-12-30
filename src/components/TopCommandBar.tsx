'use client';

import { memo, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Moon,
  ScrollText,
  Search,
  ShieldAlert,
  Square,
  Sun,
  Type,
  Volume2,
  Waves,
} from 'lucide-react';
import { toTamilNumber } from '@/lib/tamil';
import type { FontScale, LineSpacing, ThemeId } from '@/lib/types';

interface TopCommandBarProps {
  page: number;
  totalVerses: number;
  tantramTitle: string | null;
  chapterTitle: string | null;
  thirumuraiRef: string | null;
  theme: ThemeId;
  fontScale: FontScale;
  lineSpacing: LineSpacing;
  showGrammar: boolean;
  isBookmarked: boolean;
  grammarIssueCount: number;
  isSpeaking: boolean;
  speechAvailable: boolean;
  onThemeChange: (theme: ThemeId) => void;
  onFontScaleChange: (scale: FontScale) => void;
  onLineSpacingChange: (spacing: LineSpacing) => void;
  onToggleBookmark: () => void;
  onToggleGrammar: () => void;
  onToggleSpeech: () => void;
  onOpenDrawer: () => void;
}

const THEME_OPTIONS: ReadonlyArray<{
  id: ThemeId;
  label: string;
  Icon: typeof Moon;
}> = [
  { id: 'dark', label: 'Obsidian dark theme', Icon: Moon },
  { id: 'light', label: 'Alabaster light theme', Icon: Sun },
  { id: 'abyss', label: 'Deep trench abyss theme', Icon: Waves },
  { id: 'paper', label: 'Palm-leaf paper theme', Icon: ScrollText },
];

const FONT_SCALES: ReadonlyArray<FontScale> = ['S', 'M', 'L', 'XL'];

export const TopCommandBar = memo(function TopCommandBar({
  page,
  totalVerses,
  tantramTitle,
  chapterTitle,
  thirumuraiRef,
  theme,
  fontScale,
  lineSpacing,
  showGrammar,
  isBookmarked,
  grammarIssueCount,
  isSpeaking,
  speechAvailable,
  onThemeChange,
  onFontScaleChange,
  onLineSpacingChange,
  onToggleBookmark,
  onToggleGrammar,
  onToggleSpeech,
  onOpenDrawer,
}: TopCommandBarProps) {
  const [fontOpen, setFontOpen] = useState(false);
  const fontMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!fontOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        fontMenuRef.current &&
        !fontMenuRef.current.contains(event.target as Node)
      ) {
        setFontOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFontOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [fontOpen]);

  const tamilPage = toTamilNumber(page);

  return (
    <header className="sticky top-0 z-30 w-full px-3 pt-2.5 sm:px-5 sm:pt-3">
      <div className="tm-surface mx-auto flex min-h-14 w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-1.5 sm:flex-nowrap sm:px-4">
        {/* Left: Monogram + title + active tantram/chapter breadcrumb */}
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-sm font-bold"
            style={{
              borderColor: 'color-mix(in srgb, var(--accent-primary) 55%, transparent)',
              backgroundColor:
                'color-mix(in srgb, var(--accent-primary) 12%, transparent)',
              color: 'var(--accent-primary)',
            }}
          >
            தி
          </span>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold tracking-tight sm:text-[15px]">
                திருமந்திரம்
              </span>
            </div>
            <p
              className="hidden max-w-[18rem] truncate text-xs sm:block xl:max-w-[24rem]"
              style={{ color: 'var(--text-secondary)' }}
              title={[tantramTitle, chapterTitle].filter(Boolean).join(' · ')}
            >
              {tantramTitle ?? 'தந்திரம்'}
              {chapterTitle ? ` · ${chapterTitle}` : ''}
            </p>
          </div>
        </div>

        {/* Center: Dual-numeral telemetry pill */}
        <div
          className="order-3 flex w-full items-center justify-center gap-2 rounded-full border px-3 py-1 text-xs sm:order-none sm:w-auto sm:shrink-0"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-elevated)',
          }}
          aria-live="polite"
        >
          <span
            className="font-semibold tabular-nums"
            style={{ color: 'var(--accent-primary)' }}
          >
            பாடல் {tamilPage}
          </span>
          <span aria-hidden="true" style={{ color: 'var(--border-hairline)' }}>
            ·
          </span>
          <span
            className="font-mono font-medium tabular-nums"
            style={{ color: 'var(--text-primary)' }}
          >
            #{page}
            <span className="hidden md:inline" style={{ color: 'var(--text-secondary)' }}>
              /{totalVerses}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="hidden lg:inline"
            style={{ color: 'var(--border-hairline)' }}
          >
            |
          </span>
          <span
            className="hidden text-[11px] lg:inline"
            style={{ color: 'var(--text-secondary)' }}
          >
            பத்தாம் திருமுறை
          </span>
          {thirumuraiRef && (
            <span
              className="rounded-full px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums"
              style={{
                backgroundColor:
                  'color-mix(in srgb, var(--accent-secondary) 14%, transparent)',
                color: 'var(--accent-secondary-text)',
              }}
            >
              {thirumuraiRef}
            </span>
          )}
        </div>

        {/* Right: Controls cluster */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {/* 4-theme segmented selector */}
          <div
            role="group"
            aria-label="Theme selector"
            className="flex items-center rounded-full border p-0.5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
            }}
          >
            {THEME_OPTIONS.map(({ id, label, Icon }) => {
              const active = theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onThemeChange(id)}
                  aria-label={label}
                  aria-pressed={active}
                  title={label}
                  className="flex h-7 w-7 items-center justify-center rounded-full transition-colors sm:h-8 sm:w-8"
                  style={
                    active
                      ? {
                          backgroundColor:
                            'color-mix(in srgb, var(--accent-primary) 20%, transparent)',
                          color: 'var(--accent-primary)',
                        }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              );
            })}
          </div>

          {/* Font scale & line spacing menu */}
          <div className="relative" ref={fontMenuRef}>
            <button
              type="button"
              onClick={() => setFontOpen((prev) => !prev)}
              aria-label="Typography scale and line spacing"
              aria-expanded={fontOpen}
              aria-haspopup="true"
              title="Typography settings"
              className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors sm:h-9 sm:w-9"
              style={{
                borderColor: fontOpen
                  ? 'var(--accent-primary)'
                  : 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
                color: fontOpen ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <Type className="h-4 w-4" aria-hidden="true" />
            </button>
            {fontOpen && (
              <div
                className="tm-elevated absolute right-0 top-11 z-40 w-56 rounded-xl p-3 shadow-2xl"
                role="region"
                aria-label="Reading typography settings"
              >
                <p
                  className="mb-2 text-[11px] font-medium uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Text Size
                </p>
                <div className="mb-3 grid grid-cols-4 gap-1">
                  {FONT_SCALES.map((scale) => {
                    const active = fontScale === scale;
                    return (
                      <button
                        key={scale}
                        type="button"
                        onClick={() => onFontScaleChange(scale)}
                        aria-pressed={active}
                        className="min-h-8 rounded-lg border text-xs font-semibold transition-colors"
                        style={
                          active
                            ? {
                                borderColor: 'var(--accent-primary)',
                                backgroundColor:
                                  'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                                color: 'var(--accent-primary)',
                              }
                            : {
                                borderColor: 'var(--border-hairline)',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        {scale}
                      </button>
                    );
                  })}
                </div>
                <p
                  className="mb-2 text-[11px] font-medium uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Line Spacing
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['normal', 'airy'] as const).map((spacing) => {
                    const active = lineSpacing === spacing;
                    return (
                      <button
                        key={spacing}
                        type="button"
                        onClick={() => onLineSpacingChange(spacing)}
                        aria-pressed={active}
                        className="min-h-8 rounded-lg border px-2 text-xs font-medium transition-colors"
                        style={
                          active
                            ? {
                                borderColor: 'var(--accent-secondary)',
                                backgroundColor:
                                  'color-mix(in srgb, var(--accent-secondary) 14%, transparent)',
                                color: 'var(--accent-secondary-text)',
                              }
                            : {
                                borderColor: 'var(--border-hairline)',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        {spacing === 'normal' ? '1.95× Classic' : '2.22× Airy'}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Bookmark toggle */}
          <button
            type="button"
            onClick={onToggleBookmark}
            aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark this song'}
            aria-pressed={isBookmarked}
            title={isBookmarked ? 'Bookmarked' : 'Bookmark song'}
            className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors sm:h-9 sm:w-9"
            style={{
              borderColor: isBookmarked
                ? 'var(--accent-secondary)'
                : 'var(--border-hairline)',
              backgroundColor: isBookmarked
                ? 'color-mix(in srgb, var(--accent-secondary) 14%, transparent)'
                : 'var(--bg-elevated)',
              color: isBookmarked
                ? 'var(--accent-secondary-text)'
                : 'var(--text-secondary)',
            }}
          >
            <Bookmark
              className="h-4 w-4"
              fill={isBookmarked ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>

          {/* Grammar/audit overlay toggle */}
          <button
            type="button"
            onClick={onToggleGrammar}
            aria-label={
              showGrammar
                ? 'Hide grammar and audit overlay'
                : 'Show grammar and audit overlay'
            }
            aria-pressed={showGrammar}
            title="Grammar & OCR audit overlay"
            className="relative flex h-8 w-8 items-center justify-center rounded-full border transition-colors sm:h-9 sm:w-9"
            style={{
              borderColor: showGrammar
                ? 'var(--status-grammar)'
                : 'var(--border-hairline)',
              backgroundColor: showGrammar
                ? 'color-mix(in srgb, var(--status-grammar) 14%, transparent)'
                : 'var(--bg-elevated)',
              color: showGrammar ? 'var(--status-grammar)' : 'var(--text-secondary)',
            }}
          >
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            {grammarIssueCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: 'var(--status-grammar)' }}
              />
            )}
          </button>

          {/* Optional Web Speech (ta-IN) read-aloud toggle (label switches cleanly without aria-pressed) */}
          <button
            type="button"
            onClick={onToggleSpeech}
            aria-label={
              isSpeaking
                ? 'Stop Tamil read aloud'
                : speechAvailable
                  ? 'Read song aloud in Tamil'
                  : 'Tamil read aloud unavailable in this browser'
            }
            title={
              isSpeaking
                ? 'Stop speaking'
                : speechAvailable
                  ? 'Read aloud (ta-IN)'
                  : 'No Tamil voice installed'
            }
            className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors sm:h-9 sm:w-9"
            style={{
              borderColor: isSpeaking
                ? 'var(--accent-secondary)'
                : 'var(--border-hairline)',
              backgroundColor: isSpeaking
                ? 'color-mix(in srgb, var(--accent-secondary) 16%, transparent)'
                : 'var(--bg-elevated)',
              color: isSpeaking
                ? 'var(--accent-secondary-text)'
                : speechAvailable
                  ? 'var(--text-secondary)'
                  : 'color-mix(in srgb, var(--text-secondary) 55%, transparent)',
            }}
          >
            {isSpeaking ? (
              <Square className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {/* Command/Filter drawer trigger */}
          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label="Open search and filter drawer (Ctrl+K)"
            title="Search & filter (Ctrl+K)"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors sm:h-9 sm:px-3"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <kbd
              className="hidden font-mono text-[10px] md:inline"
              style={{ color: 'var(--text-secondary)' }}
            >
              ⌘K
            </kbd>
          </button>
        </div>
      </div>
    </header>
  );
});
