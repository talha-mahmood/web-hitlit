import { supabase } from "../supabase";
import type { Database } from "../../types/database.types";

type FriendRequestRow = Database["public"]["Tables"]["friend_requests"]["Row"];
type FriendshipRow = Database["public"]["Tables"]["friendships"]["Row"];

export type FriendStatus =
  | { state: "none" }
  | { state: "request_sent"; requestId: string }
  | { state: "request_received"; requestId: string; note: string | null }
  | { state: "friends"; friendshipId: string };

export type Friend = {
  friendshipId: string;
  userId: string;
  fullName: string | null;
  avatar: string | null;
  userCode: string | null;
};

// Every status change (accept/decline/cancel) and the initial send all go
// through SECURITY DEFINER RPCs, not a plain insert/update — see the
// friend_requests/friendships migration for why (self-request, duplicate,
// blocked-user, and crossed-request rules can't be expressed as a bare RLS
// check). Sending a direct message has no such extra rule, so that one
// (directMessages.ts) stays a plain client insert like every other chat kind.
export async function sendFriendRequest(receiverId: string, note?: string): Promise<string> {
  const { data, error } = await supabase.rpc("send_friend_request", {
    p_receiver_id: receiverId,
    p_note: note?.trim() || undefined,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_friend_request", { p_request_id: requestId });
  if (error) throw new Error(error.message);
}

export async function acceptFriendRequest(requestId: string): Promise<void> {
  const { error } = await supabase.rpc("accept_friend_request", { p_request_id: requestId });
  if (error) throw new Error(error.message);
}

export async function declineFriendRequest(requestId: string): Promise<void> {
  const { error } = await supabase.rpc("decline_friend_request", { p_request_id: requestId });
  if (error) throw new Error(error.message);
}

export async function removeFriend(otherUserId: string): Promise<void> {
  const { error } = await supabase.rpc("remove_friend", { p_other_user_id: otherUserId });
  if (error) throw new Error(error.message);
}

// The relationship between the viewer and one other player — drives the
// Add Friend/Request Sent/Accept Request/Friends pill on PlayerProfileScreen.
// A plain read (no RPC needed): friend_requests/friendships' own RLS already
// restricts this to rows either id participates in.
export async function fetchFriendStatus(viewerId: string, otherUserId: string): Promise<FriendStatus> {
  const [a, b] = [viewerId, otherUserId].sort();
  const [friendshipRes, outgoingRes, incomingRes] = await Promise.all([
    supabase
      .from("friendships")
      .select("id")
      .eq("user_a_id", a)
      .eq("user_b_id", b)
      .maybeSingle(),
    supabase
      .from("friend_requests")
      .select("id")
      .eq("sender_id", viewerId)
      .eq("receiver_id", otherUserId)
      .eq("status", "pending")
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("friend_requests")
      .select("id, note")
      .eq("sender_id", otherUserId)
      .eq("receiver_id", viewerId)
      .eq("status", "pending")
      .is("deleted_at", null)
      .maybeSingle(),
  ]);
  if (friendshipRes.error) throw new Error(friendshipRes.error.message);
  if (outgoingRes.error) throw new Error(outgoingRes.error.message);
  if (incomingRes.error) throw new Error(incomingRes.error.message);

  if (friendshipRes.data) return { state: "friends", friendshipId: friendshipRes.data.id };
  if (incomingRes.data) return { state: "request_received", requestId: incomingRes.data.id, note: incomingRes.data.note };
  if (outgoingRes.data) return { state: "request_sent", requestId: outgoingRes.data.id };
  return { state: "none" };
}

const FRIENDSHIP_SELECT = "id, user_a_id, user_b_id, created_at";

export async function fetchFriends(userId: string): Promise<Friend[]> {
  const { data, error } = await supabase
    .from("friendships")
    .select(FRIENDSHIP_SELECT)
    .or(`user_a_id.eq.${userId},user_b_id.eq.${userId}`)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as Pick<FriendshipRow, "id" | "user_a_id" | "user_b_id" | "created_at">[];
  const otherIds = rows.map((r) => (r.user_a_id === userId ? r.user_b_id : r.user_a_id));
  if (otherIds.length === 0) return [];

  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select("id, full_name, avatar, user_code")
    .in("id", otherIds);
  if (profilesError) throw new Error(profilesError.message);

  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  return rows.map((r) => {
    const otherId = r.user_a_id === userId ? r.user_b_id : r.user_a_id;
    const profile = profileById.get(otherId);
    return {
      friendshipId: r.id,
      userId: otherId,
      fullName: profile?.full_name ?? null,
      avatar: profile?.avatar ?? null,
      userCode: profile?.user_code ?? null,
    };
  });
}

// Resolves who's on the other side of a friendship purely from its id —
// used when DirectChatScreen is opened from a notification tap, which only
// carries friendshipId (see notificationTarget.ts), not the other user's
// name/avatar the way navigating there from PlayerProfileScreen already has.
export async function fetchOtherParticipant(
  friendshipId: string,
  viewerId: string
): Promise<{ userId: string; fullName: string | null; avatar: string | null } | null> {
  const { data: friendship, error } = await supabase
    .from("friendships")
    .select("user_a_id, user_b_id")
    .eq("id", friendshipId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!friendship) return null;

  const otherId = friendship.user_a_id === viewerId ? friendship.user_b_id : friendship.user_a_id;
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, avatar")
    .eq("id", otherId)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);

  return { userId: otherId, fullName: profile?.full_name ?? null, avatar: profile?.avatar ?? null };
}

// Lets the Notifications screen know a friend_request's *current* resolved
// state by its own id, rather than only remembering "I just responded to
// this" in local component state — same reasoning as
// fetchSquadInviteStatuses/fetchTeamInviteStatuses.
export async function fetchFriendRequestStatuses(requestIds: string[]): Promise<Record<string, FriendRequestRow["status"]>> {
  if (requestIds.length === 0) return {};
  const { data, error } = await supabase.from("friend_requests").select("id, status").in("id", requestIds);
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((row) => [row.id, row.status]));
}
