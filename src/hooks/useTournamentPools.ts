import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchPoolsForTournament, assignTeamToPool, removeTeamFromPool, createPools } from "../lib/api/tournamentPools";

export function useTournamentPools(gameId: string) {
  return useQuery({
    queryKey: ["tournamentPools", gameId],
    queryFn: () => fetchPoolsForTournament(gameId),
    enabled: !!gameId,
  });
}

// Unlike POOL format (which creates every group upfront at tournament
// creation, see CreateGameScreen), a Manual-format host adds groups
// whenever they like from the tournament screen itself — see
// ManualGroupsPanel's "+ New Group" field.
export function useCreatePool(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createPools(gameId, [name]),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tournamentPools", gameId] }),
  });
}

export function useAssignTeamToPool(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ teamId, poolId }: { teamId: string; poolId: string }) => assignTeamToPool(teamId, poolId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tournamentTeams", gameId] }),
  });
}

export function useRemoveTeamFromPool(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (teamId: string) => removeTeamFromPool(teamId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tournamentTeams", gameId] }),
  });
}
