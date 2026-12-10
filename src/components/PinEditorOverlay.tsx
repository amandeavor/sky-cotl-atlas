import { useCallback, useEffect, useMemo, useState } from 'react';
import { RealmDataSchema, type MapPin, type PinType, type RealmData } from '../data/schema';
import { PIN_COLORS } from '../engine/markers';

export interface PinEditorOverlayProps {
  realm: RealmData;
  activeMapId: string;
  selectedPinId?: string;
  hoverCoords: [number, number] | null;
  onSelectPin: (pinId: string | undefined) => void;
  onUpdateRealm: (nextRealm: RealmData) => void;
}

export default function PinEditorOverlay({
  realm,
  activeMapId,
  selectedPinId,
  hoverCoords,
  onSelectPin,
  onUpdateRealm,
}: PinEditorOverlayProps) {
  const [queueFilter, setQueueFilter] = useState<'needs_review' | 'all'>('needs_review');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [newPinName, setNewPinName] = useState('');
  const [newPinType, setNewPinType] = useState<PinType>('winged_light');

  const activeSubMap = useMemo(
    () => realm.maps.find((m) => m.id === activeMapId) ?? realm.maps[0],
    [realm, activeMapId],
  );

  const queuePins = useMemo(() => {
    if (!activeSubMap) return [];
    if (queueFilter === 'all') return activeSubMap.pins;
    return activeSubMap.pins.filter(
      (p) => p.coordStatus === 'unplaced' || p.coordStatus === 'vision_draft',
    );
  }, [activeSubMap, queueFilter]);

  const unverifiedPins = useMemo(() => {
    if (!activeSubMap) return [];
    return activeSubMap.pins.filter((p) => p.coordStatus !== 'verified');
  }, [activeSubMap]);

  const selectedPin = useMemo(
    () => activeSubMap?.pins.find((p) => p.id === selectedPinId) ?? null,
    [activeSubMap, selectedPinId],
  );

  const flashBanner = useCallback((msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const mutatePins = useCallback(
    (updater: (pins: MapPin[]) => MapPin[]) => {
      const nextRealm: RealmData = {
        ...realm,
        maps: realm.maps.map((m) =>
          m.id === activeSubMap.id ? { ...m, pins: updater(m.pins) } : m,
        ),
      };
      onUpdateRealm(nextRealm);
    },
    [realm, activeSubMap, onUpdateRealm],
  );

  const selectNextUnverified = useCallback(
    (afterPinId?: string) => {
      if (!activeSubMap) return;
      const remaining = activeSubMap.pins.filter(
        (p) => p.coordStatus !== 'verified' && p.id !== afterPinId,
      );
      if (remaining.length === 0) {
        onSelectPin(undefined);
        flashBanner('All pins in this sub-map are verified.');
        return;
      }
      const currentIdx = afterPinId
        ? activeSubMap.pins.findIndex((p) => p.id === afterPinId)
        : -1;
      const after = activeSubMap.pins.find(
        (p, idx) => idx > currentIdx && p.coordStatus !== 'verified',
      );
      onSelectPin((after ?? remaining[0]).id);
    },
    [activeSubMap, onSelectPin, flashBanner],
  );

  const handleVerifySelected = useCallback(() => {
    if (!selectedPin) return;
    mutatePins((pins) =>
      pins.map((p) =>
        p.id === selectedPin.id ? { ...p, coordStatus: 'verified' } : p,
      ),
    );
    flashBanner(`Verified: ${selectedPin.name}`);
    selectNextUnverified(selectedPin.id);
  }, [selectedPin, mutatePins, flashBanner, selectNextUnverified]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedPin) return;
    mutatePins((pins) => pins.filter((p) => p.id !== selectedPin.id));
    flashBanner(`Removed: ${selectedPin.name}`);
    onSelectPin(undefined);
  }, [selectedPin, mutatePins, flashBanner, onSelectPin]);

  const handleExportRealmJson = useCallback(
    (copyToClipboard = false) => {
      const parsed = RealmDataSchema.safeParse(realm);
      if (!parsed.success) {
        flashBanner(`Zod validation failed: ${parsed.error.issues[0]?.message ?? 'invalid'}`);
        return;
      }
      const formatted = JSON.stringify(parsed.data, null, 2) + '\n';

      if (copyToClipboard && navigator.clipboard) {
        void navigator.clipboard.writeText(formatted).then(() => {
          flashBanner(`Copied ${realm.id}.json to clipboard`);
        });
        return;
      }

      const blob = new Blob([formatted], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${realm.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flashBanner(`Exported ${realm.id}.json`);
    },
    [realm, flashBanner],
  );

  const handleAddCustomPin = useCallback(() => {
    const trimmed = newPinName.trim();
    if (!trimmed || !activeSubMap) return;
    const slug = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const id = `${realm.id}_custom_${slug}_${Date.now().toString(36).slice(-4)}`;
    const center: [number, number] = [
      Math.round(activeSubMap.dimensions[0] / 2),
      Math.round(activeSubMap.dimensions[1] / 2),
    ];
    const newPin: MapPin = {
      id,
      type: newPinType,
      subArea: activeSubMap.label,
      name: trimmed,
      coords: center,
      coordStatus: 'unplaced',
      hint: 'Custom pin added in editor.',
    };
    mutatePins((pins) => [...pins, newPin]);
    setNewPinName('');
    onSelectPin(id);
    flashBanner(`Added ${trimmed} — click map to place`);
  }, [newPinName, newPinType, activeSubMap, realm.id, mutatePins, onSelectPin, flashBanner]);

  // Keyboard shortcuts: V (verify), N (next unverified), Delete (remove), Ctrl/Cmd+S (export)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleExportRealmJson(false);
        return;
      }

      if (isTyping) return;

      if (e.key.toLowerCase() === 'v' && selectedPin) {
        e.preventDefault();
        handleVerifySelected();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        selectNextUnverified(selectedPin?.id);
      } else if (e.key === 'Delete' && selectedPin) {
        e.preventDefault();
        handleDeleteSelected();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedPin,
    handleVerifySelected,
    selectNextUnverified,
    handleDeleteSelected,
    handleExportRealmJson,
  ]);

  if (!activeSubMap) return null;

  return (
    <aside className="w-72 shrink-0 border-l border-[#27272A] bg-[#121215] flex flex-col min-h-0 z-20">
      <div className="p-3 border-b border-[#27272A] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300">
            Authoring Queue
          </span>
          <span className="text-[11px] font-mono text-zinc-400">
            {unverifiedPins.length} unverified
          </span>
        </div>

        <div className="flex gap-1 text-[11px] font-mono">
          <button
            type="button"
            onClick={() => setQueueFilter('needs_review')}
            className={`flex-1 py-1 border ${
              queueFilter === 'needs_review'
                ? 'border-amber-500/60 bg-amber-500/10 text-amber-200'
                : 'border-[#27272A] bg-[#09090B] text-zinc-400'
            }`}
          >
            Unplaced / Draft
          </button>
          <button
            type="button"
            onClick={() => setQueueFilter('all')}
            className={`flex-1 py-1 border ${
              queueFilter === 'all'
                ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                : 'border-[#27272A] bg-[#09090B] text-zinc-400'
            }`}
          >
            All ({activeSubMap.pins.length})
          </button>
        </div>

        <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 bg-[#09090B] border border-[#27272A] px-2 py-1">
          <span>CURSOR</span>
          <span className="text-zinc-200">
            {hoverCoords ? `[${hoverCoords[0]}, ${hoverCoords[1]}]` : '[---, ---]'}
          </span>
        </div>

        {statusBanner && (
          <div className="border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-mono text-emerald-300">
            {statusBanner}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#27272A]">
        {queuePins.length === 0 ? (
          <div className="p-4 text-xs font-mono text-zinc-500 text-center">
            No pins in this queue.
          </div>
        ) : (
          queuePins.map((pin) => {
            const active = pin.id === selectedPinId;
            return (
              <button
                key={pin.id}
                type="button"
                onClick={() => onSelectPin(pin.id)}
                className={`w-full text-left px-3 py-2 transition-colors ${
                  active ? 'bg-zinc-800/80' : 'hover:bg-[#09090B]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: PIN_COLORS[pin.type] }}
                    />
                    <span className="text-xs font-medium text-zinc-100 truncate">
                      {pin.name}
                    </span>
                  </span>
                  <span
                    className={`text-[9px] font-mono uppercase px-1 py-0.5 border shrink-0 ${
                      pin.coordStatus === 'verified'
                        ? 'border-emerald-500/40 text-emerald-300'
                        : pin.coordStatus === 'vision_draft'
                          ? 'border-amber-500/40 text-amber-300'
                          : 'border-zinc-700 text-zinc-400'
                    }`}
                  >
                    {pin.coordStatus === 'vision_draft'
                      ? 'draft'
                      : pin.coordStatus}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono text-zinc-500">
                  <span className="truncate">{pin.subArea}</span>
                  <span>
                    [{pin.coords[0]},{pin.coords[1]}]
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      <div className="p-3 border-t border-[#27272A] space-y-2 bg-[#09090B]">
        {selectedPin && (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={handleVerifySelected}
              className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white py-1 text-[11px] font-mono"
            >
              Verify (V)
            </button>
            <button
              type="button"
              onClick={() => selectNextUnverified(selectedPin.id)}
              className="flex-1 border border-[#27272A] bg-[#121215] text-zinc-200 py-1 text-[11px] font-mono"
            >
              Next (N)
            </button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="border border-red-500/40 bg-red-500/10 text-red-300 px-2 py-1 text-[11px] font-mono"
              title="Delete selected pin (Del)"
            >
              Del
            </button>
          </div>
        )}

        <div className="flex gap-1">
          <select
            value={newPinType}
            onChange={(e) => setNewPinType(e.target.value as PinType)}
            className="bg-[#121215] border border-[#27272A] px-1.5 py-1 text-[11px] text-zinc-300"
          >
            <option value="winged_light">WL</option>
            <option value="regular_spirit">Reg</option>
            <option value="seasonal_spirit">Seas</option>
            <option value="portal">Portal</option>
          </select>
          <input
            type="text"
            value={newPinName}
            onChange={(e) => setNewPinName(e.target.value)}
            placeholder="New custom pin..."
            className="flex-1 min-w-0 bg-[#121215] border border-[#27272A] px-2 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-600"
          />
          <button
            type="button"
            onClick={handleAddCustomPin}
            className="border border-[#27272A] bg-[#121215] hover:border-zinc-500 px-2 py-1 text-[11px] font-mono text-zinc-200"
          >
            +
          </button>
        </div>

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => handleExportRealmJson(false)}
            className="flex-1 bg-zinc-100 hover:bg-white text-[#09090B] py-1.5 text-[11px] font-mono font-semibold"
          >
            Download {realm.id}.json
          </button>
          <button
            type="button"
            onClick={() => handleExportRealmJson(true)}
            className="border border-[#27272A] bg-[#121215] hover:border-zinc-500 text-zinc-200 px-2.5 py-1.5 text-[11px] font-mono"
          >
            Copy
          </button>
        </div>

        <div className="text-[10px] font-mono text-zinc-500 leading-tight">
          Click map to place selected pin · Drag markers to nudge · Ctrl/Cmd+S to export
        </div>
      </div>
    </aside>
  );
}
