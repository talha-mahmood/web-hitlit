import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Modal, View, Text, Pressable, ActivityIndicator, ScrollView, Alert } from "react-native";
import Image from "./images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import FieldInput from "./FieldInput";
import SheetKeyboardAvoidingView from "./SheetKeyboardAvoidingView";
import AddMemberByIdField from "./AddMemberByIdField";
import InviteUsersModal from "./InviteUsersModal";
import { useSquadDetail } from "../hooks/useSquads";
import { useAcceptSquadTeamInvite, useRespondToSquadInvite } from "../hooks/useSquadTeamFill";
import { useCreateSquadInvite } from "../hooks/useInvites";
import { useAuthStore } from "../store/authStore";
import { getFriendlyErrorMessage } from "../lib/friendlyError";
import { PlayerRatingWrap } from "./RatingBadge";

// Shown on a game/tournament's team card to the owner/host of the team
// invited into that slot ("Invite Team"). The slot needs exactly
// `requiredCount` players:
//   - short of players → every member plays; the rest are added right here
//     (Add by ID joins the team instantly, Invite Player sends a team
//     invite, Add Manually types in a player without the app);
//   - more than enough → pick who plays;
//   - exactly enough → one tap to accept.
export default function TeamSlotInviteModal({
  visible,
  onClose,
  inviteId,
  gameId,
  gameTitle,
  squadId,
  requiredCount: slotSize,
  blockedUserIds,
}: {
  visible: boolean;
  onClose: () => void;
  inviteId: string;
  gameId: string;
  gameTitle: string;
  squadId: string;
  requiredCount: number;
  // Players already on another team in this game — can't be added here.
  blockedUserIds: string[];
}) {
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: squad, refetch } = useSquadDetail(visible ? squadId : "");
  const accept = useAcceptSquadTeamInvite(squadId);
  const respond = useRespondToSquadInvite(squadId);
  const createInvite = useCreateSquadInvite(squadId);
  const qc = useQueryClient();

  const activeMembers = useMemo(
    () =>
      (squad?.squad_members ?? [])
        .filter((m) => m.status === "ACTIVE" && !!m.user_id)
        .map((m) => ({ userId: m.user_id as string, name: m.profiles?.full_name ?? null, avatar: m.profiles?.avatar ?? null })),
    [squad]
  );
  // Members already playing for another team in this game can't play here.
  const members = activeMembers.filter((m) => !blockedUserIds.includes(m.userId));
  const unavailable = activeMembers.filter((m) => blockedUserIds.includes(m.userId));
  // Current/pending members only — someone who left or was turned down can
  // be invited again.
  const allMemberIds = useMemo(
    () => (squad?.squad_members ?? []).filter((m) => m.status === "ACTIVE" || m.status === "PENDING").map((m) => m.user_id).filter((id): id is string => !!id),
    [squad]
  );

  // A game without a fixed team size takes the whole team.
  const requiredCount = slotSize > 0 ? slotSize : Math.max(members.length, 1);
  const tooMany = members.length > requiredCount;
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [manualNames, setManualNames] = useState<string[]>([]);
  const [showAddById, setShowAddById] = useState(false);
  const [showInvitePlayer, setShowInvitePlayer] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPicked(new Set());
    setManualNames([]);
    setShowAddById(false);
    void refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const filledManual = manualNames.map((n) => n.trim()).filter(Boolean);
  // Short of (or exactly at) the required size, every member plays.
  const playingIds = tooMany ? Array.from(picked).filter((id) => members.some((m) => m.userId === id)) : members.map((m) => m.userId);
  const total = playingIds.length + filledManual.length;
  const missing = Math.max(requiredCount - members.length - manualNames.length, 0);
  const stillNeeded = Math.max(requiredCount - total, 0);
  const canAddMore = !tooMany && members.length + manualNames.length < requiredCount;
  const canSubmit = total === requiredCount && !accept.isPending && !respond.isPending;

  const toggle = (id: string) => {
    if (!tooMany) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < requiredCount) next.add(id);
      return next;
    });
  };

  const handleAccept = () => {
    if (!canSubmit) return;
    accept.mutate(
      { inviteId, gameId, memberUserIds: playingIds, manualNames: filledManual },
      {
        onSuccess: () => {
          onClose();
          Alert.alert("Team added", `${squad?.name ?? "Your team"} has joined "${gameTitle}".`);
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not accept this invite.")),
      }
    );
  };

  const handleDecline = () => {
    Alert.alert("Decline Invite", `Decline the invite to "${gameTitle}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Decline",
        style: "destructive",
        onPress: () =>
          respond.mutate(
            { inviteId, accept: false },
            {
              onSuccess: () => {
                qc.invalidateQueries({ queryKey: ["gameSquadInvites", gameId] });
                onClose();
              },
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not decline this invite.")),
            }
          ),
      },
    ]);
  };

  const description = tooMany
    ? `"${gameTitle}" needs ${requiredCount} players. Select who will play.`
    : members.length < requiredCount
      ? `"${gameTitle}" needs ${requiredCount} players and ${squad?.name ?? "your team"} has ${members.length}. Add ${requiredCount - members.length} more player${requiredCount - members.length === 1 ? "" : "s"} to join.`
      : `"${gameTitle}" needs ${requiredCount} players. Your whole team will play.`;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <SheetKeyboardAvoidingView style={{ flex: 1 }}>
        <View className="flex-1 bg-black/40 justify-end">
          <View
            className="bg-sheet rounded-t-[26px] px-5 pt-5"
            style={{ paddingBottom: 24 + insets.bottom, maxHeight: "90%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
          >
            <View className="flex-row items-center justify-between mb-1">
              <Text
                className="text-ink flex-1"
                style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, paddingTop: 2 }}
                numberOfLines={1}
              >
                {tooMany ? "SELECT PLAYERS" : members.length < requiredCount ? "ADD PLAYERS" : "ACCEPT INVITE"}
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
            <Text className="text-muted text-sm mb-3">{description}</Text>

            <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 4 }}>
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-muted text-xs font-semibold">{squad?.name ?? "Your team"}</Text>
                <Text className="text-xs font-bold" style={{ color: total === requiredCount ? colors.primaryDark : colors.muted }}>
                  {total}/{requiredCount} players
                </Text>
              </View>

              {!squad ? (
                <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />
              ) : (
                members.map((m) => {
                  const isSelected = tooMany ? picked.has(m.userId) : true;
                  return (
                    <Pressable
                      key={m.userId}
                      onPress={() => toggle(m.userId)}
                      disabled={!tooMany}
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
                      <Ionicons name={isSelected ? "checkmark-circle" : "ellipse-outline"} size={20} color={isSelected ? colors.primary : colors.muted} />
                    </Pressable>
                  );
                })
              )}

              {unavailable.map((m) => (
                <View
                  key={m.userId}
                  className="flex-row items-center rounded-xl px-3 py-2.5 mb-2"
                  style={{ gap: 10, borderWidth: 1.5, borderColor: colors.border, opacity: 0.55 }}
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
                  <View className="flex-1">
                    <Text className="text-ink text-sm font-medium" numberOfLines={1}>{m.name ?? "Player"}</Text>
                    <Text className="text-muted text-xs">Already on another team here</Text>
                  </View>
                </View>
              ))}

              {manualNames.map((value, i) => (
                <View key={`manual-${i}`} className="flex-row items-center mb-2" style={{ gap: 8 }}>
                  <View className="flex-1">
                    <FieldInput
                      value={value}
                      onChangeText={(t) => setManualNames((prev) => prev.map((n, j) => (j === i ? t.slice(0, 50) : n)))}
                      placeholder={`Player ${members.length + i + 1} name`}
                      autoCapitalize="words"
                      maxLength={50}
                    />
                  </View>
                  <Pressable
                    onPress={() => setManualNames((prev) => prev.filter((_, j) => j !== i))}
                    hitSlop={8}
                    accessibilityLabel="Remove player"
                    className="items-center justify-center rounded-full"
                    style={{ width: 32, height: 32, backgroundColor: colors.surfaceRaised }}
                  >
                    <Ionicons name="close" size={16} color={colors.muted} />
                  </Pressable>
                </View>
              ))}

              {canAddMore && (
                <View className="mt-1">
                  <Text className="text-muted text-xs font-semibold mb-2">
                    Add {missing} more player{missing === 1 ? "" : "s"}
                  </Text>
                  <View className="flex-row" style={{ gap: 8 }}>
                    <Pressable
                      onPress={() => setShowAddById((v) => !v)}
                      className="flex-1 flex-row items-center justify-center rounded-full py-3"
                      style={{ gap: 6, borderWidth: 1.5, borderColor: colors.primary, backgroundColor: showAddById ? colors.primaryLight : "transparent" }}
                    >
                      <Ionicons name="id-card-outline" size={15} color={colors.primary} />
                      <Text className="text-primary font-bold text-xs">Add by ID</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setShowInvitePlayer(true)}
                      className="flex-1 flex-row items-center justify-center rounded-full border border-primary py-3"
                      style={{ gap: 6 }}
                    >
                      <Ionicons name="person-add-outline" size={15} color={colors.primary} />
                      <Text className="text-primary font-bold text-xs">Invite Player</Text>
                    </Pressable>
                  </View>
                  <Pressable
                    onPress={() => setManualNames((prev) => [...prev, ""])}
                    className="flex-row items-center justify-center rounded-full border border-border py-3 mt-2"
                    style={{ gap: 6 }}
                  >
                    <Ionicons name="create-outline" size={15} color={colors.muted} />
                    <Text className="text-muted font-bold text-xs">Add Player Manually</Text>
                  </Pressable>
                  {showAddById && (
                    <View className="mt-3">
                      <Text className="text-muted text-xs mb-2">They join {squad?.name ?? "your team"} instantly — no invite to accept.</Text>
                      <AddMemberByIdField
                        squadId={squadId}
                        excludeUserIds={allMemberIds}
                        blockedUserIds={blockedUserIds}
                        blockedMessage="This player is already on another team in this game."
                        groupNoun="team"
                        onAdded={() => {
                          void refetch();
                          // The team card's "add N more" line reads this list.
                          qc.invalidateQueries({ queryKey: ["myOwnedSquads"] });
                        }}
                      />
                    </View>
                  )}
                </View>
              )}
              {!tooMany && stillNeeded > 0 && !canAddMore && (
                <Text className="text-muted text-xs mt-1">Fill in every player's name to continue.</Text>
              )}
            </ScrollView>

            <Pressable onPress={handleAccept} disabled={!canSubmit} className="mt-3" style={{ opacity: canSubmit ? 1 : 0.6 }}>
              <GradientFill className="flex-row items-center justify-center rounded-2xl py-3.5" style={{ gap: 8 }}>
                {accept.isPending ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={18} color="white" />
                    <Text className="text-sm font-bold text-jazba-white">
                      {stillNeeded > 0 ? `Accept & Join · ${stillNeeded} more needed` : "Accept & Join"}
                    </Text>
                  </>
                )}
              </GradientFill>
            </Pressable>
            <Pressable onPress={handleDecline} disabled={respond.isPending || accept.isPending} className="items-center py-3 mt-1">
              <Text className="text-danger font-bold text-sm">Decline Invite</Text>
            </Pressable>
          </View>
        </View>
      </SheetKeyboardAvoidingView>

      <InviteUsersModal
        visible={showInvitePlayer}
        onClose={() => {
          setShowInvitePlayer(false);
          void refetch();
          qc.invalidateQueries({ queryKey: ["myOwnedSquads"] });
        }}
        title={`Invite to ${squad?.name ?? "Team"}`}
        sentInvite={{ kind: "squad", targetId: squadId }}
        excludeIds={[...allMemberIds, ...blockedUserIds]}
        onInvite={async (user) => {
          if (!userId) return;
          await createInvite.mutateAsync({ invitedUserId: user.id, invitedBy: userId });
        }}
      />
    </Modal>
  );
}
