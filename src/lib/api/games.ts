import { requireLocationForJoinRequest } from "../locationPicker";
import { supabase } from "../supabase";
import type { Database } from "../../types/database.types";

type GameRow = Database["public"]["Tables"]["games"]["Row"];
type GamePlayerRow = Database["public"]["Tables"]["game_players"]["Row"];
type TournamentTeamRow = Database["public"]["Tables"]["tournament_teams"]["Row"];

export type GameListItem = GameRow & {
  sports: { id: string; name: string } | null;
  venues: {
    id: string;
    name: string;
    city: string | null;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
  } | null;
  profiles: { id: string; full_name: string | null; avatar: string | null } | null;
  game_players: {
    id: string;
    status: GamePlayerRow["status"];
    user_id: string | null;
    manual_name: string | null;
    profiles: { avatar: string | null; full_name: string | null } | null;
  }[];
  tournament_teams: {
    id: string;
    name: string;
    status: TournamentTeamRow["status"];
    sort_order: number | null;
    // status (to count JOINED members per team for the "N players left"
    // readout, and which teams are still open) + user_id (so the card can
    // tell whether the current viewer is already on one of these teams) —
    // full member profiles aren't needed until the detail screen.
    tournament_team_members: {
      status: string;
      user_id: string | null;
      manual_name: string | null;
      // Optional so other places that build this shape by hand still type-check.
      deleted_at?: string | null;
      profiles?: { avatar: string | null; full_name: string | null } | null;
    }[];
    // The app team that claimed this slot with "Add Team" (if any) — its
    // name/logo on the "Create as a Team" game card. Optional so other places
    // that build this shape by hand still type-check.
    filled_by_squad?: {
      id: string;
      name: string;
      icon_url: string | null;
      cover_url?: string | null;
      group_type: string;
      sports: { name: string | null } | null;
    } | null;
  }[];
};

export type GameDetail = GameRow & {
  sports: { id: string; name: string } | null;
  venues: { id: string; name: string; city: string | null } | null;
  profiles: { id: string; full_name: string | null; avatar: string | null } | null;
  hosts: { id: string; full_name: string | null; avatar: string | null }[];
  game_players: (Pick<
    GamePlayerRow,
    "id" | "status" | "user_id" | "manual_name" | "joined_at" | "payment_status" | "skill_level" | "location"
  > & {
    profiles: { id: string; full_name: string | null; avatar: string | null } | null;
  })[];
};

// Builds a GameDetail-shaped stand-in from a list row already in memory
// (a card the host tapped), so a detail/hub screen can render its header
// immediately off this instead of a loading spinner — the real fetch
// (same ["game", gameId] query key) still runs in the background and
// replaces it moments later. Only used for the one-time seed right before
// navigating; `game_players`/`hosts` aren't populated (the screens that
// seed this don't show them before the real fetch lands anyway).
export function toPlaceholderGameDetail(item: GameListItem): GameDetail {
  const { tournament_teams: _tournamentTeams, ...gameRow } = item;
  return {
    ...gameRow,
    hosts: item.profiles ? [item.profiles] : [],
    game_players: [],
  };
}

export type CreateGameParams = {
  creatorId: string;
  // Regular games only: "team" = whole teams claim the slots ("Add Team").
  joinMode?: "player" | "team";
  title: string;
  sportId: string;
  // Exactly one of these is set (or both null pre-selection) — a real,
  // managed venue vs. free text the host typed because theirs wasn't listed.
  // See games_venue_or_custom_check.
  venueId: string | null;
  customVenueName: string | null;
  // Only ever set alongside customVenueName — the manual-location map
  // picker's pin (null when the host just typed a name with no map pick).
  customVenueLat: number | null;
  customVenueLng: number | null;
  gameDate: string;
  startTime: string;
  endTime: string;
  maxPlayers: number;
  skillLevel: Database["public"]["Enums"]["game_skill_level_type"] | null;
  visibility: Database["public"]["Enums"]["game_visibility_type"];
  gender: Database["public"]["Enums"]["game_gender_type"];
  description: string;
  entryFee: number;
  gameType: Database["public"]["Enums"]["game_type_type"];
  // Only meaningful when gameType is TOURNAMENT.
  numberOfTeams: number | null;
  playersPerTeam: number | null;
  tournamentFormat: Database["public"]["Enums"]["tournament_format_type"] | null;
  endDate: string | null;
  // Tournament-only: hours of play each day, starting from startTime.
  dailyHours: number | null;
  // Groups + Knockout only: how many teams advance out of each group (1 or
  // 2, uniform across all groups) — read back by PoolPlayoffPanel once the
  // group stage finishes.
  poolQualifiersPerGroup: number | null;
  // Tournament-only free-text season/year label (e.g. "2026") — purely
  // informational, not tied to game_date's actual year. Optional/tri-state
  // like iconUrl on UpdateGameParams — omitted callers just leave it null.
  season?: string | null;
};

// Sport is intentionally excluded — changing it post-creation would strand
// players who joined expecting a specific sport, so it's fixed after creation.
export type UpdateGameParams = {
  gameId: string;
  // Undefined leaves the icon untouched; null clears it; a string sets it.
  // Kept optional/tri-state so callers that don't manage the icon (e.g. the
  // rest of the edit form) don't need to pass anything.
  iconUrl?: string | null;
  title: string;
  venueId: string | null;
  customVenueName: string | null;
  // Optional/tri-state like iconUrl — undefined leaves the pin untouched
  // (existing callers that don't manage the map pin don't need to pass it).
  customVenueLat?: number | null;
  customVenueLng?: number | null;
  gameDate: string;
  startTime: string;
  endTime: string;
  maxPlayers: number;
  skillLevel: Database["public"]["Enums"]["game_skill_level_type"] | null;
  visibility: Database["public"]["Enums"]["game_visibility_type"];
  gender: Database["public"]["Enums"]["game_gender_type"];
  description: string;
  entryFee: number;
  numberOfTeams: number | null;
  playersPerTeam: number | null;
  endDate: string | null;
  // Optional/tri-state like iconUrl — undefined leaves the season untouched.
  season?: string | null;
  // Optional/tri-state like iconUrl — undefined leaves daily hours untouched.
  dailyHours?: number | null;
};

const LIST_SELECT =
  "*, sports(id, name), venues(id, name, city, address, latitude, longitude), profiles!games_creator_id_fkey(id, full_name, avatar), game_players(id, status, user_id, manual_name, profiles(avatar, full_name)), tournament_teams(id, name, status, sort_order, tournament_team_members(status, user_id, manual_name, deleted_at, profiles(avatar, full_name)), filled_by_squad:squads!tournament_teams_filled_by_squad_id_fkey(id, name, icon_url, cover_url, group_type, sports(name)))";

const DETAIL_SELECT =
  "*, sports(id, name), venues(id, name, city), profiles!games_creator_id_fkey(id, full_name, avatar), game_players(id, status, user_id, manual_name, joined_at, payment_status, skill_level, location, profiles(id, full_name, avatar))";

// Games are stored as separate DATE + TIME columns with no timezone; the app is
// Pakistan-only (see GameDetailScreen's time formatting), so treat them as +05:00.
// A multi-day TOURNAMENT's real finish line is end_date (its last day), not
// game_date (its first day) — regular games leave end_date null.
export function hasGameEnded(gameDate: string, endDate: string | null, endTime: string): boolean {
  return new Date(`${endDate ?? gameDate}T${endTime}+05:00`).getTime() < Date.now();
}

// A game/tournament is over once it's marked COMPLETED (end time passed or
// every match scored — see 20261207_complete_game_when_all_matches_scored.sql)
// or, before the server's 10-minute check has caught up, once its end time
// has passed. A cancelled game is never "completed".
// Once the end time passes, a game/tournament whose scoring has started but
// isn't finished keeps going for up to 2 more hours (the server marks it
// COMPLETED when its last match is scored, or after that buffer — see
// 20261208_completion_buffer_when_scoring_started.sql). The server's status
// is the source of truth; this is only the client's fallback for when its
// 10-minute check hasn't caught up yet, so it waits the full buffer too.
export const SCORING_BUFFER_MS = 2 * 60 * 60 * 1000;

export function isGameCompleted(game: { status: string; game_date: string; end_date: string | null; end_time: string }): boolean {
  if (game.status === "COMPLETED") return true;
  if (game.status === "CANCELLED") return false;
  return new Date(`${game.end_date ?? game.game_date}T${game.end_time}+05:00`).getTime() + SCORING_BUFFER_MS < Date.now();
}

// Upcoming / Live / Completed (or Cancelled) for a game or tournament.
export type GameLifecycle = "upcoming" | "live" | "completed" | "cancelled";
export function gameLifecycle(game: { status: string; game_date: string; start_time: string; end_date: string | null; end_time: string }): GameLifecycle {
  if (game.status === "CANCELLED") return "cancelled";
  if (isGameCompleted(game)) return "completed";
  const started = new Date(`${game.game_date}T${game.start_time}+05:00`).getTime() <= Date.now();
  return started ? "live" : "upcoming";
}

// "Live" = already started and not yet ended — there's no separate status
// value the app actually sets for this (games only ever move OPEN/FULL ->
// COMPLETED or -> CANCELLED), so it's derived purely from game_date/
// start_time/end_time, the same way hasGameEnded already is.
export function isGameLive(
  gameDate: string,
  startTime: string,
  endDate: string | null,
  endTime: string
): boolean {
  const started = new Date(`${gameDate}T${startTime}+05:00`).getTime() <= Date.now();
  return started && !hasGameEnded(gameDate, endDate, endTime);
}

// PostgREST's .or() filter string treats `,`, `(`, `)` as syntax, so a search
// term containing them would otherwise malform the request — strip them.
function sanitizeSearchTerm(term: string): string {
  return term.replace(/[,()]/g, " ").trim();
}

export async function fetchGames(
  filters: {
    sportId?: string;
    search?: string;
    gameType?: Database["public"]["Enums"]["game_type_type"];
  } = {}
): Promise<GameListItem[]> {
  let query = supabase
    .from("games")
    .select(LIST_SELECT)
    .eq("visibility", "public")
    .in("status", ["OPEN", "FULL", "COMPLETED"])
    .is("deleted_at", null)
    .order("game_date", { ascending: true })
    .order("start_time", { ascending: true });

  if (filters.sportId) {
    query = query.eq("sport_id", filters.sportId);
  }

  if (filters.gameType) {
    query = query.eq("game_type", filters.gameType);
  }

  const search = filters.search ? sanitizeSearchTerm(filters.search) : "";
  if (search) {
    query = query.or(`title.ilike.%${search}%,game_code.ilike.%${search}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  // Games/tournaments are kept forever (never auto-deleted) and always shown,
  // upcoming/ongoing first (soonest first) then ended ones after (most
  // recently ended first) so the list doesn't bury what's still joinable
  // under old history.
  return ((data ?? []) as GameListItem[]).sort((a, b) => {
    const aEnded = hasGameEnded(a.game_date, a.end_date, a.end_time);
    const bEnded = hasGameEnded(b.game_date, b.end_date, b.end_time);
    if (aEnded !== bEnded) return aEnded ? 1 : -1;
    const aKey = `${a.game_date}T${a.start_time}`;
    const bKey = `${b.game_date}T${b.start_time}`;
    if (aKey === bKey) return 0;
    const ascending = aKey < bKey;
    return aEnded ? (ascending ? 1 : -1) : ascending ? -1 : 1;
  });
}

export async function fetchGameDetail(gameId: string): Promise<GameDetail> {
  const { data, error } = await supabase
    .from("games")
    .select(DETAIL_SELECT)
    .eq("id", gameId)
    .single();
  if (error) throw new Error(error.message);
  const game = data as GameDetail;
  const coHostIds = [...new Set(game.co_host_ids ?? [])].filter((id) => id !== game.creator_id);
  let coHosts: NonNullable<GameDetail["profiles"]>[] = [];
  if (coHostIds.length > 0) {
    const { data: hostProfiles, error: hostProfilesError } = await supabase
      .from("profiles")
      .select("id, full_name, avatar")
      .in("id", coHostIds);
    if (hostProfilesError) throw new Error(hostProfilesError.message);
    coHosts = hostProfiles ?? [];
  }
  const profileById = new Map(coHosts.map((profile) => [profile.id, profile]));
  const orderedHostIds = [game.creator_id, ...coHostIds];
  return {
    ...game,
    hosts: orderedHostIds
      .map((id) => id === game.creator_id ? game.profiles : profileById.get(id) ?? null)
      .filter((profile): profile is NonNullable<GameDetail["profiles"]> => !!profile),
  };
}

export type AllGamesListItem = GameRow & {
  sports: { id: string; name: string } | null;
  profiles: { id: string; full_name: string | null; email: string | null } | null;
};

const SUPERADMIN_LIST_SELECT =
  "*, sports(id, name), profiles!games_creator_id_fkey(id, full_name, email)";

// Superadmin-only: every game/tournament regardless of creator, visibility,
// status or deleted_at — relies on the games_select_superadmin RLS policy
// (is_superadmin()), separate from fetchGames' public/own/invited-only view.
export async function fetchAllGames(search?: string): Promise<AllGamesListItem[]> {
  let query = supabase
    .from("games")
    .select(SUPERADMIN_LIST_SELECT)
    .order("created_at", { ascending: false });

  const term = search ? sanitizeSearchTerm(search) : "";
  if (term) {
    query = query.or(`title.ilike.%${term}%,game_code.ilike.%${term}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as AllGamesListItem[];
}

// Superadmin-only true hard delete (games_delete_superadmin RLS policy) —
// distinct from cancelGame above, which is just a status flip any host can
// already do to their own game. Cascades teams/matches/invites/messages.
export async function deleteGame(gameId: string): Promise<void> {
  const { error } = await supabase.from("games").delete().eq("id", gameId);
  if (error) throw new Error(error.message);
}

// Links a completed venue booking back to the tournament that sent the host
// there — this is how the "Book Venue" button on the tournament detail
// screen knows to flip to "Venue Booked" afterward. Host-only (games_update_own).
export async function linkGameBooking(gameId: string, bookingId: string): Promise<void> {
  const { error } = await supabase.from("games").update({ booking_id: bookingId }).eq("id", gameId);
  if (error) throw new Error(error.message);
}

// No payment integration yet, so there's no real booking to link — this is
// the stand-in that flips "Book Venue" to "Venue Booked" once the host has
// actually messaged the venue on WhatsApp from the venue detail page.
export async function markGameVenueContacted(gameId: string): Promise<void> {
  const { error } = await supabase.from("games").update({ venue_contacted: true }).eq("id", gameId);
  if (error) throw new Error(error.message);
}

export async function createGame(params: CreateGameParams): Promise<GameRow> {
  const row: Database["public"]["Tables"]["games"]["Insert"] = {
    creator_id: params.creatorId,
    title: params.title,
    sport_id: params.sportId,
    venue_id: params.venueId,
    custom_venue_name: params.customVenueName,
    custom_venue_lat: params.customVenueLat,
    custom_venue_lng: params.customVenueLng,
    game_date: params.gameDate,
    end_date: params.endDate,
    start_time: params.startTime,
    end_time: params.endTime,
    max_players: params.maxPlayers,
    min_players: 2,
    skill_level: params.skillLevel,
    visibility: params.visibility,
    gender: params.gender,
    description: params.description || null,
    entry_fee: params.entryFee,
    status: "OPEN",
    game_type: params.gameType,
    number_of_teams: params.numberOfTeams,
    players_per_team: params.playersPerTeam,
    tournament_format: params.tournamentFormat,
    daily_hours: params.dailyHours,
    pool_qualifiers_per_group: params.poolQualifiersPerGroup,
    season: params.season ?? null,
    bring_equipment: false,
    cost_shared: false,
    pay_and_join: params.entryFee > 0,
  };
  // "Create as a Team" (games.join_mode, 20261208160000_games_join_mode.sql).
  // Never silently falls back to a player game — a team game that can't be
  // saved as one fails with an error instead.
  const { data, error } = await supabase
    .from("games")
    .insert(params.joinMode === "team" ? { ...row, join_mode: "team" } : row)
    .select()
    .single();
  if (error || !data) {
    throw new Error(error?.message ?? "Could not create the game.");
  }

  // Creator automatically joins their own game
  const { error: joinError } = await supabase.from("game_players").insert({
    game_id: data.id,
    user_id: params.creatorId,
    status: "JOINED",
    joined_at: new Date().toISOString(),
    payment_status: "PENDING",
  });
  if (joinError) throw new Error(joinError.message);

  return data;
}

export async function updateGame(params: UpdateGameParams): Promise<GameRow> {
  const { data, error } = await supabase
    .from("games")
    .update({
      icon_url: params.iconUrl,
      title: params.title,
      venue_id: params.venueId,
      custom_venue_name: params.customVenueName,
      custom_venue_lat: params.customVenueLat,
      custom_venue_lng: params.customVenueLng,
      game_date: params.gameDate,
      end_date: params.endDate,
      start_time: params.startTime,
      end_time: params.endTime,
      max_players: params.maxPlayers,
      skill_level: params.skillLevel,
      visibility: params.visibility,
      gender: params.gender,
      description: params.description || null,
      entry_fee: params.entryFee,
      number_of_teams: params.numberOfTeams,
      players_per_team: params.playersPerTeam,
      pay_and_join: params.entryFee > 0,
      season: params.season,
      daily_hours: params.dailyHours,
    })
    .eq("id", params.gameId)
    .select()
    .single();
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function joinGame(
  gameId: string,
  userId: string,
  skillLevel: Database["public"]["Enums"]["skill_level_type"] | null,
  location: string
): Promise<void> {
  // Where the request is sent from (shown to the host on the request) —
  // location permission is required to send it.
  const where = await requireLocationForJoinRequest(location);
  const { error } = await supabase.from("game_players").insert({
    game_id: gameId,
    user_id: userId,
    status: "PENDING",
    payment_status: "PENDING",
    skill_level: skillLevel,
    location: where || null,
  });
  if (error) throw new Error(error.message);
}

// Host-only (enforced server-side by the add_manual_game_player RPC —
// every normal INSERT policy on this table requires user_id = auth.uid(),
// which can never be true for a manual, account-less player). Lands as
// JOINED immediately, same as any other host-initiated add.
export async function addManualGamePlayer(gameId: string, name: string): Promise<void> {
  const { error } = await supabase.rpc("add_manual_game_player", { p_game_id: gameId, p_name: name });
  if (error) throw new Error(error.message);
}

export async function approvePlayer(gamePlayerId: string): Promise<void> {
  const { error } = await supabase
    .from("game_players")
    .update({ status: "JOINED", joined_at: new Date().toISOString() })
    .eq("id", gamePlayerId);
  if (error) throw new Error(error.message);
}

export async function rejectPlayer(gamePlayerId: string): Promise<void> {
  const { error } = await supabase
    .from("game_players")
    .update({ status: "DECLINED" })
    .eq("id", gamePlayerId);
  if (error) throw new Error(error.message);
}

export async function removePlayer(gamePlayerId: string): Promise<void> {
  const { error } = await supabase
    .from("game_players")
    .update({ status: "REMOVED" })
    .eq("id", gamePlayerId);
  if (error) throw new Error(error.message);
}

export async function leaveGame(gameId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from("game_players")
    .update({ status: "LEFT" })
    .eq("game_id", gameId)
    .eq("user_id", userId)
    .in("status", ["JOINED", "PENDING"]);
  if (error) throw new Error(error.message);
}

export async function cancelGame(gameId: string): Promise<void> {
  const { error } = await supabase
    .from("games")
    .update({ status: "CANCELLED" })
    .eq("id", gameId);
  if (error) throw new Error(error.message);
}

export async function fetchFavoriteGameIds(userId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("favorite_games")
    .select("game_id")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => row.game_id));
}

export async function setFavoriteGame(
  userId: string,
  gameId: string,
  isFavorite: boolean
): Promise<void> {
  if (isFavorite) {
    const { error } = await supabase
      .from("favorite_games")
      .insert({ user_id: userId, game_id: gameId });
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("favorite_games")
      .delete()
      .eq("user_id", userId)
      .eq("game_id", gameId);
    if (error) throw new Error(error.message);
  }
}
