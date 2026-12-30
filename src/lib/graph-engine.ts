import type {
  BootIndex,
  CameraPreset,
  GraphEdge,
  HonestyMode,
  LayoutResult,
  LensFlags,
  MenuView,
} from './universe-types';

export interface CameraState {
  yaw: number;
  pitch: number;
  zoom: number;
  targetYaw: number;
  targetPitch: number;
  targetZoom: number;
}

export interface ProjectedNode {
  verse_number: number;
  sx: number;
  sy: number;
  depth: number;
  scale: number;
  radius: number;
  color: string;
  isPartial: boolean;
  isVoid: boolean;
  isDemo: boolean;
}

export interface RenderOptions {
  view: MenuView;
  mode: HonestyMode;
  lens: LensFlags;
  tantraFilter: number | null;
  selectedVerse: number;
  hoveredVerse: number | null;
  highlightedKeyTerm: string | null;
  bootIndex: BootIndex;
  layout: LayoutResult;
  edges: GraphEdge[];
  camera: CameraState;
  timeSec: number;
  width: number;
  height: number;
}

export function getPresetAngles(preset: CameraPreset): { yaw: number; pitch: number; zoom: number } {
  switch (preset) {
    case 'front':
      return { yaw: 0, pitch: 0.08, zoom: 1.05 };
    case 'top':
      return { yaw: 0, pitch: 1.38, zoom: 0.98 };
    case 'side':
      return { yaw: Math.PI / 2, pitch: 0.1, zoom: 1.05 };
    case 'iso':
    default:
      return { yaw: 0.62, pitch: 0.44, zoom: 1.0 };
  }
}

export function projectPoint3D(
  x: number,
  y: number,
  z: number,
  camera: CameraState,
  width: number,
  height: number,
): { sx: number; sy: number; depth: number; scale: number } {
  const cosY = Math.cos(camera.yaw);
  const sinY = Math.sin(camera.yaw);
  const cosP = Math.cos(camera.pitch);
  const sinP = Math.sin(camera.pitch);

  // Rotate around Y (yaw)
  const rx = x * cosY - z * sinY;
  const rz = x * sinY + z * cosY;
  // Rotate around X (pitch)
  const ry = y * cosP - rz * sinP;
  const depth = y * sinP + rz * cosP;

  const fov = 2.9;
  const dist = fov + depth;
  const safeDist = Math.max(0.35, dist);
  const persp = fov / safeDist;
  const baseScale = Math.min(width, height) * 0.37 * camera.zoom;

  return {
    sx: width / 2 + rx * persp * baseScale,
    sy: height / 2 - ry * persp * baseScale,
    depth,
    scale: persp,
  };
}

/**
 * Renders the 3D-projected Thirumanthiram universe onto a DPR-scaled 2D Canvas.
 * Returns projected nodes for O(N) screen-space hit-testing.
 */
export function renderUniverseFrame(
  ctx: CanvasRenderingContext2D,
  opts: RenderOptions,
): ProjectedNode[] {
  const {
    view,
    mode,
    lens,
    tantraFilter,
    selectedVerse,
    hoveredVerse,
    bootIndex,
    layout,
    edges,
    camera,
    timeSec,
    width,
    height,
  } = opts;

  ctx.clearRect(0, 0, width, height);

  // Subtle deep obsidian radial backdrop inside canvas
  const bgGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    0,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.65,
  );
  bgGrad.addColorStop(0, '#0D1526');
  bgGrad.addColorStop(0.55, '#070B12');
  bgGrad.addColorStop(1, '#04060A');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const pulse = lens.pranayama && view === 'helix' ? 1 + Math.sin(timeSec * 1.45) * 0.08 : 1;

  // 1. View-specific structural scaffold (floor plates, veil plane, or cube lattice)
  if (view === 'galaxy' && lens.layout) {
    // Agama floor plate ring
    const ringR = layout.ringRadius ?? 1.15;
    ctx.save();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.20)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    for (let s = 0; s <= 72; s++) {
      const a = (s / 72) * Math.PI * 2;
      const p = projectPoint3D(Math.cos(a) * ringR, -0.22, Math.sin(a) * ringR, camera, width, height);
      if (s === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Convex chapter hulls (very soft fill for low clutter)
    if (layout.hulls) {
      for (let i = 0; i < layout.hulls.length; i++) {
        const hull = layout.hulls[i]!;
        if (tantraFilter !== null && hull.tantra !== tantraFilter) continue;
        if (hull.points.length < 3) continue;
        ctx.beginPath();
        hull.points.forEach((pt, idx) => {
          const pp = projectPoint3D(pt.x, pt.y, pt.z, camera, width, height);
          if (idx === 0) ctx.moveTo(pp.sx, pp.sy);
          else ctx.lineTo(pp.sx, pp.sy);
        });
        ctx.closePath();
        ctx.fillStyle = `${hull.color}0E`;
        ctx.strokeStyle = `${hull.color}28`;
        ctx.lineWidth = 0.8;
        ctx.fill();
        ctx.stroke();
      }
    }

    // Agama labels on floor ring for Tantras 1..9
    ctx.font = '500 10px var(--font-mono), monospace';
    ctx.textAlign = 'center';
    for (let t = 1; t <= 9; t++) {
      const a = ((t - 1) / 9) * Math.PI * 2 + 0.3;
      const lp = projectPoint3D(Math.cos(a) * (ringR + 0.08), -0.22, Math.sin(a) * (ringR + 0.08), camera, width, height);
      const tMeta = bootIndex.tantraSummary.find((x) => x.tantra === t);
      const agamaShort = tMeta?.agama === 'unassigned_agama' ? 'unassigned' : tMeta?.agama.split(' ')[0] ?? '';
      ctx.fillStyle = tantraFilter === t ? '#D4AF37' : 'rgba(154, 166, 189, 0.55)';
      ctx.fillText(`T${t} · ${agamaShort}`, lp.sx, lp.sy);
    }
    ctx.restore();
  }

  if (view === 'veil' && lens.veil) {
    // Horizontal translucent Sandhyabhasha veil plane at Y = 0
    ctx.save();
    const corners = [
      projectPoint3D(-1.05, 0, -1.05, camera, width, height),
      projectPoint3D(1.05, 0, -1.05, camera, width, height),
      projectPoint3D(1.05, 0, 1.05, camera, width, height),
      projectPoint3D(-1.05, 0, 1.05, camera, width, height),
    ];
    ctx.beginPath();
    corners.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(34, 211, 238, 0.06)';
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.34)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    const topLbl = projectPoint3D(0, 0.72, 0, camera, width, height);
    const botLbl = projectPoint3D(0, -0.72, 0, camera, width, height);
    ctx.font = '600 11px var(--font-mono), monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
    ctx.fillText('OUTER / LITERAL IMAGERY (body · kiln · salt · guru)', topLbl.sx, topLbl.sy);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.fillText('INNER / SYMBOLIC PLANE (grace · tattvas · union)', botLbl.sx, botLbl.sy);
    ctx.restore();
  }

  if (view === 'cube') {
    const s = 0.82;
    const verts: Array<[number, number, number]> = [
      [-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s],
      [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s],
    ];
    const cubeEdges: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    ctx.save();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.24)';
    ctx.lineWidth = 1;
    for (const [i, j] of cubeEdges) {
      const a = projectPoint3D(...verts[i]!, camera, width, height);
      const b = projectPoint3D(...verts[j]!, camera, width, height);
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }
    const axX = projectPoint3D(s + 0.14, -s, -s, camera, width, height);
    const axY = projectPoint3D(-s, s + 0.12, -s, camera, width, height);
    const axZ = projectPoint3D(-s, -s, s + 0.14, camera, width, height);
    ctx.font = '600 10px var(--font-mono), monospace';
    ctx.fillStyle = '#D4AF37';
    ctx.fillText('X: Tantra (0–9)', axX.sx, axX.sy);
    ctx.fillStyle = '#22D3EE';
    ctx.fillText('Y: Concept', axY.sx, axY.sy);
    ctx.fillStyle = '#F59E0B';
    ctx.fillText('Z: Provenance', axZ.sx, axZ.sy);
    ctx.restore();
  }

  // 2. Project all nodes once
  const projectedByVerse = new Map<number, ProjectedNode>();
  const projectedList: ProjectedNode[] = [];

  for (let i = 0; i < layout.positions.length; i++) {
    const pos = layout.positions[i]!;
    const node = bootIndex.nodeByVerse.get(pos.verse_number);
    if (!node) continue;
    if (tantraFilter !== null && node.tantra !== tantraFilter && pos.verse_number !== selectedVerse) {
      continue;
    }

    const px = view === 'helix' ? pos.x * pulse : pos.x;
    const pz = view === 'helix' ? pos.z * pulse : pos.z;
    const p = projectPoint3D(px, pos.y, pz, camera, width, height);

    const item: ProjectedNode = {
      verse_number: pos.verse_number,
      sx: p.sx,
      sy: p.sy,
      depth: p.depth,
      scale: p.scale,
      radius: Math.max(1.2, pos.radius * p.scale * (camera.zoom > 1.3 ? 1.1 : 1)),
      color: pos.color,
      isPartial: node.record_type === 'partial_fields',
      isVoid: node.record_type === 'missing_slot',
      isDemo: node.record_type === 'assumed_demo',
    };
    projectedByVerse.set(item.verse_number, item);
    projectedList.push(item);
  }

  // Optional Cube wall lattice shadow projections (XY, XZ, YZ planes)
  if (view === 'cube' && lens.lattice) {
    ctx.save();
    ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
    const step = Math.max(1, Math.floor(layout.positions.length / 420));
    const wall = -0.82;
    for (let i = 0; i < layout.positions.length; i += step) {
      const pos = layout.positions[i]!;
      const pXY = projectPoint3D(pos.x, pos.y, wall, camera, width, height);
      const pXZ = projectPoint3D(pos.x, wall, pos.z, camera, width, height);
      ctx.fillRect(pXY.sx - 0.8, pXY.sy - 0.8, 1.6, 1.6);
      ctx.fillRect(pXZ.sx - 0.8, pXZ.sy - 0.8, 1.6, 1.6);
    }
    ctx.restore();
  }

  // 3. Edges (progressive disclosure: boot shows primary 12 cross-Tantra bridges + selected/hovered neighbors)
  ctx.save();
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i]!;
    const isAnalogy = edge.status === 'curated_analogy' || edge.status === 'assumed';
    if (isAnalogy && mode !== 'analogy') continue;

    const touchesFocus =
      edge.source_verse === selectedVerse ||
      edge.target_verse === selectedVerse ||
      edge.source_verse === hoveredVerse ||
      edge.target_verse === hoveredVerse;

    const showEdge =
      touchesFocus ||
      Boolean(edge.isPrimaryBridge) ||
      (lens.bridges && edge.type === 'lexical') ||
      (view === 'helix' && edge.type === 'permutation') ||
      (isAnalogy && mode === 'analogy');

    if (!showEdge) continue;

    const a = projectedByVerse.get(edge.source_verse);
    const b = projectedByVerse.get(edge.target_verse);
    if (!a || !b) continue;

    ctx.beginPath();
    if (isAnalogy) {
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = touchesFocus
        ? 'rgba(245, 158, 11, 0.9)'
        : 'rgba(245, 158, 11, 0.48)';
      ctx.lineWidth = touchesFocus ? 1.8 : 1.2;
      const mx = (a.sx + b.sx) / 2;
      const my = (a.sy + b.sy) / 2 - 28;
      ctx.moveTo(a.sx, a.sy);
      ctx.quadraticCurveTo(mx, my, b.sx, b.sy);
    } else {
      ctx.setLineDash([]);
      ctx.strokeStyle = touchesFocus
        ? 'rgba(34, 211, 238, 0.88)'
        : edge.type === 'permutation'
          ? 'rgba(212, 175, 55, 0.56)'
          : 'rgba(34, 211, 238, 0.28)';
      ctx.lineWidth = touchesFocus ? 1.8 : 1.05;
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // 4. Painter's sort back-to-front by depth
  projectedList.sort((a, b) => b.depth - a.depth);

  for (let i = 0; i < projectedList.length; i++) {
    const p = projectedList[i]!;
    const isSelected = p.verse_number === selectedVerse;
    const isHovered = p.verse_number === hoveredVerse;

    if (p.isVoid || p.isDemo) {
      ctx.beginPath();
      ctx.setLineDash([2, 2]);
      ctx.arc(p.sx, p.sy, Math.max(3.5, p.radius + 1.5), 0, Math.PI * 2);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
      continue;
    }

    if (isSelected || isHovered) {
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, p.radius + 7, 0, Math.PI * 2);
      ctx.fillStyle = isSelected
        ? 'rgba(212, 175, 55, 0.22)'
        : 'rgba(34, 211, 238, 0.20)';
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#D4AF37' : '#22D3EE';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(p.sx, p.sy, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = isSelected ? '#FFFFFF' : p.color;
    ctx.globalAlpha = isSelected || isHovered ? 1 : Math.min(0.92, Math.max(0.28, 0.52 + p.scale * 0.25));
    ctx.fill();

    // Subtle hollow dashed ring for partial_fields void indicators when zoomed or hovered
    if (p.isPartial && (camera.zoom >= 1.35 || isHovered || isSelected)) {
      ctx.globalAlpha = 0.6;
      ctx.setLineDash([2, 2]);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
  }

  // 5. Crisp Tamil label on selected & hovered nodes (low clutter on boot)
  const labelTargets = [selectedVerse];
  if (hoveredVerse !== null && hoveredVerse !== selectedVerse) {
    labelTargets.push(hoveredVerse);
  }
  for (const vNum of labelTargets) {
    const p = projectedByVerse.get(vNum);
    const node = bootIndex.nodeByVerse.get(vNum);
    if (!p || !node) continue;
    const tag = `பாடல் ${node.tamil_verse_number} · #${vNum}${node.adhikaram ? ` — ${node.adhikaram}` : ''}`;
    ctx.font = '600 11px var(--font-tamil), var(--font-display), sans-serif';
    const textW = ctx.measureText(tag).width;
    const bx = Math.min(width - textW - 22, Math.max(10, p.sx + 10));
    const by = Math.max(24, p.sy - 10);
    ctx.fillStyle = 'rgba(7, 11, 18, 0.88)';
    ctx.strokeStyle = vNum === selectedVerse ? 'rgba(212, 175, 55, 0.75)' : 'rgba(34, 211, 238, 0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx - 6, by - 14, textW + 12, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F4F6FB';
    ctx.textAlign = 'left';
    ctx.fillText(tag, bx, by);
  }

  return projectedList;
}

export function findNearestProjectedNode(
  projected: ProjectedNode[],
  x: number,
  y: number,
  maxDist = 14,
): ProjectedNode | null {
  let best: ProjectedNode | null = null;
  let bestD2 = maxDist * maxDist;
  for (let i = 0; i < projected.length; i++) {
    const p = projected[i]!;
    const dx = p.sx - x;
    const dy = p.sy - y;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bestD2) {
      bestD2 = d2;
      best = p;
    }
  }
  return best;
}
