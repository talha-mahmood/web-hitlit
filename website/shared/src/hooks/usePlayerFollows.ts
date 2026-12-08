import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchFollowState, followPlayer, unfollowPlayer } from "../lib/api/playerFollows";
import { fetchFollowing } from "../lib/api/following";

export function useFollowState(viewerId: string | undefined, profileUserId: string | undefined) {
  return useQuery({
    queryKey: ["followState", profileUserId, viewerId],
    queryFn: () => fetchFollowState(viewerId, profileUserId as string),
    enabled: !!profileUserId,
    staleTime: 15_000,
  });
}

export function useToggleFollow(profileUserId: string | undefined, viewerId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (follow: boolean) => {
      if (!viewerId || !profileUserId) return Promise.resolve();
      return follow ? followPlayer(viewerId, profileUserId) : unfollowPlayer(viewerId, profileUserId);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["followState", profileUserId] });
      qc.invalidateQueries({ queryKey: ["followingList", viewerId] });
    },
  });
}

// Players, teams and clubs this player follows ("Following" on a profile).
export function useFollowingList(userId: string | undefined) {
  return useQuery({
    queryKey: ["followingList", userId],
    queryFn: () => fetchFollowing(userId as string),
    enabled: !!userId,
    staleTime: 15_000,
  });
}
