import type { MapPin } from '../data/schema';
import { PIN_COLORS, PIN_LABELS } from '../engine/markers';

export interface PinInspectorProps {
  pin: MapPin;
  collected: boolean;
  onToggleCollected: (pin: MapPin) => void;
  onClose: () => void;
  onPortalNavigate: (targetMapId: string) => void;
}

export function PinInspector({
  pin,
  collected,
  onToggleCollected,
  onClose,
  onPortalNavigate,
}: PinInspectorProps) {
  const accent = PIN_COLORS[pin.type];
  const isPortal = pin.type === 'portal';
  const isWL = pin.type === 'winged_light';

  return (
    <aside
      aria-label="Pin Details"
      className="fixed inset-x-0 bottom-0 z-[800] md:static md:w-80 shrink-0 border-t md:border-t-0 md:border-l border-[#27272A] bg-[#121215] p-4 flex flex-col gap-3 max-h-[55vh] md:max-h-none overflow-y-auto shadow-2xl md:shadow-none"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: accent }}
            />
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
              {PIN_LABELS[pin.type]}
            </span>
          </div>
          <h2 className="text-base font-semibold text-zinc-100 leading-snug">
            {pin.name}
          </h2>
          <p className="text-xs font-mono text-zinc-500">{pin.subArea}</p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="border border-[#27272A] bg-[#09090B] px-2 py-1 text-xs font-mono text-zinc-400 hover:text-zinc-100"
        >
          ESC
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
        <div className="border border-[#27272A] bg-[#09090B] px-2.5 py-1.5">
          <div className="text-zinc-500 text-[10px]">COORDS</div>
          <div className="text-zinc-200">
            [{pin.coords[0]}, {pin.coords[1]}]
          </div>
        </div>
        <div className="border border-[#27272A] bg-[#09090B] px-2.5 py-1.5">
          <div className="text-zinc-500 text-[10px]">STATUS</div>
          <div className="text-zinc-200 uppercase">{pin.coordStatus}</div>
        </div>
      </div>

      {(pin.season || pin.emote) && (
        <div className="border border-[#27272A] bg-[#09090B] p-2.5 space-y-1 text-xs">
          {pin.season && (
            <div className="flex justify-between">
              <span className="text-zinc-500">Season</span>
              <span className="text-violet-300 font-medium">{pin.season}</span>
            </div>
          )}
          {pin.emote && (
            <div className="flex justify-between">
              <span className="text-zinc-500">Emote / Call</span>
              <span className="text-zinc-200">{pin.emote}</span>
            </div>
          )}
        </div>
      )}

      <div className="border border-[#27272A] bg-[#09090B] p-3">
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1">
          Location Hint
        </div>
        <p className="text-xs text-zinc-300 leading-relaxed">
          {pin.hint || 'No location hint recorded yet.'}
        </p>
      </div>

      <div className="mt-auto pt-2 flex flex-col gap-2">
        {isPortal && pin.targetMapId ? (
          <button
            type="button"
            onClick={() => onPortalNavigate(pin.targetMapId!)}
            className="w-full py-2 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-[#09090B] transition-colors"
          >
            Enter Sub-Map
          </button>
        ) : !isPortal ? (
          <button
            type="button"
            onClick={() => onToggleCollected(pin)}
            className={`w-full py-2 text-xs font-semibold border transition-colors ${
              collected
                ? 'border-[#27272A] bg-[#09090B] text-zinc-300 hover:border-zinc-500'
                : 'border-transparent bg-zinc-100 text-[#09090B] hover:bg-white'
            }`}
          >
            {collected
              ? isWL
                ? 'Collected (Mark Uncollected)'
                : 'Unlocked (Mark Locked)'
              : isWL
                ? 'Mark Winged Light Collected'
                : 'Mark Spirit Unlocked'}
          </button>
        ) : null}

        {pin.wikiUrl && (
          <a
            href={pin.wikiUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full text-center border border-[#27272A] bg-[#09090B] hover:border-zinc-600 py-1.5 text-[11px] font-mono text-zinc-400 hover:text-zinc-200"
          >
            Open Sky Wiki ↗
          </a>
        )}
      </div>
    </aside>
  );
}
