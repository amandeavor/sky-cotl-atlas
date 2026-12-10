import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { MapPin, SubMap } from '../data/schema';
import { latLngToPixel, pixelToLatLng } from '../engine/coords';
import { createPinDivIcon, PIN_Z_INDEX } from '../engine/markers';

export interface MapViewportProps {
  subMap: SubMap;
  pins: MapPin[];
  selectedPinId?: string;
  collectedSet: Set<string>;
  editMode: boolean;
  onSelectPin: (pin: MapPin) => void;
  onClearSelection: () => void;
  onPortalNavigate: (targetMapId: string) => void;
  onMapClickPixel?: (coords: [number, number]) => void;
  onPinDragEnd?: (pinId: string, coords: [number, number]) => void;
  onHoverCoords?: (coords: [number, number] | null) => void;
}

interface ImageState {
  status: 'loading' | 'ready' | 'error';
  naturalWidth?: number;
  naturalHeight?: number;
  errorMessage?: string;
}

export function MapViewport({
  subMap,
  pins,
  selectedPinId,
  collectedSet,
  editMode,
  onSelectPin,
  onClearSelection,
  onPortalNavigate,
  onMapClickPixel,
  onPinDragEnd,
  onHoverCoords,
}: MapViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlayRef = useRef<L.ImageOverlay | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const lastFittedMapIdRef = useRef<string | null>(null);

  const [imageState, setImageState] = useState<ImageState>({ status: 'loading' });

  // Latest callbacks in refs so Leaflet event listeners never go stale
  const callbacksRef = useRef({
    onSelectPin,
    onClearSelection,
    onPortalNavigate,
    onMapClickPixel,
    onPinDragEnd,
    onHoverCoords,
  });
  callbacksRef.current = {
    onSelectPin,
    onClearSelection,
    onPortalNavigate,
    onMapClickPixel,
    onPinDragEnd,
    onHoverCoords,
  };

  // Preload sub-map image before mounting L.imageOverlay
  useEffect(() => {
    let cancelled = false;
    setImageState({ status: 'loading' });

    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      setImageState({
        status: 'ready',
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      });
    };
    img.onerror = () => {
      if (cancelled) return;
      setImageState({
        status: 'error',
        errorMessage: `Failed to load map asset: ${subMap.imagePath}`,
      });
    };
    img.src = subMap.imagePath;

    return () => {
      cancelled = true;
    };
  }, [subMap.id, subMap.imagePath]);

  // Initialize Leaflet map instance once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, {
      crs: L.CRS.Simple,
      minZoom: -4,
      maxZoom: 2,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 90,
      maxBoundsViscosity: 0.85,
      attributionControl: false,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const markersLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    markersLayerRef.current = markersLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Mount image overlay & configure bounds/zoom when image is ready
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (!map || !container || imageState.status !== 'ready') return;

    const [width, height] = subMap.dimensions;
    const sw = pixelToLatLng([0, height], height);
    const ne = pixelToLatLng([width, 0], height);
    const imageBounds = L.latLngBounds(sw, ne);

    const pad = 200;
    const maxSw = pixelToLatLng([-pad, height + pad], height);
    const maxNe = pixelToLatLng([width + pad, -pad], height);
    const maxBounds = L.latLngBounds(maxSw, maxNe);

    if (overlayRef.current) {
      overlayRef.current.remove();
      overlayRef.current = null;
    }

    const overlay = L.imageOverlay(subMap.imagePath, imageBounds).addTo(map);
    overlayRef.current = overlay;

    const computeMinZoom = () => {
      const rect = container.getBoundingClientRect();
      const vw = Math.max(rect.width, 320);
      const vh = Math.max(rect.height, 320);
      const scale = Math.min(vw / width, vh / height);
      const rawZoom = Math.log2(scale);
      // Snap down to nearest 0.25 step, capped at 0
      return Math.min(0, Math.floor(rawZoom * 4) / 4);
    };

    const updateZoomBounds = () => {
      const dynamicMin = computeMinZoom();
      map.setMinZoom(dynamicMin);
      map.setMaxBounds(maxBounds);
      if (map.getZoom() < dynamicMin) {
        map.setZoom(dynamicMin);
      }
    };

    updateZoomBounds();

    if (lastFittedMapIdRef.current !== subMap.id) {
      map.fitBounds(imageBounds, { padding: [24, 24] });
      lastFittedMapIdRef.current = subMap.id;
    }

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ pan: false });
      updateZoomBounds();
    });
    resizeObserver.observe(container);

    const handleClick = (e: L.LeafletMouseEvent) => {
      const coords = latLngToPixel(e.latlng, height);
      if (callbacksRef.current.onMapClickPixel) {
        callbacksRef.current.onMapClickPixel(coords);
      } else {
        callbacksRef.current.onClearSelection();
      }
    };

    const handleMouseMove = (e: L.LeafletMouseEvent) => {
      if (callbacksRef.current.onHoverCoords) {
        callbacksRef.current.onHoverCoords(latLngToPixel(e.latlng, height));
      }
    };

    const handleMouseOut = () => {
      if (callbacksRef.current.onHoverCoords) {
        callbacksRef.current.onHoverCoords(null);
      }
    };

    map.on('click', handleClick);
    map.on('mousemove', handleMouseMove);
    map.on('mouseout', handleMouseOut);

    return () => {
      resizeObserver.disconnect();
      map.off('click', handleClick);
      map.off('mousemove', handleMouseMove);
      map.off('mouseout', handleMouseOut);
    };
  }, [imageState.status, subMap.id, subMap.imagePath, subMap.dimensions]);

  // Render markers
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer || imageState.status !== 'ready') return;

    layer.clearLayers();
    const [, height] = subMap.dimensions;

    for (const pin of pins) {
      // Hide unplaced pins in normal viewer mode unless in edit mode
      if (!editMode && pin.coordStatus === 'unplaced') {
        continue;
      }

      const latlng = pixelToLatLng(pin.coords, height);
      const collected = collectedSet.has(pin.id);
      const selected = pin.id === selectedPinId;

      const marker = L.marker(latlng, {
        icon: createPinDivIcon(pin, { collected, selected, editMode }),
        zIndexOffset: PIN_Z_INDEX[pin.type] + (selected ? 500 : 0),
        draggable: editMode,
        keyboard: true,
        title: pin.name,
      });

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (!editMode && pin.type === 'portal' && pin.targetMapId) {
          callbacksRef.current.onPortalNavigate(pin.targetMapId);
          return;
        }
        callbacksRef.current.onSelectPin(pin);
      });

      if (editMode) {
        marker.on('dragend', () => {
          const next = latLngToPixel(marker.getLatLng(), height);
          callbacksRef.current.onPinDragEnd?.(pin.id, next);
        });
      }

      marker.addTo(layer);
    }
  }, [pins, selectedPinId, collectedSet, editMode, imageState.status, subMap.dimensions]);

  // Pan to selected pin when deep-linked or selected from sidebar
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPinId || imageState.status !== 'ready') return;
    const pin = pins.find((p) => p.id === selectedPinId);
    if (!pin || pin.coordStatus === 'unplaced') return;

    const [, height] = subMap.dimensions;
    const latlng = pixelToLatLng(pin.coords, height);
    map.panTo(latlng, { animate: true, duration: 0.35 });
  }, [selectedPinId, subMap.id, imageState.status]);

  const dimensionMismatch =
    editMode &&
    imageState.status === 'ready' &&
    imageState.naturalWidth !== undefined &&
    imageState.naturalHeight !== undefined &&
    (imageState.naturalWidth !== subMap.dimensions[0] ||
      imageState.naturalHeight !== subMap.dimensions[1]);

  return (
    <div className="relative w-full h-full bg-[#09090B] select-none">
      <div ref={containerRef} className="w-full h-full" />

      {imageState.status === 'loading' && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-[#09090B]/90 pointer-events-none">
          <div className="border border-[#27272A] bg-[#121215] px-4 py-2.5 text-xs font-mono text-zinc-400">
            LOADING MAP ASSET...
          </div>
        </div>
      )}

      {imageState.status === 'error' && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-[#09090B] p-6">
          <div className="max-w-md border border-red-500/40 bg-[#121215] p-5 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-red-400">
              Map Asset Error
            </div>
            <p className="text-sm text-zinc-200">{imageState.errorMessage}</p>
            <p className="text-xs font-mono text-zinc-500">
              Verify the asset exists in <code>public/</code> and matches{' '}
              <code>{subMap.imagePath}</code>.
            </p>
          </div>
        </div>
      )}

      {dimensionMismatch && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[600] border border-amber-500/60 bg-[#121215]/95 px-3 py-1.5 text-xs font-mono text-amber-300 shadow-lg">
          DIMENSION MISMATCH: JSON [{subMap.dimensions[0]}×{subMap.dimensions[1]}] vs
          Image [{imageState.naturalWidth}×{imageState.naturalHeight}]
        </div>
      )}
    </div>
  );
}
