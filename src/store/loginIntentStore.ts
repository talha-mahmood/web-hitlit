import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

// Which Login tab was used — "Login as User" (default) or "Login as Venue
// Owner". Persisted so that, after the Google/Apple round-trip and on later
// app opens, a venue-owner applicant keeps seeing their request flow
// (RootNavigator → VenueOwnerGateScreen) instead of the player app.
export type LoginIntent = "user" | "owner";
const KEY = "hitlit.loginIntent";

export const useLoginIntentStore = create<{ intent: LoginIntent; hydrated: boolean; setIntent: (i: LoginIntent) => void }>((set) => ({
  intent: "user",
  hydrated: false,
  setIntent: (intent) => {
    set({ intent });
    void AsyncStorage.setItem(KEY, intent).catch(() => undefined);
  },
}));

export async function hydrateLoginIntent(): Promise<void> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    useLoginIntentStore.setState({ intent: v === "owner" ? "owner" : "user", hydrated: true });
  } catch {
    useLoginIntentStore.setState({ hydrated: true });
  }
}
