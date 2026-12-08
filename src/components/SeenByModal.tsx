import { Modal, View, Text, Pressable, ScrollView, ActivityIndicator } from "react-native";
import Image from "./images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow } from "../constants/theme";
import type { SeenByUser } from "../lib/api/chatReads";
import { PlayerRatingWrap } from "./RatingBadge";

function formatSeenTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
}

// Opened by long-pressing your own message — same idea as WhatsApp's
// "message info" seen-by list.
export default function SeenByModal({
  visible,
  onClose,
  seenBy,
  isLoading,
  onPressUser,
}: {
  visible: boolean;
  onClose: () => void;
  seenBy: SeenByUser[];
  isLoading: boolean;
  onPressUser?: (userId: string) => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="bg-sheet rounded-t-[26px] px-5 pt-5"
          style={{ paddingBottom: 24 + insets.bottom, maxHeight: "70%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="flex-row items-center justify-between mb-1">
            <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase", paddingTop: 2 }}>Seen By</Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={16} color={colors.ink} />
            </Pressable>
          </View>

          {isLoading ? (
            <ActivityIndicator color={colors.primary} className="mt-6 mb-6" />
          ) : seenBy.length === 0 ? (
            <Text className="text-muted text-sm text-center py-8">No one has seen this message yet.</Text>
          ) : (
            <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: 4 }}>
              {seenBy.map((u) => {
                const initials = (u.fullName ?? "?").charAt(0).toUpperCase();
                return (
                  <Pressable
                    key={u.userId}
                    onPress={onPressUser ? () => onPressUser(u.userId) : undefined}
                    disabled={!onPressUser}
                    className="flex-row items-center py-2.5"
                    style={{ gap: 10 }}
                  >
                    <PlayerRatingWrap userId={u.userId} size={36}>
                    {u.avatar ? (
                      <Image source={{ uri: u.avatar }} className="w-9 h-9 rounded-full bg-primary-light" />
                    ) : (
                      <View className="w-9 h-9 rounded-full bg-primary-light items-center justify-center">
                        <Text className="text-primary font-bold text-xs">{initials}</Text>
                      </View>
                    )}
                    </PlayerRatingWrap>
                    <Text className="text-ink text-sm font-medium flex-1" numberOfLines={1}>
                      {u.fullName ?? "Player"}
                    </Text>
                    <Text className="text-muted text-xs">{formatSeenTime(u.lastReadAt)}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}
