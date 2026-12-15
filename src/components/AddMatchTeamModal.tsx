import { useEffect, useMemo, useState } from "react";
import { Modal, View, Text, Pressable, ScrollView, ActivityIndicator, Dimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Image from "./images/OptimizedImage";
import GradientFill from "./GradientFill";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import { useAuthStore } from "../store/authStore";
import { useMyOwnedSquads } from "../hooks/useSquadTeamFill";
import { squadMatchesSport, type MatchSport } from "./AddPlayersFromGroupModal";
import type { SquadListItem } from "../lib/api/squads";
import { PlayerRatingWrap } from "./RatingBadge";

const MODAL_MAX_HEIGHT = Math.round(Dimensions.get("window").height * 0.86);

export type AddedMatchTeam = {
  squadId: string;
  name: string;
  players: { userId: string; name: string }[];
};

// "Add Team" for a Create New Match screen — the same flow as the tournament
// Join tab's "Add Team" (AddTeamScreen): pick one of YOUR teams of this sport,
// then its lineup. The match's team takes that team's name, so the match
// shows up in that team's Matches / Statistics (they're matched by name,
// exactly like a tournament team claimed with "Add Team").
//   requiredSize set   → pick exactly that many players (e.g. doubles = 2)
//   requiredSize unset → every member starts selected; untick who's not playing
export function AddTeamButton({ onPress, label = "Add Team" }: { onPress: () => void; label?: string }) {
  return (
    <Pressable onPress={onPress} className="mt-2.5" accessibilityRole="button" accessibilityLabel={label}>
      <GradientFill className="flex-row items-center justify-center rounded-full py-3" style={{ gap: 6 }}>
        <Ionicons name="people-outline" size={15} color="white" />
        <Text className="text-jazba-white font-bold text-xs">{label}</Text>
      </GradientFill>
    </Pressable>
  );
}

// Create New Match: opens the two-option "Add Players Manually" sheet
// (name only, or Gmail + name) — sits right above "Add Team".
export function AddPlayerManuallyButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center justify-center rounded-full py-3"
      style={{ gap: 6, borderWidth: 1.5, borderColor: colors.primary }}
      accessibilityRole="button"
      accessibilityLabel="Add Player Manually"
    >
      <Ionicons name="person-add-outline" size={15} color={colors.primary} />
      <Text className="text-primary font-bold text-xs">Add Player Manually</Text>
    </Pressable>
  );
}

export default function AddMatchTeamModal({
  visible,
  onClose,
  sport,
  requiredSize,
  excludedUserIds = [],
  excludedSquadId,
  onAdd,
}: {
  visible: boolean;
  onClose: () => void;
  // Unset → teams of any sport are listed.
  sport?: MatchSport;
  requiredSize?: number;
  // Players already on the other side of this match.
  excludedUserIds?: string[];
  // The team already added to the other side.
  excludedSquadId?: string | null;
  onAdd: (team: AddedMatchTeam) => void;
}) {
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: ownedSquads, isLoading } = useMyOwnedSquads(userId);
  const [selected, setSelected] = useState<SquadListItem | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (visible) {
      setSelected(null);
      setPicked(new Set());
    }
  }, [visible]);

  const excluded = useMemo(() => new Set(excludedUserIds), [excludedUserIds]);
  const teams = (ownedSquads ?? []).filter(
    (s) => s.group_type === "team" && squadMatchesSport(s, sport) && s.id !== excludedSquadId
  );
  const membersOf = (s: SquadListItem) =>
    s.squad_members.filter((m) => m.status === "ACTIVE" && !excluded.has(m.user_id));

  const selectTeam = (s: SquadListItem) => {
    setSelected(s);
    const members = membersOf(s);
    // Whole roster pre-selected when any number can play; an exact-size
    // lineup (doubles) starts empty so the two players are chosen.
    setPicked(requiredSize ? new Set() : new Set(members.map((m) => m.user_id)));
  };

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (!requiredSize || next.size < requiredSize) next.add(id);
      return next;
    });

  const members = selected ? membersOf(selected) : [];
  const canConfirm = requiredSize ? picked.size === requiredSize : picked.size > 0;

  const confirm = () => {
    if (!selected || !canConfirm) return;
    onAdd({
      squadId: selected.id,
      name: selected.name,
      players: members
        .filter((m) => picked.has(m.user_id))
        .map((m) => ({ userId: m.user_id, name: m.profiles?.full_name?.trim() || "Player" })),
    });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={selected ? () => setSelected(null) : onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <Pressable onPress={onClose} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} accessibilityLabel="Close" />
        <View
          className="bg-sheet rounded-t-[26px]"
          style={{ paddingBottom: 20 + insets.bottom, maxHeight: MODAL_MAX_HEIGHT, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="items-center pt-2.5 pb-1">
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border }} />
          </View>
          <View className="flex-row items-start justify-between px-5 pt-3 pb-4" style={{ gap: 10 }}>
            {selected ? (
              <Pressable
                onPress={() => setSelected(null)}
                className="items-center justify-center rounded-full"
                style={{ width: 34, height: 34, backgroundColor: colors.surfaceOverlay }}
                hitSlop={6}
                accessibilityLabel="Back to teams"
              >
                <Ionicons name="arrow-back" size={18} color={colors.ink} />
              </Pressable>
            ) : null}
            <View className="flex-1">
              <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase" }} numberOfLines={1}>
                {selected ? (requiredSize ? "Select Your Lineup" : "Confirm Your Team") : "Add Team"}
              </Text>
              <Text className="text-muted" style={{ fontSize: 13.5, marginTop: 2 }} numberOfLines={2}>
                {selected
                  ? requiredSize
                    ? `${selected.name} — select exactly ${requiredSize} player${requiredSize === 1 ? "" : "s"} (${picked.size}/${requiredSize})`
                    : `${selected.name} — ${picked.size} player${picked.size === 1 ? "" : "s"} selected`
                  : "Select one of your teams"}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              className="items-center justify-center rounded-full"
              style={{ width: 34, height: 34, backgroundColor: colors.surfaceOverlay }}
              hitSlop={6}
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={18} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            {!selected ? (
              isLoading ? (
                <ActivityIndicator color={colors.primary} className="mt-4" />
              ) : teams.length === 0 ? (
                <View className="border border-dashed border-border rounded-xl p-6 items-center">
                  <Ionicons name="people-outline" size={28} color={colors.border} />
                  <Text className="text-muted text-sm text-center mt-2">
                    You don't have a team for this sport yet. Create one from Community → Teams.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  {teams.map((s) => {
                    const count = membersOf(s).length;
                    const enough = requiredSize ? count >= requiredSize : count > 0;
                    return (
                      <Pressable
                        key={s.id}
                        onPress={() => enough && selectTeam(s)}
                        disabled={!enough}
                        className="flex-row items-center rounded-xl px-3 py-2.5 border"
                        style={{ borderColor: colors.border, opacity: enough ? 1 : 0.5, gap: 10 }}
                      >
                        <View className="w-9 h-9 rounded-full bg-primary-light items-center justify-center">
                          <Text className="text-primary font-bold text-xs">{s.name.charAt(0).toUpperCase()}</Text>
                        </View>
                        <View className="flex-1">
                          <Text className="text-ink text-sm font-semibold" numberOfLines={1}>{s.name}</Text>
                          <Text className="text-muted text-xs mt-0.5">
                            {enough
                              ? `${count} player${count === 1 ? "" : "s"}`
                              : `Needs ${requiredSize ?? 1} available player${(requiredSize ?? 1) === 1 ? "" : "s"}`}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                      </Pressable>
                    );
                  })}
                </View>
              )
            ) : (
              <>
                {members.map((m) => {
                  const on = picked.has(m.user_id);
                  const name = m.profiles?.full_name ?? "Member";
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => toggle(m.user_id)}
                      className="flex-row items-center border rounded-xl px-3 py-2.5 mb-2"
                      style={{ borderColor: on ? colors.primary : colors.border, gap: 10 }}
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
                      <Text className="text-ink text-sm font-medium flex-1" numberOfLines={1}>{name}</Text>
                      <Ionicons name={on ? "checkmark-circle" : "ellipse-outline"} size={22} color={on ? colors.primary : colors.border} />
                    </Pressable>
                  );
                })}
                <Pressable onPress={confirm} disabled={!canConfirm} style={canConfirm ? primaryButtonShadow : undefined} className="mt-2">
                  {canConfirm ? (
                    <GradientFill className="rounded-xl py-4 items-center">
                      <Text className="text-jazba-white font-bold text-base">Confirm Team</Text>
                    </GradientFill>
                  ) : (
                    <View className="rounded-xl py-4 items-center bg-gray-200">
                      <Text className="text-muted font-bold text-base">Confirm Team</Text>
                    </View>
                  )}
                </Pressable>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// The added team's chip under the team name: crest letter, name, Remove.
export function AddedTeamChip({ name, onRemove }: { name: string; onRemove: () => void }) {
  return (
    <View className="flex-row items-center rounded-xl px-3 py-2.5 mt-2.5" style={{ backgroundColor: colors.primaryLight, gap: 8 }}>
      <Ionicons name="shield-checkmark" size={16} color={colors.primaryDark} />
      <Text className="text-xs font-semibold flex-1" style={{ color: colors.primaryDark }} numberOfLines={1}>
        Team added: {name}
      </Text>
      <Pressable onPress={onRemove} hitSlop={8} accessibilityLabel="Remove team">
        <Text className="text-xs font-bold" style={{ color: colors.danger }}>Remove</Text>
      </Pressable>
    </View>
  );
}
