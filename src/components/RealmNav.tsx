import { REALM_META } from '../data/registry';
import type { RealmData } from '../data/schema';

export interface RealmNavProps {
  activeRealmId: string;
  activeRealm: RealmData | null;
  activeMapId: string;
  onSelectRealm: (realmId: string) => void;
  onSelectMap: (mapId: string) => void;
  globalWLCollected: number;
  globalWLTotal: number;
  globalSpiritsUnlocked: number;
  globalSpiritsTotal: number;
  editMode: boolean;
}

export function RealmNav({
  activeRealmId,
  activeRealm,
  activeMapId,
  onSelectRealm,
  onSelectMap,
  globalWLCollected,
  globalWLTotal,
  globalSpiritsUnlocked,
  globalSpiritsTotal,
  editMode,
}: RealmNavProps) {
  return (
    <header className="shrink-0 border-b border-[#27272A] bg-[#121215] z-30">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />
            <span className="text-xs font-semibold tracking-wider uppercase text-zinc-100">
              Sky Atlas
            </span>
            {editMode && (
              <span className="border border-amber-500/50 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono uppercase text-amber-300">
                EDIT
              </span>
            )}
          </div>

          <nav
            aria-label="Realms"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
          >
            {REALM_META.map((realm) => {
              const active = realm.id === activeRealmId;
              return (
                <button
                  key={realm.id}
                  type="button"
                  onClick={() => onSelectRealm(realm.id)}
                  className={`shrink-0 px-2.5 py-1 text-xs font-medium transition-colors border ${
                    active
                      ? 'bg-zinc-100 text-[#09090B] border-zinc-100'
                      : 'bg-[#09090B] text-zinc-400 border-[#27272A] hover:text-zinc-100 hover:border-zinc-600'
                  }`}
                >
                  <span className="hidden md:inline">{realm.name}</span>
                  <span className="md:hidden">{realm.shortName}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs shrink-0">
          <div className="flex items-center gap-1.5 border border-[#27272A] bg-[#09090B] px-2 py-1">
            <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
            <span className="text-zinc-400">WL</span>
            <span className="text-zinc-100 font-semibold">
              {globalWLCollected}/{globalWLTotal}
            </span>
          </div>
          <div className="flex items-center gap-1.5 border border-[#27272A] bg-[#09090B] px-2 py-1">
            <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
            <span className="text-zinc-400">SP</span>
            <span className="text-zinc-100 font-semibold">
              {globalSpiritsUnlocked}/{globalSpiritsTotal}
            </span>
          </div>
        </div>
      </div>

      {activeRealm && activeRealm.maps.length > 1 && (
        <div className="flex items-center gap-1.5 px-3 py-1.5 border-t border-[#27272A] bg-[#09090B] overflow-x-auto">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 shrink-0 mr-1">
            Area
          </span>
          {activeRealm.maps.map((subMap) => {
            const active = subMap.id === activeMapId;
            return (
              <button
                key={subMap.id}
                type="button"
                onClick={() => onSelectMap(subMap.id)}
                className={`shrink-0 px-2 py-0.5 text-[11px] font-mono transition-colors border ${
                  active
                    ? 'border-emerald-400/70 bg-emerald-400/10 text-emerald-300'
                    : 'border-[#27272A] bg-[#121215] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {subMap.label}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
}
