'use client';

import { useMemo, useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import type { BootIndex } from '@/lib/universe-types';

interface AccessibleVerseTableProps {
  bootIndex: BootIndex;
  tantraFilter: number | null;
  selectedVerse: number;
  onSelectVerse: (verseNumber: number) => void;
}

type SortKey = 'verse_number' | 'tantra' | 'record_type';

const PAGE_SIZE = 60;

export function AccessibleVerseTable({
  bootIndex,
  tantraFilter,
  selectedVerse,
  onSelectVerse,
}: AccessibleVerseTableProps) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('verse_number');
  const [asc, setAsc] = useState(true);
  const [pageIdx, setPageIdx] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = bootIndex.nodes.filter((n) => {
      if (tantraFilter !== null && n.tantra !== tantraFilter) return false;
      if (!q) return true;
      return (
        n.id.includes(q) ||
        String(n.verse_number).includes(q) ||
        (n.adhikaram ?? '').toLowerCase().includes(q) ||
        n.first_line.toLowerCase().includes(q) ||
        n.agama.toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === bv) return a.verse_number - b.verse_number;
      const cmp = av < bv ? -1 : 1;
      return asc ? cmp : -cmp;
    });
    return list;
  }, [asc, bootIndex.nodes, query, sortKey, tantraFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(pageIdx, pageCount - 1);
  const rows = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setAsc((prev) => !prev);
    else {
      setSortKey(key);
      setAsc(true);
    }
  };

  return (
    <section
      aria-label="Accessible 2D verse table"
      className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 px-4 py-4 text-[#F4F6FB]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-base font-semibold">
            2D Accessible Verse Index ({filtered.length.toLocaleString()} rows)
          </h1>
          <p className="text-xs text-[#9AA6BD]">
            Keyboard-navigable table alternative for all 3D graph views.
          </p>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPageIdx(0);
          }}
          placeholder="Filter by #270, tm-0491, adhikaram, or Agama…"
          aria-label="Filter accessible verse table"
          className="h-9 w-72 max-w-full rounded-lg border px-3 text-xs text-[#F4F6FB]"
          style={{
            borderColor: 'rgba(255, 255, 255, 0.14)',
            backgroundColor: '#0D121E',
          }}
        />
      </div>

      <div
        className="overflow-x-auto rounded-xl border"
        style={{
          borderColor: 'rgba(255, 255, 255, 0.1)',
          backgroundColor: 'rgba(13, 18, 30, 0.72)',
        }}
      >
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr
              className="border-b font-mono text-[11px] uppercase text-[#9AA6BD]"
              style={{ borderColor: 'rgba(255, 255, 255, 0.1)' }}
            >
              <th className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggleSort('verse_number')}
                  className="inline-flex items-center gap-1 hover:text-[#F4F6FB]"
                >
                  Verse <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggleSort('tantra')}
                  className="inline-flex items-center gap-1 hover:text-[#F4F6FB]"
                >
                  Tantra <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="px-3 py-2.5">Adhikaram</th>
              <th className="px-3 py-2.5">First Line</th>
              <th className="px-3 py-2.5">Agama Overlay</th>
              <th className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggleSort('record_type')}
                  className="inline-flex items-center gap-1 hover:text-[#F4F6FB]"
                >
                  Status <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="px-3 py-2.5">Missing</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((n) => {
              const selected = n.verse_number === selectedVerse;
              return (
                <tr
                  key={n.id}
                  className="border-b transition-colors hover:bg-white/5"
                  style={{
                    borderColor: 'rgba(255, 255, 255, 0.06)',
                    backgroundColor: selected
                      ? 'rgba(212, 175, 55, 0.10)'
                      : undefined,
                  }}
                >
                  <td className="px-3 py-2 font-mono">
                    <button
                      type="button"
                      onClick={() => onSelectVerse(n.verse_number)}
                      className="font-semibold text-[#D4AF37] underline-offset-2 hover:underline"
                    >
                      #{n.verse_number} ({n.tamil_verse_number})
                    </button>
                  </td>
                  <td className="px-3 py-2 font-mono text-[#9AA6BD]">
                    T{n.tantra}
                  </td>
                  <td className="px-3 py-2">{n.adhikaram ?? '—'}</td>
                  <td className="max-w-xs truncate px-3 py-2 text-[#9AA6BD]">
                    {n.first_line || '—'}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[#9AA6BD]">
                    {n.agama}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    <span
                      style={{
                        color:
                          n.record_type === 'complete' ? '#22D3EE' : '#F59E0B',
                      }}
                    >
                      {n.record_type}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono text-[10px] text-[#9AA6BD]">
                    {n.missing_fields.join(', ') || '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-[#9AA6BD]">
        <span>
          Page {safePage + 1} / {pageCount}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
            className="rounded-lg border px-3 py-1 disabled:opacity-40"
            style={{ borderColor: 'rgba(255, 255, 255, 0.14)' }}
          >
            Prev
          </button>
          <button
            type="button"
            disabled={safePage >= pageCount - 1}
            onClick={() => setPageIdx((p) => Math.min(pageCount - 1, p + 1))}
            className="rounded-lg border px-3 py-1 disabled:opacity-40"
            style={{ borderColor: 'rgba(255, 255, 255, 0.14)' }}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
