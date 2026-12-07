import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

// The app-wide sport filter ("Pick a sport" on Home, and the sport filter of
// every browse list — Games, Tournaments, Teams, Clubs, Training Camps,
// Venues, Find Players, Challenge a Team). Picking a sport anywhere applies
// it everywhere, and it's saved on the device so it's still selected after
// the app is closed and reopened — until the user clears it or picks
// another sport. Same pattern as the theme preference (themeStore.ts).

type SportFilterState = {
  sportId: string | null;
  setSportId: (sportId: string | null) => void;
};

const STORAGE_KEY = "hitlit.sportFilter.sportId";

export const useSportFilterStore = create<SportFilterState>((set) => ({
  sportId: null,
  setSportId: (sportId) => {
    set({ sportId });
    if (sportId) void AsyncStorage.setItem(STORAGE_KEY, sportId);
    else void AsyncStorage.removeItem(STORAGE_KEY);
  },
}));

export async function hydrateSportFilter() {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved) useSportFilterStore.setState({ sportId: saved });
  } catch {
    // keep "All sports"
  }
}

// [sportId | undefined, setter] — drop-in for a screen's own
// useState<string | undefined> sport filter.
export function useGlobalSportFilter(): [string | undefined, (id: string | null | undefined) => void] {
  const sportId = useSportFilterStore((s) => s.sportId);
  const setSportId = useSportFilterStore((s) => s.setSportId);
  return [sportId ?? undefined, (id) => setSportId(id ?? null)];
}
