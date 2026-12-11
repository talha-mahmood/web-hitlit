import * as Location from "expo-location";
import { fetchWithTimeout } from "./network/requestTimeout";

// This app is Pakistan-only — a sensible, central default map center (used
// when location permission is denied/unavailable) beats blocking any map
// picker on a GPS fix that may never arrive.
export const PAKISTAN_DEFAULT_CENTER = { latitude: 31.5204, longitude: 74.3587 };

function formatAddress(r: Location.LocationGeocodedAddress): string {
  const parts = [r.district, r.city, r.region].filter((p): p is string => !!p);
  const unique = [...new Set(parts)];
  return unique.join(", ") || r.name || "Unknown location";
}

// Detects the device's current location and reverse-geocodes it into a
// human-readable "area, city" string — no separate API key needed, this
// uses the OS's native geocoder (Android Geocoder / iOS CLGeocoder).
export async function detectCurrentLocationLabel(): Promise<string> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") {
    throw new Error("Location permission was denied. Enable it in your device settings to use this.");
  }

  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });

  const [address] = await Location.reverseGeocodeAsync({
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  });

  if (!address) {
    throw new Error("Could not determine an address for your current location.");
  }

  return formatAddress(address);
}

// Same GPS capture as detectCurrentLocationLabel, but returns raw
// coordinates (for venues.latitude/longitude — used by "Venues near you"
// distance sorting) plus a reverse-geocoded city, so a venue admin standing
// at their venue can set its map location with one tap instead of typing
// lat/lng manually.
export async function detectCurrentCoordinates(): Promise<{
  latitude: number;
  longitude: number;
  city: string | null;
}> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") {
    throw new Error("Location permission was denied. Enable it in your device settings to use this.");
  }

  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });

  const [address] = await Location.reverseGeocodeAsync({
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  });

  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    city: address?.city ?? null,
  };
}

// "Area, city" of where the device is right now, for a join request — so the
// host sees where it was sent from. Never throws and never holds the request
// up for long: no permission / no fix / slow GPS → null after a few seconds
// and the request is sent without a location.
export async function currentLocationLabelForRequest(timeoutMs = 6000): Promise<string | null> {
  const detect = (async () => {
    try {
      const current = await Location.getForegroundPermissionsAsync();
      let status = current.status;
      if (status !== "granted" && current.canAskAgain) {
        status = (await Location.requestForegroundPermissionsAsync()).status;
      }
      if (status !== "granted") return null;
      const position =
        (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 })) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const [address] = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
      return address ? formatAddress(address) : null;
    } catch {
      return null;
    }
  })();
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
  return Promise.race([detect, timeout]);
}

export const LOCATION_REQUIRED_FOR_REQUEST_MESSAGE =
  "Please allow location access to send a join request — the host sees your location on your request. Turn on Location for HitLit in your phone's Settings, then try again.";

// Every join request carries where it was sent from, so the host can see
// the requester's location (next to their rating) before approving. Asks
// for permission if it hasn't been decided yet; if location is off/denied
// the request is NOT sent — this throws with a message telling the user to
// allow it first. With permission granted, returns the typed location (if
// any) or the device's "area, city" (null only when no GPS fix arrives in
// time — permission is still required).
export async function requireLocationForJoinRequest(typedLocation = ""): Promise<string | null> {
  let status: Location.PermissionStatus;
  try {
    const current = await Location.getForegroundPermissionsAsync();
    status = current.status;
    if (status !== "granted" && current.canAskAgain) {
      status = (await Location.requestForegroundPermissionsAsync()).status;
    }
  } catch {
    status = Location.PermissionStatus.DENIED;
  }
  if (status !== "granted") throw new Error(LOCATION_REQUIRED_FOR_REQUEST_MESSAGE);
  const typed = typedLocation.trim();
  if (typed) return typed;
  return currentLocationLabelForRequest();
}

// Reverse-geocodes an arbitrary point (not necessarily the device's own
// location) — used by the OpenStreetMap manual-location picker once the
// host taps/drags a pin, to turn their pick into a readable label without
// typing anything.
export async function reverseGeocodeCoordinates(latitude: number, longitude: number): Promise<string> {
  const [address] = await Location.reverseGeocodeAsync({ latitude, longitude });
  if (!address) return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  return formatAddress(address);
}

// Short-lived cache for the device's last-known GPS fix, shared by every
// caller of getDeviceCoordsForMapCenter below — so opening a manual map
// picker (or toggling it off and back on, or opening a second one later in
// the same session) reuses one fix instead of hitting GPS again each time.
let cachedDeviceCoords: { latitude: number; longitude: number; timestamp: number } | null = null;
const DEVICE_COORDS_CACHE_TTL_MS = 2 * 60 * 1000;

// Centers a manual map picker on the device's current location, without
// ever blocking the picker's UI on the result — checks permission first
// (no prompt if already decided), requests it only if still undetermined,
// and resolves to `null` on denial/failure so the caller can fall back to
// PAKISTAN_DEFAULT_CENTER instead of waiting indefinitely. Reuses a cached
// fix when one is fresh enough rather than re-reading GPS on every call.
export async function getDeviceCoordsForMapCenter(): Promise<{ latitude: number; longitude: number } | null> {
  if (cachedDeviceCoords && Date.now() - cachedDeviceCoords.timestamp < DEVICE_COORDS_CACHE_TTL_MS) {
    return cachedDeviceCoords;
  }
  try {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status !== "granted") {
      ({ status } = await Location.requestForegroundPermissionsAsync());
    }
    if (status !== "granted") return null;
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    cachedDeviceCoords = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      timestamp: Date.now(),
    };
    return cachedDeviceCoords;
  } catch {
    return null;
  }
}

// Nominatim's own reverse geocoder — used specifically by the OSM manual
// map picker (not the OS-native GPS flows above), since it returns the same
// street-level detail (e.g. "Street 23, G-6/2, Islamabad") its forward
// search already shows, which the OS geocoder's city/district-only summary
// above doesn't surface. Falls back to the OS geocoder if the request fails
// (offline, rate-limited, etc.) so a dropped pin always resolves to
// something rather than leaving the host with a blank result.
export async function reverseGeocodeViaNominatim(latitude: number, longitude: number): Promise<string> {
  try {
    const res = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&zoom=18`,
      { headers: { "User-Agent": "HitLit-App/1.0", "Accept-Language": "en" }, timeoutMs: 15_000 }
    );
    const data = (await res.json()) as { display_name?: string };
    if (data.display_name) return data.display_name;
  } catch {
    // fall through to the OS geocoder below
  }
  return reverseGeocodeCoordinates(latitude, longitude);
}
