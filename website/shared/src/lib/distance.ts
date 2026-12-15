const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function distanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function formatDistanceKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

// Nearest-first ordering for listing pages — the same rule Home's "near you"
// rows use: items with known coordinates sorted by real distance from the
// user, items with no coordinates kept after them in their original order.
// With no user location the list is returned unchanged (existing order).
export function sortNearestFirst<T>(
  items: readonly T[],
  coords: { latitude: number; longitude: number } | null | undefined,
  getLatLng: (item: T) => { lat: number | null | undefined; lng: number | null | undefined }
): T[] {
  if (!coords) return [...items];
  return items
    .map((item, index) => {
      const { lat, lng } = getLatLng(item);
      const km = lat != null && lng != null ? distanceKm(coords.latitude, coords.longitude, lat, lng) : Infinity;
      return { item, index, km };
    })
    .sort((a, b) => (a.km === b.km ? a.index - b.index : a.km - b.km))
    .map(({ item }) => item);
}
