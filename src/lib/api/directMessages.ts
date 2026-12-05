import { supabase } from "../supabase";
import { uniqueChannelName } from "../realtimeChannel";
import type { Database } from "../../types/database.types";
import type { RealtimeChannel } from "@supabase/supabase-js";

type DirectMessageRow = Database["public"]["Tables"]["direct_messages"]["Row"];

// Same shape as GameMessage/SquadMessage/etc., minus root_id/poll_id — a
// 1:1 DM is flat with no threading root and no polls (see the friends/DM
// migration's rationale).
export type DirectMessage = Pick<
  DirectMessageRow,
  "id" | "friendship_id" | "sender_id" | "message" | "created_at" | "parent_id" | "deleted_at"
> & {
  profiles: { id: string; full_name: string | null; avatar: string | null } | null;
};

const MESSAGE_SELECT =
  "id, friendship_id, sender_id, message, created_at, parent_id, deleted_at, profiles(id, full_name, avatar)";

export async function fetchDirectMessages(friendshipId: string): Promise<DirectMessage[]> {
  const { data, error } = await supabase
    .from("direct_messages")
    .select(MESSAGE_SELECT)
    .eq("friendship_id", friendshipId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as DirectMessage[];
}

export async function sendDirectMessage(
  friendshipId: string,
  senderId: string,
  message: string,
  parentId?: string
): Promise<void> {
  const { error } = await supabase
    .from("direct_messages")
    .insert({ friendship_id: friendshipId, sender_id: senderId, message, parent_id: parentId ?? null });
  if (error) throw new Error(error.message);
}

export async function fetchDirectChatUnreadCount(friendshipId: string, userId: string): Promise<number> {
  const { data: readRow, error: readError } = await supabase
    .from("direct_message_reads")
    .select("last_read_at")
    .eq("user_id", userId)
    .eq("friendship_id", friendshipId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);

  let query = supabase
    .from("direct_messages")
    .select("id", { count: "exact", head: true })
    .eq("friendship_id", friendshipId)
    .is("deleted_at", null)
    .neq("sender_id", userId);
  if (readRow?.last_read_at) {
    query = query.gt("created_at", readRow.last_read_at);
  }

  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function markDirectChatRead(friendshipId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from("direct_message_reads")
    .upsert({ user_id: userId, friendship_id: friendshipId, last_read_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export function subscribeToDirectMessages(
  friendshipId: string,
  onInsert: (message: DirectMessage) => void,
  onUpdate: (message: DirectMessage) => void,
  onDelete: (messageId: string) => void
): RealtimeChannel {
  return supabase
    .channel(uniqueChannelName(`direct_messages:${friendshipId}`))
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "direct_messages", filter: `friendship_id=eq.${friendshipId}` },
      async (payload) => {
        const row = payload.new as DirectMessageRow;
        const { data } = await supabase
          .from("profiles")
          .select("id, full_name, avatar")
          .eq("id", row.sender_id)
          .single();
        onInsert({
          id: row.id,
          friendship_id: row.friendship_id,
          sender_id: row.sender_id,
          message: row.message,
          created_at: row.created_at,
          parent_id: row.parent_id,
          deleted_at: row.deleted_at,
          profiles: data ?? null,
        });
      }
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "direct_messages", filter: `friendship_id=eq.${friendshipId}` },
      (payload) => {
        const row = payload.new as DirectMessageRow;
        onUpdate({
          id: row.id,
          friendship_id: row.friendship_id,
          sender_id: row.sender_id,
          message: row.message,
          created_at: row.created_at,
          parent_id: row.parent_id,
          deleted_at: row.deleted_at,
          profiles: null,
        });
      }
    )
    .on(
      "postgres_changes",
      { event: "DELETE", schema: "public", table: "direct_messages", filter: `friendship_id=eq.${friendshipId}` },
      (payload) => {
        const row = payload.old as Pick<DirectMessageRow, "id">;
        onDelete(row.id);
      }
    )
    .subscribe();
}
