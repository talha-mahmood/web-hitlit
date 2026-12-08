import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchDirectMessages,
  sendDirectMessage,
  subscribeToDirectMessages,
  fetchDirectChatUnreadCount,
  type DirectMessage,
} from "../lib/api/directMessages";
import { supabase } from "../lib/supabase";
import { uniqueChannelName } from "../lib/realtimeChannel";

export function useDirectMessages(friendshipId: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["directMessages", friendshipId],
    queryFn: () => fetchDirectMessages(friendshipId),
    staleTime: 0,
  });

  useEffect(() => {
    const channel = subscribeToDirectMessages(
      friendshipId,
      (message) => {
        qc.setQueryData<DirectMessage[]>(["directMessages", friendshipId], (prev) => {
          if (!prev) return [message];
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, message];
        });
      },
      (message) => {
        qc.setQueryData<DirectMessage[]>(["directMessages", friendshipId], (prev) =>
          prev ? prev.map((m) => (m.id === message.id ? { ...m, deleted_at: message.deleted_at } : m)) : prev
        );
      },
      (messageId) => {
        qc.setQueryData<DirectMessage[]>(["directMessages", friendshipId], (prev) =>
          prev ? prev.filter((m) => m.id !== messageId) : prev
        );
      }
    );
    return () => {
      supabase.removeChannel(channel);
    };
  }, [friendshipId, qc]);

  return query;
}

export function useSendDirectMessage(friendshipId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ senderId, message, parentId }: { senderId: string; message: string; parentId?: string }) =>
      sendDirectMessage(friendshipId, senderId, message, parentId),
    // Don't rely only on the realtime INSERT to show the sender's own
    // message — when that event doesn't arrive the message was saved but
    // stayed invisible until the chat was reopened. Refetching is harmless
    // when realtime did deliver it (the list is de-duplicated by id).
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["directMessages", friendshipId] });
    },
  });
}

export function useDirectChatUnreadCount(friendshipId: string | undefined, userId: string | undefined) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["directChatUnread", friendshipId, userId],
    queryFn: () => fetchDirectChatUnreadCount(friendshipId as string, userId as string),
    enabled: !!friendshipId && !!userId,
    staleTime: 10_000,
  });

  useEffect(() => {
    if (!friendshipId || !userId) return;
    const channel = supabase
      .channel(uniqueChannelName(`directChatUnread:${friendshipId}:${userId}`))
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "direct_messages", filter: `friendship_id=eq.${friendshipId}` },
        () => qc.invalidateQueries({ queryKey: ["directChatUnread", friendshipId, userId] })
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "direct_message_reads", filter: `friendship_id=eq.${friendshipId}` },
        () => qc.invalidateQueries({ queryKey: ["directChatUnread", friendshipId, userId] })
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [friendshipId, userId, qc]);

  return query;
}
