import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { colors } from "../constants/theme";
import { fetchUpdateStatus, type StoreRelease } from "../services/appUpdate/storeVersion";

// "Update App?" — checked on every open (cold start, and every time the app
// comes back to the foreground):
//   • MANDATORY when this install is below the backend's minimum supported
//     version (app_update_policy table) — blocks the app (no Later, the back
//     button can't close it) until the user updates.
//   • OPTIONAL when the store simply has a newer version — "Later" closes it
//     for the rest of this session.
// Offline / store or backend unreachable → no popup; it never blocks the app
// on a failed check.
const CHECK_TIMEOUT_MS = 12_000;
const DEFAULT_NOTES = "Explore the latest features with improved security and stability.";

export default function AppUpdatePrompt() {
  const [release, setRelease] = useState<StoreRelease | null>(null);
  const [mandatory, setMandatory] = useState(false);
  // Optional updates the user tapped "Later" on (this session only).
  const dismissedVersion = useRef<string | null>(null);
  const [visible, setVisible] = useState(false);
  const lastCheckAt = useRef(0);
  const checking = useRef(false);

  const check = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    lastCheckAt.current = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
    try {
      const status = await fetchUpdateStatus(controller.signal);
      if (!status) {
        // Updated since the last check (or nothing newer) — clear any popup.
        setVisible(false);
      } else if (status.kind === "mandatory" || dismissedVersion.current !== status.release.version) {
        setRelease(status.release);
        setMandatory(status.kind === "mandatory");
        setVisible(true);
      }
    } catch {
      // Offline / store unreachable — try again on the next open.
    } finally {
      clearTimeout(timer);
      checking.current = false;
    }
  }, []);

  useEffect(() => {
    void check();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void check();
    });
    return () => sub.remove();
  }, [check]);

  const later = () => {
    if (mandatory || !release) return;
    dismissedVersion.current = release.version;
    setVisible(false);
  };

  const openStore = async () => {
    if (!release) return;
    // Stays open — a mandatory update has to be installed to continue.
    try {
      await Linking.openURL(release.storeUrl);
    } catch {
      await Linking.openURL(release.fallbackUrl).catch(() => undefined);
    }
  };

  if (!release) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={later} statusBarTranslucent>
      <View className="flex-1 items-center justify-center px-6" style={{ backgroundColor: "rgba(0,0,0,0.55)" }}>
        <View
          className="w-full rounded-[28px]"
          style={{
            maxWidth: 420,
            backgroundColor: colors.dialog,
            borderWidth: 1,
            borderColor: colors.dialogBorder,
            paddingHorizontal: 24,
            paddingTop: 26,
            paddingBottom: 14,
          }}
        >
          <Text className="text-ink" style={{ fontSize: 24, fontWeight: "500" }}>Update App?</Text>
          <ScrollView style={{ maxHeight: 320, marginTop: 14 }} showsVerticalScrollIndicator={false}>
            <Text className="text-muted" style={{ fontSize: 15, lineHeight: 22 }}>
              A new version of HitLit is available. Please update to get the latest features and fixes.
            </Text>
            {mandatory ? (
              <Text className="text-muted" style={{ fontSize: 15, lineHeight: 22, marginTop: 16 }}>
                Please update the app to continue using HitLit.
              </Text>
            ) : null}
            <Text className="text-muted font-bold" style={{ fontSize: 15, marginTop: 18 }}>Release Notes</Text>
            <Text className="text-muted" style={{ fontSize: 15, lineHeight: 22, marginTop: 4 }}>
              {release.releaseNotes || DEFAULT_NOTES}
            </Text>
          </ScrollView>
          <View className="flex-row items-center justify-end" style={{ marginTop: 18, gap: 8 }}>
            {!mandatory ? (
              <Pressable onPress={later} hitSlop={6} style={{ paddingHorizontal: 12, paddingVertical: 10 }} accessibilityRole="button">
                <Text className="font-bold text-muted" style={{ fontSize: 15, letterSpacing: 0.6 }}>LATER</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={openStore} hitSlop={6} style={{ paddingHorizontal: 12, paddingVertical: 10 }} accessibilityRole="button">
              <Text className="font-bold" style={{ fontSize: 15, letterSpacing: 0.6, color: colors.primaryDark }}>UPDATE NOW</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
