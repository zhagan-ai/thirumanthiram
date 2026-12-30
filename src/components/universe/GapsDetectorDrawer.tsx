'use client';

import { AlertTriangle, X } from 'lucide-react';
import type { BootIndex } from '@/lib/universe-types';

interface GapsDetectorDrawerProps {
  isOpen: boolean;
  bootIndex: BootIndex;
  onClose: () => void;
  onJumpVerse: (verseNumber: number) => void;
}

export function GapsDetectorDrawer({
  isOpen,
  bootIndex,
  onClose,
  onJumpVerse,
}: GapsDetectorDrawerProps) {
  if (!isOpen) return null;
  const { coverage } = bootIndex;

  return (
    <aside
      aria-label="Missing-Ideas and Gaps Detector"
      className="fixed inset-y-0 left-0 z-40 flex w-full max-w-md flex-col border-r shadow-2xl backdrop-blur-2xl"
      style={{
        backgroundColor: 'rgba(7, 11, 18, 0.96)',
        borderColor: 'rgba(245, 158, 11, 0.25)',
      }}
    >
      <div
        className="flex items-center justify-between border-b px-4 py-3"
        style={{ borderColor: 'rgba(255, 255, 255, 0.1)' }}
      >
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[#F4F6FB]">
              Missing-Ideas &amp; Gaps Detector
            </h2>
            <p className="font-mono text-[10px] text-[#9AA6BD]">
              Read-only scan across #{coverage.min_verse}–#{coverage.max_verse}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close gaps drawer"
          className="flex h-8 w-8 items-center justify-center rounded-full border text-[#9AA6BD] hover:text-[#F4F6FB]"
          style={{ borderColor: 'rgba(255, 255, 255, 0.12)' }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <StatBox
            label="missing_slot"
            value={coverage.missing_slot_numbers.length}
            note="Absent integers in range"
            color="#F59E0B"
          />
          <StatBox
            label="partial_fields"
            value={coverage.partial_field_count}
            note="Null optional source keys"
            color="#F59E0B"
          />
          <StatBox
            label="complete"
            value={coverage.complete_count}
            note="Zero missing source tags"
            color="#22D3EE"
          />
          <StatBox
            label="unassigned_agama"
            value={coverage.unassigned_agama_tantras.length}
            note={`Tantras ${coverage.unassigned_agama_tantras.join(', ')}`}
            color="#D4AF37"
          />
        </div>

        {/* Absent schema keys */}
        <section
          className="rounded-xl border border-dashed p-3"
          style={{
            borderColor: 'rgba(245, 158, 11, 0.4)',
            backgroundColor: 'rgba(245, 158, 11, 0.06)',
          }}
        >
          <h3 className="font-mono text-[10px] uppercase text-[#F59E0B]">
            Absent Keys in Source JSON
          </h3>
          <p className="mt-1 text-[#9AA6BD]">
            Never fabricated or written back to disk; rendered as dashed ghost
            slots in the inspector:
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px]">
            {coverage.absent_schema_keys.map((k) => (
              <span
                key={k}
                className="rounded border border-dashed px-2 py-0.5 text-[#F59E0B]"
                style={{ borderColor: 'rgba(245, 158, 11, 0.45)' }}
              >
                {k}
              </span>
            ))}
          </div>
        </section>

        {/* Audit cues */}
        <section
          className="rounded-xl border p-3"
          style={{
            borderColor: 'rgba(255, 255, 255, 0.1)',
            backgroundColor: 'rgba(13, 18, 30, 0.72)',
          }}
        >
          <h3 className="font-mono text-[10px] uppercase text-[#9AA6BD]">
            Digitization &amp; Prosody Audit Cues
          </h3>
          <ul className="mt-2 space-y-1.5 font-mono text-[11px]">
            <li className="flex justify-between">
              <span className="text-[#9AA6BD]">non-four-line verses</span>
              <span className="text-[#F59E0B]">{coverage.non_four_line_count}</span>
            </li>
            <li className="flex justify-between">
              <span className="text-[#9AA6BD]">ocr-latin artifacts</span>
              <span className="text-[#F59E0B]">{coverage.ocr_latin_count}</span>
            </li>
            <li className="flex justify-between">
              <span className="text-[#9AA6BD]">missing-vallinam cues</span>
              <span className="text-[#F59E0B]">{coverage.missing_vallinam_count}</span>
            </li>
          </ul>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[270, 491, 634, 767, 800, 903, 1378].map((vn) => (
              <button
                key={vn}
                type="button"
                onClick={() => onJumpVerse(vn)}
                className="rounded-full border px-2.5 py-0.5 font-mono text-[10px] text-[#D4AF37] hover:bg-[#D4AF37]/15"
                style={{ borderColor: 'rgba(212, 175, 55, 0.45)' }}
              >
                Inspect #{vn}
              </button>
            ))}
          </div>
        </section>

        {/* Partial fields sample jump chips */}
        <section>
          <h3 className="mb-2 font-mono text-[10px] uppercase text-[#9AA6BD]">
            Sample partial_fields Void Rings ({coverage.partial_samples.length})
          </h3>
          <div className="flex flex-wrap gap-1">
            {coverage.partial_samples.slice(0, 36).map((vn) => (
              <button
                key={vn}
                type="button"
                onClick={() => onJumpVerse(vn)}
                className="rounded border border-dashed px-2 py-0.5 font-mono text-[10px] text-[#9AA6BD] hover:border-[#F59E0B] hover:text-[#F59E0B]"
                style={{ borderColor: 'rgba(245, 158, 11, 0.35)' }}
              >
                #{vn}
              </button>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
}

function StatBox({
  label,
  value,
  note,
  color,
}: {
  label: string;
  value: number;
  note: string;
  color: string;
}) {
  return (
    <div
      className="rounded-xl border p-3"
      style={{
        borderColor: 'rgba(255, 255, 255, 0.09)',
        backgroundColor: 'rgba(13, 18, 30, 0.78)',
      }}
    >
      <div className="font-mono text-[10px] text-[#9AA6BD]">{label}</div>
      <div className="mt-0.5 font-mono text-lg font-semibold" style={{ color }}>
        {value.toLocaleString()}
      </div>
      <div className="text-[10px] text-[#9AA6BD]">{note}</div>
    </div>
  );
}
