import { useCallback, useEffect, useState } from "react";
import * as Location from "expo-location";

export type DeviceLocationStatus = "loading" | "granted" | "denied";

export type DeviceLocationState = {
  coords: { latitude: number; longitude: number } | null;
  status: DeviceLocationStatus;
  requestLocation: () => void;
};

// Used to sort "near you" lists (games/squads/venues) by real distance on
// the new home page — falls back to `status: "denied"` (callers show
// unsorted lists + a banner) rather than throwing, since browsing without
// location is still a valid, common flow.
// The last fix, shared by every screen using this hook — a list opened right
// after Home sorts by distance immediately instead of waiting on the GPS.
let lastCoords: { latitude: number; longitude: number } | null = null;

export function useDeviceLocation(): DeviceLocationState {
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(lastCoords);
  const [status, setStatus] = useState<DeviceLocationStatus>(lastCoords ? "granted" : "loading");

  const requestLocation = useCallback(() => {
    let cancelled = false;
    if (!lastCoords) setStatus("loading");
    (async () => {
      try {
        // Only shows the system prompt while the OS still allows asking —
        // a user who said no isn't asked again on every screen.
        const current = await Location.getForegroundPermissionsAsync();
        let permStatus = current.status;
        if (permStatus !== "granted" && current.canAskAgain) {
          permStatus = (await Location.requestForegroundPermissionsAsync()).status;
        }
        if (permStatus !== "granted") {
          if (!cancelled) setStatus("denied");
          return;
        }
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (cancelled) return;
        lastCoords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        setCoords(lastCoords);
        setStatus("granted");
      } catch {
        // No fix right now — keep the last known one if there is one.
        if (!cancelled) setStatus(lastCoords ? "granted" : "denied");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => requestLocation(), [requestLocation]);

  return { coords, status, requestLocation };
}
