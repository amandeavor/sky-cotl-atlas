import L from 'leaflet';
import type { MapPin, PinType } from '../data/schema';

export const PIN_COLORS: Record<PinType, string> = {
  winged_light: '#F59E0B',
  regular_spirit: '#38BDF8',
  seasonal_spirit: '#A78BFA',
  portal: '#34D399',
};

export const PIN_LABELS: Record<PinType, string> = {
  winged_light: 'Winged Light',
  regular_spirit: 'Regular Spirit',
  seasonal_spirit: 'Seasonal Spirit',
  portal: 'Sub-Map Portal',
};

export const PIN_Z_INDEX: Record<PinType, number> = {
  winged_light: 300,
  portal: 250,
  regular_spirit: 200,
  seasonal_spirit: 100,
};

export interface MarkerVisualOptions {
  collected: boolean;
  selected: boolean;
  editMode: boolean;
}

function getInnerGlyph(type: PinType, color: string): string {
  switch (type) {
    case 'winged_light':
      // Radiant star/flame diamond
      return `<path d="M22 12.5L24.7 19.3L31.5 22L24.7 24.7L22 31.5L19.3 24.7L12.5 22L19.3 19.3Z" fill="${color}" stroke="#09090B" stroke-width="1.5" stroke-linejoin="round"/>`;
    case 'regular_spirit':
      // Classic spirit orb with inner core
      return `<circle cx="22" cy="22" r="7" fill="${color}" stroke="#09090B" stroke-width="1.75"/>
              <circle cx="22" cy="22" r="2.4" fill="#09090B"/>`;
    case 'seasonal_spirit':
      // Hexagonal/diamond seasonal spirit
      return `<polygon points="22,13.5 29.5,18 29.5,26 22,30.5 14.5,26 14.5,18" fill="${color}" stroke="#09090B" stroke-width="1.75" stroke-linejoin="round"/>
              <circle cx="22" cy="22" r="2.2" fill="#09090B"/>`;
    case 'portal':
      // Portal gateway ring with arrow
      return `<circle cx="22" cy="22" r="8" fill="#09090B" stroke="${color}" stroke-width="2.2"/>
              <path d="M19.5 19L25.5 22L19.5 25Z" fill="${color}"/>`;
  }
}

export function createPinDivIcon(
  pin: MapPin,
  opts: MarkerVisualOptions,
): L.DivIcon {
  const color = PIN_COLORS[pin.type];
  const opacity = opts.collected && !opts.editMode ? 0.36 : 1;

  const selectedRing = opts.selected
    ? `<circle cx="22" cy="22" r="14" fill="none" stroke="#FFFFFF" stroke-width="2" />`
    : '';

  const draftRing =
    opts.editMode && pin.coordStatus === 'vision_draft'
      ? `<circle class="sky-draft-ring" cx="22" cy="22" r="16" fill="none" stroke="${color}" stroke-width="1.75" stroke-dasharray="3 3" />`
      : '';

  const verifiedDot =
    opts.editMode && pin.coordStatus === 'verified'
      ? `<circle cx="31" cy="13" r="3.2" fill="#10B981" stroke="#09090B" stroke-width="1.2" />`
      : '';

  const collectedBadge =
    opts.collected && !opts.editMode
      ? `<circle cx="30" cy="14" r="4.5" fill="#18181B" stroke="${color}" stroke-width="1.2" />
         <path d="M28 14L29.4 15.4L32.2 12.6" fill="none" stroke="${color}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />`
      : '';

  // 44x44px transparent touch target for mobile ergonomics
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44" style="opacity:${opacity};overflow:visible;display:block;">
      ${draftRing}
      ${selectedRing}
      <circle cx="22" cy="22" r="11.5" fill="#09090B" fill-opacity="0.72" />
      ${getInnerGlyph(pin.type, color)}
      ${collectedBadge}
      ${verifiedDot}
    </svg>
  `;

  return L.divIcon({
    className: 'sky-pin-icon',
    html: svg,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}
