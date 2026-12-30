'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Columns2, GitCompare, Layers, Sparkles, X } from 'lucide-react';
import {
  CONCEPT_COLORS,
  CONCEPT_RULES,
  analyzeLineSyllables,
} from '@/lib/tamil-prosody';
import type {
  HonestyMode,
  InspectorMode,
  VerseViewModel,
} from '@/lib/universe-types';

interface BidirectionalInspectorProps {
  isOpen: boolean;
  mode: InspectorMode;
  honestyMode: HonestyMode;
  verse: VerseViewModel | null;
  isLoading: boolean;
  onModeChange: (mode: InspectorMode) => void;
  onClose: () => void;
  onJumpVerse: (verseNumber: number) => void;
  onHighlightTerm: (term: string | null) => void;
}

const JSON_KEY_ORDER = [
  'verse_number',
  'tantra',
  'adhikaram',
  'padal',
  'meaning',
  'tags',
  'links',
  'source_status',
  'missing_fields',
] as const;

export function BidirectionalInspector({
  isOpen,
  mode,
  honestyMode,
  verse,
  isLoading,
  onModeChange,
  onClose,
  onJumpVerse,
  onHighlightTerm,
}: BidirectionalInspectorProps) {
  const [selectedLine, setSelectedLine] = useState(0);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const safeLineIdx =
    verse?.padal && selectedLine < verse.padal.length ? selectedLine : 0;

  const syllables = useMemo(() => {
    const line = verse?.padal?.[safeLineIdx];
    return line ? analyzeLineSyllables(line) : [];
  }, [safeLineIdx, verse]);

  if (!isOpen) return null;

  const handleSelectKey = (key: string) => {
    setActiveKey(key);
    if (key.startsWith('padal[')) {
      const idx = Number.parseInt(key.slice(6, -1), 10);
      if (Number.isInteger(idx)) setSelectedLine(idx);
    }
    if (verse) onJumpVerse(verse.verse_number);
  };

  const renderLineWithChips = (line: string, lineIdx: number): ReactNode => {
    if (!verse) return line;
    const lineRules = CONCEPT_RULES.filter((r) => line.includes(r.term));
    if (lineRules.length === 0) return line;

    // Pick non-overlapping matches in left-to-right order
    const matches: Array<{ start: number; end: number; term: string; category: keyof typeof CONCEPT_COLORS }> = [];
    for (const rule of lineRules) {
      const idx = line.indexOf(rule.term);
      if (idx === -1) continue;
      const end = idx + rule.term.length;
      if (matches.some((m) => !(end <= m.start || idx >= m.end))) continue;
      matches.push({ start: idx, end, term: rule.term, category: rule.category });
    }
    matches.sort((a, b) => a.start - b.start);

    const out: ReactNode[] = [];
    let cursor = 0;
    for (const m of matches) {
      if (m.start > cursor) out.push(line.slice(cursor, m.start));
      const color = CONCEPT_COLORS[m.category];
      const nextTarget =
        verse.verified_terms.find((vt) => vt.term === m.term)?.linkedVerses.find(
          (vn) => vn !== verse.verse_number,
        ) ?? null;

      out.push(
        <button
          key={`${lineIdx}-${m.start}`}
          type="button"
          onMouseEnter={() => {
            setSelectedLine(lineIdx);
            setActiveKey(`padal[${lineIdx}]`);
            onHighlightTerm(m.term);
          }}
          onMouseLeave={() => onHighlightTerm(null)}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedLine(lineIdx);
            setActiveKey(`tags`);
            if (nextTarget !== null) onJumpVerse(nextTarget);
          }}
          title={
            nextTarget !== null
              ? `Root "${m.term}" (${m.category}) — click to jump to #${nextTarget}`
              : `Root "${m.term}" (${m.category})`
          }
          className="mx-0.5 inline-flex items-baseline rounded border px-1 text-[0.95em] font-medium transition-colors"
          style={{
            borderColor: `${color}80`,
            backgroundColor: `${color}20`,
            color: '#F4F6FB',
          }}
        >
          {line.slice(m.start, m.end)}
        </button>,
      );
      cursor = m.end;
    }
    if (cursor < line.length) out.push(line.slice(cursor));
    return out;
  };

  const renderGhostSlot = (field: string) => (
    <div
      key={`ghost-${field}`}
      onClick={() => handleSelectKey(field)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && handleSelectKey(field)}
      className="cursor-pointer rounded-lg border border-dashed px-2.5 py-1.5 font-mono text-[10px] transition-colors"
      style={{
        borderColor:
          activeKey === field
            ? '#F59E0B'
            : 'rgba(245, 158, 11, 0.45)',
        backgroundColor:
          activeKey === field
            ? 'rgba(245, 158, 11, 0.14)'
            : 'rgba(245, 158, 11, 0.05)',
        color: '#F59E0B',
      }}
    >
      ghost slot: {field} = null / absent
    </div>
  );

  const renderJsonRows = () => {
    if (!verse) return null;
    return (
      <div className="space-y-1 font-mono text-[11px] leading-relaxed">
        {JSON_KEY_ORDER.map((key) => {
          const val = verse.raw_json[key];
          const isNull = val === null || val === undefined;
          const isHighlighted =
            activeKey === key || (key === 'padal' && activeKey?.startsWith('padal['));
          const isDerived = verse.derived_keys.includes(key);

          return (
            <div
              key={key}
              role="button"
              tabIndex={0}
              onClick={() => handleSelectKey(key)}
              onKeyDown={(e) => e.key === 'Enter' && handleSelectKey(key)}
              onMouseEnter={() => setActiveKey(key)}
              className="cursor-pointer rounded-md border px-2.5 py-1.5 transition-colors"
              style={{
                borderColor: isHighlighted
                  ? '#22D3EE'
                  : isNull
                    ? 'rgba(245, 158, 11, 0.35)'
                    : 'rgba(255, 255, 255, 0.06)',
                borderStyle: isNull ? 'dashed' : 'solid',
                backgroundColor: isHighlighted
                  ? 'rgba(34, 211, 238, 0.10)'
                  : 'rgba(7, 11, 18, 0.65)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-[#D4AF37]">&quot;{key}&quot;</span>
                {isDerived && (
                  <span className="rounded bg-[#22D3EE]/15 px-1 text-[9px] text-[#22D3EE]">
                    derived
                  </span>
                )}
                {isNull && (
                  <span className="rounded bg-[#F59E0B]/15 px-1 text-[9px] text-[#F59E0B]">
                    null/absent
                  </span>
                )}
              </div>
              <pre className="mt-0.5 max-h-28 overflow-auto whitespace-pre-wrap break-words text-[10px] text-[#9AA6BD]">
                {JSON.stringify(val ?? null, null, 2)}
              </pre>
            </div>
          );
        })}
      </div>
    );
  };

  const missingDisplayKeys = verse
    ? JSON_KEY_ORDER.filter(
        (k) => verse.raw_json[k] === null || verse.raw_json[k] === undefined,
      )
    : [];

  return (
    <aside
      aria-label="Bidirectional Song to JSON Inspector"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-2xl flex-col border-l shadow-2xl backdrop-blur-2xl"
      style={{
        backgroundColor: 'rgba(7, 11, 18, 0.96)',
        borderColor: 'rgba(255, 255, 255, 0.12)',
      }}
    >
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
        style={{ borderColor: 'rgba(255, 255, 255, 0.1)' }}
      >
        <div>
          <h2 className="text-sm font-semibold text-[#F4F6FB]">
            Song &lt;-&gt; JSON Inspector
          </h2>
          {verse && (
            <p className="font-mono text-[11px] text-[#9AA6BD]">
              {verse.id} · #{verse.verse_number} ({verse.tamil_verse_number}) · T
              {verse.tantra} · {verse.adhikaram ?? '—'}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Mode Switcher: side | stacked | diff */}
          <div
            role="group"
            aria-label="Inspector layout mode"
            className="flex items-center rounded-full border p-0.5"
            style={{
              borderColor: 'rgba(255, 255, 255, 0.12)',
              backgroundColor: '#0D121E',
            }}
          >
            {(
              [
                ['side', 'Side', Columns2],
                ['stacked', 'Stack', Layers],
                ['diff', 'Diff', GitCompare],
              ] as const
            ).map(([m, label, Icon]) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onModeChange(m)}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium"
                  style={
                    active
                      ? {
                          backgroundColor: 'rgba(212, 175, 55, 0.2)',
                          color: '#D4AF37',
                        }
                      : { color: '#9AA6BD' }
                  }
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="flex h-8 w-8 items-center justify-center rounded-full border text-[#9AA6BD] hover:text-[#F4F6FB]"
            style={{ borderColor: 'rgba(255, 255, 255, 0.12)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {isLoading || !verse ? (
          <div className="py-12 text-center text-sm text-[#9AA6BD]">
            Loading verse payload…
          </div>
        ) : (
          <div className="space-y-4">
            {/* Kuril / Nedil Syllable Waveform Strip */}
            <div
              className="rounded-xl border p-3"
              style={{
                borderColor: 'rgba(34, 211, 238, 0.24)',
                backgroundColor: 'rgba(13, 18, 30, 0.8)',
              }}
            >
              <div className="mb-2 flex items-center justify-between gap-2 text-[10px] font-mono">
                <span className="text-[#22D3EE]">
                  SYLLABLE STRIP (padal[{safeLineIdx}]) — kuril / nedil / mey
                </span>
                <span className="rounded bg-[#22D3EE]/15 px-1.5 py-0.5 text-[#22D3EE]">
                  derived
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {syllables.map((s, idx) => {
                  const tint = CONCEPT_COLORS[s.category];
                  const minW =
                    s.weight === 'nedil'
                      ? '2.3rem'
                      : s.weight === 'mey'
                        ? '1.35rem'
                        : '1.7rem';
                  return (
                    <button
                      key={`${safeLineIdx}-${idx}`}
                      type="button"
                      onClick={() => setActiveKey(`padal[${safeLineIdx}]`)}
                      title={`${s.glyph} · ${s.weight} · ${s.category} (derived)`}
                      className="flex flex-col items-center justify-center rounded border px-1 py-1 text-[11px]"
                      style={{
                        minWidth: minW,
                        borderColor:
                          s.category === 'untagged'
                            ? 'rgba(255, 255, 255, 0.12)'
                            : `${tint}85`,
                        backgroundColor:
                          s.category === 'untagged'
                            ? 'rgba(7, 11, 18, 0.7)'
                            : `${tint}24`,
                        color: '#F4F6FB',
                      }}
                    >
                      <span>{s.glyph}</span>
                      <span className="font-mono text-[8px] opacity-70">
                        {s.weight === 'nedil' ? '—' : s.weight === 'mey' ? '·' : '◡'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Layout Mode 1: Side-by-Side (with horizontal bracket indicator) */}
            {mode === 'side' && (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="space-y-2.5">
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-[#9AA6BD]">
                    Kalivirutham Stave (click line to sync JSON)
                  </h3>
                  {verse.padal ? (
                    <div className="space-y-2">
                      {verse.padal.map((line, idx) => {
                        const active =
                          selectedLine === idx || activeKey === `padal[${idx}]`;
                        return (
                          <div
                            key={idx}
                            onClick={() => {
                              setSelectedLine(idx);
                              setActiveKey(`padal[${idx}]`);
                            }}
                            onMouseEnter={() => {
                              setSelectedLine(idx);
                              setActiveKey(`padal[${idx}]`);
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                setSelectedLine(idx);
                                setActiveKey(`padal[${idx}]`);
                              }
                            }}
                            className="relative cursor-pointer rounded-xl border p-2.5 text-sm leading-relaxed transition-colors"
                            style={{
                              borderColor: active
                                ? '#D4AF37'
                                : 'rgba(255, 255, 255, 0.09)',
                              backgroundColor: active
                                ? 'rgba(212, 175, 55, 0.10)'
                                : 'rgba(13, 18, 30, 0.6)',
                            }}
                          >
                            <div className="mb-1 font-mono text-[9px] text-[#D4AF37]">
                              padal[{idx}] ───┐
                            </div>
                            <p className="m-0 text-[#F4F6FB]">
                              {renderLineWithChips(line, idx)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    renderGhostSlot('padal')
                  )}

                  {/* Mirrored Ghost Slots */}
                  {missingDisplayKeys.length > 0 && (
                    <div className="space-y-1.5 pt-2">
                      <h4 className="font-mono text-[10px] uppercase text-[#F59E0B]">
                        Ghost Slots (missing / null)
                      </h4>
                      {missingDisplayKeys.map(renderGhostSlot)}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-[#9AA6BD]">
                    Structured JSON (verbatim nulls)
                  </h3>
                  {renderJsonRows()}
                </div>
              </div>
            )}

            {/* Layout Mode 2: Stacked Verse Card + Collapsible JSON */}
            {mode === 'stacked' && (
              <div className="space-y-3">
                <div
                  className="rounded-xl border p-4"
                  style={{
                    borderColor: 'rgba(212, 175, 55, 0.35)',
                    backgroundColor: 'rgba(13, 18, 30, 0.8)',
                  }}
                >
                  {verse.padal ? (
                    <div className="space-y-2.5 text-base leading-[1.95]">
                      {verse.padal.map((line, idx) => (
                        <p
                          key={idx}
                          onClick={() => {
                            setSelectedLine(idx);
                            setActiveKey(`padal[${idx}]`);
                          }}
                          className="m-0 cursor-pointer rounded px-1 hover:bg-white/5"
                        >
                          {renderLineWithChips(line, idx)}
                        </p>
                      ))}
                    </div>
                  ) : (
                    renderGhostSlot('padal')
                  )}
                </div>
                {missingDisplayKeys.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {missingDisplayKeys.map(renderGhostSlot)}
                  </div>
                )}
                <details
                  className="rounded-xl border p-3"
                  style={{ borderColor: 'rgba(255, 255, 255, 0.12)' }}
                >
                  <summary className="cursor-pointer font-mono text-xs text-[#22D3EE]">
                    Collapsible Raw JSON
                  </summary>
                  <div className="mt-3">{renderJsonRows()}</div>
                </details>
              </div>
            )}

            {/* Layout Mode 3: Diff / Provenance Ribbon */}
            {mode === 'diff' && (
              <div className="space-y-3 text-xs">
                <div
                  className="rounded-xl border p-3.5"
                  style={{
                    borderColor: 'rgba(34, 211, 238, 0.32)',
                    backgroundColor: 'rgba(13, 18, 30, 0.85)',
                  }}
                >
                  <div className="mb-2 font-mono text-[10px] uppercase text-[#22D3EE]">
                    Provenance Ribbon
                  </div>
                  <dl className="grid grid-cols-2 gap-2">
                    <div>
                      <dt className="text-[#9AA6BD]">source_status</dt>
                      <dd className="font-mono font-semibold text-[#D4AF37]">
                        {verse.source_status}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#9AA6BD]">source</dt>
                      <dd className="font-mono">{verse.source ?? 'null'}</dd>
                    </div>
                    <div>
                      <dt className="text-[#9AA6BD]">Global verse_number</dt>
                      <dd className="font-mono">#{verse.verse_number}</dd>
                    </div>
                    <div>
                      <dt className="text-[#9AA6BD]">Chapter verse shift</dt>
                      <dd className="font-mono">
                        {verse.chapter_verse_number ?? 'null (missing)'}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-xl border p-3" style={{ borderColor: 'rgba(255, 255, 255, 0.1)' }}>
                  <div className="mb-1.5 font-mono text-[10px] uppercase text-[#22D3EE]">
                    Verified Keys (source JSON)
                  </div>
                  <p className="font-mono text-[11px] text-[#9AA6BD]">
                    id, verse_number, tantram_number, chapter.title, lines, text,
                    source, source_ref, variant_readings, missing_fields
                  </p>
                </div>

                <div className="rounded-xl border p-3" style={{ borderColor: 'rgba(212, 175, 55, 0.3)' }}>
                  <div className="mb-1.5 font-mono text-[10px] uppercase text-[#D4AF37]">
                    Derived Runtime Keys (never saved to disk)
                  </div>
                  <p className="font-mono text-[11px] text-[#9AA6BD]">
                    {verse.derived_keys.join(', ')}
                  </p>
                </div>

                <div className="rounded-xl border border-dashed p-3" style={{ borderColor: 'rgba(245, 158, 11, 0.45)' }}>
                  <div className="mb-1.5 font-mono text-[10px] uppercase text-[#F59E0B]">
                    Null / Absent Keys ({verse.missing_fields.length})
                  </div>
                  <p className="font-mono text-[11px] text-[#F59E0B]">
                    {verse.missing_fields.join(', ') || 'none'}
                  </p>
                </div>
              </div>
            )}

            {/* Analogy Lenses — strictly isolated behind HonestyMode === 'analogy' */}
            {honestyMode === 'analogy' && verse.analogy_lenses.length > 0 && (
              <div
                className="space-y-2 rounded-xl border border-dashed p-3"
                style={{
                  borderColor: 'rgba(245, 158, 11, 0.5)',
                  backgroundColor: 'rgba(245, 158, 11, 0.06)',
                }}
              >
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#F59E0B]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Analogy / Poetic Metaphor Layer</span>
                </div>
                {verse.analogy_lenses.map((lens) => (
                  <div key={lens.id} className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#F4F6FB]">
                        {lens.title}
                      </span>
                      <span className="rounded bg-[#F59E0B]/20 px-1.5 py-0.5 font-mono text-[9px] text-[#F59E0B]">
                        {lens.badge}
                      </span>
                    </div>
                    <p className="m-0 leading-relaxed text-[#9AA6BD]">
                      {lens.description}
                    </p>
                    <p className="m-0 font-mono text-[9px] text-[#F59E0B]/80">
                      {lens.sourceNote}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
