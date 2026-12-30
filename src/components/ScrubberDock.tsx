'use client';

import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fromTamilNumber, toTamilNumber } from '@/lib/tamil';
import {
  FLAG_HAS_GRAMMAR_ISSUE,
  FLAG_HAS_MISSING_FIELDS,
  type ManifestData,
  type ThemeId,
} from '@/lib/types';

interface ScrubberDockProps {
  page: number;
  totalVerses: number;
  manifest: ManifestData | null;
  flagsBytes: Uint8Array | null;
  bookmarks: number[];
  theme: ThemeId;
  onPageChange: (page: number) => void;
}

function getTantramLabel(manifest: ManifestData | null, page: number): string {
  if (!manifest) return '';
  const tIdx = manifest.tantramIdx[page - 1];
  if (tIdx === undefined) return '';
  const t = manifest.tantrams[tIdx];
  return t?.title ?? `தந்திரம் ${t?.number ?? tIdx}`;
}

export const ScrubberDock = memo(function ScrubberDock({
  page,
  totalVerses,
  manifest,
  flagsBytes,
  bookmarks,
  theme,
  onPageChange,
}: ScrubberDockProps) {
  const [jumpInput, setJumpInput] = useState('');
  const [jumpError, setJumpError] = useState('');
  const [hoverPage, setHoverPage] = useState<number | null>(null);
  const [hoverX, setHoverX] = useState(0);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const railRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Track exact container width for DPR-scaled canvas redraws
  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setCanvasWidth(Math.max(1, Math.floor(rect.width)));
    });
    observer.observe(el);
    setCanvasWidth(Math.max(1, Math.floor(el.clientWidth)));
    return () => observer.disconnect();
  }, []);

  // Event-driven <canvas> render (all 3,047 ticks in O(1) DOM nodes, zero rAF idle loop)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvasWidth <= 0) return;

    const cssHeight = 36;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(canvasWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    canvas.style.width = `${canvasWidth}px`;
    canvas.style.height = `${cssHeight}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvasWidth, cssHeight);

    const styles = getComputedStyle(document.documentElement);
    const accentPrimary = styles.getPropertyValue('--accent-primary').trim() || '#d4a853';
    const accentSecondary =
      styles.getPropertyValue('--accent-secondary').trim() || '#22d3ee';
    const statusGrammar = styles.getPropertyValue('--status-grammar').trim() || '#f59e0b';
    const textSecondary = styles.getPropertyValue('--text-secondary').trim() || '#9aa6bd';
    const hairline =
      styles.getPropertyValue('--border-hairline').trim() || 'rgba(255,255,255,0.12)';

    const padX = 6;
    const usableW = Math.max(1, canvasWidth - padX * 2);
    const midY = 21;
    const maxIdx = Math.max(1, totalVerses - 1);
    const xForPage = (p: number) => padX + ((p - 1) / maxIdx) * usableW;

    // Base instrument rail
    ctx.fillStyle = hairline;
    ctx.fillRect(padX, midY - 1, usableW, 2);

    // Subtle hollow-tick cadence for verses carrying missing_fields
    if (flagsBytes) {
      ctx.strokeStyle = textSecondary;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = 1;
      const step = Math.max(1, Math.floor(totalVerses / Math.max(40, usableW / 6)));
      for (let i = 0; i < totalVerses; i += step) {
        if ((flagsBytes[i]! & FLAG_HAS_MISSING_FIELDS) !== 0) {
          const x = Math.round(xForPage(i + 1)) + 0.5;
          ctx.strokeRect(x - 1, midY + 4, 2, 4);
        }
      }
      ctx.globalAlpha = 1;
    }

    // Active progress rail fill
    const activeX = xForPage(page);
    ctx.fillStyle = accentSecondary;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(padX, midY - 1.5, Math.max(0, activeX - padX), 3);
    ctx.globalAlpha = 1;

    // Tantram 0..9 boundary markers
    if (manifest) {
      ctx.strokeStyle = textSecondary;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      for (let i = 0; i < manifest.tantrams.length; i++) {
        const t = manifest.tantrams[i]!;
        const x = Math.round(xForPage(t.startVerse)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 11);
        ctx.lineTo(x, 29);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Amber ticks for grammar/OCR/non-4-line audit flags
    if (flagsBytes) {
      ctx.fillStyle = statusGrammar;
      for (let i = 0; i < totalVerses; i++) {
        if ((flagsBytes[i]! & FLAG_HAS_GRAMMAR_ISSUE) !== 0) {
          const x = Math.round(xForPage(i + 1));
          ctx.fillRect(x - 1, 13, 2, 11);
        }
      }
    }

    // Cyan dots for bookmarked verses
    if (bookmarks.length > 0) {
      ctx.fillStyle = accentSecondary;
      for (let i = 0; i < bookmarks.length; i++) {
        const bp = bookmarks[i]!;
        if (bp < 1 || bp > totalVerses) continue;
        const x = xForPage(bp);
        ctx.beginPath();
        ctx.arc(x, 7, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Hover preview hairline
    if (hoverPage !== null && hoverPage !== page) {
      const hx = Math.round(xForPage(hoverPage)) + 0.5;
      ctx.strokeStyle = textSecondary;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.moveTo(hx, 9);
      ctx.lineTo(hx, 30);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Active playhead indicator
    ctx.fillStyle = accentPrimary;
    ctx.fillRect(Math.round(activeX) - 1.5, 8, 3, 22);
    ctx.beginPath();
    ctx.arc(activeX, midY, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }, [bookmarks, canvasWidth, flagsBytes, hoverPage, manifest, page, theme, totalVerses]);

  const pageFromClientX = useCallback(
    (clientX: number): { targetPage: number; relX: number } => {
      const rect = railRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return { targetPage: page, relX: 0 };
      const padX = 6;
      const clampedX = Math.max(padX, Math.min(rect.width - padX, clientX - rect.left));
      const ratio = (clampedX - padX) / Math.max(1, rect.width - padX * 2);
      const targetPage = Math.max(
        1,
        Math.min(totalVerses, Math.round(ratio * (totalVerses - 1)) + 1),
      );
      return { targetPage, relX: clampedX };
    },
    [page, totalVerses],
  );

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    const { targetPage, relX } = pageFromClientX(event.clientX);
    setHoverPage(targetPage);
    setHoverX(relX);
    onPageChange(targetPage);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const { targetPage, relX } = pageFromClientX(event.clientX);
    setHoverPage(targetPage);
    setHoverX(relX);
    if (isDragging) {
      onPageChange(targetPage);
    }
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsDragging(false);
  };

  const handlePointerLeave = () => {
    if (!isDragging) setHoverPage(null);
  };

  const handleSliderKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = page + 1;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = page - 1;
    else if (event.key === 'PageUp') next = page + 25;
    else if (event.key === 'PageDown') next = page - 25;
    else if (event.key === 'Home') next = 1;
    else if (event.key === 'End') next = totalVerses;
    if (next !== null) {
      event.preventDefault();
      onPageChange(Math.max(1, Math.min(totalVerses, next)));
    }
  };

  const handleJumpSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = fromTamilNumber(jumpInput);
    if (parsed === null || parsed < 1 || parsed > totalVerses) {
      setJumpError(`Enter 1–${totalVerses} or ௧–${toTamilNumber(totalVerses)}`);
      return;
    }
    setJumpError('');
    setJumpInput('');
    onPageChange(parsed);
  };

  return (
    <footer className="sticky bottom-0 z-20 w-full px-3 pb-2.5 sm:px-5 sm:pb-3">
      <div className="tm-surface mx-auto flex w-full max-w-[1440px] flex-wrap items-center gap-2 rounded-2xl px-3 py-2 sm:flex-nowrap sm:gap-3 sm:px-4">
        {/* Previous button */}
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          aria-label="Previous song (Arrow Left)"
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
          }}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">முன்</span>
        </button>

        {/* Canvas timeline rail */}
        <div
          ref={railRef}
          role="slider"
          tabIndex={0}
          aria-label="Song timeline scrubber"
          aria-valuemin={1}
          aria-valuemax={totalVerses}
          aria-valuenow={page}
          aria-valuetext={`பாடல் ${toTamilNumber(page)}, #${page} of ${totalVerses}`}
          onKeyDown={handleSliderKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          className="tm-scrubber-track relative order-3 flex h-9 w-full min-w-[140px] flex-1 cursor-ew-resize items-center rounded-lg sm:order-none"
        >
          <canvas ref={canvasRef} className="block h-9 w-full" aria-hidden="true" />
          {hoverPage !== null && (
            <div
              className="tm-elevated pointer-events-none absolute bottom-11 z-30 -translate-x-1/2 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] shadow-lg"
              style={{
                left: `clamp(5rem, ${hoverX}px, calc(100% - 5rem))`,
              }}
            >
              <span
                className="font-semibold tabular-nums"
                style={{ color: 'var(--accent-primary)' }}
              >
                பாடல் {toTamilNumber(hoverPage)} · #{hoverPage}
              </span>
              {manifest && (
                <span
                  className="ml-1.5 hidden sm:inline"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {getTantramLabel(manifest, hoverPage)}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Direct jump input (Arabic or Tamil digits) */}
        <form
          onSubmit={handleJumpSubmit}
          className="relative flex shrink-0 items-center gap-1.5"
          aria-label="Jump directly to song number"
        >
          <label htmlFor="tm-jump-input" className="sr-only">
            Jump to song number (Arabic or Tamil digits)
          </label>
          <input
            id="tm-jump-input"
            type="text"
            inputMode="text"
            value={jumpInput}
            onChange={(e) => {
              setJumpInput(e.target.value);
              if (jumpError) setJumpError('');
            }}
            placeholder="1155 / ௧௧௫௫"
            aria-invalid={Boolean(jumpError)}
            className="h-9 w-28 rounded-full border px-3 font-mono text-xs tabular-nums sm:w-32"
            style={{
              borderColor: jumpError
                ? 'var(--status-grammar)'
                : 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          />
          {jumpError && (
            <span
              role="alert"
              className="tm-elevated absolute bottom-11 right-0 z-30 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] shadow-lg"
              style={{ color: 'var(--status-grammar)' }}
            >
              {jumpError}
            </span>
          )}
        </form>

        {/* Next button */}
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalVerses, page + 1))}
          disabled={page >= totalVerses}
          aria-label="Next song (Arrow Right)"
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
          }}
        >
          <span className="hidden sm:inline">அடுத்த</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </footer>
  );
});
