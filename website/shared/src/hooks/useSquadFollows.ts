import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchSquadFollowState, followSquad, unfollowSquad } from "../lib/api/squadFollows";

export function useSquadFollowState(viewerId: string | undefined, squadId: string | undefined) {
  return useQuery({
    queryKey: ["squadFollowState", squadId, viewerId],
    queryFn: () => fetchSquadFollowState(viewerId, squadId as string),
    enabled: !!squadId,
    staleTime: 15_000,
  });
}

export function useToggleSquadFollow(squadId: string | undefined, viewerId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (follow: boolean) => {
      if (!viewerId || !squadId) return Promise.resolve();
      return follow ? followSquad(viewerId, squadId) : unfollowSquad(viewerId, squadId);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["squadFollowState", squadId] });
      qc.invalidateQueries({ queryKey: ["followingList", viewerId] });
    },
  });
}
