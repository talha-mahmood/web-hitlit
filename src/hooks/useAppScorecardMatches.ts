import { useEffect, useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../store/authStore";

// The All Matches / Live / Completed tabs of a sport's scorecard home: only
// the matches of games and tournaments the viewer belongs to (host, co-host,
// joined player or joined team member) — plus any standalone match they
// scored themselves — All Matches = every status, Live / Completed = that
// status — newest first, optionally narrowed by its match ID (the shareable
// scoring code).
const PAGE_SIZE = 40;

export type ScorecardTable =
  | "cricket_matches"
  | "football_matches"
  | "badminton_matches"
  | "padel_matches"
  | "pickleball_matches"
  | "table_tennis_matches"
  | "tennis_matches";

// tournament_matches column linking a fixture to each sport's scorecard.
const LINK_COLUMN: Record<ScorecardTable, string> = {
  cricket_matches: "cricket_match_id",
  football_matches: "football_match_id",
  badminton_matches: "badminton_match_id",
  padel_matches: "padel_match_id",
  pickleball_matches: "pickleball_match_id",
  table_tennis_matches: "table_tennis_match_id",
  tennis_matches: "tennis_match_id",
};

// Every game/tournament the user is part of.
async function fetchMyGameIds(userId: string): Promise<string[]> {
  const [hosted, coHosted, played, teamed] = await Promise.all([
    supabase.from("games").select("id").eq("creator_id", userId).is("deleted_at", null),
    supabase.from("games").select("id").contains("co_host_ids", [userId]).is("deleted_at", null),
    supabase.from("game_players").select("game_id").eq("user_id", userId).eq("status", "JOINED").is("deleted_at", null),
    supabase
      .from("tournament_team_members")
      .select("tournament_teams!inner(game_id)")
      .eq("user_id", userId)
      .eq("status", "JOINED")
      .is("deleted_at", null),
  ]);
  for (const r of [hosted, coHosted, played, teamed]) if (r.error) throw new Error(r.error.message);
  const ids = new Set<string>();
  (hosted.data ?? []).forEach((g) => ids.add(g.id));
  (coHosted.data ?? []).forEach((g) => ids.add(g.id));
  (played.data ?? []).forEach((p) => p.game_id && ids.add(p.game_id));
  ((teamed.data ?? []) as unknown as { tournament_teams: { game_id: string } | null }[]).forEach(
    (m) => m.tournament_teams?.game_id && ids.add(m.tournament_teams.game_id)
  );
  return [...ids];
}

// Scorecard ids (of one sport) linked to those games' fixtures.
async function fetchMyLinkedMatchIds(table: ScorecardTable, gameIds: string[]): Promise<string[]> {
  if (gameIds.length === 0) return [];
  const col = LINK_COLUMN[table];
  const out = new Set<string>();
  // Chunked so the request URL stays short.
  for (let i = 0; i < gameIds.length; i += 100) {
    const { data, error } = await supabase
      .from("tournament_matches")
      .select(col)
      .in("game_id", gameIds.slice(i, i + 100))
      .not(col, "is", null);
    if (error) throw new Error(error.message);
    ((data ?? []) as unknown as Record<string, string | null>[]).forEach((row) => row[col] && out.add(row[col] as string));
  }
  return [...out];
}

export function useAppScorecardMatches<T>(
  table: ScorecardTable,
  select: string,
  tab: string,
  search: string
) {
  const status = tab === "live" ? "IN_PROGRESS" : tab === "completed" ? "COMPLETED" : null;
  const enabled = tab === "all" || !!status;
  // Debounced so typing an ID doesn't fire a request per keystroke.
  const [query, setQuery] = useState(search.trim());
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const userId = useAuthStore((st) => st.session?.user.id);
  return useQuery({
    queryKey: ["appScorecardMatches", table, tab === "all" ? "all" : status, query.toUpperCase(), userId],
    enabled: enabled && !!userId,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    queryFn: async (): Promise<T[]> => {
      const linkedIds = await fetchMyLinkedMatchIds(table, await fetchMyGameIds(userId as string));
      let q = supabase.from(table).select(select);
      q = linkedIds.length > 0 ? q.or(`user_id.eq.${userId},id.in.(${linkedIds.join(",")})`) : q.eq("user_id", userId as string);
      if (status) q = q.eq("status", status);
      q = q.order("created_at", { ascending: false }).limit(PAGE_SIZE);
      // Codes are letters/digits only — strip anything that would act as a
      // LIKE wildcard.
      const code = query.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (code) q = q.ilike("scoring_code", `%${code}%`);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as T[];
    },
  });
}
