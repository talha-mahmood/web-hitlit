import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchImportedTeamStats, saveImportedTeamStats } from "../lib/importedTeamStats";

// Every imported row (one per Hard Ball / Tape Ball) for this team.
export function useImportedTeamStatsRows(squadId: string | null | undefined) {
  return useQuery({
    queryKey: ["importedTeamStats", squadId],
    queryFn: () => fetchImportedTeamStats(squadId as string),
    enabled: !!squadId,
    staleTime: 60_000,
  });
}

export function useSaveImportedTeamStats() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveImportedTeamStats,
    onSuccess: (_data, vars) => qc.invalidateQueries({ queryKey: ["importedTeamStats", vars.squadId] }),
  });
}
