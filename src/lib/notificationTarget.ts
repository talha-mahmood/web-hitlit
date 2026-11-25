/**
 * The destination encoded in a notification's existing data payload.
 * Kept independent from React Navigation so inbox rows, foreground banners,
 * and OS notification taps all interpret the same payload consistently.
 */
export type NotificationTarget =
  | { screen: "TeamFixtureDetails"; params: { fixtureId: string } }
  | { screen: "TeamChallengeDetails"; params: { challengeId: string } }
  | { screen: "GameChat"; params: { gameId: string } }
  | { screen: "TeamChat"; params: { teamId: string } }
  | { screen: "SquadChat"; params: { squadId: string } }
  | { screen: "EventChat"; params: { eventId: string } }
  | { screen: "DirectChat"; params: { friendshipId: string } }
  | { screen: "GameDetail"; params: { gameId: string } }
  | { screen: "TournamentMatches"; params: { gameId: string } }
  | { screen: "SquadDetail"; params: { squadId: string; initialTab?: "manage" } }
  // A team-slot invite: its owner/host lands on the team's Manage tab, or —
  // when the team is short of players — on the tournament's team card (the
  // tap handlers decide which, see fetchShortTeamInviteGameId).
  | { screen: "SquadTeamInvite"; params: { squadId: string; gameId?: string; inviteId?: string } }
  | { screen: "CommentThread"; params: { rootId: string; highlightId?: string } }
  | { screen: "EventDetail"; params: { eventId: string } }
  | { screen: "VenueDetail"; params: { venueId: string } }
  | { screen: "VenueBookings"; params: { venueId: string } }
  | { screen: "PlayerProfile"; params: { userId: string } };

function stringValue(data: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = data[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

export function resolveNotificationTarget(
  payload: unknown,
  options: { isAdmin?: boolean } = {},
): NotificationTarget | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return undefined;
  const outer = payload as Record<string, unknown>;
  const nestedData = outer.data;
  const data = nestedData && typeof nestedData === "object" && !Array.isArray(nestedData)
    ? { ...outer, ...(nestedData as Record<string, unknown>) }
    : outer;

  const category = stringValue(data, "eventCategory", "event_category", "type")?.toLowerCase();
  // A team was invited into a game/tournament team slot — its owner/hosts
  // accept from the team's Manage tab (members without Manage land on Home).
  if (category === "squad_team_invite") {
    const invitedSquadId = stringValue(data, "squadId", "squad_id");
    if (invitedSquadId) {
      return {
        screen: "SquadTeamInvite",
        params: {
          squadId: invitedSquadId,
          gameId: stringValue(data, "gameId", "game_id"),
          inviteId: stringValue(data, "inviteId", "invite_id"),
        },
      };
    }
  }

  if (category === "chat_message" || category === "game_message" || category === "game_mention" || category === "team_message" ||
      category === "squad_message" || category === "event_message" || category === "community_reply") {
    const friendshipId = stringValue(data, "friendshipId", "friendship_id");
    if (friendshipId) return { screen: "DirectChat", params: { friendshipId } };

    const teamId = stringValue(data, "teamId", "team_id");
    if (teamId) return { screen: "TeamChat", params: { teamId } };

    const gameId = stringValue(data, "gameId", "game_id");
    if (gameId) return { screen: "GameChat", params: { gameId } };

    const squadId = stringValue(data, "squadId", "squad_id");
    if (squadId) return { screen: "SquadChat", params: { squadId } };

    const eventId = stringValue(data, "eventId", "event_id");
    if (eventId) return { screen: "EventChat", params: { eventId } };

    const commentId = stringValue(data, "commentId", "comment_id", "rootId", "root_id");
    if (commentId) {
      const highlightId = stringValue(data, "highlightId", "highlight_id");
      return { screen: "CommentThread", params: { rootId: commentId, ...(highlightId ? { highlightId } : {}) } };
    }
  }

  // friend_request carries both requesterId and userId (same value);
  // friend_request_accepted only carries userId (the person who accepted) —
  // either way this points at that person's profile.
  const friendProfileUserId = stringValue(data, "requesterId", "requester_id", "userId", "user_id");
  if (friendProfileUserId) return { screen: "PlayerProfile", params: { userId: friendProfileUserId } };

  // Accepted challenges also carry challengeId. Prefer the fixture so both
  // teams land on the confirmed match rather than its request record.
  const fixtureId = stringValue(data, "fixtureId", "fixture_id");
  if (fixtureId) return { screen: "TeamFixtureDetails", params: { fixtureId } };

  const challengeId = stringValue(data, "challengeId", "challenge_id");
  if (challengeId) return { screen: "TeamChallengeDetails", params: { challengeId } };

  // Tournament score notifications identify the linked tournament match as
  // well as its parent game. Open the tournament fixture list directly.
  const tournamentMatchId = stringValue(data, "tournamentMatchId", "tournament_match_id");
  const tournamentGameId = stringValue(data, "gameId", "game_id");
  if (tournamentMatchId && tournamentGameId) {
    return { screen: "TournamentMatches", params: { gameId: tournamentGameId } };
  }

  // Follower activity about a tournament / team-based game opens its Hub,
  // same as tapping that game's card.
  const hubGameId = stringValue(data, "hubGameId", "hub_game_id");
  if (hubGameId) return { screen: "TournamentMatches", params: { gameId: hubGameId } };

  const gameId = tournamentGameId;
  if (gameId) return { screen: "GameDetail", params: { gameId } };

  const squadId = stringValue(data, "squadId", "squad_id");
  if (squadId) {
    // A join request is the one case the recipient (the squad/team/club's
    // own host) needs to act on, not just view — send them straight to
    // Manage instead of the Home tab they'd otherwise switch over from.
    // ("team_join_request" is a separate, unrelated notification type tied
    // to tournament_teams/gameId, not squadId — see notify_team_member_events.)
    return { screen: "SquadDetail", params: { squadId, ...(category === "squad_join_request" ? { initialTab: "manage" as const } : {}) } };
  }

  const commentId = stringValue(data, "commentId", "comment_id", "rootId", "root_id");
  if (commentId) {
    const highlightId = stringValue(data, "highlightId", "highlight_id");
    return { screen: "CommentThread", params: { rootId: commentId, ...(highlightId ? { highlightId } : {}) } };
  }

  const eventId = stringValue(data, "eventId", "event_id");
  if (eventId) return { screen: "EventDetail", params: { eventId } };

  const venueId = stringValue(data, "venueId", "venue_id");
  if (venueId) {
    return options.isAdmin
      ? { screen: "VenueBookings", params: { venueId } }
      : { screen: "VenueDetail", params: { venueId } };
  }

  return undefined;
}

/** A push may carry only the database notification ID; use it to fetch its target. */
export function resolveNotificationRecordId(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return undefined;
  const outer = payload as Record<string, unknown>;
  const nestedData = outer.data;
  const data = nestedData && typeof nestedData === "object" && !Array.isArray(nestedData)
    ? { ...outer, ...(nestedData as Record<string, unknown>) }
    : outer;
  return stringValue(data, "notificationId", "notification_id");
}
