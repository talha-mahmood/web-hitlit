import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import BrandMark from "./BrandMark";
import { BrandButton } from "./BrandForm";
import { SunsetBackdrop } from "./GradientFill";
import { colors, cardShadow } from "../constants/theme";
import { checkAppUpdate, openAppStore, type AppUpdateStatus } from "../lib/appUpdate";

const DISMISSED_KEY = "hitlit.update.dismissedVersion";

// Checks public.app_versions when the app opens and every time it comes back
// to the foreground:
//  * below min_version   → full-screen "Update Required" (can't be closed).
//  * below latest_version → "Update Available" popup with Later (shown once
//    per version).
export default function AppUpdateGate() {
  const [status, setStatus] = useState<AppUpdateStatus>({ kind: "ok" });
  const [dismissed, setDismissed] = useState<string | null>(null);
  const checking = useRef(false);

  const runCheck = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    try {
      const [result, saved] = await Promise.all([checkAppUpdate(), AsyncStorage.getItem(DISMISSED_KEY).catch(() => null)]);
      setDismissed(saved);
      setStatus(result);
    } finally {
      checking.current = false;
    }
  }, []);

  useEffect(() => {
    void runCheck();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void runCheck();
    });
    return () => sub.remove();
  }, [runCheck]);

  if (status.kind === "required") return <UpdateRequiredScreen message={status.message} storeUrl={status.storeUrl} />;
  if (status.kind === "available" && dismissed !== status.version) {
    return (
      <UpdateAvailablePopup
        message={status.message}
        onUpdate={() => void openAppStore(status.storeUrl)}
        onLater={() => {
          setDismissed(status.version);
          void AsyncStorage.setItem(DISMISSED_KEY, status.version).catch(() => {});
        }}
      />
    );
  }
  return null;
}

function UpdateIcon() {
  return (
    <View className="items-center justify-center" style={{ width: 64, height: 64, borderRadius: 20, overflow: "hidden" }}>
      <SunsetBackdrop radius={20} />
      <Ionicons name="arrow-up-circle" size={34} color={colors.onPrimary} />
    </View>
  );
}

function UpdateRequiredScreen({ message, storeUrl }: { message: string | null; storeUrl: string | null }) {
  const insets = useSafeAreaInsets();
  return (
    // Can't be dismissed (Back does nothing) — the app stays blocked until
    // it's updated from the store.
    <Modal visible animationType="fade" transparent={false} onRequestClose={() => {}} statusBarTranslucent>
      <View
        className="flex-1 bg-app items-center justify-center"
        style={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, paddingHorizontal: 20 }}
      >
        <BrandMark size={72} />
        <View
          className="bg-surface border border-border items-center"
          style={{ ...cardShadow, borderRadius: 16, padding: 22, marginTop: 24, width: "100%", maxWidth: 420 }}
        >
          <UpdateIcon />
          <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 26, textTransform: "uppercase", marginTop: 14 }}>
            Update Required
          </Text>
          <Text className="text-muted text-center" style={{ fontSize: 14, lineHeight: 20, marginTop: 6 }}>
            {message ?? "A new version of HitLit is available. Please update the app to keep using it."}
          </Text>
          <BrandButton label="Update Now" icon="download-outline" onPress={() => void openAppStore(storeUrl)} style={{ marginTop: 18, alignSelf: "stretch" }} />
        </View>
      </View>
    </Modal>
  );
}

function UpdateAvailablePopup({ message, onUpdate, onLater }: { message: string | null; onUpdate: () => void; onLater: () => void }) {
  return (
    <Modal visible animationType="fade" transparent onRequestClose={onLater} statusBarTranslucent>
      <View className="flex-1 bg-black/40 items-center justify-center" style={{ paddingHorizontal: 24 }}>
        <Pressable onPress={onLater} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} accessibilityLabel="Later" />
        <View
          className="bg-surface border border-border items-center"
          style={{ ...cardShadow, borderRadius: 16, padding: 20, width: "100%", maxWidth: 400 }}
        >
          <UpdateIcon />
          <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, textTransform: "uppercase", marginTop: 12 }}>
            Update Available
          </Text>
          <Text className="text-muted text-center" style={{ fontSize: 14, lineHeight: 20, marginTop: 6 }}>
            {message ?? "A new version of HitLit is available with the latest features and fixes."}
          </Text>
          <View className="flex-row" style={{ gap: 10, marginTop: 18, alignSelf: "stretch" }}>
            <BrandButton label="Later" kind="out" onPress={onLater} style={{ flex: 1 }} />
            <BrandButton label="Update" icon="download-outline" onPress={onUpdate} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
