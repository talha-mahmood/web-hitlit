import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  sendFriendRequest,
  cancelFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  removeFriend,
  fetchFriendStatus,
  fetchFriends,
  fetchFriendRequestStatuses,
  fetchOtherParticipant,
} from "../lib/api/friends";
import { supabase } from "../lib/supabase";
import { uniqueChannelName } from "../lib/realtimeChannel";

// The other party can change this relationship from their own device at
// any time (decline/accept/cancel/remove) — without a realtime subscription
// here, this screen would keep showing the pre-change button (e.g. "Request
// Sent") until something else happened to force a refetch. Mirrors the
// pattern useGameChatUnreadCount already uses for the same reason.
export function useFriendStatus(viewerId: string | undefined, otherUserId: string | undefined) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["friendStatus", otherUserId, viewerId],
    queryFn: () => fetchFriendStatus(viewerId as string, otherUserId as string),
    enabled: !!viewerId && !!otherUserId && viewerId !== otherUserId,
    staleTime: 15_000,
  });

  useEffect(() => {
    if (!viewerId || !otherUserId || viewerId === otherUserId) return;
    const invalidate = () => qc.invalidateQueries({ queryKey: ["friendStatus", otherUserId, viewerId] });
    const channel = supabase
      .channel(uniqueChannelName(`friendStatus:${viewerId}:${otherUserId}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "friend_requests", filter: `sender_id=eq.${viewerId}` }, invalidate)
      .on("postgres_changes", { event: "*", schema: "public", table: "friend_requests", filter: `receiver_id=eq.${viewerId}` }, invalidate)
      .on("postgres_changes", { event: "*", schema: "public", table: "friendships", filter: `user_a_id=eq.${viewerId}` }, invalidate)
      .on("postgres_changes", { event: "*", schema: "public", table: "friendships", filter: `user_b_id=eq.${viewerId}` }, invalidate)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [viewerId, otherUserId, qc]);

  return query;
}

export function useSendFriendRequest(otherUserId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (note?: string) => sendFriendRequest(otherUserId as string, note),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["friendStatus", otherUserId] });
    },
  });
}

export function useCancelFriendRequest(otherUserId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => cancelFriendRequest(requestId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["friendStatus", otherUserId] });
    },
  });
}

export function useAcceptFriendRequest(otherUserId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => acceptFriendRequest(requestId),
    onSuccess: () => {
      if (otherUserId) qc.invalidateQueries({ queryKey: ["friendStatus", otherUserId] });
      qc.invalidateQueries({ queryKey: ["friends"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["friendRequestStatuses"] });
    },
  });
}

export function useDeclineFriendRequest(otherUserId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => declineFriendRequest(requestId),
    onSuccess: () => {
      if (otherUserId) qc.invalidateQueries({ queryKey: ["friendStatus", otherUserId] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["friendRequestStatuses"] });
    },
  });
}

export function useRemoveFriend(otherUserId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => removeFriend(otherUserId as string),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["friendStatus", otherUserId] });
      qc.invalidateQueries({ queryKey: ["friends"] });
    },
  });
}

export function useFriendsList(userId: string | undefined) {
  return useQuery({
    queryKey: ["friends", userId],
    queryFn: () => fetchFriends(userId as string),
    enabled: !!userId,
    staleTime: 15_000,
  });
}

export function useOtherParticipant(friendshipId: string | undefined, viewerId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["directChatParticipant", friendshipId, viewerId],
    queryFn: () => fetchOtherParticipant(friendshipId as string, viewerId as string),
    enabled: enabled && !!friendshipId && !!viewerId,
    staleTime: 60_000,
  });
}

export function useFriendRequestStatuses(requestIds: string[]) {
  return useQuery({
    queryKey: ["friendRequestStatuses", requestIds],
    queryFn: () => fetchFriendRequestStatuses(requestIds),
    enabled: requestIds.length > 0,
    staleTime: 10_000,
  });
}
