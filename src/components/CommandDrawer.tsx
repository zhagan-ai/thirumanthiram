'use client';

import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { Download, Search, X } from 'lucide-react';
import { loadChunk } from '@/lib/data-client';
import { buildSourceIndexMap, filterVerses } from '@/lib/search';
import { formatVerseId, toTamilNumber } from '@/lib/tamil';
import {
  FLAG_HAS_GRAMMAR_ISSUE,
  FLAG_HAS_MISSING_FIELDS,
  FLAG_HAS_THIRUMURAI_REF,
  FLAG_HAS_VARIANT_READINGS,
  FLAG_NON_FOUR_LINE,
  type FilterState,
  type ManifestData,
  type SearchIndexData,
  type SourceId,
} from '@/lib/types';

interface CommandDrawerProps {
  isOpen: boolean;
  manifest: ManifestData | null;
  flagsBytes: Uint8Array | null;
  searchIndex: SearchIndexData | null;
  searchIndexLoading: boolean;
  bookmarks: number[];
  openerRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSelectPage: (page: number) => void;
  onNotify: (message: string, kind: 'info' | 'error') => void;
}

const INITIAL_FILTERS: FilterState = {
  query: '',
  tantram: null,
  chapter: null,
  source: null,
  hasThirumuraiRef: false,
  hasVariants: false,
  nonFourLineOnly: false,
  grammarOnly: false,
  bookmarkedOnly: false,
};

const PAGE_BATCH = 80;
const FULL_DETAIL_EXPORT_LIMIT = 300;

export function CommandDrawer({
  isOpen,
  manifest,
  flagsBytes,
  searchIndex,
  searchIndexLoading,
  bookmarks,
  openerRef,
  onClose,
  onSelectPage,
  onNotify,
}: CommandDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_BATCH);
  const [exporting, setExporting] = useState(false);

  const deferredQuery = useDeferredValue(filters.query);

  // Manage native modal <dialog> lifecycle + Safari closedby="any" fallback
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute('closedby', 'any');

    const handleClose = () => {
      onClose();
      openerRef.current?.focus();
    };

    dialog.addEventListener('close', handleClose);

    let cleanupPointerFallback: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      const onDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e) && dialog.open) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      cleanupPointerFallback = () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupPointerFallback?.();
    };
  }, [onClose, openerRef]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const bookmarksSet = useMemo(() => new Set(bookmarks), [bookmarks]);
  const sourceIndexMap = useMemo(
    () => (manifest ? buildSourceIndexMap(manifest) : new Map<string, number>()),
    [manifest],
  );

  const effectiveFilters = useMemo<FilterState>(
    () => ({ ...filters, query: deferredQuery }),
    [filters, deferredQuery],
  );

  const matchedIndices = useMemo(() => {
    if (!manifest || !flagsBytes) return [];
    return filterVerses(
      manifest,
      flagsBytes,
      searchIndex,
      effectiveFilters,
      bookmarksSet,
      sourceIndexMap,
    );
  }, [bookmarksSet, effectiveFilters, flagsBytes, manifest, searchIndex, sourceIndexMap]);

  const availableChapters = useMemo(() => {
    if (!manifest) return [];
    if (filters.tantram === null) return manifest.chapters;
    return manifest.chapters.filter((ch) => ch.tantramIndex === filters.tantram);
  }, [filters.tantram, manifest]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.tantram !== null) count += 1;
    if (filters.chapter !== null) count += 1;
    if (filters.source !== null) count += 1;
    if (filters.hasThirumuraiRef) count += 1;
    if (filters.hasVariants) count += 1;
    if (filters.nonFourLineOnly) count += 1;
    if (filters.grammarOnly) count += 1;
    if (filters.bookmarkedOnly) count += 1;
    return count;
  }, [filters]);

  const updateFilter = <K extends keyof FilterState>(
    key: K,
    value: FilterState[K],
  ) => {
    setVisibleLimit(PAGE_BATCH);
    setFilters((prev) => {
      if (key === 'tantram') {
        return { ...prev, tantram: value as number | null, chapter: null };
      }
      return { ...prev, [key]: value };
    });
  };

  const resetFilters = () => {
    setVisibleLimit(PAGE_BATCH);
    setFilters(INITIAL_FILTERS);
  };

  const handleExportAudit = async () => {
    if (!manifest || !flagsBytes || matchedIndices.length === 0 || exporting) return;
    setExporting(true);
    try {
      const includeFullDetails = matchedIndices.length <= FULL_DETAIL_EXPORT_LIMIT;
      const chunkDetailMap = new Map<number, Map<number, unknown>>();

      if (includeFullDetails) {
        const neededChunks = new Set<number>();
        for (const idx of matchedIndices) {
          neededChunks.add(Math.floor(idx / manifest.chunkSize));
        }
        await Promise.all(
          Array.from(neededChunks).map(async (chunkIndex) => {
            const chunk = await loadChunk(chunkIndex);
            const perVerse = new Map<number, unknown>();
            for (const v of chunk.verses) {
              perVerse.set(v.verseNumber - 1, {
                missingGrammar: v.missingGrammar,
                missingFields: v.missingFields,
                variantReadingsCount: v.variantReadings.length,
                sourceRef: v.sourceRef,
                thirumuraiRef: v.thirumuraiRef,
              });
            }
            chunkDetailMap.set(chunkIndex, perVerse);
          }),
        );
      }

      const items = matchedIndices.map((idx) => {
        const page = idx + 1;
        const flag = flagsBytes[idx] ?? 0;
        const tIdx = manifest.tantramIdx[idx] ?? 0;
        const cIdx = manifest.chapterIdx[idx] ?? 0;
        const sIdx = manifest.sourceIdx[idx] ?? 0;
        const tantram = manifest.tantrams[tIdx];
        const chapter = manifest.chapters[cIdx];
        const source = manifest.sources[sIdx];
        const chunkIndex = Math.floor(idx / manifest.chunkSize);
        const detail = chunkDetailMap.get(chunkIndex)?.get(idx) ?? null;

        return {
          id: formatVerseId(page),
          verseNumber: page,
          tamilVerseNumber: toTamilNumber(page),
          tantramNumber: tantram?.number ?? null,
          tantramTitle: tantram?.title ?? null,
          chapterNumber: chapter?.number ?? null,
          chapterTitle: chapter?.title ?? null,
          source: source?.id ?? null,
          firstLine: searchIndex?.firstLines[idx] ?? null,
          bookmarked: bookmarksSet.has(page),
          flags: {
            hasThirumuraiRef: Boolean(flag & FLAG_HAS_THIRUMURAI_REF),
            hasGrammarIssue: Boolean(flag & FLAG_HAS_GRAMMAR_ISSUE),
            hasVariantReadings: Boolean(flag & FLAG_HAS_VARIANT_READINGS),
            nonFourLine: Boolean(flag & FLAG_NON_FOUR_LINE),
            hasMissingFields: Boolean(flag & FLAG_HAS_MISSING_FIELDS),
          },
          grammarIssueCount: manifest.grammarCount[idx] ?? 0,
          ...(detail ? { details: detail } : {}),
        };
      });

      const payload = {
        exportedAt: new Date().toISOString(),
        work: manifest.work,
        datasetChecksum: manifest.checksum,
        filters,
        totalMatches: items.length,
        detailLevel: includeFullDetails ? 'full-chunk-audit' : 'manifest-summary',
        items,
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'thirumanthiram-audit.json';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      onNotify(
        `Exported ${items.length} audit ${items.length === 1 ? 'record' : 'records'}${
          includeFullDetails ? ' (full details)' : ' (manifest summary)'
        }.`,
        'info',
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? `Export failed: ${err.message}` : 'Export failed.',
        'error',
      );
    } finally {
      setExporting(false);
    }
  };

  const visibleIndices = matchedIndices.slice(0, visibleLimit);

  return (
    <dialog
      ref={dialogRef}
      id="tm-command-drawer"
      aria-labelledby="tm-drawer-title"
      className="tm-command-dialog"
    >
      <div
        className="tm-elevated flex max-h-[84dvh] flex-col overflow-hidden rounded-2xl shadow-2xl"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        {/* Header & Search input */}
        <div
          className="flex flex-col gap-3 border-b p-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 id="tm-drawer-title" className="text-sm font-semibold">
                தேடல் &amp; வடிகட்டி · Command Palette
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Tamil, Tanglish, <code className="font-mono">tm-XXXX</code>,{' '}
                <code className="font-mono">10.XX.YY</code>, or Arabic/Tamil numerals
              </p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close search drawer"
              className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors"
              style={{
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--text-secondary)' }}
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              value={filters.query}
              onChange={(e) => updateFilter('query', e.target.value)}
              placeholder="ஒன்றவன் · thirumanthiram · anbe · tm-0767 · 10.00.01 · ௧௧௫௫"
              aria-label="Search Thirumanthiram songs"
              className="h-11 w-full rounded-xl border pl-10 pr-4 text-sm"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          {/* Filter controls */}
          <div className="space-y-2.5">
            {/* Tantram 0..9 chips */}
            <div className="tm-chip-strip" role="group" aria-label="Filter by Tantram">
              <button
                type="button"
                onClick={() => updateFilter('tantram', null)}
                aria-pressed={filters.tantram === null}
                className="shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium"
                style={
                  filters.tantram === null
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
                All Tantrams
              </button>
              {manifest?.tantrams.map((t, idx) => {
                const active = filters.tantram === idx;
                return (
                  <button
                    key={t.number}
                    type="button"
                    onClick={() => updateFilter('tantram', active ? null : idx)}
                    aria-pressed={active}
                    className="shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums"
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
                    {t.number === 0 ? '0 · பாயிரம்' : `${t.number}`}
                  </button>
                );
              })}
            </div>

            {/* Chapter select + source chips */}
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="tm-chapter-filter" className="sr-only">
                Filter by chapter
              </label>
              <select
                id="tm-chapter-filter"
                value={filters.chapter ?? ''}
                onChange={(e) =>
                  updateFilter(
                    'chapter',
                    e.target.value === '' ? null : Number(e.target.value),
                  )
                }
                className="h-8 max-w-full rounded-lg border px-2.5 text-xs sm:max-w-xs"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="">All chapters ({availableChapters.length})</option>
                {availableChapters.map((ch) => {
                  const globalIdx = manifest?.chapters.indexOf(ch) ?? -1;
                  return (
                    <option key={`${ch.tantramIndex}-${ch.number}`} value={globalIdx}>
                      T{manifest?.tantrams[ch.tantramIndex]?.number ?? ch.tantramIndex} ·{' '}
                      {ch.number}. {ch.title ?? 'Untitled'} ({ch.verseCount})
                    </option>
                  );
                })}
              </select>

              {(['project_madurai', 'tamil_wikisource', 'shaivam_org'] as SourceId[]).map(
                (srcId) => {
                  const meta = manifest?.sources.find((s) => s.id === srcId);
                  const active = filters.source === srcId;
                  const note =
                    srcId === 'shaivam_org'
                      ? `0 primary verses; contributed ${meta?.refMatches ?? 0} thirumurai_ref entries`
                      : `${meta?.count ?? 0} verses`;
                  return (
                    <button
                      key={srcId}
                      type="button"
                      title={note}
                      aria-pressed={active}
                      onClick={() => updateFilter('source', active ? null : srcId)}
                      className="rounded-full border px-2.5 py-1 font-mono text-[11px]"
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
                      {srcId} ({meta?.count ?? 0})
                    </button>
                  );
                },
              )}
            </div>

            {/* Flag chips */}
            <div className="tm-chip-strip" role="group" aria-label="Audit and attribute filters">
              {(
                [
                  ['hasThirumuraiRef', 'Has 10.XX.YY ref'],
                  ['hasVariants', 'Has variants'],
                  ['nonFourLineOnly', 'Non-4-line'],
                  ['grammarOnly', 'Grammar / OCR flags'],
                  ['bookmarkedOnly', `Bookmarked (${bookmarks.length})`],
                ] as const
              ).map(([key, label]) => {
                const active = filters[key];
                const isGrammar = key === 'grammarOnly' || key === 'nonFourLineOnly';
                const accent = isGrammar
                  ? 'var(--status-grammar)'
                  : 'var(--accent-secondary)';
                const accentText = isGrammar
                  ? 'var(--status-grammar)'
                  : 'var(--accent-secondary-text)';
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateFilter(key, !active)}
                    className="shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium"
                    style={
                      active
                        ? {
                            borderColor: accent,
                            backgroundColor: `color-mix(in srgb, ${accent} 14%, transparent)`,
                            color: accentText,
                          }
                        : {
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Match count + actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--text-secondary)' }} aria-live="polite">
              {searchIndexLoading && filters.query.trim().length > 0
                ? 'Loading search index…'
                : `${matchedIndices.length.toLocaleString()} matches`}
              {activeFilterCount > 0 && ` · ${activeFilterCount} active filter${activeFilterCount === 1 ? '' : 's'}`}
            </span>

            <div className="flex items-center gap-2">
              {(activeFilterCount > 0 || filters.query.length > 0) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-full border px-2.5 py-1 text-xs font-medium"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Clear filters
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleExportAudit()}
                disabled={matchedIndices.length === 0 || exporting}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45"
                style={{
                  borderColor: 'var(--accent-primary)',
                  backgroundColor:
                    'color-mix(in srgb, var(--accent-primary) 12%, transparent)',
                  color: 'var(--accent-primary)',
                }}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{exporting ? 'Exporting…' : 'Export Audit JSON'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Results list (off-screen rows deferred via content-visibility: auto) */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {visibleIndices.length === 0 ? (
            <div
              className="py-10 text-center text-sm"
              style={{ color: 'var(--text-secondary)' }}
            >
              No matching verses found. Try a Tamil word, Tanglish term,{' '}
              <code className="font-mono">tm-0001</code>, or{' '}
              <code className="font-mono">10.00.01</code>.
            </div>
          ) : (
            <ul className="space-y-1.5" role="list">
              {visibleIndices.map((idx) => {
                const page = idx + 1;
                const flag = flagsBytes?.[idx] ?? 0;
                const tIdx = manifest?.tantramIdx[idx] ?? 0;
                const cIdx = manifest?.chapterIdx[idx] ?? 0;
                const tantram = manifest?.tantrams[tIdx];
                const chapter = manifest?.chapters[cIdx];
                const line = searchIndex?.firstLines[idx] ?? '';
                const hasGrammar = Boolean(flag & FLAG_HAS_GRAMMAR_ISSUE);
                const hasVariant = Boolean(flag & FLAG_HAS_VARIANT_READINGS);
                const hasRef = Boolean(flag & FLAG_HAS_THIRUMURAI_REF);
                const isBookmarked = bookmarksSet.has(page);

                return (
                  <li key={page} className="tm-drawer-row">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPage(page);
                        dialogRef.current?.close();
                      }}
                      className="flex w-full flex-col gap-1 rounded-xl border px-3.5 py-2.5 text-left transition-colors hover:opacity-95"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span
                            className="font-mono font-semibold tabular-nums"
                            style={{ color: 'var(--accent-primary)' }}
                          >
                            பாடல் {toTamilNumber(page)} · #{page}
                          </span>
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {tantram?.title ?? ''}
                            {chapter?.title ? ` · ${chapter.title}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-[10px]">
                          {isBookmarked && (
                            <span style={{ color: 'var(--accent-secondary-text)' }}>
                              saved
                            </span>
                          )}
                          {hasRef && (
                            <span style={{ color: 'var(--accent-secondary-text)' }}>
                              ref
                            </span>
                          )}
                          {hasVariant && (
                            <span style={{ color: 'var(--accent-primary)' }}>
                              var
                            </span>
                          )}
                          {hasGrammar && (
                            <span style={{ color: 'var(--status-grammar)' }}>
                              audit
                            </span>
                          )}
                        </div>
                      </div>
                      {line && (
                        <p
                          className="m-0 truncate text-sm"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {line}
                        </p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {matchedIndices.length > visibleLimit && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + PAGE_BATCH)}
                className="rounded-full border px-4 py-1.5 text-xs font-medium"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                Show more ({matchedIndices.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
