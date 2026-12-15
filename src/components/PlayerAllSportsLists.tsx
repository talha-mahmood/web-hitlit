import { useEffect, useMemo, useState } from "react";
import { View, Text } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../constants/theme";
import PlayerCricketEntityCard from "./PlayerCricketEntityCard";
import { MatchRow } from "./PlayerCricketMatches";
import { SCORECARD_ROUTE } from "./PlayerSportMatches";
import { usePlayerCricketMatches } from "./PlayerCricketOverview";
import { usePlayerGenericMatches } from "./PlayerSportOverview";
import { fetchTournamentsForMatches as fetchCricketTournamentsForMatches } from "./PlayerCricketTournaments";
import { fetchTournamentsForMatches as fetchSportTournamentsForMatches } from "./PlayerSportTournaments";
import { fetchMemberTournaments, mergeTournamentEntries } from "../lib/api/playerTournaments";
import { fetchMySquads, type SquadListItem } from "../lib/api/squads";
import { supabase } from "../lib/supabase";
import { SPORT_CONFIGS, type GenericSport, type GenericMatchRow } from "../lib/genericSportStats";
import type { CricketMatchDetail } from "../lib/api/cricket";
import type { HomeStackParamList } from "../navigation/HomeStackNavigator";
import { SkeletonCardRows } from "./Skeleton";

// The Matches / Tournaments / Clubs tabs of a player profile when no sport
// is selected ("All Sports"): every sport's items together, using exactly
// the same cards and data sources the per-sport tabs use. (The Teams tab
// already supports all sports — PlayerTeamSquadsList without a sportId.)

type Nav = NativeStackNavigationProp<HomeStackParamList, "PlayerProfile">;

const GENERIC_SPORTS: GenericSport[] = ["football", "padel", "badminton", "pickleball", "table_tennis", "tennis"];

function useAllGenericMatches(fullName: string) {
  // Fixed list of sports → fixed number of hook calls (stable hook order).
  const football = usePlayerGenericMatches("football", fullName);
  const padel = usePlayerGenericMatches("padel", fullName);
  const badminton = usePlayerGenericMatches("badminton", fullName);
  const pickleball = usePlayerGenericMatches("pickleball", fullName);
  const tableTennis = usePlayerGenericMatches("table_tennis", fullName);
  const tennis = usePlayerGenericMatches("tennis", fullName);
  const results: Record<GenericSport, typeof football> = {
    football,
    padel,
    badminton,
    pickleball,
    table_tennis: tableTennis,
    tennis,
  };
  const isLoading = GENERIC_SPORTS.some((s) => results[s].isLoading);
  const bySport = useMemo(
    () => GENERIC_SPORTS.map((sport) => ({ sport, matches: results[sport].data ?? [] })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [football.data, padel.data, badminton.data, pickleball.data, tableTennis.data, tennis.data]
  );
  return { bySport, isLoading };
}

function Empty({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View className="items-center py-10">
      <Ionicons name={icon} size={32} color={colors.muted} />
      <Text className="text-muted text-sm mt-2">{text}</Text>
    </View>
  );
}

type AnyMatch =
  | { kind: "cricket"; date: number; match: CricketMatchDetail }
  | { kind: "generic"; date: number; sport: GenericSport; match: GenericMatchRow };

export function PlayerAllSportsMatches({ fullName }: { fullName: string }) {
  const navigation = useNavigation<Nav>();
  const { data: cricket, isLoading: cricketLoading } = usePlayerCricketMatches(fullName, null);
  const { bySport, isLoading: genericLoading } = useAllGenericMatches(fullName);

  const all = useMemo<AnyMatch[]>(() => {
    const list: AnyMatch[] = (cricket ?? []).map((m) => ({ kind: "cricket", date: new Date(m.created_at).getTime(), match: m }));
    for (const { sport, matches } of bySport) {
      for (const m of matches) list.push({ kind: "generic", date: new Date(m.createdAt).getTime(), sport, match: m });
    }
    return list.sort((a, b) => b.date - a.date);
  }, [cricket, bySport]);

  if (cricketLoading || genericLoading) return <View className="mt-4"><SkeletonCardRows count={3} /></View>;
  if (all.length === 0) return <Empty icon="calendar-outline" text="No matches yet" />;

  return (
    <View className="mt-4">
      {all.map((item) => {
        if (item.kind === "cricket") return <MatchRow key={`c-${item.match.id}`} match={item.match} />;
        const m = item.match;
        const isLive = m.status !== "COMPLETED";
        const dateLabel = new Date(m.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
        return (
          <PlayerCricketEntityCard
            key={`${item.sport}-${m.id}`}
            title={`${m.sideAName} vs ${m.sideBName}`}
            entityId={m.id}
            kind="event"
            subtitle={isLive ? `Live · ${dateLabel}` : m.resultSummary ?? dateLabel}
            subtitleIcon={isLive ? "radio-outline" : "calendar-outline"}
            pillLabel={isLive ? "Live" : "Completed"}
            sportName={SPORT_CONFIGS[item.sport].dbSportNames[0]}
            onPress={() => (navigation as any).navigate(SCORECARD_ROUTE[item.sport], { matchId: m.id })}
          />
        );
      })}
    </View>
  );
}

type TournamentItem = { gameId: string; title: string; iconUrl: string | null; gameDate: string | null };

export function PlayerAllSportsTournaments({ fullName, userId }: { fullName: string; userId?: string | null }) {
  const navigation = useNavigation<Nav>();
  const { data: cricket, isLoading: cricketLoading } = usePlayerCricketMatches(fullName, null);
  const { bySport, isLoading: genericLoading } = useAllGenericMatches(fullName);
  const [tournaments, setTournaments] = useState<TournamentItem[] | null>(null);
  const [sportByGame, setSportByGame] = useState<Record<string, string>>({});

  useEffect(() => {
    if (cricketLoading || genericLoading) return;
    let cancelled = false;
    Promise.all([
      fetchCricketTournamentsForMatches((cricket ?? []).map((m) => m.id)).catch(() => [] as TournamentItem[]),
      ...bySport.map(({ sport, matches }) =>
        fetchSportTournamentsForMatches(sport, matches.map((m) => m.id)).catch(() => [] as TournamentItem[])
      ),
      // Also tournaments the player hosts or is a member of, in any sport.
      userId ? fetchMemberTournaments(userId, null).catch(() => [] as TournamentItem[]) : Promise.resolve([] as TournamentItem[]),
    ]).then(async (lists) => {
      const membership = lists[lists.length - 1];
      const fromMatches = mergeTournamentEntries(lists.slice(0, -1).flat(), []);
      const merged = mergeTournamentEntries(fromMatches, membership);
      // Each tournament's sport, for its card picture.
      const ids = merged.map((t) => t.gameId);
      let sports: Record<string, string> = {};
      if (ids.length > 0) {
        const { data } = await supabase.from("games").select("id, sports(name)").in("id", ids);
        sports = Object.fromEntries(
          ((data ?? []) as unknown as { id: string; sports: { name: string } | null }[])
            .filter((g) => g.sports?.name)
            .map((g) => [g.id, g.sports!.name])
        );
      }
      if (!cancelled) {
        setSportByGame(sports);
        setTournaments(merged);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cricket, bySport, cricketLoading, genericLoading, userId]);

  if (cricketLoading || genericLoading || tournaments === null) return <View className="mt-4"><SkeletonCardRows count={3} /></View>;
  if (tournaments.length === 0) return <Empty icon="trophy-outline" text="No tournaments yet" />;

  return (
    <View className="mt-4">
      {tournaments.map((t) => (
        <PlayerCricketEntityCard
          key={t.gameId}
          photoUrl={t.iconUrl}
          entityId={t.gameId}
          kind="tournament"
          title={t.title}
          subtitle={
            t.gameDate
              ? new Date(t.gameDate).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })
              : null
          }
          subtitleIcon="calendar-outline"
          pillLabel="Tournament"
          sportName={sportByGame[t.gameId] ?? "cricket"}
          onPress={() => navigation.navigate("TournamentMatches", { gameId: t.gameId })}
        />
      ))}
    </View>
  );
}

export function PlayerAllSportsClubs({ userId }: { userId: string }) {
  const navigation = useNavigation<Nav>();
  const [squads, setSquads] = useState<SquadListItem[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchMySquads(userId)
      .then((rows) => {
        if (!cancelled) setSquads(rows);
      })
      .catch(() => {
        if (!cancelled) setSquads([]);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (squads === null) return <View className="mt-4"><SkeletonCardRows count={3} /></View>;

  const clubs = squads.filter((s) => s.group_type === "club");
  if (clubs.length === 0) return <Empty icon="shield-outline" text="No clubs yet" />;

  return (
    <View className="mt-4">
      {clubs.map((s) => {
        const activeCount = s.squad_members.filter((m) => m.status === "ACTIVE").length;
        return (
          <PlayerCricketEntityCard
            key={s.id}
            photoUrl={s.icon_url}
            entityId={s.id}
            kind="squad"
            title={s.name}
            subtitle={`${s.location ?? "Location not set"} · ${activeCount} member${activeCount === 1 ? "" : "s"}`}
            sportName={s.sports?.name ?? "cricket"}
            onPress={() => navigation.navigate("SquadDetail", { squadId: s.id })}
          />
        );
      })}
    </View>
  );
}
