import type {
  HonestyMode,
  InspectorMode,
  MenuView,
  UniverseHashState,
} from './universe-types';

const VALID_VIEWS = new Set<MenuView>(['galaxy', 'helix', 'veil', 'cube']);
const VALID_MODES = new Set<HonestyMode>(['verified', 'analogy']);
const VALID_INSPECTORS = new Set<InspectorMode>(['side', 'stacked', 'diff']);

export function getDefaultHashState(view: MenuView = 'galaxy'): UniverseHashState {
  return {
    view,
    v: 270,
    mode: 'verified',
    tantra: null,
    inspector: 'side',
    lens: {
      layout: true,
      bridges: false,
      lattice: true,
      veil: true,
      pranayama: false,
    },
  };
}

export function parseUniverseHash(
  rawHash: string,
  fallbackView: MenuView,
  maxVerse = 3047,
): UniverseHashState {
  const defaults = getDefaultHashState(fallbackView);
  const clean = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  if (!clean) return defaults;

  const params = new URLSearchParams(clean);

  const viewParam = params.get('view') as MenuView | null;
  const view =
    viewParam && VALID_VIEWS.has(viewParam) ? viewParam : fallbackView;

  const vRaw = params.get('v');
  const vNum = vRaw ? Number.parseInt(vRaw, 10) : NaN;
  const v =
    Number.isInteger(vNum) && vNum >= 1 && vNum <= maxVerse ? vNum : defaults.v;

  const modeRaw = params.get('mode') as HonestyMode | null;
  const mode =
    modeRaw && VALID_MODES.has(modeRaw) ? modeRaw : defaults.mode;

  const tRaw = params.get('tantra');
  const tNum = tRaw !== null ? Number.parseInt(tRaw, 10) : NaN;
  const tantra =
    Number.isInteger(tNum) && tNum >= 0 && tNum <= 9 ? tNum : null;

  const inspRaw = params.get('inspector') as InspectorMode | null;
  const inspector =
    inspRaw && VALID_INSPECTORS.has(inspRaw) ? inspRaw : defaults.inspector;

  const readBool = (key: string, fallback: boolean): boolean => {
    const val = params.get(key);
    if (val === '1' || val === 'true') return true;
    if (val === '0' || val === 'false') return false;
    return fallback;
  };

  return {
    view,
    v,
    mode,
    tantra,
    inspector,
    lens: {
      layout: readBool('layout', defaults.lens.layout),
      bridges: readBool('bridges', defaults.lens.bridges),
      lattice: readBool('lattice', defaults.lens.lattice),
      veil: readBool('veil', defaults.lens.veil),
      pranayama: readBool('pranayama', defaults.lens.pranayama),
    },
  };
}

export function serializeUniverseHash(state: UniverseHashState): string {
  const params = new URLSearchParams();
  params.set('view', state.view);
  params.set('v', String(state.v));
  params.set('mode', state.mode);
  if (state.tantra !== null) {
    params.set('tantra', String(state.tantra));
  }
  params.set('inspector', state.inspector);
  params.set('layout', state.lens.layout ? '1' : '0');
  params.set('bridges', state.lens.bridges ? '1' : '0');
  params.set('lattice', state.lens.lattice ? '1' : '0');
  params.set('veil', state.lens.veil ? '1' : '0');
  params.set('pranayama', state.lens.pranayama ? '1' : '0');
  return `#${params.toString()}`;
}
