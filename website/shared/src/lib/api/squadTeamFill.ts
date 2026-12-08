import { supabase } from "../supabase";
import { isUniqueViolation } from "../nameValidation";
import type { Database } from "../../types/database.types";

type InviteStatus = Database["public"]["Enums"]["game_invite_status_type"];

export type GameSquadInvite = {
  id: string;
  game_id: string;
  squad_id: string;
  invited_by: string;
  status: InviteStatus;
  created_at: string;
  // Set when the host invited this team into one specific team slot of a
  // team-based game/tournament (the "Invite Team" button on a team card).
  team_id?: string | null;
};

export type GameSquadInviteWithSquad = GameSquadInvite & {
  squads: { id: string; name: string } | null;
};

export type GameSquadInviteWithGame = GameSquadInvite & {
  games: {
    id: string;
    title: string;
    game_type: Database["public"]["Enums"]["game_type_type"];
    players_per_team: number | null;
  } | null;
};

// Squad owner registers exactly the required number of active squad
// members into a genuinely empty tournament team — server-side validated
// in full (ownership, exact count, active membership, team emptiness) by
// the squad_fill_tournament_team RPC; this call is not itself the security
// boundary.
export async function squadFillTournamentTeam(
  teamId: string,
  squadId: string,
  memberUserIds: string[],
  teamName?: string
): Promise<void> {
  const { error } = await supabase.rpc("squad_fill_tournament_team", {
    p_team_id: teamId,
    p_squad_id: squadId,
    p_member_user_ids: memberUserIds,
    p_team_name: teamName ?? null,
  });
  if (error) throw new Error(error.message);
}

// Adds a partial set of a squad's own active members directly onto an
// already-forming team (JOINED, no approval) — unlike
// squadFillTournamentTeam above, which only works for claiming a still-
// empty team and filling its exact required headcount in one shot. Used by
// "Fill With My Group" when the acting user is that group's own owner/host.
export async function squadAddMembersToTeam(teamId: string, squadId: string, memberUserIds: string[]): Promise<void> {
  const { error } = await supabase.rpc("squad_add_members_to_team", {
    p_team_id: teamId,
    p_squad_id: squadId,
    p_member_user_ids: memberUserIds,
  });
  if (error) throw new Error(error.message);
}

// Same idea for a regular game's remaining open slots (max_players minus
// currently JOINED players) — see squad_fill_game_slots RPC.
export async function squadFillGameSlots(gameId: string, squadId: string, memberUserIds: string[]): Promise<void> {
  const { error } = await supabase.rpc("squad_fill_game_slots", {
    p_game_id: gameId,
    p_squad_id: squadId,
    p_member_user_ids: memberUserIds,
  });
  if (error) throw new Error(error.message);
}

// Host-only (tournament or regular game — both are just `games` rows):
// invite a squad to come fill an empty team/open slots. This only sends a
// notification-style invite; accepting doesn't itself register anyone —
// the squad owner still completes the fill via the functions above.
export async function sendGameSquadInvite(gameId: string, squadId: string, invitedBy: string, teamId?: string): Promise<void> {
  const { error } = await supabase.from("game_squad_invites").insert({
    game_id: gameId,
    squad_id: squadId,
    invited_by: invitedBy,
    // Only sent for a team-slot invite, so the older whole-game invite keeps
    // working exactly as before.
    ...(teamId ? { team_id: teamId } : {}),
  });
  if (error) {
    if (isUniqueViolation(error)) {
      // A team can hold only one invite row per game. If that earlier invite
      // was declined, clear it and send the new one instead of blocking the
      // host from ever inviting this team again.
      const { data: existing } = await supabase
        .from("game_squad_invites")
        .select("id, status")
        .eq("game_id", gameId)
        .eq("squad_id", squadId)
        .maybeSingle();
      if (existing?.status === "declined") {
        await cancelGameSquadInvite(existing.id);
        return sendGameSquadInvite(gameId, squadId, invitedBy, teamId);
      }
      throw new Error("This group has already been invited to this game.");
    }
    throw new Error(error.message);
  }
}

// Host takes back a team invite (pending, or an old declined one) — the
// invite and its members' "Team invite" notifications are removed
// server-side (see cancel_game_squad_invite).
export async function cancelGameSquadInvite(inviteId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_game_squad_invite", { p_invite_id: inviteId });
  if (error) throw new Error(error.message);
}

export async function fetchGameSquadInvitesForGame(gameId: string): Promise<GameSquadInviteWithSquad[]> {
  const { data, error } = await supabase
    .from("game_squad_invites")
    .select("*, squads(id, name)")
    .eq("game_id", gameId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as GameSquadInviteWithSquad[];
}

export async function fetchPendingSquadInvites(squadId: string): Promise<GameSquadInviteWithGame[]> {
  const { data, error } = await supabase
    .from("game_squad_invites")
    .select("*, games(id, title, game_type, players_per_team)")
    .eq("squad_id", squadId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as GameSquadInviteWithGame[];
}

export async function respondToSquadInvite(inviteId: string, accept: boolean): Promise<void> {
  const { error } = await supabase
    .from("game_squad_invites")
    .update({ status: accept ? "accepted" : "declined" })
    .eq("id", inviteId);
  if (error) throw new Error(error.message);
}

// The invited team's owner/host accepts a team-slot invite: the chosen
// active members (plus typed-in names for any spots the team can't fill)
// are added to that slot and it's approved straight away — see
// accept_squad_team_invite.
export async function acceptSquadTeamInvite(inviteId: string, memberUserIds: string[], manualNames: string[]): Promise<void> {
  const { error } = await supabase.rpc("accept_squad_team_invite", {
    p_invite_id: inviteId,
    p_member_user_ids: memberUserIds,
    p_manual_names: manualNames,
  });
  if (error) throw new Error(error.message);
}

// Where a "team invite" notification should take its reader. When the
// invited team is still short of players for the slot and the reader is
// its owner/host, they go to that tournament's team card instead (to add
// players there) — `gameId` is returned only in that case; null means "use
// the regular destination" (the team's Manage tab).
export async function fetchShortTeamInviteGameId(inviteId: string, userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("game_squad_invites")
    .select("game_id, team_id, status, games(players_per_team), squads(squad_owner_id, squad_members(user_id, status, role))")
    .eq("id", inviteId)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as unknown as {
    game_id: string;
    team_id: string | null;
    status: InviteStatus;
    games: { players_per_team: number | null } | null;
    squads: { squad_owner_id: string; squad_members: { user_id: string | null; status: string; role: string }[] } | null;
  };
  const required = row.games?.players_per_team ?? null;
  if (row.status !== "pending" || !row.team_id || required == null || !row.squads) return null;
  const members = row.squads.squad_members ?? [];
  const canManage =
    row.squads.squad_owner_id === userId ||
    members.some((m) => m.user_id === userId && m.role === "host" && m.status === "ACTIVE");
  if (!canManage) return null;
  // Members already playing for another team in this game can't play in
  // this slot, so they don't count toward it.
  const { data: taken } = await supabase
    .from("tournament_team_members")
    .select("user_id, tournament_teams!inner(game_id, status, deleted_at)")
    .eq("tournament_teams.game_id", row.game_id)
    .neq("tournament_teams.status", "REJECTED")
    .is("tournament_teams.deleted_at", null)
    .eq("status", "JOINED")
    .is("deleted_at", null);
  const takenIds = new Set(((taken ?? []) as { user_id: string | null }[]).map((t) => t.user_id).filter(Boolean));
  const eligibleCount = members.filter((m) => m.status === "ACTIVE" && !!m.user_id && !takenIds.has(m.user_id)).length;
  return eligibleCount < required ? row.game_id : null;
}

// Everything AddTeamScreen needs to open for a team-slot invite, exactly as
// if the invited team's owner/host had tapped "Add Team" on that slot with
// their team already picked: the slot, its required size, the game's gender
// rule and every player already JOINED on another team of this game (who
// can't play in this slot too). inviteId travels along so the invite is
// marked accepted once the team has been added.
export async function fetchTeamInviteAddTeamParams(inviteId: string): Promise<{
  gameId: string;
  teamId: string;
  requiredSize: number;
  excludeUserIds: string[];
  gameGender: Database["public"]["Enums"]["game_gender_type"];
  squadId: string;
  inviteId: string;
  gameType: Database["public"]["Enums"]["game_type_type"];
}> {
  const { data, error } = await supabase
    .from("game_squad_invites")
    .select("game_id, team_id, squad_id, status, games(players_per_team, gender, game_type)")
    .eq("id", inviteId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const row = data as unknown as {
    game_id: string;
    team_id: string | null;
    squad_id: string;
    status: InviteStatus;
    games: { players_per_team: number | null; gender: Database["public"]["Enums"]["game_gender_type"]; game_type: Database["public"]["Enums"]["game_type_type"] } | null;
  } | null;
  if (!row || row.status !== "pending") throw new Error("This invite is no longer open.");
  if (!row.team_id || !row.games) throw new Error("This invite isn't for a team slot.");
  const { data: taken } = await supabase
    .from("tournament_team_members")
    .select("user_id, tournament_teams!inner(game_id, status, deleted_at)")
    .eq("tournament_teams.game_id", row.game_id)
    .neq("tournament_teams.status", "REJECTED")
    .is("tournament_teams.deleted_at", null)
    .eq("status", "JOINED")
    .is("deleted_at", null);
  const excludeUserIds = Array.from(
    new Set(((taken ?? []) as { user_id: string | null }[]).map((t) => t.user_id).filter((id): id is string => !!id))
  );
  return {
    gameId: row.game_id,
    teamId: row.team_id,
    requiredSize: row.games.players_per_team ?? 0,
    excludeUserIds,
    gameGender: row.games.gender,
    squadId: row.squad_id,
    inviteId,
    gameType: row.games.game_type,
  };
}
