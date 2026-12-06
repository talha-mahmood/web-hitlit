import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { colors } from "../constants/theme";
import { classifyRequestError, TIMEOUT_USER_MESSAGE } from "../lib/network/requestTimeout";

// One app-wide banner for data that failed to load because a request timed
// out or the connection dropped — with a Retry that refetches every query
// on screen that's in an error state. One banner per burst of failures (no
// stack of duplicate messages), and it never touches what the user typed:
// only failed queries are refetched.
const AUTO_HIDE_MS = 12_000;

type BannerKind = "timeout" | "offline";

export default function RequestErrorBanner() {
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<BannerKind | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated") return;
      const { query } = event;
      // Only a query whose fetch just ended in an error — and only when it
      // has an observer (something on screen is waiting for it).
      if (event.action.type !== "error" || query.getObserversCount() === 0) return;
      const errorKind = classifyRequestError(query.state.error);
      if (errorKind !== "timeout" && errorKind !== "offline") return;
      setKind((prev) => (prev === "timeout" || errorKind === "timeout" ? "timeout" : "offline"));
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => setKind(null), AUTO_HIDE_MS);
    });
    return () => {
      unsubscribe();
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [queryClient]);

  if (!kind) return null;

  const retry = () => {
    setKind(null);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    void queryClient.refetchQueries({ type: "active", predicate: (q) => q.state.status === "error" });
  };

  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 0, right: 0, top: insets.top + 8, alignItems: "center", zIndex: 1000, elevation: 1000 }}
    >
      <View
        className="flex-row items-center"
        style={{
          marginHorizontal: 14,
          maxWidth: 520,
          alignSelf: "stretch",
          gap: 10,
          paddingLeft: 14,
          paddingRight: 8,
          paddingVertical: 8,
          borderRadius: 16,
          backgroundColor: colors.obsidian,
          borderWidth: 1,
          borderColor: "rgba(255,255,255,0.10)",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.25,
          shadowRadius: 12,
          elevation: 8,
        }}
        accessibilityRole="alert"
      >
        <Ionicons name={kind === "timeout" ? "time-outline" : "cloud-offline-outline"} size={18} color={colors.blaze} />
        <Text className="flex-1" style={{ color: "#F4F3F0", fontSize: 12.5, lineHeight: 17 }} numberOfLines={2}>
          {kind === "timeout" ? TIMEOUT_USER_MESSAGE : "You're offline — please check your internet connection."}
        </Text>
        <Pressable
          onPress={retry}
          accessibilityRole="button"
          accessibilityLabel="Retry"
          style={{ height: 32, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.blaze, alignItems: "center", justifyContent: "center" }}
        >
          <Text className="font-extrabold" style={{ color: colors.onPrimary, fontSize: 12.5 }}>Retry</Text>
        </Pressable>
        <Pressable onPress={() => setKind(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Dismiss">
          <Ionicons name="close" size={16} color="rgba(255,255,255,0.6)" />
        </Pressable>
      </View>
    </View>
  );
}
