import { Alert } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { GamesStackParamList } from "../navigation/GamesStackNavigator";
import { useGameDetail } from "./useGames";
import { useTournamentTeams } from "./useTournamentTeams";
import { isCricketFamily } from "../lib/api/sports";
import type { ScorecardPrefill, ScorecardPrefillPlayer, TournamentMatch } from "../lib/api/tournamentMatches";
import { disambiguateRoster } from "../lib/matchNameValidation";

type Nav = NativeStackNavigationProp<GamesStackParamList, "TournamentMatches">;

// "Score this Match" for the match's assigned scorer, from any match card
// on the game/tournament page — the same flow as the Manage/Scoring tab's
// own button: reopens the match's scorecard if it's already started,
// otherwise that sport's New Match screen with both teams' rosters and the
// venue filled in.
export function useScoreMatchAction(gameId: string) {
  const navigation = useNavigation<Nav>();
  const { data: game } = useGameDetail(gameId);
  const { data: teams } = useTournamentTeams(gameId);

  return (match: TournamentMatch) => {
    if (!game || !match.team_a || !match.team_b) return;
    const teamById = new Map((teams ?? []).map((t) => [t.id, t]));
    const teamA = teamById.get(match.team_a.id);
    const teamB = teamById.get(match.team_b.id);
    if (teamA?.status !== "APPROVED" || teamB?.status !== "APPROVED") {
      Alert.alert(
        "Complete the team members",
        "Both teams in this match need their full roster filled and approved before scoring can continue."
      );
      return;
    }
    const roster = (t: typeof teamA): ScorecardPrefillPlayer[] =>
      (t?.tournament_team_members ?? [])
        .filter((m) => m.status === "JOINED")
        .map((m) => ({ name: m.profiles?.full_name ?? m.manual_name ?? "Player", userId: m.user_id }));
    const rawA = roster(teamA);
    const rawB = roster(teamB);
    const { teamANames, teamBNames } = disambiguateRoster(
      rawA.map((p) => ({ name: p.name, sourceId: p.userId })),
      rawB.map((p) => ({ name: p.name, sourceId: p.userId }))
    );
    const prefill: ScorecardPrefill = {
      tournamentMatchId: match.id,
      gameId,
      teamAName: match.team_a.name,
      teamBName: match.team_b.name,
      teamAPlayers: rawA.map((p, i) => ({ ...p, name: teamANames[i] })),
      teamBPlayers: rawB.map((p, i) => ({ ...p, name: teamBNames[i] })),
      venue: game.venues?.name ?? game.custom_venue_name ?? undefined,
      sportId: game.sports?.id,
    };

    const sportName = (game.sports?.name ?? "").trim().toLowerCase();
    if (isCricketFamily(sportName)) {
      if (match.cricket_match_id) {
        navigation.navigate("LiveScoring", { matchId: match.cricket_match_id, teamAName: match.team_a.name, teamBName: match.team_b.name });
      } else {
        navigation.navigate("NewMatch", { prefill });
      }
      return;
    }
    switch (sportName) {
      case "padel":
        if (match.padel_match_id) navigation.navigate("PadelLiveScoring", { matchId: match.padel_match_id });
        else navigation.navigate("PadelNewMatch", { prefill });
        return;
      case "tennis":
        if (match.tennis_match_id) navigation.navigate("TennisLiveScoring", { matchId: match.tennis_match_id });
        else navigation.navigate("TennisNewMatch", { prefill });
        return;
      case "badminton":
        if (match.badminton_match_id) navigation.navigate("BadmintonLiveScoring", { matchId: match.badminton_match_id });
        else navigation.navigate("BadmintonNewMatch", { prefill });
        return;
      case "pickleball":
        if (match.pickleball_match_id) navigation.navigate("PickleballLiveScoring", { matchId: match.pickleball_match_id });
        else navigation.navigate("PickleballNewMatch", { prefill });
        return;
      case "table tennis":
        if (match.table_tennis_match_id) navigation.navigate("TableTennisLiveScoring", { matchId: match.table_tennis_match_id });
        else navigation.navigate("TableTennisNewMatch", { prefill });
        return;
      case "football":
        if (match.football_match_id) navigation.navigate("FootballLiveScoring", { matchId: match.football_match_id });
        else navigation.navigate("FootballNewMatch", { prefill });
        return;
    }
  };
}
