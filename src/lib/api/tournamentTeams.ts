import { supabase } from "../supabase";
import { isUniqueViolation } from "../nameValidation";
import type { Database } from "../../types/database.types";
import { toSquadVisual, type SquadVisual, type JoinedSquad } from "./tournamentMatches";

type TeamRow = Database["public"]["Tables"]["tournament_teams"]["Row"];
type TeamMemberRow = Database["public"]["Tables"]["tournament_team_members"]["Row"];
type SkillLevel = Database["public"]["Enums"]["skill_level_type"];
export type ManualTeamStatus = Database["public"]["Enums"]["tournament_team_manual_status_type"];

export type TournamentTeam = TeamRow & {
  tournament_team_members: (Pick<
    TeamMemberRow,
    "id" | "status" | "user_id" | "manual_name" | "joined_at" | "skill_level" | "location"
  > & {
    profiles: { id: string; full_name: string | null; avatar: string | null } | null;
  })[];
  // The squad this team was filled by (see "Add Team"/squad_fill_tournament_
  // team), resolved to exactly what GeneratedEntityVisual needs to render
  // that squad's own real icon — same shape tournamentMatches.ts resolves
  // for match cards, see toSquadVisual.
  squad: SquadVisual | null;
};

const TEAM_SELECT =
  "*, tournament_team_members(id, status, user_id, manual_name, joined_at, skill_level, location, profiles(id, full_name, avatar)), " +
  "filled_by_squad:squads!tournament_teams_filled_by_squad_id_fkey(id, name, icon_url, cover_url, group_type, sports(name))";

export async function fetchTeamsForTournament(gameId: string): Promise<TournamentTeam[]> {
  const { data, error } = await supabase
    .from("tournament_teams")
    .select(TEAM_SELECT)
    .eq("game_id", gameId)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as (TournamentTeam & { filled_by_squad: JoinedSquad })[]).map(
    ({ filled_by_squad, ...team }) => ({ ...team, squad: toSquadVisual(filled_by_squad) })
  );
}

export async function createTeam(
  gameId: string,
  creatorId: string,
  name: string
): Promise<TeamRow> {
  const { data, error } = await supabase
    .from("tournament_teams")
    .insert({ game_id: gameId, captain_id: creatorId, name, status: "FORMING" })
    .select()
    .single();
  if (error) {
    if (isUniqueViolation(error)) {
      throw new Error("Another team here already has this name. Please choose a different name.");
    }
    throw new Error(error.message);
  }

  // The creator joins their own team as its first member, same as anyone
  // else who joins after them — there's no special role attached to this.
  const { error: memberError } = await supabase.from("tournament_team_members").insert({
    team_id: data.id,
    user_id: creatorId,
    status: "JOINED",
    joined_at: new Date().toISOString(),
  });
  if (memberError) throw new Error(memberError.message);

  return data;
}

// Host-only: pre-seed the tournament's team slots with names at creation
// time — these start with no members at all, and anyone can join one
// (see requestToJoinTeam) the same way they'd join a team someone else
// already created. sort_order preserves the host's entry order for fixture
// pairing, since a single bulk insert can give every row the same created_at.
// `poolIds`, when given, assigns each team's group at insert time (index-
// aligned with `teamNames`) — used for POOL-format tournaments so matches
// can be generated immediately without a separate "assign to group" step.
// This bypasses the enforce_pool_assignment trigger entirely (it only fires
// BEFORE UPDATE, not INSERT), which is fine here since this whole function
// already only runs as part of the host's own tournament-creation flow.
export async function createTournamentTeamPlaceholders(
  gameId: string,
  teamNames: string[],
  poolIds?: (string | null)[]
): Promise<TeamRow[]> {
  const { data, error } = await supabase
    .from("tournament_teams")
    .insert(
      teamNames.map((name, i) => ({
        game_id: gameId,
        name,
        captain_id: null,
        status: "FORMING" as const,
        sort_order: i,
        pool_id: poolIds?.[i] ?? null,
      }))
    )
    .select();
  if (error) {
    if (isUniqueViolation(error)) {
      throw new Error("Team names must be unique within a tournament.");
    }
    throw new Error(error.message);
  }
  return data;
}

// A regular (non-tournament) game's host starts out on its first team
// ("Team A") the moment the game is created. Best-effort: if the join is
// refused (e.g. a gender-restricted game the host doesn't match), the game
// itself is unaffected and the host can still tap "Join Team" on any card.
export async function addHostToFirstTeam(teams: TeamRow[], hostId: string): Promise<void> {
  const teamA = teams.find((t) => t.name === "Team A") ?? teams[0];
  if (!teamA) return;
  try {
    await requestToJoinTeam(teamA.id, hostId);
  } catch (err) {
    console.warn("Could not add host to Team A", err);
  }
}

// Joining a still-forming team always inserts straight as JOINED — there's
// no captain to approve the request, no matter who else is already on the
// roster. Who ends up leading the team on match day is sorted out in person
// once everyone's at the venue, not gated in the app. skillLevel/location
// are optional — "Add Myself" (the tournament host joining an existing,
// not-yet-full team) skips that prompt entirely and just joins directly.
//
// leaveTeam (below) flips a member's row to LEFT rather than deleting it —
// rejoining the same team later has to reuse that same row (flip it back to
// JOINED) instead of inserting a second one, otherwise the team would end up
// with two rows for the same player and anything doing a plain `find()` by
// user id (see TeamCard's myMembership) could pick up the stale LEFT one.
export async function requestToJoinTeam(
  teamId: string,
  userId: string,
  skillLevel: SkillLevel | null = null,
  location: string = ""
): Promise<void> {
  const { data: existing, error: fetchError } = await supabase
    .from("tournament_team_members")
    .select("id")
    .eq("team_id", teamId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (fetchError) throw new Error(fetchError.message);

  if (existing) {
    const { error } = await supabase
      .from("tournament_team_members")
      .update({
        status: "JOINED",
        skill_level: skillLevel,
        location: location || null,
        joined_at: new Date().toISOString(),
      })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await supabase.from("tournament_team_members").insert({
    team_id: teamId,
    user_id: userId,
    status: "JOINED",
    skill_level: skillLevel,
    location: location || null,
    joined_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

// Host-only (enforced server-side by the add_manual_team_member RPC —
// every normal INSERT policy on this table requires user_id = auth.uid(),
// which can never be true for a manual, account-less member). Lands as
// JOINED immediately, same as any other host-initiated add.
export async function addManualTeamMember(teamId: string, name: string, email?: string | null): Promise<void> {
  // p_email is only sent when there is one, so the name-only add keeps
  // working exactly as before.
  const { error } = await supabase.rpc(
    "add_manual_team_member",
    email ? { p_team_id: teamId, p_name: name, p_email: email } : { p_team_id: teamId, p_name: name }
  );
  if (error) throw new Error(error.message);
}

// Host-only (enforced by tournament_teams_update_captain_or_host — a team's
// own captain can also rename it, but the UI only offers this to the host,
// per spec). Only offered while the team still has open slots (see
// TeamCard's canEditTeamName) — not blocked server-side, just a UI choice.
export async function updateTeamName(teamId: string, name: string): Promise<void> {
  const { error } = await supabase.from("tournament_teams").update({ name }).eq("id", teamId);
  if (error) {
    if (isUniqueViolation(error)) {
      throw new Error("Another team here already has this name. Please choose a different name.");
    }
    throw new Error(error.message);
  }
}

export async function leaveTeam(teamId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from("tournament_team_members")
    .update({ status: "LEFT" })
    .eq("team_id", teamId)
    .eq("user_id", userId)
    .in("status", ["JOINED", "PENDING"]);
  if (error) throw new Error(error.message);
}

// Host-only: pulls one specific member off their team (mirrors a squad
// owner's "remove member") — allowed under the same pre-venue-booked
// window as a member leaving on their own (see enforce_team_roster_rules).
export async function removeTeamMember(memberId: string): Promise<void> {
  const { error } = await supabase
    .from("tournament_team_members")
    .update({ status: "REMOVED" })
    .eq("id", memberId)
    .eq("status", "JOINED");
  if (error) throw new Error(error.message);
}

// A team's roster fills up automatically via the auto_approve_full_team DB
// trigger: if the host filled it, it's approved immediately; otherwise it
// lands in PENDING_HOST_APPROVAL for the host to approve/reject below. This
// is the host's remaining team-level action: pull an already-approved team
// back out of the tournament.
export async function rejectTeam(teamId: string): Promise<void> {
  const { error } = await supabase
    .from("tournament_teams")
    .update({ status: "REJECTED" })
    .eq("id", teamId);
  if (error) throw new Error(error.message);
}

// Host approves a team that's awaiting their sign-off after someone else
// filled its roster. Enforced server-side by enforce_team_status_transition.
export async function approveTeam(teamId: string): Promise<void> {
  const { error } = await supabase
    .from("tournament_teams")
    .update({ status: "APPROVED" })
    .eq("id", teamId);
  if (error) throw new Error(error.message);
}

// Host declines a pending team request: wipes the tentative roster and
// resets the slot back to FORMING so it's immediately re-fillable.
export async function rejectPendingTeam(teamId: string): Promise<void> {
  const { error } = await supabase.rpc("reject_pending_team", { p_team_id: teamId });
  if (error) throw new Error(error.message);
}

// Host-only, Manual tournament format: the team's current progression
// status through the tournament — Pending/Qualified/Knocked Out/Champion.
// Entirely separate from `status` (FORMING/PENDING_HOST_APPROVAL/APPROVED/
// REJECTED, which is about roster formation, not tournament progression) —
// enforced server-side by the same tournament_teams_update_captain_or_host
// policy every other host-only team update already relies on. The host can
// set this to anything at any time (including reversing a Knocked Out back
// to Pending/Qualified), per the Manual format's "host can correct or
// reverse decisions" requirement — there's no transition restriction here.
export async function setTeamManualStatus(teamId: string, manualStatus: ManualTeamStatus): Promise<void> {
  const { error } = await supabase.from("tournament_teams").update({ manual_status: manualStatus }).eq("id", teamId);
  if (error) throw new Error(error.message);
}

// The team's captain — the one who uploads the team's payment receipt in a
// tournament: the recorded captain while they're a joined member, otherwise
// the first player who joined the team.
export function teamCaptainUserId(team: Pick<TournamentTeam, "captain_id" | "tournament_team_members">): string | null {
  const joined = team.tournament_team_members.filter((m) => m.status === "JOINED" && m.user_id);
  if (team.captain_id && joined.some((m) => m.user_id === team.captain_id)) return team.captain_id;
  const first = [...joined].sort((a, b) => (a.joined_at ?? "").localeCompare(b.joined_at ?? ""))[0];
  return first?.user_id ?? null;
}
