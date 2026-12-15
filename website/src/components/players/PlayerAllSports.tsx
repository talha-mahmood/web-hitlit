import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { SPORT_CONFIGS, type GenericMatchRow, type GenericSport } from "@app/lib/genericSportStats";
import type { CricketMatchDetail } from "@app/lib/api/cricket";
import { fetchMemberTournaments, mergeTournamentEntries } from "@app/lib/api/playerTournaments";
import { supabase } from "@app/lib/supabase";
import { usePlayerCricketMatches, usePlayerGenericMatches } from "@/hooks/usePlayerSportStats";
import { fetchTournamentsForMatches, type PlayerTournamentEntry } from "@/lib/playerTournaments";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";
import { CricketMatchRow } from "./PlayerCricketTabs";
import { EmptyTab, EntityCard, Loading } from "./PlayerTabParts";

// Port of PlayerAllSportsLists: with "All Sports" selected these tabs list
// every sport's items together, using the per-sport tabs' cards and data.
export const ALL_SPORTS_TABS: string[] = ["matches", "teams", "tournaments", "clubs"];

const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });

function useAllMatches(fullName: string) {
  const cricket = usePlayerCricketMatches(fullName, null);
  const football = usePlayerGenericMatches("football", fullName);
  const padel = usePlayerGenericMatches("padel", fullName);
  const badminton = usePlayerGenericMatches("badminton", fullName);
  const pickleball = usePlayerGenericMatches("pickleball", fullName);
  const tableTennis = usePlayerGenericMatches("table_tennis", fullName);
  const tennis = usePlayerGenericMatches("tennis", fullName);
  const bySport = useMemo<{ sport: GenericSport; matches: GenericMatchRow[] }[]>(
    () => [
      { sport: "football", matches: football.data ?? [] },
      { sport: "padel", matches: padel.data ?? [] },
      { sport: "badminton", matches: badminton.data ?? [] },
      { sport: "pickleball", matches: pickleball.data ?? [] },
      { sport: "table_tennis", matches: tableTennis.data ?? [] },
      { sport: "tennis", matches: tennis.data ?? [] },
    ],
    [football.data, padel.data, badminton.data, pickleball.data, tableTennis.data, tennis.data]
  );
  const isLoading = [cricket, football, padel, badminton, pickleball, tableTennis, tennis].some((q) => q.isLoading);
  return { cricket: cricket.data, bySport, isLoading };
}

type AnyMatch = { date: number } & ({ kind: "cricket"; match: CricketMatchDetail } | { kind: "generic"; sport: GenericSport; match: GenericMatchRow });

export function PlayerAllSportsMatches({ fullName }: { fullName: string }) {
  const navigate = useAppNavigate();
  const { cricket, bySport, isLoading } = useAllMatches(fullName);
  const all = useMemo<AnyMatch[]>(
    () =>
      [
        ...(cricket ?? []).map((match): AnyMatch => ({ kind: "cricket", date: new Date(match.created_at).getTime(), match })),
        ...bySport.flatMap(({ sport, matches }) => matches.map((match): AnyMatch => ({ kind: "generic", date: new Date(match.createdAt).getTime(), sport, match }))),
      ].sort((a, b) => b.date - a.date),
    [cricket, bySport]
  );
  if (isLoading) return <Loading />;
  if (all.length === 0) return <EmptyTab icon="calendar-outline" label="No matches yet" />;
  return (
    <div className="mt-4 flex flex-col gap-2.5 [&>*]:mb-0">
      {all.map((item) => {
        if (item.kind === "cricket") return <CricketMatchRow key={`c-${item.match.id}`} match={item.match} />;
        const m = item.match;
        const isLive = m.status !== "COMPLETED";
        return (
          <EntityCard
            key={`${item.sport}-${m.id}`}
            title={`${m.sideAName} vs ${m.sideBName}`}
            subtitle={isLive ? `Live · ${formatDate(m.createdAt)}` : (m.resultSummary ?? formatDate(m.createdAt))}
            subtitleIcon={isLive ? "radio-outline" : "calendar-outline"}
            pillLabel={isLive ? "Live" : "Completed"}
            sportName={SPORT_CONFIGS[item.sport].dbSportNames[0]}
            onPress={() => navigate(paths.match(item.sport, m.id))}
          />
        );
      })}
    </div>
  );
}

export function PlayerAllSportsTournaments({ fullName, userId }: { fullName: string; userId?: string | null }) {
  const navigate = useAppNavigate();
  const { cricket, bySport, isLoading } = useAllMatches(fullName);
  const { data: tournaments } = useQuery({
    queryKey: ["playerTournaments", "all", (cricket ?? []).map((m) => m.id), bySport.map((s) => s.matches.map((m) => m.id)), userId ?? null],
    enabled: !isLoading,
    queryFn: async () => {
      const none = () => [] as PlayerTournamentEntry[];
      const [membership, ...fromMatches] = await Promise.all([
        // Also tournaments the player hosts or is a member of, in any sport.
        userId ? fetchMemberTournaments(userId, null).catch(none) : Promise.resolve(none()),
        fetchTournamentsForMatches("cricket_match_id", (cricket ?? []).map((m) => m.id)).catch(none),
        ...bySport.map(({ sport, matches }) => fetchTournamentsForMatches(SPORT_CONFIGS[sport].tournamentMatchIdCol, matches.map((m) => m.id)).catch(none)),
      ]);
      const merged = mergeTournamentEntries(mergeTournamentEntries(fromMatches.flat(), []), membership);
      if (merged.length === 0) return [];
      // Each tournament's sport, for its card picture.
      const { data } = await supabase.from("games").select("id, sports(name)").in("id", merged.map((t) => t.gameId));
      const sportByGame = new Map((data ?? []).map((g) => [g.id, g.sports?.name]));
      return merged.map((t) => ({ ...t, sportName: sportByGame.get(t.gameId) ?? "cricket" }));
    },
  });
  if (isLoading || !tournaments) return <Loading />;
  if (tournaments.length === 0) return <EmptyTab icon="trophy-outline" label="No tournaments yet" />;
  return (
    <div className="mt-4">
      {tournaments.map((t) => (
        <EntityCard
          key={t.gameId}
          photoUrl={t.iconUrl}
          title={t.title}
          subtitle={t.gameDate ? formatDate(t.gameDate) : null}
          subtitleIcon="calendar-outline"
          pillLabel="Tournament"
          sportName={t.sportName}
          onPress={() => navigate(paths.tournamentMatches(t.gameId))}
        />
      ))}
    </div>
  );
}
