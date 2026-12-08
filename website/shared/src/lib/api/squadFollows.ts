import { supabase } from "../supabase";

// Team / club followers — same idea as playerFollows.ts, keyed on the squad.
// "Table not there yet" (migration not applied on this database) reads as
// "no followers" instead of breaking the team page.
function isMissingTable(code: string | undefined) {
  return code === "42P01" || code === "PGRST205";
}

export async function fetchSquadFollowState(
  viewerId: string | undefined,
  squadId: string
): Promise<{ isFollowing: boolean; followerCount: number }> {
  const [followRes, countRes] = await Promise.all([
    viewerId
      ? supabase
          .from("squad_follows")
          .select("follower_id")
          .eq("follower_id", viewerId)
          .eq("squad_id", squadId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase.from("squad_follows").select("follower_id", { count: "exact", head: true }).eq("squad_id", squadId),
  ]);
  if (isMissingTable(followRes.error?.code) || isMissingTable(countRes.error?.code)) {
    return { isFollowing: false, followerCount: 0 };
  }
  if (followRes.error) throw new Error(followRes.error.message);
  if (countRes.error) throw new Error(countRes.error.message);
  return { isFollowing: !!followRes.data, followerCount: countRes.count ?? 0 };
}

export async function followSquad(followerId: string, squadId: string): Promise<void> {
  const { error } = await supabase.from("squad_follows").insert({ follower_id: followerId, squad_id: squadId });
  // Already following (double tap) — nothing to do.
  if (error && error.code !== "23505") throw new Error(error.message);
}

export async function unfollowSquad(followerId: string, squadId: string): Promise<void> {
  const { error } = await supabase.from("squad_follows").delete().eq("follower_id", followerId).eq("squad_id", squadId);
  if (error) throw new Error(error.message);
}
