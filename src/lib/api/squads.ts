import { supabase } from "../supabase";
import { requireLocationForJoinRequest } from "../locationPicker";
import { isUniqueViolation } from "../nameValidation";
import type { Database } from "../../types/database.types";

type SquadRow = Database["public"]["Tables"]["squads"]["Row"];
type SquadMemberRow = Database["public"]["Tables"]["squad_members"]["Row"];

export type SquadListItem = SquadRow & {
  profiles: {
    id: string;
    full_name: string | null;
    avatar: string | null;
    latitude: number | null;
    longitude: number | null;
    city: string | null;
  } | null;
  sports: { id: string; name: string } | null;
  squad_members: {
    id: string;
    status: SquadMemberRow["status"];
    user_id: string;
    role: SquadMemberRow["role"];
    profiles: { avatar: string | null; full_name: string | null } | null;
  }[];
};

export type SquadDetail = SquadRow & {
  profiles: { id: string; full_name: string | null; avatar: string | null } | null;
  sports: { id: string; name: string } | null;
  squad_members: (Pick<
    SquadMemberRow,
    "id" | "status" | "user_id" | "joined_at" | "role" | "skill_level" | "location"
  > & {
    profiles: {
      id: string;
      full_name: string | null;
      avatar: string | null;
      skill_level: Database["public"]["Enums"]["skill_level_type"] | null;
      city: string | null;
    } | null;
  })[];
};

export type SquadGroupType = "group" | "club" | "training_camp" | "team";

export type CreateSquadParams = {
  ownerId: string;
  name: string;
  // Training camps aren't scoped to one sport, so this is the only
  // groupType that can create a squad with no sport selected.
  sportId: string | null;
  skillLevel: Database["public"]["Enums"]["skill_level_type"] | null;
  location: string;
  description: string;
  gender: Database["public"]["Enums"]["game_gender_type"];
  groupType: SquadGroupType;
  // Training camp only — every other groupType leaves these null (no
  // schedule concept for a plain team/club).
  startDate?: string | null;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  dailyHours?: number | null;
  trainingCampType?: string | null;
  // Club-only free-text sport (e.g. MMA) when it isn't one of the app's sports.
  customSportName?: string | null;
};

// Sport is intentionally excluded — same reasoning as games' UpdateGameParams:
// changing it post-creation would strand members who joined for a specific sport.
export type UpdateSquadParams = {
  squadId: string;
  // Undefined leaves the icon untouched; null clears it; a string sets it.
  iconUrl?: string | null;
  name: string;
  skillLevel: Database["public"]["Enums"]["skill_level_type"] | null;
  location: string;
  description: string;
  gender: Database["public"]["Enums"]["game_gender_type"];
  // Training camp only — every other groupType just re-sends whatever's
  // already null. null dailyHours until the host explicitly sets a real
  // time via "Select Time" — same tri-state-by-null convention
  // games.daily_hours uses (see TournamentHubScreen's timeNotSet).
  startDate?: string | null;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  dailyHours?: number | null;
};

// A training camp's real finish line is end_date (its last day), not
// start_date (its first day) — a single-day camp leaves end_date null.
// Mirrors hasEventEnded/hasGameEnded exactly. Only ever true for a
// training camp with a start_date set (team/club squads have none, so this
// is always false for them).
export function hasSquadEnded(startDate: string | null, endDate: string | null, endTime: string | null): boolean {
  if (!startDate || !endTime) return false;
  return new Date(`${endDate ?? startDate}T${endTime}+05:00`).getTime() < Date.now();
}

const LIST_SELECT =
  "*, sports(id, name), profiles!squads_squad_owner_id_fkey(id, full_name, avatar, latitude, longitude, city), squad_members(id, status, user_id, role, profiles(avatar, full_name))";

const DETAIL_SELECT =
  "*, sports(id, name), profiles!squads_squad_owner_id_fkey(id, full_name, avatar), squad_members(id, status, user_id, joined_at, role, skill_level, location, profiles(id, full_name, avatar, skill_level, city))";

// PostgREST's .or() filter string treats `,`, `(`, `)` as syntax, so a search
// term containing them would otherwise malform the request — strip them.
function sanitizeSearchTerm(term: string): string {
  return term.replace(/[,()]/g, " ").trim();
}

export type AllSquadsListItem = SquadRow & {
  sports: { id: string; name: string } | null;
  profiles: { id: string; full_name: string | null; email: string | null } | null;
};

const SUPERADMIN_LIST_SELECT =
  "*, sports(id, name), profiles!squads_squad_owner_id_fkey(id, full_name, email)";

// Superadmin-only: every group regardless of owner — squads_select_all
// already lets anyone see non-deleted squads, so this only adds search +
// the superadmin-shaped select (owner email, for identifying who made it).
export async function fetchAllSquads(search?: string, groupType?: SquadGroupType): Promise<AllSquadsListItem[]> {
  let query = supabase
    .from("squads")
    .select(SUPERADMIN_LIST_SELECT)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  // Superadmin Teams / Clubs / Training Camps tabs — one kind only.
  if (groupType) query = query.eq("group_type", groupType);

  const term = search ? sanitizeSearchTerm(search) : "";
  if (term) {
    query = query.or(`name.ilike.%${term}%,squad_code.ilike.%${term}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as AllSquadsListItem[];
}

export async function fetchSquads(
  filters: { search?: string; sportId?: string; groupType?: SquadGroupType } = {}
): Promise<SquadListItem[]> {
  let query = supabase
    .from("squads")
    .select(LIST_SELECT)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (filters.sportId) {
    query = query.eq("sport_id", filters.sportId);
  }
  if (filters.groupType) {
    query = query.eq("group_type", filters.groupType);
  }
  const search = filters.search ? sanitizeSearchTerm(filters.search) : "";
  if (search) {
    query = query.or(`name.ilike.%${search}%,squad_code.ilike.%${search}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as SquadListItem[];
}

// Squads the user owns OR hosts, for pickers like "fill this empty team
// with my squad" — needs squad_members embedded (already in LIST_SELECT) so
// the caller can filter to ACTIVE members and check the squad is big
// enough. A host has the same authority as the owner here too (the
// squad_fill_* RPCs this feeds into accept either), so it has to look
// beyond just squad_owner_id — same two-query-then-merge shape as
// fetchMySquads below, since PostgREST can't filter squads by a joined
// table's column in one request.
export async function fetchMyOwnedSquads(userId: string): Promise<SquadListItem[]> {
  const [ownedRes, hostedRes] = await Promise.all([
    supabase.from("squads").select(LIST_SELECT).eq("squad_owner_id", userId).is("deleted_at", null),
    supabase
      .from("squad_members")
      .select(`squads(${LIST_SELECT})`)
      .eq("user_id", userId)
      .eq("status", "ACTIVE")
      .eq("role", "host"),
  ]);
  if (ownedRes.error) throw new Error(ownedRes.error.message);
  if (hostedRes.error) throw new Error(hostedRes.error.message);

  const merged = new Map<string, SquadListItem>();
  for (const s of (ownedRes.data ?? []) as SquadListItem[]) merged.set(s.id, s);
  for (const row of (hostedRes.data ?? []) as unknown as { squads: SquadListItem | null }[]) {
    if (row.squads && !row.squads.deleted_at) merged.set(row.squads.id, row.squads);
  }
  return Array.from(merged.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

// Every squad the user has a stake in — owned, or an active member of —
// for pickers like "Fill with my Squad" (unlike fetchMyOwnedSquads, which
// only covers squads they created). Two queries + a merge-by-id, since
// PostgREST's .or() can't filter the parent row by a joined table's column.
export async function fetchMySquads(userId: string): Promise<SquadListItem[]> {
  const [ownedRes, memberRes] = await Promise.all([
    supabase.from("squads").select(LIST_SELECT).eq("squad_owner_id", userId).is("deleted_at", null),
    supabase
      .from("squad_members")
      .select(`squads(${LIST_SELECT})`)
      .eq("user_id", userId)
      .eq("status", "ACTIVE"),
  ]);
  if (ownedRes.error) throw new Error(ownedRes.error.message);
  if (memberRes.error) throw new Error(memberRes.error.message);

  const merged = new Map<string, SquadListItem>();
  for (const s of (ownedRes.data ?? []) as SquadListItem[]) merged.set(s.id, s);
  for (const row of (memberRes.data ?? []) as unknown as { squads: SquadListItem | null }[]) {
    if (row.squads && !row.squads.deleted_at) merged.set(row.squads.id, row.squads);
  }
  return Array.from(merged.values());
}

export async function fetchSquadDetail(squadId: string): Promise<SquadDetail> {
  const { data, error } = await supabase
    .from("squads")
    .select(DETAIL_SELECT)
    .eq("id", squadId)
    .single();
  if (error) throw new Error(error.message);
  return data as SquadDetail;
}

export async function createSquad(params: CreateSquadParams): Promise<SquadRow> {
  const { data, error } = await supabase
    .from("squads")
    .insert({
      squad_owner_id: params.ownerId,
      name: params.name,
      sport_id: params.sportId,
      skill_level: params.skillLevel,
      location: params.location || null,
      description: params.description || null,
      gender: params.gender,
      group_type: params.groupType,
      start_date: params.startDate ?? null,
      end_date: params.endDate ?? null,
      start_time: params.startTime ?? null,
      end_time: params.endTime ?? null,
      daily_hours: params.dailyHours ?? null,
      training_camp_type: params.trainingCampType ?? null,
      // Only sent when set, so creating a normal team/club never depends on
      // the custom_sport_name column existing.
      ...(params.customSportName ? { custom_sport_name: params.customSportName } : {}),
    })
    .select()
    .single();
  if (error) {
    throw new Error(error.message);
  }

  // Owner automatically joins their own squad as captain
  const { error: joinError } = await supabase.from("squad_members").insert({
    squad_id: data.id,
    user_id: params.ownerId,
    role: "captain",
    status: "ACTIVE",
  });
  if (joinError) throw new Error(joinError.message);

  return data;
}

export async function updateSquad(params: UpdateSquadParams): Promise<SquadRow> {
  const { data, error } = await supabase
    .from("squads")
    .update({
      icon_url: params.iconUrl,
      name: params.name,
      skill_level: params.skillLevel,
      location: params.location || null,
      description: params.description || null,
      gender: params.gender,
      start_date: params.startDate,
      end_date: params.endDate,
      start_time: params.startTime,
      end_time: params.endTime,
      daily_hours: params.dailyHours,
    })
    .eq("id", params.squadId)
    .select()
    .single();
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

// Owner-only toggle: stops new join requests (and the app's Join/Request to
// Join CTA everywhere) without disbanding the squad or touching existing
// members/pending requests.
export async function setSquadJoinBlocked(squadId: string, blocked: boolean): Promise<void> {
  const { error } = await supabase
    .from("squads")
    .update({ join_requests_blocked: blocked })
    .eq("id", squadId);
  if (error) throw new Error(error.message);
}

export async function joinSquad(
  squadId: string,
  userId: string,
  skillLevel: Database["public"]["Enums"]["skill_level_type"] | null,
  location: string
): Promise<void> {
  // Where the request is sent from (shown to the host on the request) —
  // location permission is required to send it.
  const where = await requireLocationForJoinRequest(location);
  const { error } = await supabase.from("squad_members").insert({
    squad_id: squadId,
    user_id: userId,
    role: "member",
    status: "PENDING",
    skill_level: skillLevel,
    location: where || null,
  });
  if (error) throw new Error(error.message);
}

export async function approveMember(squadMemberId: string): Promise<void> {
  const { error } = await supabase
    .from("squad_members")
    .update({ status: "ACTIVE", joined_at: new Date().toISOString() })
    .eq("id", squadMemberId);
  if (error) throw new Error(error.message);
}

export async function rejectMember(squadMemberId: string): Promise<void> {
  const { error } = await supabase
    .from("squad_members")
    .update({ status: "DECLINED" })
    .eq("id", squadMemberId);
  if (error) throw new Error(error.message);
}

export async function removeMember(squadMemberId: string): Promise<void> {
  const { error } = await supabase
    .from("squad_members")
    .update({ status: "REMOVED" })
    .eq("id", squadMemberId);
  if (error) throw new Error(error.message);
}

// Promotes/demotes a member to/from "host" — a host has the exact same
// authority as the squad owner everywhere in the app (approve/reject/remove
// members, edit squad, invite, disband, and promote/demote other hosts),
// enforced server-side by RLS policies that check for an ACTIVE
// squad_members row with role='host' alongside the squad_owner_id check.
// The original owner's own authority never runs through this role column,
// so it can't be revoked this way.
export async function setMemberHost(squadMemberId: string, isHost: boolean): Promise<void> {
  const { error } = await supabase
    .from("squad_members")
    .update({ role: isHost ? "host" : "member" })
    .eq("id", squadMemberId);
  if (error) throw new Error(error.message);
}

export async function leaveSquad(squadId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from("squad_members")
    .update({ status: "LEFT" })
    .eq("squad_id", squadId)
    .eq("user_id", userId)
    .in("status", ["ACTIVE", "PENDING"]);
  if (error) throw new Error(error.message);
}

export type PlayerTeamSquad = {
  id: string;
  name: string;
  icon_url: string | null;
  member_count: number;
  sports: { id: string; name: string } | null;
};

// A player's real `group_type = 'team'` squad memberships — the Player
// Profile "Teams" tab's actual data source (replacing the old match-derived
// pseudo-teams from scorecard team-name strings). sportId optionally scopes
// to one sport, same as every other tab on that screen. Starts from
// squad_members (not squads) and filters client-side, same two-step shape
// fetchMySquads/fetchMyOwnedSquads above already use — PostgREST can't
// filter a parent row by a nested embed's column without an !inner join
// also truncating that same embed's array, which would break member_count.
export async function fetchPlayerTeamSquads(userId: string, sportId?: string | null): Promise<PlayerTeamSquad[]> {
  const { data, error } = await supabase
    .from("squad_members")
    .select("squads(id, name, icon_url, sport_id, group_type, deleted_at, sports(id, name), squad_members(status))")
    .eq("user_id", userId)
    .eq("status", "ACTIVE");
  if (error) throw new Error(error.message);
  type Row = {
    squads:
      | (Pick<SquadRow, "id" | "name" | "icon_url" | "sport_id" | "group_type" | "deleted_at"> & {
          sports: { id: string; name: string } | null;
          squad_members: { status: string }[];
        })
      | null;
  };
  return ((data ?? []) as unknown as Row[])
    .map((r) => r.squads)
    .filter((s): s is NonNullable<typeof s> => !!s && !s.deleted_at && s.group_type === "team" && (!sportId || s.sport_id === sportId))
    .map((s) => ({
      id: s.id,
      name: s.name,
      icon_url: s.icon_url,
      member_count: s.squad_members.filter((m) => m.status === "ACTIVE").length,
      sports: s.sports,
    }));
}

export type UserCodeLookupResult = { id: string; full_name: string | null; avatar: string | null; user_code: string };

// Exact (case-insensitive) match on a player's short public ID — the
// instant "add by ID" counterpart to lookupProfileByEmail in superadmin.ts,
// keyed on user_code instead of email since that's the identifier players
// actually share with each other (see ProfileScreen's "ID: {user_code}").
export async function lookupProfileByUserCode(userCode: string): Promise<UserCodeLookupResult | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, avatar, user_code")
    .ilike("user_code", userCode.trim())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// Adds a member straight into a squad with no invite/accept step — only
// works when squad_members_insert_self_or_owner's RLS allows it (today: the
// squad's literal owner; hosts too once the host-equivalence branch is
// added to that policy). squad_members_active_unique (squad_id, user_id)
// is what turns a double-add into a friendly error instead of a duplicate row.
export async function addSquadMemberDirect(squadId: string, userId: string): Promise<void> {
  const { error } = await supabase.from("squad_members").insert({
    squad_id: squadId,
    user_id: userId,
    role: "member",
    status: "ACTIVE",
    joined_at: new Date().toISOString(),
  });
  if (error) {
    if (isUniqueViolation(error)) throw new Error("This player is already a member of this group.");
    throw new Error(error.message);
  }
}

// Hard delete, not a status transition — mirrors how games are hard-deleted
// on expiry. A soft delete (deleted_at) would make the row instantly fail
// non-owner members' SELECT policy, and Realtime only delivers a change
// event to a subscriber if they could still see the row afterward — so
// disbanding wouldn't propagate live to anyone but the owner. squad_members
// and squad_messages cascade-delete; games.squad_id is SET NULL.
export async function disbandSquad(squadId: string): Promise<void> {
  const { error } = await supabase.from("squads").delete().eq("id", squadId);
  if (error) throw new Error(error.message);
}

// One team/club/camp by its exact ID code (e.g. "AB12CD"), for "Add team by
// ID" pickers — null when no group has that code.
export async function fetchSquadByCode(code: string): Promise<SquadListItem | null> {
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!clean) return null;
  const { data, error } = await supabase
    .from("squads")
    .select(LIST_SELECT)
    .ilike("squad_code", clean)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SquadListItem | null) ?? null;
}
