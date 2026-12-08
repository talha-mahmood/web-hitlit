import { useEffect, useState } from "react";
import { Modal, View, Text, Pressable, ActivityIndicator, ScrollView } from "react-native";
import Image from "./images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import { useAuthStore } from "../store/authStore";
import { useFriendsList } from "../hooks/useFriends";
import { PlayerRatingWrap } from "./RatingBadge";

// "Add Friends" on a scorecard's new-match screen — the friends twin of
// AddPlayersFromGroupModal ("Add From a Team"): same sheet, same rows, same
// selection rules and the same onAdd shape, so the match screens treat a
// picked friend exactly like a player picked from a team (real account id +
// display name, see matchNameValidation.ts). Purely a name-filling shortcut.
export default function AddPlayersFromFriendsModal({
  visible,
  onClose,
  onAdd,
  excludedUserIds,
  maxSelect = Infinity,
}: {
  visible: boolean;
  onClose: () => void;
  onAdd: (picked: { userId: string; name: string }[]) => void;
  // Accounts already added to this match — shown as "Added", not pickable.
  excludedUserIds: string[];
  // How many more players the caller can accept (1 for a singles slot etc.).
  maxSelect?: number;
}) {
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: friends, isLoading } = useFriendsList(visible ? userId : undefined);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!visible) setSelectedIds(new Set());
  }, [visible]);

  const excludedIds = new Set(excludedUserIds);
  const list = (friends ?? []).filter((f) => !!f.fullName?.trim());

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < maxSelect) next.add(id);
      return next;
    });
  };

  const handleAdd = () => {
    const picked = list
      .filter((f) => selectedIds.has(f.userId))
      .map((f) => ({ userId: f.userId, name: f.fullName!.trim() }));
    if (picked.length === 0) return;
    onAdd(picked);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="bg-sheet rounded-t-[26px] px-5 pt-5"
          style={{ paddingBottom: 32 + insets.bottom, maxHeight: "80%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="flex-row items-center justify-between mb-1">
            <Text className="text-ink flex-1" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase", paddingTop: 2 }} numberOfLines={1}>
              Add Friends
            </Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={16} color={colors.ink} />
            </Pressable>
          </View>

          {isLoading ? (
            <ActivityIndicator color={colors.primary} className="mt-6 mb-6" />
          ) : list.length === 0 ? (
            <Text className="text-muted text-sm mt-4 mb-2">
              You don't have any friends yet — add friends from a player's profile to add them here.
            </Text>
          ) : (
            <>
              <Text className="text-muted text-xs font-semibold mt-2 mb-2">
                {maxSelect === Infinity
                  ? `Select friends to add (${selectedIds.size} selected)`
                  : `Select up to ${maxSelect} (${selectedIds.size}/${maxSelect} selected)`}
              </Text>
              <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8 }}>
                {list.map((f) => {
                  const name = f.fullName!.trim();
                  const alreadyAdded = excludedIds.has(f.userId);
                  const selected = selectedIds.has(f.userId);
                  return (
                    <Pressable
                      key={f.userId}
                      onPress={() => !alreadyAdded && toggle(f.userId)}
                      disabled={alreadyAdded}
                      className="flex-row items-center border rounded-xl px-3 py-2.5"
                      style={{
                        borderColor: selected ? colors.primary : colors.border,
                        gap: 10,
                        opacity: alreadyAdded ? 0.5 : 1,
                      }}
                    >
                      <PlayerRatingWrap userId={f.userId} size={36}>
                      {f.avatar ? (
                        <Image source={{ uri: f.avatar }} className="w-9 h-9 rounded-full" />
                      ) : (
                        <View className="w-9 h-9 rounded-full bg-primary-light items-center justify-center">
                          <Text className="text-primary font-bold text-xs">{name.charAt(0).toUpperCase()}</Text>
                        </View>
                      )}
                      </PlayerRatingWrap>
                      <Text className="text-ink text-sm font-medium flex-1" numberOfLines={1}>
                        {name}
                      </Text>
                      {alreadyAdded ? (
                        <Text className="text-muted text-xs">Added</Text>
                      ) : (
                        <Ionicons
                          name={selected ? "checkmark-circle" : "ellipse-outline"}
                          size={22}
                          color={selected ? colors.primary : colors.border}
                        />
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Pressable
                onPress={handleAdd}
                disabled={selectedIds.size === 0}
                style={selectedIds.size > 0 ? primaryButtonShadow : undefined}
              >
                {selectedIds.size > 0 ? (
                  <GradientFill className="rounded-xl py-4 items-center mt-6">
                    <Text className="font-semibold text-base text-jazba-white">
                      Add {selectedIds.size} Friend{selectedIds.size === 1 ? "" : "s"}
                    </Text>
                  </GradientFill>
                ) : (
                  <View className="rounded-xl py-4 items-center mt-6 bg-gray-200">
                    <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 18.5, letterSpacing: 0.8, textTransform: "uppercase" }}>Add Friends</Text>
                  </View>
                )}
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
