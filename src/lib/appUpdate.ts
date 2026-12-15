import { Linking, Platform } from "react-native";
import * as Application from "expo-application";
import { supabase } from "./supabase";

// Force / suggest app updates — reads this platform's row of
// public.app_versions (supabase/migrations/20261208150000_app_versions.sql)
// and compares it with the installed version (app.json "version", the one
// shown in the Play Store / App Store).

const ANDROID_PACKAGE = "com.playoye.app";
const IOS_APP_ID = "6809699311";

export type AppUpdateStatus =
  | { kind: "ok" }
  | { kind: "required"; message: string | null; storeUrl: string | null }
  | { kind: "available"; version: string; message: string | null; storeUrl: string | null };

export function installedAppVersion(): string | null {
  return Application.nativeApplicationVersion ?? null;
}

// -1 if a < b, 0 if equal, 1 if a > b ("1.2.10" > "1.2.9"; missing parts = 0).
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

// Never blocks the app because of the check itself: no network, no row, an
// unknown installed version or the table not created yet all mean "ok".
export async function checkAppUpdate(): Promise<AppUpdateStatus> {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return { kind: "ok" };
  const installed = installedAppVersion();
  if (!installed) return { kind: "ok" };
  try {
    const { data, error } = await supabase
      .from("app_versions" as never)
      .select("min_version, latest_version, message, store_url")
      .eq("platform", Platform.OS)
      .maybeSingle();
    if (error || !data) return { kind: "ok" };
    const row = data as {
      min_version: string | null;
      latest_version: string | null;
      message: string | null;
      store_url: string | null;
    };
    const storeUrl = row.store_url?.trim() || null;
    const message = row.message?.trim() || null;
    if (row.min_version && compareVersions(installed, row.min_version) < 0) {
      return { kind: "required", message, storeUrl };
    }
    if (row.latest_version && compareVersions(installed, row.latest_version) < 0) {
      return { kind: "available", version: row.latest_version, message, storeUrl };
    }
    return { kind: "ok" };
  } catch {
    return { kind: "ok" };
  }
}

// Opens this app's page in the Play Store / App Store app, falling back to
// the store's website.
export async function openAppStore(storeUrl: string | null): Promise<void> {
  const fallback =
    Platform.OS === "ios"
      ? `https://apps.apple.com/app/id${IOS_APP_ID}`
      : `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;
  const native =
    Platform.OS === "ios" ? `itms-apps://apps.apple.com/app/id${IOS_APP_ID}` : `market://details?id=${ANDROID_PACKAGE}`;
  const targets = storeUrl ? [storeUrl, fallback] : [native, fallback];
  for (const url of targets) {
    try {
      await Linking.openURL(url);
      return;
    } catch {
      // try the next one
    }
  }
}
