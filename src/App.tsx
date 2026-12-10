import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { FilterRail, type FilterState } from './components/FilterRail';
import { MapViewport } from './components/MapViewport';
import { PinInspector } from './components/PinInspector';
import { RealmNav } from './components/RealmNav';

const PinEditorOverlay = lazy(() => import('./components/PinEditorOverlay'));
import { loadAllRealms, loadRealm, REALM_META } from './data/registry';
import type { MapPin, PinType, ProgressState, RealmData } from './data/schema';
import {
  exportProgressJson,
  loadProgress,
  parseImportedProgress,
  readUrlParams,
  resetWingedLights,
  saveProgress,
  syncUrlParams,
} from './engine/storage';

const DEFAULT_FILTERS: FilterState = {
  showWL: true,
  showRegular: true,
  showSeasonal: false,
  showPortals: true,
  hideCollected: false,
  search: '',
  seasonFilter: '',
};

export default function App() {
  const initialParams = useMemo(() => readUrlParams(), []);
  const [editMode] = useState(initialParams.edit);

  const [activeRealmId, setActiveRealmId] = useState<string>(() => {
    const valid = REALM_META.some((r) => r.id === initialParams.realm);
    return valid && initialParams.realm ? initialParams.realm : 'isle';
  });
  const [activeMapId, setActiveMapId] = useState<string>(initialParams.map ?? '');
  const [selectedPinId, setSelectedPinId] = useState<string | undefined>(
    initialParams.pin,
  );

  const [activeRealm, setActiveRealm] = useState<RealmData | null>(null);
  const [allRealms, setAllRealms] = useState<RealmData[]>([]);
  const [progress, setProgress] = useState<ProgressState>(() => loadProgress());
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [importError, setImportError] = useState<string | null>(null);
  const [hoverCoords, setHoverCoords] = useState<[number, number] | null>(null);

  // Load all realms once for global counters
  useEffect(() => {
    void loadAllRealms().then(setAllRealms);
  }, []);

  // Load active realm whenever activeRealmId changes
  useEffect(() => {
    let cancelled = false;
    void loadRealm(activeRealmId).then((data) => {
      if (cancelled) return;
      setActiveRealm(data);
      setActiveMapId((prev) => {
        if (prev && data.maps.some((m) => m.id === prev)) {
          return prev;
        }
        return data.defaultMapId;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [activeRealmId]);

  // Sync URL query parameters
  useEffect(() => {
    if (!activeMapId) return;
    syncUrlParams({
      realmId: activeRealmId,
      mapId: activeMapId,
      pinId: selectedPinId,
      edit: editMode,
    });
  }, [activeRealmId, activeMapId, selectedPinId, editMode]);

  // Close inspector on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedPinId(undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeSubMap = useMemo(() => {
    if (!activeRealm) return null;
    return (
      activeRealm.maps.find((m) => m.id === activeMapId) ??
      activeRealm.maps[0] ??
      null
    );
  }, [activeRealm, activeMapId]);

  const collectedSet = useMemo(
    () => new Set([...progress.collectedWL, ...progress.unlockedSpirits]),
    [progress.collectedWL, progress.unlockedSpirits],
  );

  const globalTotals = useMemo(() => {
    let wlTotal = 0;
    let spTotal = 0;
    const wlIds = new Set<string>();
    const spIds = new Set<string>();

    for (const realm of allRealms) {
      for (const m of realm.maps) {
        for (const p of m.pins) {
          if (p.type === 'winged_light') {
            wlTotal++;
            wlIds.add(p.id);
          } else if (p.type === 'regular_spirit' || p.type === 'seasonal_spirit') {
            spTotal++;
            spIds.add(p.id);
          }
        }
      }
    }

    const wlCollected = progress.collectedWL.filter((id) => wlIds.has(id)).length;
    const spUnlocked = progress.unlockedSpirits.filter((id) =>
      spIds.has(id),
    ).length;

    return { wlTotal, spTotal, wlCollected, spUnlocked };
  }, [allRealms, progress]);

  const availableSeasons = useMemo(() => {
    if (!activeSubMap) return [];
    const set = new Set<string>();
    for (const p of activeSubMap.pins) {
      if (p.season) set.add(p.season);
    }
    return Array.from(set).sort();
  }, [activeSubMap]);

  const pinCounts = useMemo<Record<PinType, number>>(() => {
    const counts: Record<PinType, number> = {
      winged_light: 0,
      regular_spirit: 0,
      seasonal_spirit: 0,
      portal: 0,
    };
    if (!activeSubMap) return counts;
    for (const p of activeSubMap.pins) {
      counts[p.type]++;
    }
    return counts;
  }, [activeSubMap]);

  const filteredPins = useMemo(() => {
    if (!activeSubMap) return [];
    const query = filters.search.trim().toLowerCase();

    return activeSubMap.pins.filter((pin) => {
      if (pin.type === 'winged_light' && !filters.showWL) return false;
      if (pin.type === 'regular_spirit' && !filters.showRegular) return false;
      if (pin.type === 'seasonal_spirit' && !filters.showSeasonal) return false;
      if (pin.type === 'portal' && !filters.showPortals) return false;

      if (filters.hideCollected && collectedSet.has(pin.id)) return false;

      if (filters.seasonFilter && pin.season !== filters.seasonFilter) {
        return false;
      }

      if (query) {
        const haystack = [
          pin.name,
          pin.subArea,
          pin.hint,
          pin.season ?? '',
          pin.emote ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }, [activeSubMap, filters, collectedSet]);

  const selectedPin = useMemo(() => {
    if (!activeSubMap || !selectedPinId) return null;
    return activeSubMap.pins.find((p) => p.id === selectedPinId) ?? null;
  }, [activeSubMap, selectedPinId]);

  const handleSelectRealm = useCallback((realmId: string) => {
    setActiveRealmId(realmId);
    setActiveMapId('');
    setSelectedPinId(undefined);
  }, []);

  const handleSelectMap = useCallback((mapId: string) => {
    setActiveMapId(mapId);
    setSelectedPinId(undefined);
  }, []);

  const handleToggleCollected = useCallback((pin: MapPin) => {
    setProgress((prev) => {
      const isWL = pin.type === 'winged_light';
      const listKey = isWL ? 'collectedWL' : 'unlockedSpirits';
      const exists = prev[listKey].includes(pin.id);
      const nextList = exists
        ? prev[listKey].filter((id) => id !== pin.id)
        : [...prev[listKey], pin.id];
      const next: ProgressState = {
        ...prev,
        [listKey]: nextList,
      };
      saveProgress(next);
      return next;
    });
  }, []);

  const handleResetWingedLights = useCallback(() => {
    setProgress((prev) => resetWingedLights(prev));
  }, []);

  const handleExportProgress = useCallback(() => {
    const json = exportProgressJson(progress);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sky-atlas-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [progress]);

  const handleImportProgress = useCallback((jsonText: string) => {
    try {
      const imported = parseImportedProgress(jsonText);
      saveProgress(imported);
      setProgress(imported);
      setImportError(null);
    } catch {
      setImportError('Invalid progress JSON file.');
    }
  }, []);

  const handleUpdateRealm = useCallback((nextRealm: RealmData) => {
    setActiveRealm(nextRealm);
    setAllRealms((prev) =>
      prev.map((r) => (r.id === nextRealm.id ? nextRealm : r)),
    );
  }, []);

  const handleMapClickPixel = useCallback(
    (coords: [number, number]) => {
      if (!editMode || !activeRealm || !activeSubMap) return;
      if (!selectedPinId) {
        setSelectedPinId(undefined);
        return;
      }

      const nextRealm: RealmData = {
        ...activeRealm,
        maps: activeRealm.maps.map((m) =>
          m.id === activeSubMap.id
            ? {
                ...m,
                pins: m.pins.map((p) =>
                  p.id === selectedPinId
                    ? { ...p, coords, coordStatus: 'verified' }
                    : p,
                ),
              }
            : m,
        ),
      };
      handleUpdateRealm(nextRealm);

      // Advance to the next unplaced/draft pin in this sub-map
      const updatedMap = nextRealm.maps.find((m) => m.id === activeSubMap.id);
      const nextPin = updatedMap?.pins.find(
        (p) =>
          p.id !== selectedPinId &&
          (p.coordStatus === 'unplaced' || p.coordStatus === 'vision_draft'),
      );
      setSelectedPinId(nextPin?.id);
    },
    [editMode, activeRealm, activeSubMap, selectedPinId, handleUpdateRealm],
  );

  const handlePinDragEnd = useCallback(
    (pinId: string, coords: [number, number]) => {
      if (!editMode || !activeRealm || !activeSubMap) return;
      const nextRealm: RealmData = {
        ...activeRealm,
        maps: activeRealm.maps.map((m) =>
          m.id === activeSubMap.id
            ? {
                ...m,
                pins: m.pins.map((p) =>
                  p.id === pinId ? { ...p, coords, coordStatus: 'verified' } : p,
                ),
              }
            : m,
        ),
      };
      handleUpdateRealm(nextRealm);
      setSelectedPinId(pinId);
    },
    [editMode, activeRealm, activeSubMap, handleUpdateRealm],
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#09090B] text-zinc-100 overflow-hidden">
      <RealmNav
        activeRealmId={activeRealmId}
        activeRealm={activeRealm}
        activeMapId={activeSubMap?.id ?? ''}
        onSelectRealm={handleSelectRealm}
        onSelectMap={handleSelectMap}
        globalWLCollected={globalTotals.wlCollected}
        globalWLTotal={globalTotals.wlTotal}
        globalSpiritsUnlocked={globalTotals.spUnlocked}
        globalSpiritsTotal={globalTotals.spTotal}
        editMode={editMode}
      />

      <div className="flex-1 flex min-h-0 relative">
        <FilterRail
          filters={filters}
          onChangeFilters={setFilters}
          availableSeasons={availableSeasons}
          counts={pinCounts}
          onResetWingedLights={handleResetWingedLights}
          onExportProgress={handleExportProgress}
          onImportProgress={handleImportProgress}
          importError={importError}
        />

        <main className="flex-1 min-w-0 min-h-0 relative">
          {activeSubMap ? (
            <MapViewport
              subMap={activeSubMap}
              pins={
                editMode
                  ? activeSubMap.pins
                  : filteredPins
              }
              selectedPinId={selectedPinId}
              collectedSet={collectedSet}
              editMode={editMode}
              onSelectPin={(pin) => setSelectedPinId(pin.id)}
              onClearSelection={() => setSelectedPinId(undefined)}
              onPortalNavigate={handleSelectMap}
              onMapClickPixel={editMode ? handleMapClickPixel : undefined}
              onPinDragEnd={editMode ? handlePinDragEnd : undefined}
              onHoverCoords={editMode ? setHoverCoords : undefined}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center font-mono text-xs text-zinc-500">
              INITIALIZING ATLAS...
            </div>
          )}
        </main>

        {!editMode && selectedPin && (
          <PinInspector
            pin={selectedPin}
            collected={collectedSet.has(selectedPin.id)}
            onToggleCollected={handleToggleCollected}
            onClose={() => setSelectedPinId(undefined)}
            onPortalNavigate={handleSelectMap}
          />
        )}

        {editMode && activeRealm && activeSubMap && (
          <Suspense
            fallback={
              <aside className="w-72 shrink-0 border-l border-[#27272A] bg-[#121215] p-4 font-mono text-xs text-zinc-500">
                LOADING EDITOR...
              </aside>
            }
          >
            <PinEditorOverlay
              realm={activeRealm}
              activeMapId={activeSubMap.id}
              selectedPinId={selectedPinId}
              hoverCoords={hoverCoords}
              onSelectPin={setSelectedPinId}
              onUpdateRealm={handleUpdateRealm}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}
