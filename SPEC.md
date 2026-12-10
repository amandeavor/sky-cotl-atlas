# Sky: Children of the Light — Interactive Map Architecture Specification

## 1. Stack & Design System
- **Frontend**: Vite + React 19 + TypeScript (`strict: true`) + Tailwind CSS + Leaflet (`leaflet`, `@types/leaflet`) + `zod`.
- **Offline Data Pipeline**: Python 3.11+ (`requests`, `mwparserfromhell`, `Pillow`) inside `scripts/` (never bundled into `dist/`).
- **Deployment Target**: Static build (`dist/`) for Cloudflare Pages. Zero backend.
- **Visual Aesthetic**: Dark OLED minimalist Swiss-grid HUD:
  - Canvas `#09090B`, Panels `#121215`, Hairline borders `1px solid #27272A`, Monospace counters/coords.
  - Pin colors:
    - Winged Light: `#F59E0B` (amber)
    - Regular Spirit: `#38BDF8` (cyan)
    - Seasonal Spirit: `#A78BFA` (violet)
    - Sub-Map Portal: `#34D399` (emerald)

## 2. Data Schema (`src/data/schema.ts`)
Sky realms are non-flat (multi-floor Vault, Cave of Prophecies trials, seasonal side areas). Each realm is modeled as a container of sub-maps linked by optional portal pins:
- `PinType`: `'winged_light' | 'regular_spirit' | 'seasonal_spirit' | 'portal'`
- `CoordStatus`: `'unplaced' | 'vision_draft' | 'verified'`
- `MapPin`: `{ id, type, subArea, name, coords: [x, y], coordStatus, hint, season?, emote?, wikiUrl?, targetMapId? }`
- `SubMap`: `{ id, label, imagePath, dimensions: [width, height], pins: MapPin[] }`
- `RealmData`: `{ id, name, order, defaultMapId, maps: SubMap[] }`
- Validate all realm JSON files with Zod. Lazy-load each realm JSON via dynamic `import()`.

## 3. Non-Negotiable Engineering Guardrails
1. **Coordinate Inversion (`src/engine/coords.ts`)**: Leaflet `L.CRS.Simple` uses `[lat, lng]` from bottom-left; image pixels use `[x, y]` from top-left. Centralize `pixelToLatLng([x, y], height) => [height - y, x]` and `latLngToPixel(latlng, height) => [Math.round(latlng.lng), Math.round(height - latlng.lat)]`. Never compute coordinates inline elsewhere.
2. **Image Bounds & Error Handling**: Preload each map image before mounting `L.imageOverlay`. Clamp `maxBounds` with `200px` padding (`maxBoundsViscosity: 0.85`). Compute `minZoom` dynamically to fit viewport; `maxZoom: 2`, `zoomSnap: 0.25`. Render a clean fallback error UI if an image fails to load, and warn in `?edit=true` if `naturalWidth`/`naturalHeight` mismatches JSON `dimensions`.
3. **Markers & Mobile UX**: Use inline SVG `L.divIcon` markers with `44x44px` transparent touch targets on mobile. Z-index priority: Winged Lights (300) > Portals (250) > Regular Spirits (200) > Seasonal Spirits (100). Clicking a pin opens a side card on desktop (>=768px) or a bottom sheet on mobile (<768px). Clicking a `portal` pin switches directly to `targetMapId`.
4. **Persistence (`src/engine/storage.ts`)**: Persist `sky_cotl_progress_v1` in `localStorage` wrapped in `try/catch` (graceful in-memory fallback if blocked/quota-exceeded). Store `collectedWL` and `unlockedSpirits` separately so the confirmation-guarded "Reset Winged Lights (Eden Rebirth)" button clears only `collectedWL`. Include Export/Import JSON progress backup (Zod-validated) and URL deep-linking (`?realm=...&map=...&pin=...`).
5. **Authoring Mode (`?edit=true`)**: Lazy-load `PinEditorOverlay.tsx` via `React.lazy()` so normal users never download it. Features:
   - Sidebar queue filtering `unplaced` and `vision_draft` pins; selecting a pin lets one map click place it, mark `verified`, and advance to the next pin.
   - All markers become draggable in edit mode; `vision_draft` markers show a pulsing dashed ring.
   - Hotkeys: `V` (verify selected), `N` (next unverified), `Delete` (remove custom pin), `Ctrl/Cmd+S` (export Zod-validated formatted JSON for the active realm).

## 4. Phased Execution Plan
1. **Phase 1 — Scaffold, Schema & Placeholders**: Initialize Vite + React + TypeScript + Tailwind + Leaflet + Zod; core schema, registry, engine modules, placeholder SVG maps & starter JSONs for all 7 realms. Gate: `npx tsc --noEmit && npm run build`.
2. **Phase 2 — Map Engine & Viewer HUD**: `MapViewport.tsx`, `RealmNav.tsx`, `FilterRail.tsx`, `PinInspector.tsx`. Gate: `npm run build` zero errors/warnings.
3. **Phase 3 — Authoring Mode (`?edit=true`)**: Lazy-loaded `PinEditorOverlay.tsx`. Gate: Verify `PinEditorOverlay` splits into a separate chunk in `npm run build`.
4. **Phase 4 — Sky Wiki Pipeline & Isle of Dawn Pilot**: Python scripts (`fetch_wiki.py`, `process_maps.py`, `make_grids.py`, `validate_data.py`), `"validate"` npm script, run pilot on Isle of Dawn only, visually inspect grids, place `vision_draft` coords. Gate: `npm run validate && npm run build`.
