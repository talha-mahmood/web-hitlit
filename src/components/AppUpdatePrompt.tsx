import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { colors } from "../constants/theme";
import { fetchNewerStoreRelease, type StoreRelease } from "../services/appUpdate/storeVersion";

// "Update App?" — shown every time the app is opened (cold start, or coming
// back to the foreground after a while) while the Play Store / App Store has
// a newer version than this install. Ignore closes it until the next open.
const FOREGROUND_RECHECK_MS = 30 * 60 * 1000;
const CHECK_TIMEOUT_MS = 12_000;
const DEFAULT_NOTES = "Explore the latest features with improved security and stability.";

export default function AppUpdatePrompt() {
  const [release, setRelease] = useState<StoreRelease | null>(null);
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
      const newer = await fetchNewerStoreRelease(controller.signal);
      if (newer) {
        setRelease(newer);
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
      if (next === "active" && Date.now() - lastCheckAt.current >= FOREGROUND_RECHECK_MS) void check();
    });
    return () => sub.remove();
  }, [check]);

  const openStore = async () => {
    if (!release) return;
    setVisible(false);
    try {
      await Linking.openURL(release.storeUrl);
    } catch {
      await Linking.openURL(release.fallbackUrl).catch(() => undefined);
    }
  };

  if (!release) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)} statusBarTranslucent>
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
            <Text className="text-muted" style={{ fontSize: 15, lineHeight: 22, marginTop: 16 }}>
              Would you like to update it now?
            </Text>
            <Text className="text-muted font-bold" style={{ fontSize: 15, marginTop: 18 }}>Release Notes</Text>
            <Text className="text-muted" style={{ fontSize: 15, lineHeight: 22, marginTop: 4 }}>
              {release.releaseNotes || DEFAULT_NOTES}
            </Text>
          </ScrollView>
          <View className="flex-row items-center justify-end" style={{ marginTop: 18, gap: 8 }}>
            <Pressable onPress={() => setVisible(false)} hitSlop={6} style={{ paddingHorizontal: 12, paddingVertical: 10 }} accessibilityRole="button">
              <Text className="font-bold" style={{ fontSize: 15, letterSpacing: 0.6, color: colors.primaryDark }}>IGNORE</Text>
            </Pressable>
            <Pressable onPress={openStore} hitSlop={6} style={{ paddingHorizontal: 12, paddingVertical: 10 }} accessibilityRole="button">
              <Text className="font-bold" style={{ fontSize: 15, letterSpacing: 0.6, color: colors.primaryDark }}>UPDATE NOW</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
