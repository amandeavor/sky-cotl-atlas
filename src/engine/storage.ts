import { ProgressStateSchema, type ProgressState } from '../data/schema';

const STORAGE_KEY = 'sky_cotl_progress_v1';

let memoryFallback: ProgressState = {
  version: 1,
  collectedWL: [],
  unlockedSpirits: [],
};

function sanitizeState(raw: unknown): ProgressState {
  const parsed = ProgressStateSchema.safeParse(raw);
  if (!parsed.success) {
    return { version: 1, collectedWL: [], unlockedSpirits: [] };
  }
  return {
    version: 1,
    collectedWL: Array.from(new Set(parsed.data.collectedWL)),
    unlockedSpirits: Array.from(new Set(parsed.data.unlockedSpirits)),
    updatedAt: parsed.data.updatedAt,
  };
}

export function loadProgress(): ProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...memoryFallback };
    const parsed = sanitizeState(JSON.parse(raw));
    memoryFallback = parsed;
    return parsed;
  } catch {
    return { ...memoryFallback };
  }
}

export function saveProgress(state: ProgressState): void {
  const next: ProgressState = {
    version: 1,
    collectedWL: Array.from(new Set(state.collectedWL)),
    unlockedSpirits: Array.from(new Set(state.unlockedSpirits)),
    updatedAt: new Date().toISOString(),
  };
  memoryFallback = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Graceful in-memory fallback when localStorage is blocked or quota-exceeded
  }
}

export function resetWingedLights(state: ProgressState): ProgressState {
  const next: ProgressState = {
    ...state,
    collectedWL: [],
    updatedAt: new Date().toISOString(),
  };
  saveProgress(next);
  return next;
}

export function exportProgressJson(state: ProgressState): string {
  return JSON.stringify(
    {
      version: 1,
      collectedWL: Array.from(new Set(state.collectedWL)),
      unlockedSpirits: Array.from(new Set(state.unlockedSpirits)),
      updatedAt: state.updatedAt ?? new Date().toISOString(),
    },
    null,
    2,
  );
}

export function parseImportedProgress(jsonText: string): ProgressState {
  const raw: unknown = JSON.parse(jsonText);
  const parsed = ProgressStateSchema.parse(raw);
  return {
    version: 1,
    collectedWL: Array.from(new Set(parsed.collectedWL)),
    unlockedSpirits: Array.from(new Set(parsed.unlockedSpirits)),
    updatedAt: new Date().toISOString(),
  };
}

export interface DeepLinkParams {
  realm?: string;
  map?: string;
  pin?: string;
  edit: boolean;
}

export function readUrlParams(): DeepLinkParams {
  if (typeof window === 'undefined') {
    return { edit: false };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    realm: params.get('realm') || undefined,
    map: params.get('map') || undefined,
    pin: params.get('pin') || undefined,
    edit: params.get('edit') === 'true',
  };
}

export function syncUrlParams(next: {
  realmId: string;
  mapId: string;
  pinId?: string;
  edit: boolean;
}): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  params.set('realm', next.realmId);
  params.set('map', next.mapId);
  if (next.pinId) {
    params.set('pin', next.pinId);
  } else {
    params.delete('pin');
  }
  if (next.edit) {
    params.set('edit', 'true');
  }
  const query = params.toString();
  const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);
}
