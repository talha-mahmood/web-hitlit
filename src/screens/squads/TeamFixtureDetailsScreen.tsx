import { useQueryClient } from "@tanstack/react-query";
import { cancelTeamFixture } from "../../lib/api/teamChallenges";
import { useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandButton, BrandVsRow } from "../../components/BrandForm";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { CommonActions, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import { SkeletonBlock } from "../../components/Skeleton";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { useMyOwnedSquads } from "../../hooks/useSquadTeamFill";
import { useMySquads } from "../../hooks/useSquadTeamFill";
import { useTeamFixture } from "../../hooks/useSquads";
import { useAuthStore } from "../../store/authStore";
import { colors, cardShadow } from "../../constants/theme";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import { linkTeamFixtureScorecard, type TeamFixturePrefill } from "../../lib/api/teamChallenges";
import { fetchMatchesForTournament, type ScorecardPrefill } from "../../lib/api/tournamentMatches";
import { fetchTeamsForTournament } from "../../lib/api/tournamentTeams";
import { disambiguateRoster } from "../../lib/matchNameValidation";
import { isCricketFamily } from "../../lib/api/sports";

const newMatchRoute = (sportName: string): keyof HomeStackParamList => {
  const sport = sportName.toLowerCase();
  if (sport === "football") return "FootballNewMatch";
  if (["hard ball", "tape ball", "outdoor cricket", "cricket"].includes(sport)) return "NewMatch";
  if (sport === "padel") return "PadelNewMatch";
  if (sport === "tennis") return "TennisNewMatch";
  if (sport === "badminton") return "BadmintonNewMatch";
  if (sport === "pickleball") return "PickleballNewMatch";
  return "TableTennisNewMatch";
};

const liveRoute = (table: string): keyof HomeStackParamList => {
  const routes: Record<string, keyof HomeStackParamList> = {
    football_matches: "FootballLiveScoring",
    cricket_matches: "LiveScoring",
    padel_matches: "PadelLiveScoring",
    tennis_matches: "TennisLiveScoring",
    badminton_matches: "BadmintonLiveScoring",
    pickleball_matches: "PickleballLiveScoring",
    table_tennis_matches: "TableTennisLiveScoring",
  };
  return routes[table] ?? "FootballLiveScoring";
};

const dateTime = (value: string) => new Intl.DateTimeFormat("en-PK", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Karachi" }).format(new Date(value));
const endTime = (value: string) => new Intl.DateTimeFormat("en-PK", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Karachi" }).format(new Date(value));

export default function TeamFixtureDetailsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const route = useRoute<RouteProp<HomeStackParamList, "TeamFixtureDetails">>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((state) => state.session?.user.id);
  const { data: fixture, isLoading: fixtureLoading, error } = useTeamFixture(route.params.fixtureId);
  const { data: memberships = [] } = useMySquads(userId);
  const { data: managed = [] } = useMyOwnedSquads(userId);
  // useMySquads is disabled (and so reports isLoading: false, not "done,
  // no memberships") until userId resolves — without waiting on `!userId`
  // too, the "member of fixture?" check below would read false for a frame
  // before auth/memberships settle and flash "Fixture unavailable".
  const isLoading = fixtureLoading || !userId;
  const memberOfFixture = fixture && memberships.some((team) => team.id === fixture.home_squad_id || team.id === fixture.away_squad_id);
  const isManager = fixture && managed.some((team) => (team.id === fixture.home_squad_id || team.id === fixture.away_squad_id) && team.group_type === "team");
  const canStart = Boolean(isManager && fixture?.status === "scheduled" && new Date(fixture.scheduled_at).getTime() <= Date.now());
  const linkedTable = fixture?.scorecard_table ?? (fixture?.football_match_id ? "football_matches" : null);
  const linkedMatchId = fixture?.scorecard_match_id ?? fixture?.football_match_id ?? null;
  const [startingScorecard, setStartingScorecard] = useState(false);
  const queryClient = useQueryClient();
  const [cancellingFixture, setCancellingFixture] = useState(false);
  const handleCancelFixture = () => {
    if (!fixture) return;
    Alert.alert("Cancel Fixture", "Call off this match? The other team will be told, and the match game will be cancelled.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel Fixture",
        style: "destructive",
        onPress: async () => {
          setCancellingFixture(true);
          try {
            await cancelTeamFixture(fixture.id);
            await queryClient.invalidateQueries({ queryKey: ["teamFixture", fixture.id] });
            queryClient.invalidateQueries({ queryKey: ["teamFixtures"] });
            queryClient.invalidateQueries({ queryKey: ["teamChallenges"] });
            queryClient.invalidateQueries({ queryKey: ["games"] });
            navigation.goBack();
          } catch (err) {
            Alert.alert("Could not cancel fixture", getFriendlyErrorMessage(err, "Please try again."));
          } finally {
            setCancellingFixture(false);
          }
        },
      },
    ]);
  };

  // A challenge's fixture is scored from this screen rather than the game's
  // own "Go To Scorecard" button (see TournamentTeamsSection.tsx), but it
  // still shares the exact same auto-generated tournament_matches/
  // tournament_teams rows underneath (see ensure_team_fixture_game) — so
  // this builds the same real-roster ScorecardPrefill that path uses,
  // instead of leaving NewMatchScreen's roster blank. Without this, cricket
  // matches started here never carry the players' real profiles.full_name
  // into cricket_matches.team_a_players/team_b_players, which is the exact
  // string every player's profile stats match against — so the match
  // silently never showed up for anyone.
  const handleStartScorecard = async () => {
    if (!fixture || startingScorecard) return;
    setStartingScorecard(true);
    try {
      let scorecardPrefill: ScorecardPrefill | undefined;
      if (fixture.game_id && isCricketFamily(fixture.sportName)) {
        const [matches, teams] = await Promise.all([
          fetchMatchesForTournament(fixture.game_id),
          fetchTeamsForTournament(fixture.game_id),
        ]);
        const match = matches[0];
        if (match?.cricket_match_id) {
          // Already started from the game's own detail screen — open that
          // same scorecard instead of creating a duplicate match.
          await linkTeamFixtureScorecard(fixture.id, match.cricket_match_id, "cricket_matches");
          navigation.dispatch(CommonActions.navigate(liveRoute("cricket_matches"), { matchId: match.cricket_match_id }));
          setStartingScorecard(false);
          return;
        }
        if (match?.team_a && match?.team_b) {
          const rosterByTeamId = new Map(
            teams.map((t) => [
              t.id,
              t.tournament_team_members
                .filter((m) => m.status === "JOINED")
                .map((m) => ({ name: m.profiles?.full_name ?? m.manual_name ?? "Player", userId: m.user_id })),
            ])
          );
          const rawA = rosterByTeamId.get(match.team_a.id) ?? [];
          const rawB = rosterByTeamId.get(match.team_b.id) ?? [];
          const { teamANames, teamBNames } = disambiguateRoster(
            rawA.map((p) => ({ name: p.name, sourceId: p.userId })),
            rawB.map((p) => ({ name: p.name, sourceId: p.userId }))
          );
          scorecardPrefill = {
            tournamentMatchId: match.id,
            gameId: fixture.game_id,
            teamAName: match.team_a.name,
            teamBName: match.team_b.name,
            teamAPlayers: rawA.map((p, i) => ({ name: teamANames[i], userId: p.userId })),
            teamBPlayers: rawB.map((p, i) => ({ name: teamBNames[i], userId: p.userId })),
            venue: fixture.venue,
            sportId: fixture.sport_id,
          };
        }
      }
      const teamFixture: TeamFixturePrefill = { fixtureId: fixture.id, sportId: fixture.sport_id, sportName: fixture.sportName, matchFormat: fixture.match_format as TeamFixturePrefill["matchFormat"], teamAName: fixture.home.name, teamBName: fixture.away.name, venue: fixture.venue };
      navigation.dispatch(CommonActions.navigate(newMatchRoute(fixture.sportName), { teamFixture, prefill: scorecardPrefill }));
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, "Could not start the scorecard."));
    } finally {
      setStartingScorecard(false);
    }
  };

  return (
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 18, marginBottom: 20 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle title="Team Fixture" subtitle="Confirmed match details" />
        </View>
      </BrandHeader>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 30 }}>
        {isLoading ? (
          <View className="rounded-3xl border border-border bg-surface p-5">
            <View className="flex-row items-center">
              {[0, 1].map((i) => (
                <View key={i} className="flex-1 items-center" style={{ gap: 8 }}>
                  <SkeletonBlock width={68} height={68} borderRadius={20} />
                  <SkeletonBlock width={80} height={14} />
                </View>
              ))}
            </View>
            <View className="mt-5 items-center rounded-xl px-3 py-2" style={{ backgroundColor: colors.primaryLight }}>
              <SkeletonBlock width={70} height={14} />
            </View>
            <View className="mt-5" style={{ gap: 16 }}>
              {([
                { icon: "location", label: "Venue" },
                { icon: "calendar", label: "Date and time" },
                { icon: "trophy", label: "Sport and format" },
              ] as const).map((row) => (
                <View key={row.label} className="flex-row items-center" style={{ gap: 12 }}>
                  <Ionicons name={row.icon} size={19} color={colors.primary} />
                  <View>
                    <Text className="text-muted text-xs">{row.label}</Text>
                    <SkeletonBlock width={140} height={14} style={{ marginTop: 4 }} />
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : !fixture || error || !memberOfFixture ? (
          <View className="items-center rounded-2xl border border-border bg-surface p-6"><Ionicons name="alert-circle-outline" size={38} color={colors.muted} /><Text className="mt-3 text-ink font-bold">Fixture unavailable</Text><Text className="mt-1 text-center text-muted">{error ? getFriendlyErrorMessage(error, "This fixture is only visible to members of either team.") : "This fixture is only visible to members of either team."}</Text></View>
        ) : (
          <View>
            <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 14 }}>
              <BrandVsRow home={fixture.home.name} away={fixture.away.name} />
            </View>
            <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, marginTop: 12, overflow: "hidden" }}>
              {([
                { icon: "location-outline", label: "Venue", value: fixture.venue },
                { icon: "calendar-outline", label: "Date and time", value: fixture.scheduled_end_at ? `${dateTime(fixture.scheduled_at)} – ${endTime(fixture.scheduled_end_at)}` : dateTime(fixture.scheduled_at) },
                { icon: "trophy-outline", label: "Sport and format", value: `${fixture.sportName} · ${fixture.match_format}` },
                { icon: "flag-outline", label: "Status", value: fixture.status.charAt(0).toUpperCase() + fixture.status.slice(1) },
                ...(fixture.result ? [{ icon: "ribbon-outline" as const, label: "Final result", value: fixture.result }] : []),
              ] as const).map((row, i) => (
                <View key={row.label} className="flex-row items-center" style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
                  <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}>
                    <Ionicons name={row.icon} size={17} color={colors.primaryDark} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-ink font-bold" style={{ fontSize: 13.5 }}>{row.label}</Text>
                    <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }}>{row.value}</Text>
                  </View>
                </View>
              ))}
            </View>
            {isManager && linkedTable && linkedMatchId ? (
              <BrandButton label="Open Scorecard" onPress={() => navigation.dispatch(CommonActions.navigate(liveRoute(linkedTable), { matchId: linkedMatchId }))} style={{ marginTop: 12 }} />
            ) : isManager && canStart ? (
              <BrandButton label={startingScorecard ? "Starting…" : `Start ${fixture.sportName} Scorecard`} disabled={startingScorecard} onPress={handleStartScorecard} style={{ marginTop: 12 }} />
            ) : isManager && fixture.status === "scheduled" ? (
              <Text className="mt-4 text-center text-muted text-xs">The match scorecard will be available at the scheduled time.</Text>
            ) : null}
            {isManager && fixture.status === "scheduled" && !linkedMatchId ? (
              <BrandButton
                label={cancellingFixture ? "Cancelling…" : "Cancel Fixture"}
                kind="dan"
                disabled={cancellingFixture}
                onPress={handleCancelFixture}
                style={{ marginTop: 12 }}
              />
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
