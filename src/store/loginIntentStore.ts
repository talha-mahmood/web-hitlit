import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

// Which Login tab was used — "Login as User" (default) or "Login as Venue
// Owner". Persisted so that, after the Google/Apple round-trip and on later
// app opens, a venue-owner applicant keeps seeing their request flow
// (RootNavigator → VenueOwnerGateScreen) instead of the player app.
export type LoginIntent = "user" | "owner";
const KEY = "hitlit.loginIntent";
const AT_KEY = "hitlit.ownerSignInAt";

// ownerSignInAt: when the "Login as Venue Owner" sign-in was started (ms) —
// an account whose profile already existed before then is an existing player
// account, which can't be turned into a venue owner (role-conflict rule).
export const useLoginIntentStore = create<{
  intent: LoginIntent;
  ownerSignInAt: number | null;
  hydrated: boolean;
  setIntent: (i: LoginIntent) => void;
}>((set) => ({
  intent: "user",
  ownerSignInAt: null,
  hydrated: false,
  setIntent: (intent) => {
    const ownerSignInAt = intent === "owner" ? Date.now() : null;
    set({ intent, ownerSignInAt });
    void AsyncStorage.setItem(KEY, intent).catch(() => undefined);
    if (ownerSignInAt) void AsyncStorage.setItem(AT_KEY, String(ownerSignInAt)).catch(() => undefined);
    else void AsyncStorage.removeItem(AT_KEY).catch(() => undefined);
  },
}));

export async function hydrateLoginIntent(): Promise<void> {
  try {
    const [v, at] = await Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(AT_KEY)]);
    const ownerSignInAt = at && Number.isFinite(Number(at)) ? Number(at) : null;
    useLoginIntentStore.setState({ intent: v === "owner" ? "owner" : "user", ownerSignInAt: v === "owner" ? ownerSignInAt : null, hydrated: true });
  } catch {
    useLoginIntentStore.setState({ hydrated: true });
  }
}
