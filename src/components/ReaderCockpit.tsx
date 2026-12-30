'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  loadManifest,
  loadSearchIndex,
  loadVerseByPage,
} from '@/lib/data-client';
import {
  DEFAULT_PREFS,
  loadBookmarks,
  loadPreferences,
  saveBookmarks,
  savePreferences,
} from '@/lib/storage';
import { formatVerseId, fromTamilNumber, toTamilNumber } from '@/lib/tamil';
import type {
  FontScale,
  InitialVersePayload,
  LineSpacing,
  ManifestData,
  MobileTab,
  ReaderPreferences,
  SearchIndexData,
  ThemeId,
  VerseRecord,
} from '@/lib/types';
import { CommandDrawer } from './CommandDrawer';
import { ErrorBoundary } from './ErrorBoundary';
import { ScrubberDock } from './ScrubberDock';
import { SplitFolioStage } from './SplitFolioStage';
import { TopCommandBar } from './TopCommandBar';

interface ReaderCockpitProps {
  initialPayload: InitialVersePayload;
}

interface ToastState {
  message: string;
  kind: 'info' | 'error';
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function ReaderCockpit({ initialPayload }: ReaderCockpitProps) {
  const totalVerses = initialPayload.totalVerses;

  const [prefs, setPrefs] = useState<ReaderPreferences>(DEFAULT_PREFS);
  const [hydrated, setHydrated] = useState(false);
  const [page, setPage] = useState(initialPayload.verse.verseNumber);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [mobileTab, setMobileTab] = useState<MobileTab>('verse');

  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [searchIndex, setSearchIndex] = useState<SearchIndexData | null>(null);
  const [searchIndexLoading, setSearchIndexLoading] = useState(false);

  const [verse, setVerse] = useState<VerseRecord | null>(initialPayload.verse);
  const verseNumberRef = useRef<number | null>(initialPayload.verse.verseNumber);
  const [verseError, setVerseError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const isLoadingVerse = verseError === null && verse?.verseNumber !== page;

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [speechAvailable, setSpeechAvailable] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const drawerOpenerRef = useRef<HTMLButtonElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string, kind: 'info' | 'error') => {
    setToast({ message, kind });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (kind === 'info') {
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3200);
    }
  }, []);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  // Hydrate persisted preferences, bookmarks, and ?page=<n> deep link once after mount
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const savedPrefs = loadPreferences(totalVerses);
      const savedBookmarks = loadBookmarks(totalVerses);
      setPrefs(savedPrefs);
      setBookmarks(savedBookmarks);

      const params = new URLSearchParams(window.location.search);
      const urlPageRaw = params.get('page');
      const urlPage = urlPageRaw !== null ? fromTamilNumber(urlPageRaw) : null;
      if (urlPage !== null && urlPage >= 1 && urlPage <= totalVerses) {
        setPage(urlPage);
      } else if (savedPrefs.lastPage >= 1 && savedPrefs.lastPage <= totalVerses) {
        setPage(savedPrefs.lastPage);
      }
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, [totalVerses]);

  // Apply theme, font scale, and line spacing to <html> & persist prefs + lastPage
  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    root.setAttribute('data-theme', prefs.theme);
    root.setAttribute('data-font-scale', prefs.fontScale);
    root.setAttribute('data-line-spacing', prefs.lineSpacing);
    savePreferences({ ...prefs, lastPage: page });
  }, [hydrated, page, prefs]);

  useEffect(() => {
    if (!hydrated) return;
    saveBookmarks(bookmarks);
  }, [bookmarks, hydrated]);

  // Synchronize ?page=<n> in address bar without triggering navigation
  useEffect(() => {
    if (!hydrated) return;
    const url = new URL(window.location.href);
    url.searchParams.set('page', String(page));
    window.history.replaceState(null, '', url.toString());
  }, [hydrated, page]);

  // Load compact manifest eagerly; lazy-prefetch search index when browser is idle
  useEffect(() => {
    let active = true;
    loadManifest()
      .then((data) => {
        if (active) setManifest(data);
      })
      .catch((err) => {
        if (active) {
          notify(
            err instanceof Error ? err.message : 'Failed to load manifest.',
            'error',
          );
        }
      });

    const idleHandle =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(
            () => {
              void loadSearchIndex()
                .then((idx) => {
                  if (active) setSearchIndex(idx);
                })
                .catch(() => {
                  // Deferred — drawer retry handles error
                });
            },
            { timeout: 2500 },
          )
        : window.setTimeout(() => {
            void loadSearchIndex()
              .then((idx) => {
                if (active) setSearchIndex(idx);
              })
              .catch(() => {});
          }, 1500);

    return () => {
      active = false;
      if (typeof window.cancelIdleCallback === 'function' && typeof window.requestIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      } else {
        window.clearTimeout(idleHandle);
      }
    };
  }, [notify]);

  const ensureSearchIndex = useCallback(() => {
    if (searchIndex || searchIndexLoading) return;
    setSearchIndexLoading(true);
    loadSearchIndex()
      .then((data) => setSearchIndex(data))
      .catch((err) => {
        notify(
          err instanceof Error ? `Search index error: ${err.message}` : 'Search index unavailable.',
          'error',
        );
      })
      .finally(() => setSearchIndexLoading(false));
  }, [notify, searchIndex, searchIndexLoading]);

  // Load verse chunk on page change (initial verse 1 already rendered at 0ms from RSC)
  useEffect(() => {
    if (verseNumberRef.current === page && retryToken === 0) {
      return;
    }

    let cancelled = false;
    const chunkSize = manifest?.chunkSize ?? 25;
    const chunkCount = manifest?.chunkCount ?? Math.ceil(totalVerses / chunkSize);

    loadVerseByPage(page, chunkSize, chunkCount)
      .then((loaded) => {
        if (!cancelled) {
          verseNumberRef.current = loaded.verseNumber;
          setVerseError(null);
          setVerse(loaded);
          if (retryToken !== 0) setRetryToken(0);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setVerseError(
            err instanceof Error ? err.message : 'Unable to load verse chunk.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [manifest, page, retryToken, totalVerses]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const checkVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      const hasTamil = voices.some((v) => v.lang.toLowerCase().startsWith('ta'));
      setSpeechAvailable(hasTamil);
    };
    checkVoices();
    window.speechSynthesis.addEventListener('voiceschanged', checkVoices);
    window.addEventListener('pagehide', stopSpeech);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', checkVoices);
      window.removeEventListener('pagehide', stopSpeech);
      window.speechSynthesis.cancel();
    };
  }, [stopSpeech]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const goToPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.min(totalVerses, nextPage));
      if (clamped === page) return;
      stopSpeech();
      setVerseError(null);
      setDirection(clamped > page ? 'next' : 'prev');
      setPage(clamped);
    },
    [page, stopSpeech, totalVerses],
  );

  // Global keyboard shortcuts (ArrowLeft/ArrowRight navigation, Ctrl+K / Cmd+K drawer)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (isDrawerOpen) {
          setIsDrawerOpen(false);
        } else {
          drawerOpenerRef.current =
            document.activeElement instanceof HTMLButtonElement
              ? document.activeElement
              : null;
          ensureSearchIndex();
          setIsDrawerOpen(true);
        }
        return;
      }

      if (isDrawerOpen || isEditableElement(event.target)) return;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToPage(page - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToPage(page + 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ensureSearchIndex, goToPage, isDrawerOpen, page]);

  const flagsBytes = useMemo(
    () => (manifest ? new Uint8Array(manifest.flags) : null),
    [manifest],
  );

  const activeTantram =
    verse && manifest ? manifest.tantrams[verse.tantramIdx] : undefined;
  const activeChapter =
    verse && manifest ? manifest.chapters[verse.chapterIdx] : undefined;

  const tantramNumber = activeTantram?.number ?? initialPayload.tantramNumber;
  const tantramTitle =
    activeTantram?.title ??
    (verse?.verseNumber === initialPayload.verse.verseNumber
      ? initialPayload.tantramTitle
      : null);
  const chapterNumber = activeChapter?.number ?? null;
  const chapterTitle =
    activeChapter?.title ??
    (verse?.verseNumber === initialPayload.verse.verseNumber
      ? initialPayload.chapterTitle
      : null);

  const isBookmarked = bookmarks.includes(page);

  const handleToggleBookmark = useCallback(() => {
    setBookmarks((prev) =>
      prev.includes(page)
        ? prev.filter((p) => p !== page)
        : [...prev, page].sort((a, b) => a - b),
    );
  }, [page]);

  const handleThemeChange = useCallback((theme: ThemeId) => {
    setPrefs((prev) => ({ ...prev, theme }));
  }, []);

  const handleFontScaleChange = useCallback((fontScale: FontScale) => {
    setPrefs((prev) => ({ ...prev, fontScale }));
  }, []);

  const handleLineSpacingChange = useCallback((lineSpacing: LineSpacing) => {
    setPrefs((prev) => ({ ...prev, lineSpacing }));
  }, []);

  const handleToggleGrammar = useCallback(() => {
    setPrefs((prev) => ({ ...prev, showGrammar: !prev.showGrammar }));
  }, []);

  const handleToggleMeta = useCallback(() => {
    setPrefs((prev) => ({ ...prev, showMeta: !prev.showMeta }));
  }, []);

  const handleToggleSpeech = useCallback(() => {
    if (isSpeaking) {
      stopSpeech();
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      notify('Speech synthesis is unavailable in this browser.', 'error');
      return;
    }
    if (!verse || verse.lines.length === 0) return;

    const voices = window.speechSynthesis.getVoices();
    const tamilVoice =
      voices.find((v) => v.lang.toLowerCase() === 'ta-in') ??
      voices.find((v) => v.lang.toLowerCase().startsWith('ta'));

    if (!tamilVoice) {
      notify(
        'No Tamil (ta-IN) speech voice is installed on this device.',
        'error',
      );
      return;
    }

    const utterance = new SpeechSynthesisUtterance(verse.lines.join('\n'));
    utterance.voice = tamilVoice;
    utterance.lang = 'ta-IN';
    utterance.rate = 0.88;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => {
      setIsSpeaking(false);
      notify('Tamil audio playback interrupted.', 'error');
    };
    setIsSpeaking(true);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, [isSpeaking, notify, stopSpeech, verse]);

  const handleCopyVerse = useCallback(async () => {
    if (!verse) return;
    const header = `திருமந்திரம் · பாடல் ${verse.tamilVerseNumber} / #${verse.verseNumber} (${formatVerseId(verse.verseNumber)})`;
    const subHeader = [tantramTitle, chapterTitle].filter(Boolean).join(' · ');
    const attributionParts = [
      `ஆதாரம்: ${verse.source} (${verse.sourceRef})`,
      verse.thirumuraiRef ? `திருமுறை: ${verse.thirumuraiRef}` : null,
    ].filter(Boolean);
    const formatted = [
      header,
      subHeader,
      '',
      ...verse.lines,
      '',
      attributionParts.join(' | '),
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(formatted);
      } else {
        const ta = document.createElement('textarea');
        ta.value = formatted;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setCopied(true);
      notify(`Copied பாடல் ${toTamilNumber(verse.verseNumber)} · #${verse.verseNumber}`, 'info');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Clipboard access blocked. Select text manually to copy.', 'error');
    }
  }, [chapterTitle, notify, tantramTitle, verse]);

  const handleOpenDrawer = useCallback(() => {
    drawerOpenerRef.current =
      document.activeElement instanceof HTMLButtonElement
        ? document.activeElement
        : null;
    ensureSearchIndex();
    setIsDrawerOpen(true);
  }, [ensureSearchIndex]);

  const handleCloseDrawer = useCallback(() => {
    setIsDrawerOpen(false);
  }, []);

  const handleRetryVerse = useCallback(() => {
    setVerseError(null);
    setRetryToken((prev) => prev + 1);
  }, []);

  const handleResetToStart = useCallback(() => {
    setVerseError(null);
    goToPage(1);
  }, [goToPage]);

  return (
    <div className="relative z-10 flex min-h-dvh flex-col">
      <TopCommandBar
        page={page}
        totalVerses={totalVerses}
        tantramTitle={tantramTitle}
        chapterTitle={chapterTitle}
        thirumuraiRef={verse?.thirumuraiRef ?? null}
        theme={prefs.theme}
        fontScale={prefs.fontScale}
        lineSpacing={prefs.lineSpacing}
        showGrammar={prefs.showGrammar}
        isBookmarked={isBookmarked}
        grammarIssueCount={verse?.missingGrammar.length ?? 0}
        isSpeaking={isSpeaking}
        speechAvailable={speechAvailable}
        onThemeChange={handleThemeChange}
        onFontScaleChange={handleFontScaleChange}
        onLineSpacingChange={handleLineSpacingChange}
        onToggleBookmark={handleToggleBookmark}
        onToggleGrammar={handleToggleGrammar}
        onToggleSpeech={handleToggleSpeech}
        onOpenDrawer={handleOpenDrawer}
      />

      <main className="flex flex-1 flex-col justify-center">
        <ErrorBoundary onResetToStart={handleResetToStart}>
          <SplitFolioStage
            verse={verse}
            tantramNumber={tantramNumber}
            tantramTitle={tantramTitle}
            chapterNumber={chapterNumber}
            chapterTitle={chapterTitle}
            direction={direction}
            showGrammar={prefs.showGrammar}
            showMeta={prefs.showMeta}
            mobileTab={mobileTab}
            isLoading={isLoadingVerse}
            error={verseError}
            copied={copied}
            onMobileTabChange={setMobileTab}
            onToggleMeta={handleToggleMeta}
            onToggleGrammar={handleToggleGrammar}
            onCopyVerse={() => void handleCopyVerse()}
            onRetry={handleRetryVerse}
          />
        </ErrorBoundary>
      </main>

      <ScrubberDock
        page={page}
        totalVerses={totalVerses}
        manifest={manifest}
        flagsBytes={flagsBytes}
        bookmarks={bookmarks}
        theme={prefs.theme}
        onPageChange={goToPage}
      />

      <CommandDrawer
        isOpen={isDrawerOpen}
        manifest={manifest}
        flagsBytes={flagsBytes}
        searchIndex={searchIndex}
        searchIndexLoading={searchIndexLoading}
        bookmarks={bookmarks}
        openerRef={drawerOpenerRef}
        onClose={handleCloseDrawer}
        onSelectPage={goToPage}
        onNotify={notify}
      />

      {/* Feedback toast (info auto-dismisses; errors remain visible until dismissed) */}
      {toast && (
        <div
          role={toast.kind === 'error' ? 'alert' : 'status'}
          aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}
          className="tm-toast-in tm-elevated fixed bottom-20 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2.5 rounded-full px-4 py-2 text-xs font-medium shadow-2xl"
          style={{
            borderColor:
              toast.kind === 'error'
                ? 'var(--status-grammar)'
                : 'var(--accent-secondary)',
            color:
              toast.kind === 'error'
                ? 'var(--status-grammar)'
                : 'var(--text-primary)',
          }}
        >
          <span>{toast.message}</span>
          {toast.kind === 'error' && (
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss alert"
              className="rounded-full p-0.5 opacity-80 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
