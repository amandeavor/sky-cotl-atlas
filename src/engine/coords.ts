import type L from 'leaflet';

/**
 * Converts image pixel coordinates [x, y] (top-left origin)
 * to Leaflet CRS.Simple [lat, lng] (bottom-left origin).
 */
export function pixelToLatLng(
  [x, y]: readonly [number, number],
  imageHeight: number,
): [number, number] {
  return [imageHeight - y, x];
}

/**
 * Converts Leaflet CRS.Simple LatLng (bottom-left origin)
 * back to rounded image pixel coordinates [x, y] (top-left origin).
 */
export function latLngToPixel(
  latlng: L.LatLng | { lat: number; lng: number },
  imageHeight: number,
): [number, number] {
  return [Math.round(latlng.lng), Math.round(imageHeight - latlng.lat)];
}
