import { supabase } from "../supabase";

// Everything one player follows — other players (player_follows) and
// teams / clubs (squad_follows) — for the "Following" list on a profile.
export type FollowedPlayer = { userId: string; fullName: string | null; avatar: string | null; userCode: string | null };
export type FollowedSquad = {
  squadId: string;
  name: string;
  groupType: string;
  sportName: string | null;
  iconUrl: string | null;
};
export type FollowingList = { players: FollowedPlayer[]; teams: FollowedSquad[]; clubs: FollowedSquad[] };

export async function fetchFollowing(userId: string): Promise<FollowingList> {
  const [playersRes, squadsRes] = await Promise.all([
    supabase
      .from("player_follows")
      .select("created_at, profiles!player_follows_followed_id_fkey(id, full_name, avatar, user_code, deleted_at)")
      .eq("follower_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("squad_follows")
      .select("created_at, squads(id, name, group_type, icon_url, deleted_at, sports(name))")
      .eq("follower_id", userId)
      .order("created_at", { ascending: false }),
  ]);
  if (playersRes.error) throw new Error(playersRes.error.message);
  // Team/club follows table not created yet on this database → none.
  const squadsMissing = squadsRes.error?.code === "42P01" || squadsRes.error?.code === "PGRST205";
  if (squadsRes.error && !squadsMissing) throw new Error(squadsRes.error.message);

  type PlayerJoin = { id: string; full_name: string | null; avatar: string | null; user_code: string | null; deleted_at: string | null } | null;
  const players = (playersRes.data ?? [])
    .map((r) => (r as unknown as { profiles: PlayerJoin }).profiles)
    .filter((p): p is NonNullable<PlayerJoin> => !!p && !p.deleted_at)
    .map((p) => ({ userId: p.id, fullName: p.full_name, avatar: p.avatar, userCode: p.user_code }));

  type SquadJoin = {
    id: string;
    name: string;
    group_type: string;
    icon_url: string | null;
    deleted_at: string | null;
    sports: { name: string } | null;
  } | null;
  const squads = (squadsMissing ? [] : squadsRes.data ?? [])
    .map((r) => (r as unknown as { squads: SquadJoin }).squads)
    .filter((s): s is NonNullable<SquadJoin> => !!s && !s.deleted_at)
    .map((s) => ({ squadId: s.id, name: s.name, groupType: s.group_type, sportName: s.sports?.name ?? null, iconUrl: s.icon_url }));

  return {
    players,
    teams: squads.filter((s) => s.groupType === "team"),
    clubs: squads.filter((s) => s.groupType === "club"),
  };
}
