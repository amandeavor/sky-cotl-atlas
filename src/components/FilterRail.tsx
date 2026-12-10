import { useRef, useState } from 'react';
import type { PinType } from '../data/schema';
import { PIN_COLORS } from '../engine/markers';

export interface FilterState {
  showWL: boolean;
  showRegular: boolean;
  showSeasonal: boolean;
  showPortals: boolean;
  hideCollected: boolean;
  search: string;
  seasonFilter: string;
}

export interface FilterRailProps {
  filters: FilterState;
  onChangeFilters: (next: FilterState) => void;
  availableSeasons: string[];
  counts: Record<PinType, number>;
  onResetWingedLights: () => void;
  onExportProgress: () => void;
  onImportProgress: (jsonText: string) => void;
  importError: string | null;
}

export function FilterRail({
  filters,
  onChangeFilters,
  availableSeasons,
  counts,
  onResetWingedLights,
  onExportProgress,
  onImportProgress,
  importError,
}: FilterRailProps) {
  const [openMobile, setOpenMobile] = useState(false);
  const [confirmEden, setConfirmEden] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const toggle = (key: keyof FilterState) => {
    onChangeFilters({ ...filters, [key]: !filters[key] });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportProgress(text);
    e.target.value = '';
  };

  const content = (
    <div className="flex flex-col gap-3 p-3 text-xs">
      <div>
        <label
          htmlFor="sky-search"
          className="block text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1"
        >
          Search Pins
        </label>
        <input
          id="sky-search"
          type="text"
          value={filters.search}
          onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
          placeholder="Name, area, emote, hint..."
          className="w-full bg-[#09090B] border border-[#27272A] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
        />
      </div>

      <div className="space-y-1.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
          Layers
        </div>

        <LayerToggle
          label="Winged Lights"
          color={PIN_COLORS.winged_light}
          count={counts.winged_light}
          checked={filters.showWL}
          onChange={() => toggle('showWL')}
        />
        <LayerToggle
          label="Regular Spirits"
          color={PIN_COLORS.regular_spirit}
          count={counts.regular_spirit}
          checked={filters.showRegular}
          onChange={() => toggle('showRegular')}
        />
        <LayerToggle
          label="Seasonal Spirits"
          color={PIN_COLORS.seasonal_spirit}
          count={counts.seasonal_spirit}
          checked={filters.showSeasonal}
          onChange={() => toggle('showSeasonal')}
        />
        <LayerToggle
          label="Portals"
          color={PIN_COLORS.portal}
          count={counts.portal}
          checked={filters.showPortals}
          onChange={() => toggle('showPortals')}
        />
      </div>

      {availableSeasons.length > 0 && (
        <div>
          <label
            htmlFor="sky-season"
            className="block text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1"
          >
            Season Filter
          </label>
          <select
            id="sky-season"
            value={filters.seasonFilter}
            onChange={(e) =>
              onChangeFilters({ ...filters, seasonFilter: e.target.value })
            }
            className="w-full bg-[#09090B] border border-[#27272A] px-2 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500"
          >
            <option value="">All Seasons</option>
            {availableSeasons.map((season) => (
              <option key={season} value={season}>
                {season}
              </option>
            ))}
          </select>
        </div>
      )}

      <label className="flex items-center justify-between border border-[#27272A] bg-[#09090B] px-2.5 py-2 cursor-pointer">
        <span className="text-zinc-300">Hide Collected</span>
        <input
          type="checkbox"
          checked={filters.hideCollected}
          onChange={() => toggle('hideCollected')}
          className="accent-amber-400"
        />
      </label>

      <div className="pt-2 border-t border-[#27272A] space-y-2">
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
          Progress & Backup
        </div>

        {!confirmEden ? (
          <button
            type="button"
            onClick={() => setConfirmEden(true)}
            className="w-full border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 px-2.5 py-1.5 text-xs font-medium transition-colors text-left"
          >
            Reset Winged Lights (Eden Rebirth)
          </button>
        ) : (
          <div className="border border-red-500/50 bg-red-500/10 p-2 space-y-2">
            <p className="text-[11px] text-red-200">
              Clear all collected Winged Lights? Spirits stay unlocked.
            </p>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onResetWingedLights();
                  setConfirmEden(false);
                }}
                className="flex-1 bg-red-600 hover:bg-red-500 text-white py-1 text-[11px] font-medium"
              >
                Confirm Rebirth
              </button>
              <button
                type="button"
                onClick={() => setConfirmEden(false)}
                className="flex-1 border border-[#27272A] bg-[#09090B] text-zinc-300 py-1 text-[11px]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={onExportProgress}
            className="flex-1 border border-[#27272A] bg-[#09090B] hover:border-zinc-600 text-zinc-200 py-1.5 text-[11px] font-mono"
          >
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 border border-[#27272A] bg-[#09090B] hover:border-zinc-600 text-zinc-200 py-1.5 text-[11px] font-mono"
          >
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>

        {importError && (
          <p className="text-[11px] font-mono text-red-400">{importError}</p>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden md:block w-64 shrink-0 border-r border-[#27272A] bg-[#121215] overflow-y-auto">
        {content}
      </aside>

      {/* Mobile floating filter toggle + drawer */}
      <div className="md:hidden">
        <button
          type="button"
          onClick={() => setOpenMobile((prev) => !prev)}
          className="fixed top-24 left-3 z-[700] border border-[#27272A] bg-[#121215]/95 px-3 py-1.5 text-xs font-mono text-zinc-200 shadow-lg"
        >
          {openMobile ? 'Close Filters' : 'Filters'}
        </button>
        {openMobile && (
          <div className="fixed inset-x-3 top-34 z-[700] max-h-[65vh] overflow-y-auto border border-[#27272A] bg-[#121215] shadow-2xl">
            {content}
          </div>
        )}
      </div>
    </>
  );
}

interface LayerToggleProps {
  label: string;
  color: string;
  count: number;
  checked: boolean;
  onChange: () => void;
}

function LayerToggle({ label, color, count, checked, onChange }: LayerToggleProps) {
  return (
    <label className="flex items-center justify-between border border-[#27272A] bg-[#09090B] px-2.5 py-1.5 cursor-pointer hover:border-zinc-700">
      <span className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={checked}
          onChange={onChange}
          className="sr-only"
        />
        <span
          className="h-2.5 w-2.5 rounded-full transition-opacity"
          style={{
            backgroundColor: color,
            opacity: checked ? 1 : 0.25,
          }}
        />
        <span className={checked ? 'text-zinc-200' : 'text-zinc-500'}>
          {label}
        </span>
      </span>
      <span className="font-mono text-[11px] text-zinc-500">{count}</span>
    </label>
  );
}
