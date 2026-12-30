'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type WheelEvent,
} from 'react';
import { Compass, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  findNearestProjectedNode,
  getPresetAngles,
  renderUniverseFrame,
  type CameraState,
  type ProjectedNode,
} from '@/lib/graph-engine';
import type {
  BootIndex,
  CameraPreset,
  GraphEdge,
  HonestyMode,
  LayoutResult,
  LensFlags,
  MenuView,
} from '@/lib/universe-types';

interface UniverseCanvasProps {
  view: MenuView;
  mode: HonestyMode;
  lens: LensFlags;
  tantraFilter: number | null;
  selectedVerse: number;
  bootIndex: BootIndex;
  layout: LayoutResult;
  edges: GraphEdge[];
  highlightedKeyTerm: string | null;
  onSelectVerse: (verseNumber: number) => void;
  onTantraChange: (tantra: number | null) => void;
  onToggleLens: (key: keyof LensFlags) => void;
}

const VIEW_DESCRIPTIONS: Record<MenuView, string> = {
  galaxy:
    '9 logarithmic spiral arms (Tantras 1–9) around Payiram core. Solid lines = verified lexical overlap; dashed rings = partial_fields / missing_slot.',
  helix:
    'Twin Panchakshara strands (Sthula நமசிவாய / Sukshma சிவாயநம) with deterministic shift rungs across 17 regex hits and Tantra 4 mantras.',
  veil:
    'Sandhyabhasha split plane separating outer literal imagery (+Y) from inner symbolic meaning (-Y). Switch to analogy mode for dotted mirrors.',
  cube:
    'Orthogonal 3D projection: X = Tantra (0–9), Y = Concept Cluster, Z = Metadata Completeness / Source provenance.',
};

export function UniverseCanvas({
  view,
  mode,
  lens,
  tantraFilter,
  selectedVerse,
  bootIndex,
  layout,
  edges,
  highlightedKeyTerm,
  onSelectVerse,
  onTantraChange,
  onToggleLens,
}: UniverseCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const projectedRef = useRef<ProjectedNode[]>([]);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    x: number;
    y: number;
  }>({ active: false, moved: false, x: 0, y: 0 });
  const cameraRef = useRef<CameraState>({
    yaw: 0.62,
    pitch: view === 'galaxy' ? 0.56 : 0.36,
    zoom: 1.0,
    targetYaw: 0.62,
    targetPitch: view === 'galaxy' ? 0.56 : 0.36,
    targetZoom: 1.0,
  });

  const [size, setSize] = useState({ width: 960, height: 600 });
  const [hoveredVerse, setHoveredVerse] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    queueMicrotask(() => setReducedMotion(mq.matches));
    const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  // Re-angle camera gracefully when switching views
  useEffect(() => {
    const preset =
      view === 'galaxy'
        ? { yaw: 0.55, pitch: 0.62, zoom: 1.0 }
        : view === 'helix'
          ? { yaw: 0.3, pitch: 0.14, zoom: 1.05 }
          : view === 'veil'
            ? { yaw: 0.72, pitch: 0.24, zoom: 0.98 }
            : getPresetAngles('iso');
    cameraRef.current.targetYaw = preset.yaw;
    cameraRef.current.targetPitch = preset.pitch;
    cameraRef.current.targetZoom = preset.zoom;
    if (reducedMotion) {
      cameraRef.current.yaw = preset.yaw;
      cameraRef.current.pitch = preset.pitch;
      cameraRef.current.zoom = preset.zoom;
    }
  }, [reducedMotion, view]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({
          width: Math.floor(rect.width),
          height: Math.floor(rect.height),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Render loop runs only while camera settles or pranayama breath pulse is active
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;

    let rafId = 0;
    const startMs = performance.now();

    const draw = (now: number) => {
      const cam = cameraRef.current;
      const lerp = reducedMotion ? 1 : 0.14;
      cam.yaw += (cam.targetYaw - cam.yaw) * lerp;
      cam.pitch += (cam.targetPitch - cam.pitch) * lerp;
      cam.zoom += (cam.targetZoom - cam.zoom) * lerp;

      // Gentle breathing yaw only in helix+pranayama when reduced motion is off
      if (!reducedMotion && lens.pranayama && view === 'helix' && !dragRef.current.active) {
        cam.targetYaw += 0.0022;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      projectedRef.current = renderUniverseFrame(ctx, {
        view,
        mode,
        lens,
        tantraFilter,
        selectedVerse,
        hoveredVerse,
        highlightedKeyTerm,
        bootIndex,
        layout,
        edges,
        camera: cam,
        timeSec: (now - startMs) / 1000,
        width: size.width,
        height: size.height,
      });

      const moving =
        Math.abs(cam.targetYaw - cam.yaw) > 0.0008 ||
        Math.abs(cam.targetPitch - cam.pitch) > 0.0008 ||
        Math.abs(cam.targetZoom - cam.zoom) > 0.0008;

      if (moving || (!reducedMotion && lens.pranayama && view === 'helix')) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    bootIndex,
    edges,
    highlightedKeyTerm,
    hoveredVerse,
    layout,
    lens,
    mode,
    reducedMotion,
    selectedVerse,
    size.height,
    size.width,
    tantraFilter,
    view,
  ]);

  const applyPreset = (preset: CameraPreset) => {
    const angles = getPresetAngles(preset);
    cameraRef.current.targetYaw = angles.yaw;
    cameraRef.current.targetPitch = angles.pitch;
    cameraRef.current.targetZoom = angles.zoom;
    // Trigger redraw via harmless hovered nudge
    setHoveredVerse((prev) => (prev === null ? null : prev));
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      cameraRef.current.yaw = angles.yaw;
      cameraRef.current.pitch = angles.pitch;
      cameraRef.current.zoom = angles.zoom;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      projectedRef.current = renderUniverseFrame(ctx, {
        view,
        mode,
        lens,
        tantraFilter,
        selectedVerse,
        hoveredVerse,
        highlightedKeyTerm,
        bootIndex,
        layout,
        edges,
        camera: cameraRef.current,
        timeSec: 0,
        width: size.width,
        height: size.height,
      });
    }
  };

  const adjustZoom = (factor: number) => {
    const next = Math.max(0.55, Math.min(3.2, cameraRef.current.targetZoom * factor));
    cameraRef.current.targetZoom = next;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      cameraRef.current.zoom = next;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      projectedRef.current = renderUniverseFrame(ctx, {
        view,
        mode,
        lens,
        tantraFilter,
        selectedVerse,
        hoveredVerse,
        highlightedKeyTerm,
        bootIndex,
        layout,
        edges,
        camera: cameraRef.current,
        timeSec: 0,
        width: size.width,
        height: size.height,
      });
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { active: true, moved: false, x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.x;
      const dy = e.clientY - dragRef.current.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragRef.current.moved = true;
      dragRef.current.x = e.clientX;
      dragRef.current.y = e.clientY;
      cameraRef.current.targetYaw += dx * 0.007;
      cameraRef.current.targetPitch = Math.max(
        -1.45,
        Math.min(1.45, cameraRef.current.targetPitch + dy * 0.007),
      );
      cameraRef.current.yaw = cameraRef.current.targetYaw;
      cameraRef.current.pitch = cameraRef.current.targetPitch;
      const ctx = e.currentTarget.getContext('2d');
      if (ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        projectedRef.current = renderUniverseFrame(ctx, {
          view,
          mode,
          lens,
          tantraFilter,
          selectedVerse,
          hoveredVerse,
          highlightedKeyTerm,
          bootIndex,
          layout,
          edges,
          camera: cameraRef.current,
          timeSec: 0,
          width: size.width,
          height: size.height,
        });
      }
      return;
    }

    const hit = findNearestProjectedNode(projectedRef.current, localX, localY, 13);
    setHoveredVerse(hit ? hit.verse_number : null);
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasMoved) {
      const rect = e.currentTarget.getBoundingClientRect();
      const hit = findNearestProjectedNode(
        projectedRef.current,
        e.clientX - rect.left,
        e.clientY - rect.top,
        15,
      );
      if (hit) {
        onSelectVerse(hit.verse_number);
      }
    }
  };

  const handleWheel = (e: WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    adjustZoom(factor);
  };

  const hoveredNode = useMemo(
    () => (hoveredVerse !== null ? bootIndex.nodeByVerse.get(hoveredVerse) ?? null : null),
    [bootIndex, hoveredVerse],
  );

  const visibleEdgeCount = useMemo(() => {
    return edges.filter((edge) => {
      const isAnalogy = edge.status === 'curated_analogy' || edge.status === 'assumed';
      if (isAnalogy && mode !== 'analogy') return false;
      return (
        Boolean(edge.isPrimaryBridge) ||
        edge.source_verse === selectedVerse ||
        edge.target_verse === selectedVerse ||
        (lens.bridges && edge.type === 'lexical') ||
        (view === 'helix' && edge.type === 'permutation') ||
        (isAnalogy && mode === 'analogy')
      );
    }).length;
  }, [edges, lens.bridges, mode, selectedVerse, view]);

  return (
    <div
      ref={containerRef}
      className="relative flex min-h-[calc(100dvh-60px)] w-full flex-1 overflow-hidden bg-[#070B12]"
    >
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label={`${view} 3D knowledge graph showing ${bootIndex.total_verses} Thirumanthiram verses. Drag to rotate, scroll to zoom, click a node to inspect.`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false;
          setHoveredVerse(null);
        }}
        onWheel={handleWheel}
        className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
      />

      {/* Top-left compact view description & progressive disclosure lens chips */}
      <div className="pointer-events-none absolute left-3 top-3 flex max-w-md flex-col gap-2 sm:left-4 sm:top-4">
        <div
          className="pointer-events-auto rounded-xl border px-3 py-2 backdrop-blur-md"
          style={{
            backgroundColor: 'rgba(7, 11, 18, 0.80)',
            borderColor: 'rgba(255, 255, 255, 0.1)',
          }}
        >
          <p className="m-0 text-[11px] leading-relaxed text-[#9AA6BD]">
            {VIEW_DESCRIPTIONS[view]}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10px]">
            <span className="text-[#22D3EE]">
              {bootIndex.total_verses.toLocaleString()} nodes
            </span>
            <span className="text-white/20">·</span>
            <span className="text-[#D4AF37]">
              {visibleEdgeCount} active links
            </span>
            <span className="text-white/20">·</span>
            <span className="text-[#F59E0B]">
              {mode === 'analogy' ? 'analogies visible' : 'verified only'}
            </span>
          </div>
        </div>

        {/* View-specific lens toggles */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {view === 'galaxy' && (
            <>
              <LensChip
                active={lens.layout}
                label="Hulls & Agama"
                onClick={() => onToggleLens('layout')}
              />
              <LensChip
                active={lens.bridges}
                label={lens.bridges ? 'All bridges' : 'Top 12 bridges'}
                onClick={() => onToggleLens('bridges')}
              />
            </>
          )}
          {view === 'helix' && (
            <LensChip
              active={lens.pranayama}
              label="Pranayama pulse"
              onClick={() => onToggleLens('pranayama')}
            />
          )}
          {view === 'veil' && (
            <LensChip
              active={lens.veil}
              label="Veil plane"
              onClick={() => onToggleLens('veil')}
            />
          )}
          {view === 'cube' && (
            <>
              <LensChip
                active={lens.lattice}
                label="Shadow lattice"
                onClick={() => onToggleLens('lattice')}
              />
              {(['iso', 'front', 'top', 'side'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase text-[#F4F6FB] backdrop-blur-md transition-colors hover:border-[#D4AF37]"
                  style={{
                    backgroundColor: 'rgba(13, 18, 30, 0.85)',
                    borderColor: 'rgba(255, 255, 255, 0.14)',
                  }}
                >
                  {preset}
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Bottom-left Tantra filter strip */}
      <div className="absolute bottom-3 left-3 right-16 flex items-center gap-1 overflow-x-auto sm:bottom-4 sm:left-4">
        <button
          type="button"
          onClick={() => onTantraChange(null)}
          aria-pressed={tantraFilter === null}
          className="shrink-0 rounded-full border px-2.5 py-1 font-mono text-[10px] backdrop-blur-md"
          style={
            tantraFilter === null
              ? {
                  borderColor: '#D4AF37',
                  backgroundColor: 'rgba(212, 175, 55, 0.18)',
                  color: '#D4AF37',
                }
              : {
                  borderColor: 'rgba(255, 255, 255, 0.12)',
                  backgroundColor: 'rgba(7, 11, 18, 0.82)',
                  color: '#9AA6BD',
                }
          }
        >
          All
        </button>
        {bootIndex.tantraSummary.map((t) => {
          const active = tantraFilter === t.tantra;
          return (
            <button
              key={t.tantra}
              type="button"
              onClick={() => onTantraChange(active ? null : t.tantra)}
              aria-pressed={active}
              title={`${t.title ?? ''} · Agama: ${t.agama}`}
              className="shrink-0 rounded-full border px-2.5 py-1 font-mono text-[10px] backdrop-blur-md"
              style={
                active
                  ? {
                      borderColor: t.color,
                      backgroundColor: `${t.color}26`,
                      color: '#F4F6FB',
                    }
                  : {
                      borderColor: 'rgba(255, 255, 255, 0.12)',
                      backgroundColor: 'rgba(7, 11, 18, 0.82)',
                      color: '#9AA6BD',
                    }
              }
            >
              {t.tantra === 0 ? 'P0' : `T${t.tantra}`}
            </button>
          );
        })}
      </div>

      {/* Bottom-right zoom / reset HUD */}
      <div className="absolute bottom-3 right-3 flex flex-col gap-1.5 sm:bottom-4 sm:right-4">
        <button
          type="button"
          onClick={() => adjustZoom(1.2)}
          aria-label="Zoom in"
          className="flex h-8 w-8 items-center justify-center rounded-lg border text-[#F4F6FB] backdrop-blur-md"
          style={{
            backgroundColor: 'rgba(7, 11, 18, 0.85)',
            borderColor: 'rgba(255, 255, 255, 0.14)',
          }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => adjustZoom(0.82)}
          aria-label="Zoom out"
          className="flex h-8 w-8 items-center justify-center rounded-lg border text-[#F4F6FB] backdrop-blur-md"
          style={{
            backgroundColor: 'rgba(7, 11, 18, 0.85)',
            borderColor: 'rgba(255, 255, 255, 0.14)',
          }}
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => applyPreset('iso')}
          aria-label="Reset camera"
          className="flex h-8 w-8 items-center justify-center rounded-lg border text-[#D4AF37] backdrop-blur-md"
          style={{
            backgroundColor: 'rgba(7, 11, 18, 0.85)',
            borderColor: 'rgba(212, 175, 55, 0.35)',
          }}
        >
          {view === 'cube' ? (
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Hover provenance card */}
      {hoveredNode && (
        <div
          className="pointer-events-none absolute right-3 top-3 hidden w-64 rounded-xl border p-3 text-xs backdrop-blur-md sm:block sm:right-4 sm:top-4"
          style={{
            backgroundColor: 'rgba(7, 11, 18, 0.92)',
            borderColor: 'rgba(34, 211, 238, 0.38)',
          }}
        >
          <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
            <span className="text-[#D4AF37]">
              {hoveredNode.id} · ௧→{hoveredNode.tamil_verse_number}
            </span>
            <span
              className="rounded px-1.5 py-0.5"
              style={{
                backgroundColor:
                  hoveredNode.record_type === 'complete'
                    ? 'rgba(34, 211, 238, 0.15)'
                    : 'rgba(245, 158, 11, 0.18)',
                color:
                  hoveredNode.record_type === 'complete' ? '#22D3EE' : '#F59E0B',
              }}
            >
              {hoveredNode.record_type}
            </span>
          </div>
          <p className="mt-1.5 font-medium text-[#F4F6FB]">
            T{hoveredNode.tantra} · {hoveredNode.adhikaram ?? '—'}
          </p>
          {hoveredNode.first_line && (
            <p className="mt-1 truncate text-[11px] text-[#9AA6BD]">
              {hoveredNode.first_line}
            </p>
          )}
          <div className="mt-1.5 font-mono text-[10px] text-[#9AA6BD]">
            Agama: <span className="text-[#F4F6FB]">{hoveredNode.agama}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function LensChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition-colors"
      style={
        active
          ? {
              borderColor: 'rgba(34, 211, 238, 0.65)',
              backgroundColor: 'rgba(34, 211, 238, 0.16)',
              color: '#22D3EE',
            }
          : {
              borderColor: 'rgba(255, 255, 255, 0.12)',
              backgroundColor: 'rgba(7, 11, 18, 0.82)',
              color: '#9AA6BD',
            }
      }
    >
      {label}
    </button>
  );
}
