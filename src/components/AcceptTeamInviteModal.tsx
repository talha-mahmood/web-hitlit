import { useEffect, useState } from "react";
import { Modal, View, Text, Pressable, ActivityIndicator, ScrollView } from "react-native";
import Image from "./images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import FieldInput from "./FieldInput";
import SheetKeyboardAvoidingView from "./SheetKeyboardAvoidingView";
import { PlayerRatingWrap } from "./RatingBadge";

export type InviteMember = { userId: string; name: string | null; avatar: string | null };

// Accepting a game/tournament's "Invite Team" invite. The slot needs
// exactly `requiredCount` players:
//   - the team has more active members than that → pick who plays;
//   - it has fewer → everyone plays, and the missing spots are added by
//     name (players without the app, same as "Add Player Manually").
// A team with exactly the right number never opens this — it's accepted
// straight away (see SquadDetailScreen).
export default function AcceptTeamInviteModal({
  visible,
  onClose,
  gameTitle,
  requiredCount,
  members,
  submitting,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  gameTitle: string;
  requiredCount: number;
  members: InviteMember[];
  submitting: boolean;
  onSubmit: (memberUserIds: string[], manualNames: string[]) => void;
}) {
  const insets = useSafeAreaInsets();
  const tooFew = members.length < requiredCount;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [manualNames, setManualNames] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) return;
    // Too few members: everyone plays and the rest are added by name.
    setSelected(tooFew ? new Set(members.map((m) => m.userId)) : new Set());
    setManualNames(tooFew ? Array.from({ length: requiredCount - members.length }, () => "") : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const toggle = (id: string) => {
    if (tooFew) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < requiredCount) next.add(id);
      return next;
    });
  };

  const filledManual = manualNames.map((n) => n.trim()).filter(Boolean);
  const total = selected.size + filledManual.length;
  const canSubmit = total === requiredCount && !submitting;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <SheetKeyboardAvoidingView style={{ flex: 1 }}>
        <View className="flex-1 bg-black/40 justify-end">
          <View
            className="bg-sheet rounded-t-[26px] px-5 pt-5"
            style={{ paddingBottom: 24 + insets.bottom, maxHeight: "85%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
          >
            <View className="flex-row items-center justify-between mb-1">
              <Text
                className="text-ink flex-1"
                style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase", paddingTop: 2 }}
                numberOfLines={1}
              >
                {tooFew ? "Add Players" : "Select Players"}
              </Text>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityLabel="Close"
                style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}
              >
                <Ionicons name="close" size={16} color={colors.ink} />
              </Pressable>
            </View>
            <Text className="text-muted text-sm mb-3">
              {tooFew
                ? `"${gameTitle}" needs ${requiredCount} players and your team has ${members.length}. Add ${requiredCount - members.length} more player${requiredCount - members.length === 1 ? "" : "s"} to join.`
                : `"${gameTitle}" needs ${requiredCount} players. Select who will play.`}
            </Text>

            <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 4 }}>
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-muted text-xs font-semibold">Your team</Text>
                <Text className="text-xs font-bold" style={{ color: total === requiredCount ? colors.primaryDark : colors.muted }}>
                  {total}/{requiredCount} selected
                </Text>
              </View>
              {members.map((m) => {
                const isSelected = selected.has(m.userId);
                return (
                  <Pressable
                    key={m.userId}
                    onPress={() => toggle(m.userId)}
                    disabled={tooFew}
                    className="flex-row items-center rounded-xl px-3 py-2.5 mb-2"
                    style={{ gap: 10, borderWidth: 1.5, borderColor: isSelected ? colors.primary : colors.border, backgroundColor: isSelected ? colors.primaryLight : colors.surface }}
                  >
                    <PlayerRatingWrap userId={m.userId} size={32}>
                    {m.avatar ? (
                      <Image source={{ uri: m.avatar }} style={{ width: 32, height: 32, borderRadius: 16 }} />
                    ) : (
                      <GradientFill className="items-center justify-center" style={{ width: 32, height: 32, borderRadius: 16 }}>
                        <Text className="text-jazba-white font-bold text-sm">{(m.name ?? "?").charAt(0).toUpperCase()}</Text>
                      </GradientFill>
                    )}
                    </PlayerRatingWrap>
                    <Text className="text-ink text-sm font-medium flex-1" numberOfLines={1}>
                      {m.name ?? "Player"}
                    </Text>
                    <Ionicons
                      name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                      size={20}
                      color={isSelected ? colors.primary : colors.muted}
                    />
                  </Pressable>
                );
              })}

              {tooFew && (
                <View className="mt-2">
                  <Text className="text-muted text-xs font-semibold mb-2">More players</Text>
                  {manualNames.map((value, i) => (
                    <FieldInput
                      key={i}
                      value={value}
                      onChangeText={(t) => setManualNames((prev) => prev.map((n, j) => (j === i ? t.slice(0, 50) : n)))}
                      placeholder={`Player ${members.length + i + 1} name`}
                      autoCapitalize="words"
                      maxLength={50}
                      containerStyle={{ marginBottom: 8 }}
                    />
                  ))}
                </View>
              )}
            </ScrollView>

            <Pressable
              onPress={() => canSubmit && onSubmit(Array.from(selected), filledManual)}
              disabled={!canSubmit}
              className="mt-3"
              style={{ opacity: canSubmit ? 1 : 0.6 }}
            >
              <GradientFill className="flex-row items-center justify-center rounded-2xl py-3.5" style={{ gap: 8 }}>
                {submitting ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={18} color="white" />
                    <Text className="text-sm font-bold text-jazba-white">Accept & Join</Text>
                  </>
                )}
              </GradientFill>
            </Pressable>
          </View>
        </View>
      </SheetKeyboardAvoidingView>
    </Modal>
  );
}
