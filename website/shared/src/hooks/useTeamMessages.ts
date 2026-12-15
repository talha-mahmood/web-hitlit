import { useEffect } from "react";
import type { Mention } from "../lib/mentionParser";
import type { ChatImageUpload } from "../lib/chatImages";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchTeamMessages,
  sendTeamMessage,
  subscribeToTeamMessages,
  fetchTeamChatUnreadCount,
  type TeamMessage,
} from "../lib/api/teamMessages";
import { supabase } from "../lib/supabase";
import { uniqueChannelName } from "../lib/realtimeChannel";

export function useTeamMessages(teamId: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["teamMessages", teamId],
    queryFn: () => fetchTeamMessages(teamId),
    staleTime: 0,
  });

  useEffect(() => {
    const channel = subscribeToTeamMessages(
      teamId,
      (message) => {
        qc.setQueryData<TeamMessage[]>(["teamMessages", teamId], (prev) => {
          if (!prev) return [message];
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, message];
        });
      },
      // A soft-delete arrives as an UPDATE — only deleted_at actually
      // changed, so merge just that in rather than overwriting the row
      // (the realtime payload doesn't carry the joined profile).
      (message) => {
        qc.setQueryData<TeamMessage[]>(["teamMessages", teamId], (prev) =>
          prev ? prev.map((m) => (m.id === message.id ? { ...m, deleted_at: message.deleted_at } : m)) : prev
        );
      },
      (messageId) => {
        qc.setQueryData<TeamMessage[]>(["teamMessages", teamId], (prev) =>
          prev ? prev.filter((m) => m.id !== messageId) : prev
        );
      }
    );
    return () => {
      supabase.removeChannel(channel);
    };
  }, [teamId, qc]);

  return query;
}

export function useSendTeamMessage(teamId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      senderId,
      message,
      parentId,
      pollId,
      mentions,
      image,
    }: {
      senderId: string;
      message: string;
      parentId?: string;
      pollId?: string;
      mentions?: Mention[];
      image?: ChatImageUpload;
    }) => sendTeamMessage(teamId, senderId, message, parentId, pollId, mentions, image),
    // Don't rely only on the realtime INSERT to show the sender's own
    // message — when that event doesn't arrive the message was saved but
    // stayed invisible until the chat was reopened. Refetching is harmless
    // when realtime did deliver it (the list is de-duplicated by id).
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teamMessages", teamId] });
    },
  });
}

// Powers the red unread-count badge on the "Team Chat" button (TeamCard) —
// stays in sync as new messages arrive or the chat gets marked read
// elsewhere (e.g. the chat screen itself, via markTeamChatRead).
export function useTeamChatUnreadCount(teamId: string | undefined, userId: string | undefined) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["teamChatUnread", teamId, userId],
    queryFn: () => fetchTeamChatUnreadCount(teamId as string, userId as string),
    enabled: !!teamId && !!userId,
    staleTime: 10_000,
  });

  useEffect(() => {
    if (!teamId || !userId) return;
    const channel = supabase
      .channel(uniqueChannelName(`teamChatUnread:${teamId}:${userId}`))
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "team_messages", filter: `team_id=eq.${teamId}` },
        () => qc.invalidateQueries({ queryKey: ["teamChatUnread", teamId, userId] })
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "team_chat_reads", filter: `team_id=eq.${teamId}` },
        () => qc.invalidateQueries({ queryKey: ["teamChatUnread", teamId, userId] })
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [teamId, userId, qc]);

  return query;
}
