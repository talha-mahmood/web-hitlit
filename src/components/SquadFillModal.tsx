import { useEffect, useState } from "react";
import { Modal, View, Text, Pressable, ActivityIndicator, ScrollView } from "react-native";
import Image from "./images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import { useMyOwnedSquads } from "../hooks/useSquadTeamFill";
import type { SquadListItem } from "../lib/api/squads";
import { PlayerRatingWrap } from "./RatingBadge";

const GROUP_TYPE_LABEL: Record<string, string> = {
  team: "Team",
  club: "Club",
  training_camp: "Training Camp",
  group: "Group",
};

// Shared by both "fill an empty tournament team" and "fill a regular game's
// open slots with a squad" — same rule either way: the squad owner (or a
// promoted host — see useMyOwnedSquads) must
// select *exactly* `requiredCount` currently-active squad members, no more
// no less (the RPC re-validates this server-side regardless).
export default function SquadFillModal({
  visible,
  onClose,
  userId,
  requiredCount,
  submitting,
  title = "Fill With Your Group",
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  userId: string | undefined;
  requiredCount: number;
  submitting: boolean;
  title?: string;
  onSubmit: (squadId: string, memberUserIds: string[]) => void;
}) {
  const insets = useSafeAreaInsets();
  const { data: squads, isLoading } = useMyOwnedSquads(userId);
  const [selectedSquad, setSelectedSquad] = useState<SquadListItem | null>(null);
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set());

  const eligibleSquads = (squads ?? []).filter(
    (s) => s.squad_members.filter((m) => m.status === "ACTIVE").length >= requiredCount
  );

  useEffect(() => {
    if (!visible) {
      setSelectedSquad(null);
      setSelectedMemberIds(new Set());
    } else if (eligibleSquads.length === 1 && !selectedSquad) {
      setSelectedSquad(eligibleSquads[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, eligibleSquads.length]);

  const toggleMember = (id: string) => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < requiredCount) {
        next.add(id);
      }
      return next;
    });
  };

  const canSubmit = !!selectedSquad && selectedMemberIds.size === requiredCount;

  const handleSubmit = () => {
    if (!canSubmit || !selectedSquad) return;
    onSubmit(selectedSquad.id, Array.from(selectedMemberIds));
  };

  const activeMembers = selectedSquad
    ? selectedSquad.squad_members.filter((m) => m.status === "ACTIVE")
    : [];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="bg-sheet rounded-t-[26px] px-5 pt-5"
          style={{ paddingBottom: 32 + insets.bottom, maxHeight: "80%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="flex-row items-center justify-between mb-1">
            <Text className="text-ink flex-1" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase", paddingTop: 2 }} numberOfLines={1}>
              {title}
            </Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={16} color={colors.ink} />
            </Pressable>
          </View>

          {isLoading ? (
            <ActivityIndicator color={colors.primary} className="mt-6 mb-6" />
          ) : (
            <>
              <Text className="text-muted text-xs font-semibold mt-2 mb-2">Choose a Group</Text>
              {eligibleSquads.length === 0 ? (
                <Text className="text-muted text-sm mb-2">
                  You don't own a squad with at least {requiredCount} active member{requiredCount === 1 ? "" : "s"}.
                </Text>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
                >
                  {eligibleSquads.map((s) => {
                    const selected = selectedSquad?.id === s.id;
                    return (
                      <Pressable
                        key={s.id}
                        onPress={() => {
                          setSelectedSquad(s);
                          setSelectedMemberIds(new Set());
                        }}
                        className="rounded-xl"
                        style={{
                          borderWidth: 1.5,
                          borderColor: selected ? colors.primary : colors.border,
                        }}
                      >
                        {selected ? (
                          <GradientFill className="rounded-xl px-3 py-2">
                            <Text className="text-sm font-medium text-jazba-white">{s.name}</Text>
                            <Text className="text-[10px] text-jazba-white" style={{ opacity: 0.85 }}>
                              {GROUP_TYPE_LABEL[s.group_type] ?? "Group"}
                            </Text>
                          </GradientFill>
                        ) : (
                          <View className="rounded-xl px-3 py-2" style={{ backgroundColor: colors.surface }}>
                            <Text className="text-sm font-medium text-ink">{s.name}</Text>
                            <Text className="text-[10px] text-muted">{GROUP_TYPE_LABEL[s.group_type] ?? "Group"}</Text>
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}

              {eligibleSquads.length > 0 && (
                <>
                  {selectedSquad && (
                    <>
                      <Text className="text-muted text-xs font-semibold mt-4 mb-2">
                        Select exactly {requiredCount} member{requiredCount === 1 ? "" : "s"} ({selectedMemberIds.size}/
                        {requiredCount} selected)
                      </Text>
                      <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
                        {activeMembers.map((m) => {
                          const selected = selectedMemberIds.has(m.user_id);
                          const name = m.profiles?.full_name ?? "Member";
                          return (
                            <Pressable
                              key={m.id}
                              onPress={() => toggleMember(m.user_id)}
                              className="flex-row items-center border rounded-xl px-3 py-2.5"
                              style={{ borderColor: selected ? colors.primary : colors.border, gap: 10 }}
                            >
                              <PlayerRatingWrap userId={m.user_id} size={36}>
                              {m.profiles?.avatar ? (
                                <Image source={{ uri: m.profiles.avatar }} className="w-9 h-9 rounded-full" />
                              ) : (
                                <View className="w-9 h-9 rounded-full bg-primary-light items-center justify-center">
                                  <Text className="text-primary font-bold text-xs">{name.charAt(0).toUpperCase()}</Text>
                                </View>
                              )}
                              </PlayerRatingWrap>
                              <Text className="text-ink text-sm font-medium flex-1" numberOfLines={1}>
                                {name}
                              </Text>
                              <Ionicons
                                name={selected ? "checkmark-circle" : "ellipse-outline"}
                                size={22}
                                color={selected ? colors.primary : colors.border}
                              />
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </>
                  )}

                  <Pressable
                    onPress={handleSubmit}
                    disabled={!canSubmit || submitting}
                    style={canSubmit ? primaryButtonShadow : undefined}
                  >
                    {canSubmit ? (
                      <GradientFill className="rounded-xl py-4 items-center mt-6">
                        {submitting ? (
                          <ActivityIndicator color="white" />
                        ) : (
                          <Text className="font-semibold text-base text-jazba-white">
                            Register {requiredCount} Member{requiredCount === 1 ? "" : "s"}
                          </Text>
                        )}
                      </GradientFill>
                    ) : (
                      <View className="rounded-xl py-4 items-center mt-6 bg-gray-200">
                        {submitting ? (
                          <ActivityIndicator color="white" />
                        ) : (
                          <Text className="font-semibold text-base text-muted">
                            Register {requiredCount} Member{requiredCount === 1 ? "" : "s"}
                          </Text>
                        )}
                      </View>
                    )}
                  </Pressable>
                </>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
