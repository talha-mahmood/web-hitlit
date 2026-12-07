import { useEffect, useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";

// The All Matches / Live / Completed tabs of a sport's scorecard home: every
// match of that sport in the whole app (not only the viewer's own) — All
// Matches = every status, Live / Completed = that status — newest first,
// optionally narrowed by its match ID (the shareable scoring code).
// Every *_matches table is readable by any signed-in user (select_any RLS),
// the same access "View Scoring" already relies on.
const PAGE_SIZE = 40;

export type ScorecardTable =
  | "cricket_matches"
  | "football_matches"
  | "badminton_matches"
  | "padel_matches"
  | "pickleball_matches"
  | "table_tennis_matches"
  | "tennis_matches";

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

  return useQuery({
    queryKey: ["appScorecardMatches", table, tab === "all" ? "all" : status, query.toUpperCase()],
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    queryFn: async (): Promise<T[]> => {
      let q = supabase.from(table).select(select);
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
