'use client';

import { memo, useRef, type ReactNode, type TouchEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileCode2,
  GitCompareArrows,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { toTamilNumber } from '@/lib/tamil';
import type { MissingGrammarIssue, MobileTab, VerseRecord } from '@/lib/types';

interface SplitFolioStageProps {
  verse: VerseRecord | null;
  tantramNumber: number;
  tantramTitle: string | null;
  chapterNumber: number | null;
  chapterTitle: string | null;
  direction: 'next' | 'prev';
  showGrammar: boolean;
  showMeta: boolean;
  mobileTab: MobileTab;
  isLoading: boolean;
  error: string | null;
  copied: boolean;
  onMobileTabChange: (tab: MobileTab) => void;
  onToggleMeta: () => void;
  onToggleGrammar: () => void;
  onCopyVerse: () => void;
  onRetry: () => void;
}

const MOBILE_TABS: ReadonlyArray<{ id: MobileTab; label: string }> = [
  { id: 'verse', label: 'பாடல்' },
  { id: 'meta', label: 'தரவு' },
  { id: 'grammar', label: 'இலக்கணம்' },
];

const ISSUE_LABELS: Record<MissingGrammarIssue['type'], string> = {
  'missing-vallinam': 'வல்லினம்',
  'ocr-latin': 'OCR Latin',
  'encoding-warning': 'Encoding',
  'non-four-line': 'Line Count',
};

function renderHighlightedLine(
  line: string,
  lineNumber: number,
  issues: MissingGrammarIssue[],
  showGrammar: boolean,
): ReactNode {
  if (!showGrammar || issues.length === 0) return line;
  const lineIssues = issues.filter(
    (issue) =>
      issue.lineNumber === lineNumber &&
      (issue.type === 'ocr-latin' ||
        issue.type === 'missing-vallinam' ||
        issue.type === 'encoding-warning'),
  );
  if (lineIssues.length === 0) return line;

  // Highlight offending tokens non-destructively via plain string splits (zero RegExp allocations)
  let segments: Array<string | { key: string; text: string; title: string }> = [
    line,
  ];
  for (let i = 0; i < lineIssues.length; i++) {
    const issue = lineIssues[i]!;
    const needle = issue.token;
    if (!needle) continue;
    const nextSegments: typeof segments = [];
    for (const seg of segments) {
      if (typeof seg !== 'string') {
        nextSegments.push(seg);
        continue;
      }
      const pos = seg.indexOf(needle);
      if (pos === -1) {
        nextSegments.push(seg);
        continue;
      }
      if (pos > 0) nextSegments.push(seg.slice(0, pos));
      nextSegments.push({
        key: `${lineNumber}-${i}-${pos}`,
        text: needle,
        title: issue.note,
      });
      if (pos + needle.length < seg.length) {
        nextSegments.push(seg.slice(pos + needle.length));
      }
    }
    segments = nextSegments;
  }

  return segments.map((seg) =>
    typeof seg === 'string' ? (
      seg
    ) : (
      <mark
        key={seg.key}
        className="tm-grammar-mark bg-transparent text-inherit"
        title={seg.title}
      >
        {seg.text}
      </mark>
    ),
  );
}

interface VersePaneProps {
  verseId: string;
  verseNumber: number;
  tamilVerseNumber: string;
  lines: string[];
  tantramNumber: number;
  tantramTitle: string | null;
  chapterTitle: string | null;
  missingGrammar: MissingGrammarIssue[];
  showGrammar: boolean;
  showMeta: boolean;
  copied: boolean;
  onToggleMeta: () => void;
  onCopyVerse: () => void;
}

const VersePane = memo(function VersePane({
  verseId,
  verseNumber,
  tamilVerseNumber,
  lines,
  tantramNumber,
  tantramTitle,
  chapterTitle,
  missingGrammar,
  showGrammar,
  showMeta,
  copied,
  onToggleMeta,
  onCopyVerse,
}: VersePaneProps) {
  const isNonFourLine = lines.length !== 4;

  return (
    <div className="flex h-full flex-col justify-between gap-6">
      {/* Header strip inside verse folio */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="font-mono text-xs font-medium uppercase tracking-widest"
              style={{ color: 'var(--accent-primary)' }}
            >
              {verseId}
            </span>
            <span
              className="text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              தந்திரம் {toTamilNumber(tantramNumber)}
              {tantramTitle ? ` · ${tantramTitle}` : ''}
            </span>
            {isNonFourLine && (
              <span
                className="rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium"
                style={{
                  borderColor:
                    'color-mix(in srgb, var(--status-grammar) 48%, transparent)',
                  color: 'var(--status-grammar)',
                }}
              >
                {lines.length}-line
              </span>
            )}
          </div>
          {chapterTitle && (
            <h1
              className="text-lg font-semibold tracking-tight sm:text-xl"
              style={{ color: 'var(--text-primary)' }}
            >
              {chapterTitle}
            </h1>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMeta}
            aria-label={showMeta ? 'Hide metadata panel' : 'Show metadata panel'}
            aria-pressed={showMeta}
            title={showMeta ? 'Focus reading mode' : 'Show provenance panel'}
            className="hidden h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors lg:inline-flex"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)',
            }}
          >
            {showMeta ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{showMeta ? 'Focus' : 'Metadata'}</span>
          </button>

          <button
            type="button"
            onClick={onCopyVerse}
            aria-label="Copy song with attribution"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors"
            style={{
              borderColor: copied
                ? 'var(--accent-secondary)'
                : 'var(--border-hairline)',
              backgroundColor: copied
                ? 'color-mix(in srgb, var(--accent-secondary) 14%, transparent)'
                : 'var(--bg-elevated)',
              color: copied
                ? 'var(--accent-secondary-text)'
                : 'var(--text-primary)',
            }}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copied ? 'நகலெடுக்கப்பட்டது' : 'நகலெடு'}</span>
          </button>
        </div>
      </div>

      {/* Classical 4-line கலிவிருத்தம் verse display */}
      <div className="my-auto py-4 sm:py-6">
        {lines.length > 0 ? (
          <div className="space-y-2.5 sm:space-y-3" lang="ta">
            {lines.map((line, index) => {
              const lineNum = index + 1;
              return (
                <div
                  key={`${verseId}-l${lineNum}`}
                  className="grid grid-cols-[1.75rem_1fr] items-baseline gap-2 sm:grid-cols-[2.25rem_1fr] sm:gap-3"
                >
                  <span
                    className="select-none font-mono text-[11px] tabular-nums"
                    style={{
                      color:
                        'color-mix(in srgb, var(--accent-primary) 72%, var(--text-secondary))',
                    }}
                    aria-hidden="true"
                  >
                    {toTamilNumber(lineNum)}
                  </span>
                  <p className="tm-verse-line m-0">
                    {renderHighlightedLine(
                      line,
                      lineNum,
                      missingGrammar,
                      showGrammar,
                    )}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            இந்தப் பாடலின் உரை கிடைக்கவில்லை.
          </p>
        )}
      </div>

      {/* Footer numeral signature */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs"
        style={{
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-secondary)',
        }}
      >
        <span>திருமூலர் · கலிவிருத்தம்</span>
        <span
          className="font-mono tabular-nums"
          style={{ color: 'var(--accent-primary)' }}
        >
          பாடல் {tamilVerseNumber} · #{verseNumber}
        </span>
      </div>
    </div>
  );
});

interface MetaPaneProps {
  source: string;
  sourceRef: string;
  thirumuraiRef: string | null;
  chapterNumber: number | null;
  chapterVerseNumber: number | null;
  tamilChapterVerseNumber: string | null;
  variantReadings: string[];
  missingFields: string[];
  missingGrammar: MissingGrammarIssue[];
  showGrammar: boolean;
  onToggleGrammar: () => void;
  sectionFilter: 'all' | 'meta' | 'grammar';
}

const MetaPane = memo(function MetaPane({
  source,
  sourceRef,
  thirumuraiRef,
  chapterNumber,
  chapterVerseNumber,
  tamilChapterVerseNumber,
  variantReadings,
  missingFields,
  missingGrammar,
  showGrammar,
  onToggleGrammar,
  sectionFilter,
}: MetaPaneProps) {
  const showMetaSection = sectionFilter === 'all' || sectionFilter === 'meta';
  const showGrammarSection = sectionFilter === 'all' || sectionFilter === 'grammar';

  return (
    <div className="flex h-full flex-col gap-5 text-sm">
      {showMetaSection && (
        <>
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <FileCode2
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--accent-secondary-text)' }}
                aria-hidden="true"
              />
              <h2
                className="font-display text-xs font-semibold uppercase tracking-widest"
                style={{ color: 'var(--text-secondary)' }}
              >
                Source Provenance
              </h2>
            </div>

            <dl
              className="grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-xl border p-3.5 text-xs"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <div>
                <dt style={{ color: 'var(--text-secondary)' }}>Source</dt>
                <dd className="mt-0.5 break-all font-mono font-medium">
                  {source}
                </dd>
              </div>
              <div>
                <dt style={{ color: 'var(--text-secondary)' }}>Thirumurai Ref</dt>
                <dd
                  className="mt-0.5 font-mono font-medium"
                  style={{
                    color: thirumuraiRef
                      ? 'var(--accent-secondary-text)'
                      : 'var(--text-secondary)',
                  }}
                >
                  {thirumuraiRef ?? '—'}
                </dd>
              </div>
              <div className="col-span-2">
                <dt style={{ color: 'var(--text-secondary)' }}>Source File</dt>
                <dd
                  className="mt-0.5 break-all font-mono"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {sourceRef}
                </dd>
              </div>
              <div>
                <dt style={{ color: 'var(--text-secondary)' }}>Chapter #</dt>
                <dd className="mt-0.5 font-mono tabular-nums">
                  {chapterNumber !== null
                    ? `${toTamilNumber(chapterNumber)} (#${chapterNumber})`
                    : '—'}
                </dd>
              </div>
              <div>
                <dt style={{ color: 'var(--text-secondary)' }}>Chapter Verse</dt>
                <dd className="mt-0.5 font-mono tabular-nums">
                  {chapterVerseNumber !== null && tamilChapterVerseNumber !== null
                    ? `${tamilChapterVerseNumber} (#${chapterVerseNumber})`
                    : '—'}
                </dd>
              </div>
            </dl>
          </div>

          {variantReadings.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <GitCompareArrows
                  className="h-4 w-4 shrink-0"
                  style={{ color: 'var(--accent-primary)' }}
                  aria-hidden="true"
                />
                <h2
                  className="font-display text-xs font-semibold uppercase tracking-widest"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Variant Readings ({variantReadings.length})
                </h2>
              </div>
              <ul className="space-y-2">
                {variantReadings.map((reading, idx) => (
                  <li
                    key={`vr-${idx}`}
                    className="whitespace-pre-wrap break-words rounded-xl border p-3 text-xs leading-relaxed"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {reading}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {missingFields.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>
                Missing fields:
              </span>
              {missingFields.map((field) => (
                <span
                  key={field}
                  className="rounded-full border px-2 py-0.5 font-mono text-[11px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {field}
                </span>
              ))}
            </div>
          )}
        </>
      )}

      {showGrammarSection && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {missingGrammar.length > 0 ? (
                <AlertTriangle
                  className="h-4 w-4 shrink-0"
                  style={{ color: 'var(--status-grammar)' }}
                  aria-hidden="true"
                />
              ) : (
                <ShieldCheck
                  className="h-4 w-4 shrink-0"
                  style={{ color: 'var(--accent-secondary-text)' }}
                  aria-hidden="true"
                />
              )}
              <h2
                className="font-display text-xs font-semibold uppercase tracking-widest"
                style={{ color: 'var(--text-secondary)' }}
              >
                Grammar &amp; Audit ({missingGrammar.length})
              </h2>
            </div>

            {missingGrammar.length > 0 && (
              <button
                type="button"
                onClick={onToggleGrammar}
                className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors"
                style={{
                  borderColor: showGrammar
                    ? 'var(--status-grammar)'
                    : 'var(--border-hairline)',
                  color: showGrammar
                    ? 'var(--status-grammar)'
                    : 'var(--text-secondary)',
                }}
              >
                {showGrammar ? 'Hide highlights' : 'Highlight'}
              </button>
            )}
          </div>

          {missingGrammar.length === 0 ? (
            <div
              className="rounded-xl border p-3.5 text-xs leading-relaxed"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
              }}
            >
              No Sandhi, OCR Latin, encoding, or line-count cues flagged for this
              verse. Canonical Unicode NFC text preserved verbatim.
            </div>
          ) : (
            <ul className="space-y-2">
              {missingGrammar.map((issue, idx) => (
                <li
                  key={`${issue.type}-${issue.lineNumber}-${idx}`}
                  className="rounded-xl border p-3 text-xs leading-relaxed"
                  style={{
                    borderColor:
                      'color-mix(in srgb, var(--status-grammar) 38%, transparent)',
                    backgroundColor:
                      'color-mix(in srgb, var(--status-grammar) 8%, var(--bg-elevated))',
                  }}
                >
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span
                      className="rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
                      style={{
                        backgroundColor:
                          'color-mix(in srgb, var(--status-grammar) 18%, transparent)',
                        color: 'var(--status-grammar)',
                      }}
                    >
                      {ISSUE_LABELS[issue.type]}
                    </span>
                    <span
                      className="font-mono text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Line {issue.tamilLineNumber} (#{issue.lineNumber})
                    </span>
                    <code
                      className="rounded px-1.5 py-0.5 font-mono text-[11px]"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {issue.token}
                    </code>
                  </div>
                  <p className="m-0" style={{ color: 'var(--text-secondary)' }}>
                    {issue.note}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
});

export function SplitFolioStage({
  verse,
  tantramNumber,
  tantramTitle,
  chapterNumber,
  chapterTitle,
  direction,
  showGrammar,
  showMeta,
  mobileTab,
  isLoading,
  error,
  copied,
  onMobileTabChange,
  onToggleMeta,
  onToggleGrammar,
  onCopyVerse,
  onRetry,
}: SplitFolioStageProps) {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    // Ignore vertical scrolls or micro-taps
    if (Math.abs(dx) < 52 || Math.abs(dy) >= Math.abs(dx)) return;
    const order: MobileTab[] = ['verse', 'meta', 'grammar'];
    const currentIdx = order.indexOf(mobileTab);
    if (dx < 0 && currentIdx < order.length - 1) {
      onMobileTabChange(order[currentIdx + 1]!);
    } else if (dx > 0 && currentIdx > 0) {
      onMobileTabChange(order[currentIdx - 1]!);
    }
  };

  const handleTabKeyDown = (event: React.KeyboardEvent, idx: number) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      onMobileTabChange(MOBILE_TABS[(idx + 1) % MOBILE_TABS.length]!.id);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onMobileTabChange(
        MOBILE_TABS[(idx - 1 + MOBILE_TABS.length) % MOBILE_TABS.length]!.id,
      );
    }
  };

  if (error) {
    return (
      <section
        role="alert"
        className="tm-folio-stage tm-folio-corners mx-auto flex min-h-[24rem] w-full max-w-4xl flex-col items-center justify-center gap-4 rounded-2xl px-6 py-10 text-center"
      >
        <p className="text-base font-semibold">
          பாடல் தரவை ஏற்ற முடியவில்லை
        </p>
        <p className="max-w-md text-sm" style={{ color: 'var(--text-secondary)' }}>
          {error}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium"
          style={{
            borderColor: 'var(--accent-primary)',
            color: 'var(--text-primary)',
          }}
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>மீண்டும் முயல்க</span>
        </button>
      </section>
    );
  }

  const transitionClass =
    direction === 'next' ? 'tm-verse-enter-next' : 'tm-verse-enter-prev';

  return (
    <section
      aria-label="Thirumanthiram verse folio"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center px-3 py-3 sm:px-5 sm:py-5"
    >
      {/* Mobile/Tablet segmented switch (< 1024px) */}
      <div
        role="tablist"
        aria-label="Folio view sections"
        className="tm-surface mx-auto mb-3 grid w-full max-w-md grid-cols-3 rounded-full p-1 lg:hidden"
      >
        {MOBILE_TABS.map((tab, idx) => {
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onMobileTabChange(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className="min-h-9 rounded-full px-2 text-xs font-semibold transition-colors"
              style={
                active
                  ? {
                      backgroundColor:
                        'color-mix(in srgb, var(--accent-primary) 18%, transparent)',
                      color: 'var(--accent-primary)',
                    }
                  : { color: 'var(--text-secondary)' }
              }
            >
              {tab.label}
              {tab.id === 'grammar' &&
                verse &&
                verse.missingGrammar.length > 0 && (
                  <span
                    className="ml-1 inline-block h-1.5 w-1.5 rounded-full align-middle"
                    style={{ backgroundColor: 'var(--status-grammar)' }}
                    aria-hidden="true"
                  />
                )}
            </button>
          );
        })}
      </div>

      {/* Main Split-Folio Stage */}
      <article className="tm-folio-stage tm-folio-corners w-full rounded-2xl p-5 sm:p-7 lg:p-9">
        {isLoading && !verse ? (
          <div
            className="grid min-h-[21rem] grid-cols-1 gap-8 lg:grid-cols-12"
            aria-busy="true"
            aria-label="Loading song"
          >
            <div className="space-y-4 lg:col-span-7">
              <div
                className="h-5 w-40 animate-pulse rounded"
                style={{ backgroundColor: 'var(--border-hairline)' }}
              />
              <div className="space-y-3 pt-6">
                {[0, 1, 2, 3].map((k) => (
                  <div
                    key={k}
                    className="h-7 w-full max-w-xl animate-pulse rounded"
                    style={{ backgroundColor: 'var(--border-hairline)' }}
                  />
                ))}
              </div>
            </div>
            <div className="hidden space-y-3 lg:col-span-5 lg:block">
              <div
                className="h-28 w-full animate-pulse rounded-xl"
                style={{ backgroundColor: 'var(--border-hairline)' }}
              />
              <div
                className="h-20 w-full animate-pulse rounded-xl"
                style={{ backgroundColor: 'var(--border-hairline)' }}
              />
            </div>
          </div>
        ) : verse ? (
          <div
            key={verse.verseNumber}
            className={`${transitionClass} relative grid min-h-[20rem] grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-0`}
          >
            {/* Left 7 columns: Verse */}
            <div
              className={`${
                mobileTab === 'verse' ? 'block' : 'hidden lg:block'
              } ${
                showMeta
                  ? 'lg:col-span-7 lg:pr-9'
                  : 'lg:col-span-12 lg:mx-auto lg:w-full lg:max-w-3xl'
              }`}
            >
              <VersePane
                verseId={verse.id}
                verseNumber={verse.verseNumber}
                tamilVerseNumber={verse.tamilVerseNumber}
                lines={verse.lines}
                tantramNumber={tantramNumber}
                tantramTitle={tantramTitle}
                chapterTitle={chapterTitle}
                missingGrammar={verse.missingGrammar}
                showGrammar={showGrammar}
                showMeta={showMeta}
                copied={copied}
                onToggleMeta={onToggleMeta}
                onCopyVerse={onCopyVerse}
              />
            </div>

            {/* Luminous vertical hairline divider on desktop split view */}
            {showMeta && (
              <div
                aria-hidden="true"
                className="tm-verse-divider pointer-events-none hidden lg:absolute lg:inset-y-1 lg:left-[58.3333%] lg:block lg:w-px"
              />
            )}

            {/* Right 5 columns: Provenance, variants, and grammar/OCR audit */}
            {showMeta && (
              <div
                className={`${
                  mobileTab !== 'verse' ? 'block' : 'hidden lg:block'
                } lg:col-span-5 lg:pl-9`}
              >
                <MetaPane
                  source={verse.source}
                  sourceRef={verse.sourceRef}
                  thirumuraiRef={verse.thirumuraiRef}
                  chapterNumber={chapterNumber}
                  chapterVerseNumber={verse.chapterVerseNumber}
                  tamilChapterVerseNumber={verse.tamilChapterVerseNumber}
                  variantReadings={verse.variantReadings}
                  missingFields={verse.missingFields}
                  missingGrammar={verse.missingGrammar}
                  showGrammar={showGrammar}
                  onToggleGrammar={onToggleGrammar}
                  sectionFilter={mobileTab === 'verse' ? 'all' : mobileTab}
                />
              </div>
            )}

            {/* Mobile/tablet metadata view even when desktop focus mode hid side panel */}
            {!showMeta && mobileTab !== 'verse' && (
              <div className="block lg:hidden">
                <MetaPane
                  source={verse.source}
                  sourceRef={verse.sourceRef}
                  thirumuraiRef={verse.thirumuraiRef}
                  chapterNumber={chapterNumber}
                  chapterVerseNumber={verse.chapterVerseNumber}
                  tamilChapterVerseNumber={verse.tamilChapterVerseNumber}
                  variantReadings={verse.variantReadings}
                  missingFields={verse.missingFields}
                  missingGrammar={verse.missingGrammar}
                  showGrammar={showGrammar}
                  onToggleGrammar={onToggleGrammar}
                  sectionFilter={mobileTab}
                />
              </div>
            )}
          </div>
        ) : null}
      </article>
    </section>
  );
}
