import { useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { View, Text, Pressable, ScrollView, ActivityIndicator, Alert } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { colors, primaryButtonShadow } from "../../constants/theme";
import GradientFill from "../../components/GradientFill";
import AddMemberByIdField from "../../components/AddMemberByIdField";
import InviteUsersModal from "../../components/InviteUsersModal";
import { useCreateSquadInvite } from "../../hooks/useInvites";
import { useMyOwnedSquads, useSquadFillTournamentTeam } from "../../hooks/useSquadTeamFill";
import { useSquadDetail } from "../../hooks/useSquads";
import type { SquadListItem } from "../../lib/api/squads";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";
import { useAuthStore } from "../../store/authStore";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { supabase } from "../../lib/supabase";
import { respondToSquadInvite } from "../../lib/api/squadTeamFill";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PlayerRatingWrap } from "../../components/RatingBadge";

type Route = RouteProp<GamesStackParamList, "AddTeam">;
type Nav = NativeStackNavigationProp<GamesStackParamList, "AddTeam">;

function MemberRow({ userId, name, avatar }: { userId?: string | null; name: string | null; avatar: string | null }) {
  return (
    <View className="flex-row items-center border border-border rounded-xl px-3 py-2.5 mb-2" style={{ gap: 10 }}>
      <PlayerRatingWrap userId={userId} size={36}>
      {avatar ? (
        <Image source={{ uri: avatar }} className="w-9 h-9 rounded-full" />
      ) : (
        <View className="w-9 h-9 rounded-full bg-primary-light items-center justify-center">
          <Text className="text-primary font-bold text-xs">{(name ?? "?").charAt(0).toUpperCase()}</Text>
        </View>
      )}
      </PlayerRatingWrap>
      <Text className="text-ink text-sm font-medium flex-1" numberOfLines={1}>
        {name ?? "Member"}
      </Text>
      <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
    </View>
  );
}

// Entry point for the match card's "Add Team" button — claims one empty
// team slot with a complete squad in one shot, via the existing
// squad_fill_tournament_team RPC (useSquadFillTournamentTeam), which
// validates ownership/count/emptiness server-side regardless of what this
// screen shows. Three outcomes once a squad is picked, purely derived from
// its current active headcount vs. the match's required size — no separate
// step state to keep in sync:
//   count < required  → grow:   add players by ID until full
//   count === required → confirm: show the roster, one tap to lock it in
//   count > required  → pick:   check exactly `required` players, no more/fewer
export default function AddTeamScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const qc = useQueryClient();

  const [selectedSquadId, setSelectedSquadId] = useState<string | null>(params.squadId ?? null);
  const [pickedIds, setPickedIds] = useState<Set<string>>(new Set());

  const { data: ownedSquads, isLoading: squadsLoading } = useMyOwnedSquads(userId);
  const { data: squad, isLoading: squadLoading } = useSquadDetail(selectedSquadId ?? "");
  const squadFillTeam = useSquadFillTournamentTeam(params.gameId);
  // "Invite Player" — search any app player by name or ID and send them an
  // invite to this team (they're notified; accepting adds them to the team
  // as an active member, same as Add Player by ID).
  const [inviteOpen, setInviteOpen] = useState(false);
  const createInvite = useCreateSquadInvite(selectedSquadId ?? "");

  const required = params.requiredSize;
  const excludeSet = new Set(params.excludeUserIds);
  const genderEligible = (s: SquadListItem) => params.gameGender === "mixed" || s.gender === params.gameGender;
  const eligibleCountFor = (s: SquadListItem) =>
    s.squad_members.filter((m) => m.status === "ACTIVE" && !excludeSet.has(m.user_id)).length;
  // Only teams of the game's/tournament's own sport can be added.
  const { data: gameSport, isLoading: gameSportLoading } = useQuery({
    queryKey: ["addTeamGameSport", params.gameId],
    queryFn: async () => {
      const { data, error } = await supabase.from("games").select("sport_id, sports(name)").eq("id", params.gameId).single();
      if (error) throw new Error(error.message);
      const sports = data.sports as { name: string } | { name: string }[] | null;
      const name = Array.isArray(sports) ? sports[0]?.name : sports?.name;
      return { sportId: data.sport_id as string | null, name: name ?? null };
    },
  });
  // Teams already holding a slot in this game/tournament — one team can only
  // play one side, so they're shown but can't be picked again.
  const { data: usedSquadIds } = useQuery({
    queryKey: ["addTeamUsedSquads", params.gameId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournament_teams")
        .select("id, filled_by_squad_id, status")
        .eq("game_id", params.gameId)
        .neq("status", "REJECTED")
        .not("filled_by_squad_id", "is", null);
      if (error) throw new Error(error.message);
      return new Set(
        (data ?? []).filter((t) => t.id !== params.teamId).map((t) => t.filled_by_squad_id as string)
      );
    },
  });
  const gameSportId = gameSport?.sportId ?? null;
  const sportLabel = gameSport?.name ?? null;
  const teamSquads = (ownedSquads ?? []).filter(
    (s) => s.group_type === "team" && (!gameSportId || s.sports?.id === gameSportId)
  );

  const handleSelectSquad = (id: string) => {
    setSelectedSquadId(id);
    setPickedIds(new Set());
  };

  const handleCreateTeam = () => {
    navigation.navigate("CreateSquad", {
      presetType: "team",
      lockType: true,
      // A new team is created with the game's/tournament's sport, fixed.
      ...(gameSportId ? { presetSportId: gameSportId, lockSport: true } : {}),
      returnTo: {
        gameId: params.gameId,
        teamId: params.teamId,
        requiredSize: params.requiredSize,
        excludeUserIds: params.excludeUserIds,
        gameGender: params.gameGender,
      },
    });
  };

  const handleBack = () => {
    // A squad the player picked from the list (not one they just created)
    // goes back to that list instead of leaving the screen entirely.
    if (selectedSquadId && !params.squadId) {
      setSelectedSquadId(null);
      setPickedIds(new Set());
    } else {
      navigation.goBack();
    }
  };

  const handleConfirm = (memberUserIds: string[]) => {
    if (!squad) return;
    squadFillTeam.mutate(
      { teamId: params.teamId, squadId: squad.id, memberUserIds, teamName: squad.name },
      {
        onSuccess: async () => {
          // Accepting a team-slot invite: the team is in — mark the invite
          // accepted (this notifies the host and every member of the team).
          if (params.inviteId) {
            await respondToSquadInvite(params.inviteId, true).catch(() => undefined);
            qc.invalidateQueries({ queryKey: ["gameSquadInvites"] });
            qc.invalidateQueries({ queryKey: ["pendingSquadInvites"] });
          }
          Alert.alert("Team Added", `"${squad.name}" has been added to this match.`);
          const { data: gameRow } = await supabase.from("games").select("game_type").eq("id", params.gameId).single();
          if (gameRow?.game_type === "TOURNAMENT") {
            navigation.navigate("TournamentMatches", { gameId: params.gameId });
          } else {
            navigation.navigate("GameDetail", { gameId: params.gameId });
          }
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not register this team.")),
      }
    );
  };

  const togglePick = (memberId: string) => {
    setPickedIds((prev) => {
      const next = new Set(prev);
      if (next.has(memberId)) {
        next.delete(memberId);
      } else if (next.size < required) {
        next.add(memberId);
      }
      return next;
    });
  };

  const activeMembers = squad
    ? squad.squad_members.filter((m) => m.status === "ACTIVE" && !excludeSet.has(m.user_id))
    : [];
  const hiddenCount = squad
    ? squad.squad_members.filter((m) => m.status === "ACTIVE" && excludeSet.has(m.user_id)).length
    : 0;
  const count = activeMembers.length;

  return (
    <View className="flex-1 bg-app">
      <BrandHeader className="px-4 pb-4" style={{ paddingTop: insets.top + 8 }}>
        <View className="flex-row items-center justify-center">
          <Pressable onPress={handleBack} hitSlop={10} style={{ position: "absolute", left: 0 }}>
            <Ionicons name={selectedSquadId && !params.squadId ? "arrow-back" : "close"} size={22} color="white" />
          </Pressable>
          <Text className="text-jazba-white text-base font-bold">Add Team</Text>
        </View>
      </BrandHeader>

      <ScrollView className="flex-1" contentContainerStyle={{ padding: 20, paddingBottom: 32 + insets.bottom }}>
        {required <= 0 ? (
          <Text className="text-muted text-sm text-center mt-6">
            Team size isn't set for this match.
          </Text>
        ) : !selectedSquadId ? (
          <>
            <Text className="text-ink text-sm font-bold mb-3">
              {sportLabel ? `Select one of your ${sportLabel} teams` : "Select one of your teams"}
            </Text>
            {squadsLoading || gameSportLoading ? (
              <ActivityIndicator color={colors.primary} className="mt-4" />
            ) : teamSquads.length === 0 ? (
              <View className="border border-dashed border-border rounded-xl p-6 items-center">
                <Ionicons name="people-outline" size={28} color={colors.border} />
                <Text className="text-muted text-sm text-center mt-2 mb-4">
                  {sportLabel ? `You don't have a ${sportLabel} team yet.` : "You don't have a team yet."}
                </Text>
                <Pressable onPress={handleCreateTeam} style={primaryButtonShadow}>
                  <GradientFill className="rounded-xl px-5 py-3">
                    <Text className="text-jazba-white font-bold text-sm">Create Team</Text>
                  </GradientFill>
                </Pressable>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {teamSquads.map((s) => {
                  const alreadyAdded = !!usedSquadIds?.has(s.id);
                  const eligible = genderEligible(s) && !alreadyAdded;
                  const c = eligibleCountFor(s);
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => eligible && handleSelectSquad(s.id)}
                      disabled={!eligible}
                      className="flex-row items-center rounded-xl px-3 py-2.5 border"
                      style={{ borderColor: colors.border, opacity: eligible ? 1 : 0.5, gap: 10 }}
                    >
                      <View className="w-9 h-9 rounded-full bg-primary-light items-center justify-center">
                        <Text className="text-primary font-bold text-xs">{s.name.charAt(0).toUpperCase()}</Text>
                      </View>
                      <View className="flex-1">
                        <Text className="text-ink text-sm font-semibold" numberOfLines={1}>
                          {s.name}
                        </Text>
                        <Text className="text-muted text-xs mt-0.5">
                          {alreadyAdded
                            ? "Already added to this match"
                            : eligible
                              ? `${c}/${required} players`
                              : `Open to ${params.gameGender} players only`}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </Pressable>
                  );
                })}
                <Pressable onPress={handleCreateTeam} className="items-center mt-2 py-2">
                  <Text className="text-primary font-semibold text-sm">+ Create a new team</Text>
                </Pressable>
              </View>
            )}
          </>
        ) : squadLoading || !squad ? (
          <ActivityIndicator color={colors.primary} className="mt-4" />
        ) : (
          <>
            {hiddenCount > 0 && (
              <Text className="text-muted text-xs mb-3">
                {hiddenCount} member{hiddenCount === 1 ? "" : "s"} already playing for another team in this match{" "}
                {hiddenCount === 1 ? "isn't" : "aren't"} shown.
              </Text>
            )}

            {count < required ? (
              <>
                <Text className="text-ink font-black mb-1" style={{ fontSize: 19 }}>Add Players to Your Team</Text>
                <Text className="text-muted text-sm mb-4">
                  {count}/{required} players added
                </Text>
                {activeMembers.map((m) => (
                  <MemberRow key={m.id} userId={m.user_id} name={m.profiles?.full_name ?? null} avatar={m.profiles?.avatar ?? null} />
                ))}
                <View className="mt-3">
                  <AddMemberByIdField
                    squadId={squad.id}
                    excludeUserIds={[squad.squad_owner_id, ...squad.squad_members.map((m) => m.user_id)]}
                    blockedUserIds={params.excludeUserIds}
                    blockedMessage="This player is already playing for another team in this match."
                    groupNoun="team"
                  />
                </View>
                <Pressable
                  onPress={() => setInviteOpen(true)}
                  className="flex-row items-center justify-center rounded-2xl mt-3"
                  style={{ borderWidth: 1.5, borderColor: colors.primary, paddingVertical: 12, gap: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Invite Player"
                >
                  <Ionicons name="paper-plane-outline" size={16} color={colors.primaryDark} />
                  <Text className="font-bold text-sm" style={{ color: colors.primaryDark }}>Invite Player</Text>
                </Pressable>
                <Text className="text-muted text-xs mt-2 text-center">
                  Search a player by name or ID and send an invite — they join your team when they accept.
                </Text>
                <InviteUsersModal
                  visible={inviteOpen}
                  onClose={() => setInviteOpen(false)}
                  title={`Invite Players · ${squad.name}`}
                  sentInvite={{ kind: "squad", targetId: squad.id }}
                  excludeIds={[
                    ...new Set([
                      squad.squad_owner_id,
                      ...squad.squad_members.filter((m) => m.status === "ACTIVE" || m.status === "PENDING").map((m) => m.user_id),
                      ...params.excludeUserIds,
                    ]),
                  ]}
                  onInvite={async (user) => {
                    if (!userId) return;
                    await createInvite.mutateAsync({ invitedUserId: user.id, invitedBy: userId });
                  }}
                />
              </>
            ) : count === required ? (
              <>
                <Text className="text-ink font-black mb-1" style={{ fontSize: 19 }}>Confirm Your Team</Text>
                <Text className="text-muted text-sm mb-4">
                  {squad.name} — {count}/{required} players
                </Text>
                {activeMembers.map((m) => (
                  <MemberRow key={m.id} userId={m.user_id} name={m.profiles?.full_name ?? null} avatar={m.profiles?.avatar ?? null} />
                ))}
                <Pressable
                  onPress={() => handleConfirm(activeMembers.map((m) => m.user_id))}
                  disabled={squadFillTeam.isPending}
                  style={primaryButtonShadow}
                  className="mt-4"
                >
                  <GradientFill className="rounded-xl py-4 items-center">
                    {squadFillTeam.isPending ? (
                      <ActivityIndicator color="white" />
                    ) : (
                      <Text className="text-jazba-white font-bold text-base">Confirm Team</Text>
                    )}
                  </GradientFill>
                </Pressable>
              </>
            ) : (
              <>
                <Text className="text-ink font-black mb-1" style={{ fontSize: 19 }}>Select Your Lineup</Text>
                <Text className="text-muted text-sm mb-4">
                  Select exactly {required} player{required === 1 ? "" : "s"} ({pickedIds.size}/{required} selected)
                </Text>
                {activeMembers.map((m) => {
                  const selected = pickedIds.has(m.user_id);
                  const name = m.profiles?.full_name ?? "Member";
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => togglePick(m.user_id)}
                      className="flex-row items-center border rounded-xl px-3 py-2.5 mb-2"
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
                <Pressable
                  onPress={() => handleConfirm(Array.from(pickedIds))}
                  disabled={pickedIds.size !== required || squadFillTeam.isPending}
                  style={pickedIds.size === required ? primaryButtonShadow : undefined}
                  className="mt-2"
                >
                  {pickedIds.size === required ? (
                    <GradientFill className="rounded-xl py-4 items-center">
                      {squadFillTeam.isPending ? (
                        <ActivityIndicator color="white" />
                      ) : (
                        <Text className="text-jazba-white font-bold text-base">Confirm Team</Text>
                      )}
                    </GradientFill>
                  ) : (
                    <View className="rounded-xl py-4 items-center bg-gray-200">
                      <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 18.5, letterSpacing: 0.8, textTransform: "uppercase" }}>Confirm Team</Text>
                    </View>
                  )}
                </Pressable>
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
