// Read-only team details page — where a tap on a team icon (Tournament Hub's
// Home teams row / Teams tab grid) lands for a team that isn't backed by a
// real squad (team.squad null, e.g. a manually created tournament's generic
// "Team A"/"Team B"). A squad-backed team keeps going straight to the real
// SquadDetail screen instead (see TeamIdentityIcon/TournamentHubScreen) — this
// screen exists purely so every team has *somewhere* to go, styled like that
// same squad-detail hero (gradient banner + wave divider + member avatars)
// rather than inventing a new look, per this app's design-system rule.
//
// Deliberately read-only: no join/leave/approve/invite actions here — those
// already live on the Game Details page's Teams section (TournamentTeamsSection
// .tsx's TeamCard), which stays the one place that mutates team membership.
import { View, Text, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import WaveDivider from "../../components/WaveDivider";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import { useGameDetail } from "../../hooks/useGames";
import { useTournamentTeams } from "../../hooks/useTournamentTeams";
import { MemberAvatar, TEAM_STATUS_META } from "./TournamentTeamsSection";
import { soloAwareTeamName } from "../../lib/api/tournamentMatches";
import { colors, cardShadow } from "../../constants/theme";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";

type Route = RouteProp<GamesStackParamList, "TournamentTeamDetail">;
type Nav = NativeStackNavigationProp<GamesStackParamList, "TournamentTeamDetail">;

export default function TournamentTeamDetailScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { data: game, isLoading: gameLoading } = useGameDetail(params.gameId);
  const { data: teams, isLoading: teamsLoading } = useTournamentTeams(params.gameId);

  const isLoading = gameLoading || teamsLoading;
  const team = teams?.find((t) => t.id === params.teamId);

  if (isLoading) {
    return (
      <View className="flex-1 bg-surface items-center justify-center">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!team) {
    return (
      <View className="flex-1 bg-surface">
        <View className="flex-row items-center px-4 pb-4" style={{ paddingTop: insets.top + 16 }}>
          <Pressable onPress={() => navigation.goBack()} className="mr-3 p-1">
            <Ionicons name="arrow-back" size={22} color={colors.ink} />
          </Pressable>
          <Text className="text-base font-bold text-ink">Team</Text>
        </View>
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-ink font-semibold text-base text-center">Team not found</Text>
        </View>
      </View>
    );
  }

  const requiredSize = game?.players_per_team ?? 0;
  const joinedMembers = team.tournament_team_members.filter((m) => m.status === "JOINED");
  const badge = TEAM_STATUS_META[team.status];
  const displayName = soloAwareTeamName(
    team.name,
    team.tournament_team_members.map((m) => ({ status: m.status, full_name: m.profiles?.full_name ?? null }))
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ paddingBottom: 40 }}>
      <View className="flex-row items-center px-4" style={{ paddingTop: insets.top + 16, paddingBottom: 10 }}>
        <Pressable onPress={() => navigation.goBack()} className="mr-3 p-1">
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <Text className="text-base font-bold text-ink flex-1" numberOfLines={1}>Team Details</Text>
      </View>

      <View className="px-4">
        <View className="rounded-2xl bg-surface" style={{ ...cardShadow, overflow: "hidden" }}>
          <View style={{ position: "relative" }}>
            <LinearGradient
              colors={[colors.primaryDark, "#18C66A"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ padding: 16, paddingBottom: 28 }}
            >
              <View className="flex-row items-center" style={{ gap: 10 }}>
                <GeneratedEntityVisual id={team.id} name={team.name} kind="team" size={48} />
                <View className="flex-1">
                  <Text className="text-jazba-white font-bold text-lg flex-shrink" numberOfLines={2}>{displayName}</Text>
                  <Text className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.75)" }}>
                    {joinedMembers.length}/{requiredSize || "—"} players
                  </Text>
                </View>
                {badge && (
                  <View className="px-3 py-1 rounded-full" style={{ backgroundColor: "rgba(255,255,255,0.22)" }}>
                    <Text className="text-xs font-bold text-jazba-white">{badge.label}</Text>
                  </View>
                )}
              </View>
            </LinearGradient>
            <WaveDivider color={colors.surface} height={22} />
          </View>

          <View className="p-4" style={{ paddingTop: 4 }}>
            {joinedMembers.length > 0 ? (
              <View className="flex-row flex-wrap mt-1" style={{ gap: 10 }}>
                {joinedMembers.map((m, i) => (
                  <MemberAvatar
                    key={m.id}
                    name={m.profiles?.full_name ?? m.manual_name ?? null}
                    avatar={m.profiles?.avatar ?? null}
                    isManual={!m.user_id}
                    colorIndex={i}
                    onPressAvatar={m.user_id ? () => navigation.navigate("PlayerProfile", { userId: m.user_id as string }) : undefined}
                  />
                ))}
              </View>
            ) : (
              <Text className="text-muted text-sm text-center mt-2">No players on this team yet.</Text>
            )}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
