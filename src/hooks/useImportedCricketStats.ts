import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchImportedCricketStats,
  saveImportedCricketStats,
  combineFormatList,
  importedTotals,
  IMPORT_FORMATS,
  type ImportedCricketStats,
  type ImportedFormatStats,
  type ImportedCricketStatsRow,
} from "../lib/importedCricketStats";

// Every imported row (one per Hard Ball / Tape Ball) for this player — one
// fetch shared by the Profile/Overview/Statistics tabs.
export function useImportedCricketStatsRows(userId: string | null | undefined) {
  return useQuery({
    queryKey: ["importedCricketStats", userId],
    queryFn: () => fetchImportedCricketStats(userId as string),
    enabled: !!userId,
    staleTime: 60_000,
  });
}

// The imported stats for one sport (or, with no sportId, every imported
// sport's formats combined).
export function selectImportedStats(
  rows: ImportedCricketStatsRow[] | undefined,
  sportId?: string | null
): ImportedCricketStats | null {
  if (!rows || rows.length === 0) return null;
  if (sportId) return rows.find((r) => r.sport_id === sportId)?.stats ?? null;
  if (rows.length === 1) return rows[0].stats;
  // Several sports, no filter: combine each format across sports.
  const formats: ImportedCricketStats["formats"] = {};
  for (const fmt of IMPORT_FORMATS) {
    const combined = combineFormatList(rows.map((r) => r.stats.formats[fmt]).filter((f): f is ImportedFormatStats => !!f));
    if (combined) formats[fmt] = combined;
  }
  return { formats, profile: {} };
}

export function useImportedCricketStats(userId: string | null | undefined, sportId?: string | null) {
  const { data: rows, isLoading } = useImportedCricketStatsRows(userId);
  const stats = useMemo(() => selectImportedStats(rows, sportId), [rows, sportId]);
  return { data: stats, isLoading: !!userId && isLoading };
}

// Matches/runs/wickets imported per sport — feeds the Player Profile tab's
// "Games Played" and "Sports Played" cards.
export function useImportedCricketTotalsBySport(userId: string | null | undefined) {
  const { data: rows } = useImportedCricketStatsRows(userId);
  return useMemo(
    () => (rows ?? []).map((r) => ({ sportId: r.sport_id, ...importedTotals(r.stats) })),
    [rows]
  );
}

export type ImportedSportTotals = { sportId: string; matches: number; runs: number; wickets: number };

// Imported matches/runs/wickets for the profile's current sport filter
// (every imported sport when unfiltered).
export function importedTotalsForFilter(bySport: ImportedSportTotals[], filterSportId?: string | null) {
  return bySport
    .filter((s) => !filterSportId || s.sportId === filterSportId)
    .reduce((acc, s) => ({ matches: acc.matches + s.matches, runs: acc.runs + s.runs, wickets: acc.wickets + s.wickets }), {
      matches: 0,
      runs: 0,
      wickets: 0,
    });
}

// Adds imported matches into a "Sports Played" breakdown, so a player whose
// cricket history was only imported still shows Hard Ball / Tape Ball there.
export function addImportedToBreakdown<T extends { sportId: string; sportName: string; count: number }>(
  breakdown: T[],
  bySport: ImportedSportTotals[],
  sports: { id: string; name: string }[] | undefined,
  filterSportId?: string | null
): { sportId: string; sportName: string; count: number }[] {
  const out = breakdown.map((b) => ({ sportId: b.sportId, sportName: b.sportName, count: b.count }));
  for (const imp of bySport) {
    if (imp.matches <= 0) continue;
    if (filterSportId && imp.sportId !== filterSportId) continue;
    const existing = out.find((b) => b.sportId === imp.sportId);
    if (existing) existing.count += imp.matches;
    else {
      const name = sports?.find((s) => s.id === imp.sportId)?.name;
      if (name) out.push({ sportId: imp.sportId, sportName: name, count: imp.matches });
    }
  }
  return out.sort((a, b) => b.count - a.count);
}

export function useSaveImportedCricketStats() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveImportedCricketStats,
    onSuccess: (_data, vars) => qc.invalidateQueries({ queryKey: ["importedCricketStats", vars.userId] }),
  });
}
