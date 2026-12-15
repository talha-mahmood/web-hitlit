import { Platform } from "react-native";
import Constants from "expo-constants";
import { fetchWithTimeout } from "../../lib/network/requestTimeout";
import { supabase } from "../../lib/supabase";

// Store-version lookup for the "Update App?" prompt.
//
// * iOS: Apple's public iTunes lookup API (PK storefront — the app is only
//   listed there) returns the live version, its release notes and the App
//   Store link.
// * Android: Google has no public version API, so the live version is read
//   from the Play Store listing page (same approach react-native-version-
//   check uses). If Google changes that page and the version can't be read,
//   the check simply returns null and no prompt is shown — it never blocks
//   the app.

export const IOS_APP_STORE_ID = "6809699311";
const IOS_BUNDLE_ID = "com.playoye.app";
const ANDROID_PACKAGE = "com.playoye.app";

export const ANDROID_STORE_URL = `market://details?id=${ANDROID_PACKAGE}`;
export const ANDROID_STORE_WEB_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;
export const IOS_STORE_URL = `https://apps.apple.com/pk/app/hitlit/id${IOS_APP_STORE_ID}`;

export type StoreRelease = {
  version: string;
  releaseNotes: string | null;
  storeUrl: string;
  fallbackUrl: string;
};

// The version this binary was built as (app.json "version").
export function installedVersion(): string | null {
  return Constants.expoConfig?.version ?? null;
}

// Numeric dotted-version compare: 1 if a > b, -1 if a < b, 0 if equal.
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

async function fetchIosRelease(signal?: AbortSignal): Promise<StoreRelease | null> {
  const res = await fetchWithTimeout(
    `https://itunes.apple.com/lookup?bundleId=${IOS_BUNDLE_ID}&country=pk&t=${Date.now()}`,
    { signal, headers: { "Cache-Control": "no-cache" }, timeoutMs: 12_000 }
  );
  if (!res.ok) return null;
  const json = (await res.json()) as { results?: { version?: string; releaseNotes?: string; trackViewUrl?: string }[] };
  const app = json.results?.[0];
  if (!app?.version) return null;
  return {
    version: app.version,
    releaseNotes: app.releaseNotes?.trim() || null,
    storeUrl: app.trackViewUrl ?? IOS_STORE_URL,
    fallbackUrl: IOS_STORE_URL,
  };
}

async function fetchAndroidRelease(signal?: AbortSignal): Promise<StoreRelease | null> {
  const res = await fetchWithTimeout(`${ANDROID_STORE_WEB_URL}&hl=en&gl=PK`, { signal, headers: { "Cache-Control": "no-cache" }, timeoutMs: 12_000 });
  if (!res.ok) return null;
  const html = await res.text();
  const version = html.match(/\[\[\["(\d+(?:\.\d+){1,3})"\]\]/)?.[1] ?? null;
  if (!version) return null;
  return { version, releaseNotes: null, storeUrl: ANDROID_STORE_URL, fallbackUrl: ANDROID_STORE_WEB_URL };
}

// The live store release, only when it's newer than this install.
export async function fetchNewerStoreRelease(signal?: AbortSignal): Promise<StoreRelease | null> {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return null;
  const current = installedVersion();
  if (!current) return null;
  const release = Platform.OS === "ios" ? await fetchIosRelease(signal) : await fetchAndroidRelease(signal);
  if (!release) return null;
  return compareVersions(release.version, current) > 0 ? release : null;
}

export type UpdateStatus = { kind: "mandatory" | "optional"; release: StoreRelease };

function storeFallback(version: string, releaseNotes: string | null): StoreRelease {
  return Platform.OS === "ios"
    ? { version, releaseNotes, storeUrl: IOS_STORE_URL, fallbackUrl: IOS_STORE_URL }
    : { version, releaseNotes, storeUrl: ANDROID_STORE_URL, fallbackUrl: ANDROID_STORE_WEB_URL };
}

// The backend's minimum supported version for this platform
// (app_update_policy table) — null when it can't be read (offline etc.).
async function fetchMinSupportedVersion(): Promise<{ min: string; notes: string | null } | null> {
  const { data, error } = await supabase
    .from("app_update_policy")
    .select("min_supported_version, release_notes")
    .eq("platform", Platform.OS)
    .maybeSingle();
  if (error || !data) return null;
  return { min: data.min_supported_version, notes: data.release_notes };
}

// mandatory: this install is below the backend's minimum supported version.
// optional: the store has a newer version, but this one is still supported.
// null: up to date — or nothing could be checked (never blocks the app then).
export async function fetchUpdateStatus(signal?: AbortSignal): Promise<UpdateStatus | null> {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return null;
  const current = installedVersion();
  if (!current) return null;
  const [policy, storeRelease] = await Promise.all([
    fetchMinSupportedVersion().catch(() => null),
    fetchNewerStoreRelease(signal).catch(() => null),
  ]);
  if (policy && compareVersions(current, policy.min) < 0) {
    const release = storeRelease ?? storeFallback(policy.min, null);
    return { kind: "mandatory", release: { ...release, releaseNotes: release.releaseNotes ?? policy.notes } };
  }
  return storeRelease ? { kind: "optional", release: storeRelease } : null;
}
