'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { loadManifest, loadSearchIndex } from '@/lib/data-client';
import { buildGraphEdges, computeLayoutForView } from '@/lib/graph-layouts';
import {
  buildBootIndexFromManifest,
  buildFallbackBootIndex,
  loadVerseViewModel,
} from '@/lib/thirumanthiram-adapter';
import type { SearchIndexData } from '@/lib/types';
import {
  getDefaultHashState,
  parseUniverseHash,
  serializeUniverseHash,
} from '@/lib/url-hash-state';
import type {
  BootIndex,
  HonestyMode,
  InspectorMode,
  LensFlags,
  MenuView,
  UniverseHashState,
  VerseViewModel,
} from '@/lib/universe-types';
import { AccessibleVerseTable } from './AccessibleVerseTable';
import { BidirectionalInspector } from './BidirectionalInspector';
import { GapsDetectorDrawer } from './GapsDetectorDrawer';
import { UniverseCanvas } from './UniverseCanvas';
import { UniverseTopBar } from './UniverseTopBar';

interface UniverseShellProps {
  initialView: MenuView;
}

export function UniverseShell({ initialView }: UniverseShellProps) {
  const [hashState, setHashState] = useState<UniverseHashState>(() =>
    getDefaultHashState(initialView),
  );
  const [hashReady, setHashReady] = useState(false);

  const [bootIndex, setBootIndex] = useState<BootIndex | null>(null);
  const [searchIndex, setSearchIndex] = useState<SearchIndexData | null>(null);
  const [chunkConfig, setChunkConfig] = useState({ chunkSize: 25, chunkCount: 122 });

  const [showTable, setShowTable] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [gapsOpen, setGapsOpen] = useState(false);
  const [highlightedTerm, setHighlightedTerm] = useState<string | null>(null);

  const [activeVerseModel, setActiveVerseModel] = useState<VerseViewModel | null>(
    null,
  );
  const [verseLoading, setVerseLoading] = useState(false);

  // Hydrate URL hash state strictly client-side after mount
  useEffect(() => {
    queueMicrotask(() => {
      const parsed = parseUniverseHash(window.location.hash, initialView);
      // Force current route's menu view while inheriting v, mode, tantra, inspector, lens
      const mobileDefault =
        window.innerWidth < 1024 && !window.location.hash.includes('inspector=')
          ? 'stacked'
          : parsed.inspector;
      setHashState({ ...parsed, view: initialView, inspector: mobileDefault });
      setHashReady(true);
    });
  }, [initialView]);

  // Synchronize URL hash cleanly without creating history spam
  useEffect(() => {
    if (!hashReady) return;
    const nextHash = serializeUniverseHash(hashState);
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
  }, [hashReady, hashState]);

  // Load Boot Index (falls back to embedded verse 270 sample ONLY if live fetch fails)
  useEffect(() => {
    let active = true;
    loadManifest()
      .then((manifest) => {
        if (!active) return;
        setChunkConfig({
          chunkSize: manifest.chunkSize,
          chunkCount: manifest.chunkCount,
        });
        setBootIndex(buildBootIndexFromManifest(manifest, null));

        void loadSearchIndex()
          .then((idx) => {
            if (!active) return;
            setSearchIndex(idx);
            setBootIndex(buildBootIndexFromManifest(manifest, idx));
          })
          .catch(() => {
            // Optional search index; Boot Index remains usable without it
          });
      })
      .catch(() => {
        if (!active) return;
        setBootIndex(buildFallbackBootIndex());
      });

    return () => {
      active = false;
    };
  }, []);

  const layout = useMemo(
    () => (bootIndex ? computeLayoutForView(initialView, bootIndex) : null),
    [bootIndex, initialView],
  );

  const edges = useMemo(
    () => (bootIndex ? buildGraphEdges(bootIndex, searchIndex) : []),
    [bootIndex, searchIndex],
  );

  // Lazy-load on-demand full VerseViewModel only when inspector opens or selected verse changes while open
  useEffect(() => {
    if (!bootIndex || !inspectorOpen) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setVerseLoading(true);
    });
    loadVerseViewModel(
      hashState.v,
      bootIndex,
      edges,
      chunkConfig.chunkSize,
      chunkConfig.chunkCount,
    )
      .then((model) => {
        if (!cancelled) setActiveVerseModel(model);
      })
      .finally(() => {
        if (!cancelled) setVerseLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bootIndex, chunkConfig.chunkCount, chunkConfig.chunkSize, edges, hashState.v, inspectorOpen]);

  const handleSelectVerse = useCallback((verseNumber: number) => {
    setHashState((prev) => ({ ...prev, v: verseNumber }));
    setInspectorOpen(true);
  }, []);

  const handleHonestyChange = useCallback((mode: HonestyMode) => {
    setHashState((prev) => ({ ...prev, mode }));
  }, []);

  const handleTantraChange = useCallback((tantra: number | null) => {
    setHashState((prev) => ({ ...prev, tantra }));
  }, []);

  const handleInspectorMode = useCallback((inspector: InspectorMode) => {
    setHashState((prev) => ({ ...prev, inspector }));
  }, []);

  const handleToggleLens = useCallback((key: keyof LensFlags) => {
    setHashState((prev) => ({
      ...prev,
      lens: { ...prev.lens, [key]: !prev.lens[key] },
    }));
  }, []);

  const gapCount = bootIndex
    ? bootIndex.coverage.missing_slot_numbers.length +
      bootIndex.coverage.unassigned_agama_tantras.length
    : 0;

  return (
    <div className="flex min-h-dvh flex-col bg-[#070B12] text-[#F4F6FB]">
      <UniverseTopBar
        activeView={initialView}
        dataOrigin={bootIndex?.origin ?? 'live'}
        honestyMode={hashState.mode}
        showTable={showTable}
        inspectorOpen={inspectorOpen}
        gapsOpen={gapsOpen}
        gapCount={gapCount}
        onHonestyChange={handleHonestyChange}
        onToggleTable={() => setShowTable((prev) => !prev)}
        onToggleInspector={() => setInspectorOpen((prev) => !prev)}
        onToggleGaps={() => setGapsOpen((prev) => !prev)}
      />

      <main className="relative flex flex-1 flex-col">
        <ErrorBoundary onResetToStart={() => handleSelectVerse(270)}>
          {!bootIndex || !layout ? (
            <div
              className="flex flex-1 items-center justify-center text-sm text-[#9AA6BD]"
              aria-busy="true"
            >
              Loading Thirumanthiram Boot Index…
            </div>
          ) : showTable ? (
            <AccessibleVerseTable
              bootIndex={bootIndex}
              tantraFilter={hashState.tantra}
              selectedVerse={hashState.v}
              onSelectVerse={handleSelectVerse}
            />
          ) : (
            <UniverseCanvas
              view={initialView}
              mode={hashState.mode}
              lens={hashState.lens}
              tantraFilter={hashState.tantra}
              selectedVerse={hashState.v}
              bootIndex={bootIndex}
              layout={layout}
              edges={edges}
              highlightedKeyTerm={highlightedTerm}
              onSelectVerse={handleSelectVerse}
              onTantraChange={handleTantraChange}
              onToggleLens={handleToggleLens}
            />
          )}
        </ErrorBoundary>
      </main>

      <BidirectionalInspector
        isOpen={inspectorOpen}
        mode={hashState.inspector}
        honestyMode={hashState.mode}
        verse={activeVerseModel}
        isLoading={verseLoading}
        onModeChange={handleInspectorMode}
        onClose={() => setInspectorOpen(false)}
        onJumpVerse={handleSelectVerse}
        onHighlightTerm={setHighlightedTerm}
      />

      {bootIndex && (
        <GapsDetectorDrawer
          isOpen={gapsOpen}
          bootIndex={bootIndex}
          onClose={() => setGapsOpen(false)}
          onJumpVerse={handleSelectVerse}
        />
      )}
    </div>
  );
}
