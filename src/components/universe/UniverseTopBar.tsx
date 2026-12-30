'use client';

import Link from 'next/link';
import {
  AlertCircle,
  BookOpen,
  Box,
  Braces,
  Dna,
  Eye,
  Orbit,
  ShieldCheck,
  Sparkles,
  Table2,
} from 'lucide-react';
import type {
  DataSourceOrigin,
  HonestyMode,
  MenuView,
} from '@/lib/universe-types';

interface UniverseTopBarProps {
  activeView: MenuView;
  dataOrigin: DataSourceOrigin;
  honestyMode: HonestyMode;
  showTable: boolean;
  inspectorOpen: boolean;
  gapsOpen: boolean;
  gapCount: number;
  onHonestyChange: (mode: HonestyMode) => void;
  onToggleTable: () => void;
  onToggleInspector: () => void;
  onToggleGaps: () => void;
}

const MENU_ITEMS: ReadonlyArray<{
  id: MenuView;
  href: string;
  label: string;
  short: string;
  Icon: typeof Orbit;
}> = [
  { id: 'galaxy', href: '/galaxy/', label: 'Spiral Galaxy', short: 'Galaxy', Icon: Orbit },
  { id: 'helix', href: '/helix/', label: 'Mantra Helix', short: 'Helix', Icon: Dna },
  { id: 'veil', href: '/veil/', label: 'Twilight Veil', short: 'Veil', Icon: Eye },
  { id: 'cube', href: '/cube/', label: 'Projection Cube', short: 'Cube', Icon: Box },
];

export function UniverseTopBar({
  activeView,
  dataOrigin,
  honestyMode,
  showTable,
  inspectorOpen,
  gapsOpen,
  gapCount,
  onHonestyChange,
  onToggleTable,
  onToggleInspector,
  onToggleGaps,
}: UniverseTopBarProps) {
  return (
    <header
      className="sticky top-0 z-30 border-b px-3 py-2 backdrop-blur-xl sm:px-4"
      style={{
        backgroundColor: 'rgba(7, 11, 18, 0.88)',
        borderColor: 'rgba(255, 255, 255, 0.1)',
      }}
    >
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-2">
        {/* Left: Brand + persistent data source pill */}
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/galaxy/"
            className="flex items-center gap-2 rounded-lg focus-visible:outline-2"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-sm font-bold"
              style={{
                borderColor: 'rgba(212, 175, 55, 0.55)',
                backgroundColor: 'rgba(212, 175, 55, 0.12)',
                color: '#D4AF37',
              }}
            >
              தி
            </span>
            <div className="hidden leading-tight sm:block">
              <div className="text-xs font-semibold tracking-tight text-[#F4F6FB]">
                திருமந்திரம்
              </div>
              <div className="font-mono text-[10px] text-[#9AA6BD]">
                Universe Explorer
              </div>
            </div>
          </Link>

          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium"
            style={
              dataOrigin === 'live'
                ? {
                    borderColor: 'rgba(34, 211, 238, 0.42)',
                    backgroundColor: 'rgba(34, 211, 238, 0.1)',
                    color: '#22D3EE',
                  }
                : {
                    borderColor: 'rgba(245, 158, 11, 0.55)',
                    backgroundColor: 'rgba(245, 158, 11, 0.14)',
                    color: '#F59E0B',
                  }
            }
            role="status"
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: dataOrigin === 'live' ? '#22D3EE' : '#F59E0B',
              }}
            />
            {dataOrigin === 'live' ? 'Live Workspace JSON' : 'Fallback Sample Data'}
          </span>
        </div>

        {/* Center: 4 Menu Links + preserved Folio Reader link */}
        <nav
          aria-label="Knowledge graph views"
          className="order-3 flex w-full items-center gap-1 overflow-x-auto sm:order-none sm:w-auto"
        >
          {MENU_ITEMS.map(({ id, href, label, short, Icon }) => {
            const active = activeView === id;
            return (
              <Link
                key={id}
                href={href}
                aria-current={active ? 'page' : undefined}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors"
                style={
                  active
                    ? {
                        borderColor: 'rgba(212, 175, 55, 0.72)',
                        backgroundColor: 'rgba(212, 175, 55, 0.16)',
                        color: '#D4AF37',
                      }
                    : {
                        borderColor: 'rgba(255, 255, 255, 0.08)',
                        color: '#9AA6BD',
                      }
                }
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden xl:inline">{label}</span>
                <span className="xl:hidden">{short}</span>
              </Link>
            );
          })}

          <Link
            href="/reader/"
            title="Open distraction-free split-folio reader"
            className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-medium text-[#9AA6BD] transition-colors hover:text-[#F4F6FB]"
            style={{ borderColor: 'rgba(255, 255, 255, 0.08)' }}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Reader</span>
          </Link>
        </nav>

        {/* Right: Honesty toggle, 2D table toggle, Inspector & Gaps drawers */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Honesty Layer Toggle */}
          <div
            role="group"
            aria-label="Honesty layer toggle"
            className="flex items-center rounded-full border p-0.5"
            style={{
              borderColor: 'rgba(255, 255, 255, 0.1)',
              backgroundColor: 'rgba(13, 18, 30, 0.9)',
            }}
          >
            <button
              type="button"
              onClick={() => onHonestyChange('verified')}
              aria-pressed={honestyMode === 'verified'}
              title="Show strictly verified text and deterministic edges"
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium"
              style={
                honestyMode === 'verified'
                  ? {
                      backgroundColor: 'rgba(34, 211, 238, 0.18)',
                      color: '#22D3EE',
                    }
                  : { color: '#9AA6BD' }
              }
            >
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">verified</span>
            </button>
            <button
              type="button"
              onClick={() => onHonestyChange('analogy')}
              aria-pressed={honestyMode === 'analogy'}
              title="Overlay labeled curated analogies and poetic metaphors"
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium"
              style={
                honestyMode === 'analogy'
                  ? {
                      backgroundColor: 'rgba(245, 158, 11, 0.2)',
                      color: '#F59E0B',
                    }
                  : { color: '#9AA6BD' }
              }
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">analogy</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleTable}
            aria-pressed={showTable}
            aria-label="Toggle accessible 2D verse table"
            title="2D accessible list / table view"
            className="inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-medium"
            style={
              showTable
                ? {
                    borderColor: 'rgba(34, 211, 238, 0.65)',
                    backgroundColor: 'rgba(34, 211, 238, 0.14)',
                    color: '#22D3EE',
                  }
                : {
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    color: '#9AA6BD',
                  }
            }
          >
            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">2D Table</span>
          </button>

          <button
            type="button"
            onClick={onToggleInspector}
            aria-pressed={inspectorOpen}
            aria-label="Toggle Song to JSON Inspector"
            title="Song <-> JSON Inspector"
            className="inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-medium"
            style={
              inspectorOpen
                ? {
                    borderColor: 'rgba(212, 175, 55, 0.72)',
                    backgroundColor: 'rgba(212, 175, 55, 0.16)',
                    color: '#D4AF37',
                  }
                : {
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    color: '#F4F6FB',
                  }
            }
          >
            <Braces className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Inspector</span>
          </button>

          <button
            type="button"
            onClick={onToggleGaps}
            aria-pressed={gapsOpen}
            aria-label="Toggle Missing-Ideas and Gaps drawer"
            title="Missing-Ideas & Gaps Detector"
            className="inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-medium"
            style={
              gapsOpen
                ? {
                    borderColor: 'rgba(245, 158, 11, 0.75)',
                    backgroundColor: 'rgba(245, 158, 11, 0.16)',
                    color: '#F59E0B',
                  }
                : {
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    color: '#F59E0B',
                  }
            }
          >
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Gaps</span>
            <span className="font-mono text-[10px] opacity-80">{gapCount}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
