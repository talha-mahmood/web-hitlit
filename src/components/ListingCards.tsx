import { View, Alert } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import TeamVsGameCard from "./TeamVsGameCard";
import TournamentCard from "./TournamentCard";
import SlotCard, { gameSlotContent, squadSlotContent, eventSlotContent, DurationText } from "./SlotCard";
import SelectJoinTeamModal, { type JoinableTeam } from "./SelectJoinTeamModal";
import Bouncy from "./Bouncy";
import { BrandPill } from "./HomeWideCards";
import { useJoinGame } from "../hooks/useGames";
import { useRequestToJoinTeam } from "../hooks/useTournamentTeams";
import { useJoinSquad, useLeaveSquad } from "../hooks/useSquads";
import { useJoinEvent, useLeaveEvent } from "../hooks/useEvents";
import { isGameCompleted, type GameListItem } from "../lib/api/games";
import { hasSquadEnded, type SquadListItem } from "../lib/api/squads";
import { hasEventEnded, type EventListItem } from "../lib/api/events";
import { getFriendlyErrorMessage } from "../lib/friendlyError";
import { useAuthStore } from "../store/authStore";
import { usesTournamentJoinFlow } from "../lib/gameJoinMode";

// The Games/Tournaments, Teams/Clubs/Training Camps and Events listing-page
// cards, with the same buttons — shared by those listing pages and Home's
// "near you" rows so both look and behave exactly the same.

// index: entrance-animation stagger on the listing pages; omitted (Home),
// the card appears without it.
function Entrance({ index, children }: { index?: number; children: ReactNode }) {
  if (index == null) return <>{children}</>;
  return <Animated.View entering={FadeInDown.duration(400).delay(Math.min(index, 8) * 60)}>{children}</Animated.View>;
}

// ---------------------------------------------------------------------------
// Games / Tournaments
// ---------------------------------------------------------------------------

export function GameListingCard({
  game,
  onPress,
  onPlusPress,
  individualFee,
  onJoinPress,
  onTeamJoinPress,
  currentUserId,
  index,
}: {
  game: GameListItem;
  onPress: () => void;
  // "+ Open" spot — the details page on its Join tab.
  onPlusPress: () => void;
  individualFee?: number | null;
  // Regular games only — sends the join request right from the card.
  onJoinPress: () => void;
  // Team-based games/tournaments — opens the "pick a team" sheet instead.
  onTeamJoinPress: () => void;
  currentUserId?: string;
  index?: number;
}) {
  const isTournament = game.game_type === "TOURNAMENT";
  // True for real tournaments and for regular games created with the newer
  // team-based join flow (2 teams by default) — false only for old-style
  // regular games that still use the flat game_players join list.
  const isTeamBased = game.number_of_teams != null;
  const joined = game.game_players.filter((p) => p.status === "JOINED");
  const hasJoinedTeam =
    isTeamBased &&
    !!currentUserId &&
    game.tournament_teams.some(
      (t) => t.status !== "REJECTED" && t.tournament_team_members.some((m) => m.user_id === currentUserId && m.status === "JOINED")
    );
  const hasJoined = isTeamBased ? hasJoinedTeam : game.game_players.some((p) => p.user_id === currentUserId && p.status === "JOINED");
  const hasRequested = !isTeamBased && game.game_players.some((p) => p.user_id === currentUserId && p.status === "PENDING");
  // Only teams the host has actually approved count toward the roster.
  const approvedTeams = game.tournament_teams.filter((t) => t.status === "APPROVED");
  const requiredTeams = game.number_of_teams ?? 0;
  const spotsLeft = game.max_players - joined.length;
  const teamsLeft = requiredTeams - approvedTeams.length;
  const isFull = game.status === "FULL" || (isTeamBased ? teamsLeft <= 0 : spotsLeft <= 0);
  const isCompleted = isGameCompleted(game);
  const isMyGame = game.creator_id === currentUserId || (!!currentUserId && (game.co_host_ids ?? []).includes(currentUserId));

  const content = gameSlotContent(game, individualFee);
  const actionPill = isMyGame ? (
    <BrandPill label={isTournament ? "My Tournament" : "My Game"} kind="soft" />
  ) : isCompleted ? (
    <BrandPill label="Completed" kind="line" />
  ) : isFull && !hasJoined ? (
    <BrandPill label="Full" kind="mute" />
  ) : usesTournamentJoinFlow(game) && !hasJoined && !hasRequested ? (
    // Tournament cards (and games created "as a Team") have no Join
    // button — teams join with "Add Team" on the detail page's Join tab.
    null
  ) : (
    <Bouncy onPress={isTeamBased ? (hasJoined ? onPress : onTeamJoinPress) : onJoinPress} scaleTo={0.94}>
      {hasJoined ? (
        <BrandPill label="Joined" kind="soft" />
      ) : hasRequested ? (
        <BrandPill label="Requested" kind="line" />
      ) : (
        <BrandPill label="Join" kind="pri" />
      )}
    </Bouncy>
  );

  // Tournaments: banner card (team size + format chips, name, entry fee,
  // venue · date, teams count). Same tap target and status pill.
  if (isTournament) {
    return (
      <Entrance index={index}>
        <TournamentCard game={game} individualFee={individualFee} topRight={actionPill} onPress={onPress} />
      </Entrance>
    );
  }

  // Games created "as a Team": Team A vs Team B card (logos, venue, date |
  // time). Same tap targets and status pill as the regular card.
  if (!isTournament && (game as { join_mode?: string | null }).join_mode === "team") {
    return (
      <Entrance index={index}>
        <TeamVsGameCard game={game} topRight={actionPill} onPress={onPress} onPlus={onPlusPress} plusDisabled={isCompleted} />
      </Entrance>
    );
  }

  return (
    <Entrance index={index}>
      <SlotCard
        {...content}
        topRight={actionPill}
        footerRight={content.duration ? <DurationText text={content.duration} /> : null}
        onPress={onPress}
        onPlus={onPlusPress}
        plusDisabled={isCompleted}
      />
    </Entrance>
  );
}

// Join / pick-a-team actions behind the game card's Join button. Render
// `modal` once on the screen.
export function useGameCardActions() {
  const userId = useAuthStore((s) => s.session?.user.id);
  const qc = useQueryClient();
  const joinGame = useJoinGame();
  // Team-based games/tournaments — picking a team here joins it directly
  // (see requestToJoinTeam's rejoin-safe upsert).
  const [teamJoinTargetGame, setTeamJoinTargetGame] = useState<GameListItem | null>(null);
  const requestToJoinTeam = useRequestToJoinTeam(teamJoinTargetGame?.id ?? "");
  const joinableTeams: JoinableTeam[] = teamJoinTargetGame
    ? teamJoinTargetGame.tournament_teams
        .filter((t) => t.status !== "REJECTED")
        .filter((t) => {
          const joinedCount = t.tournament_team_members.filter((m) => m.status === "JOINED").length;
          const requiredSize = teamJoinTargetGame.players_per_team ?? 0;
          return requiredSize <= 0 || joinedCount < requiredSize;
        })
        .map((t) => ({
          id: t.id,
          name: t.name,
          joinedCount: t.tournament_team_members.filter((m) => m.status === "JOINED").length,
          requiredSize: teamJoinTargetGame.players_per_team ?? 0,
        }))
    : [];
  const handleSelectJoinTeam = (teamId: string) => {
    if (!userId || !teamJoinTargetGame) return;
    requestToJoinTeam.mutate(
      { teamId, userId },
      {
        onSuccess: () => {
          setTeamJoinTargetGame(null);
          qc.invalidateQueries({ queryKey: ["games"] });
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not join this team.")),
      }
    );
  };
  // "Join" sends the request straight away — no extra sheet.
  const join = (target: GameListItem) => {
    if (!userId || joinGame.isPending) return;
    joinGame.mutate(
      { gameId: target.id, userId, skillLevel: null, location: "" },
      { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request.")) }
    );
  };
  const modal = (
    <SelectJoinTeamModal
      visible={!!teamJoinTargetGame}
      onClose={() => setTeamJoinTargetGame(null)}
      teams={joinableTeams}
      submitting={requestToJoinTeam.isPending}
      onSelect={handleSelectJoinTeam}
    />
  );
  return { join, teamJoin: setTeamJoinTargetGame, modal };
}

// ---------------------------------------------------------------------------
// Teams / Clubs / Training Camps
// ---------------------------------------------------------------------------

export function SquadListingCard({
  squad,
  onPress,
  onJoinPress,
  onCancelRequestPress,
  onChallengePress,
  challengePending = false,
  onCancelChallengePress,
  currentUserId,
  myGender,
  individualFee,
  index,
  compact,
}: {
  squad: SquadListItem;
  individualFee?: number | null;
  onPress: () => void;
  onJoinPress: () => void;
  // Withdraws the user's own pending join request.
  onCancelRequestPress: () => void;
  // Teams only: challenge this team (shown on the left of Join).
  onChallengePress?: () => void;
  challengePending?: boolean;
  onCancelChallengePress?: () => void;
  currentUserId?: string;
  myGender?: string | null;
  index?: number;
  // Half-width Home card (smaller buttons in their own row).
  compact?: boolean;
}) {
  const active = squad.squad_members.filter((m) => m.status === "ACTIVE");
  const isFull = !!squad.max_players && active.length >= squad.max_players;
  // Owner-closed via "Block New Join Requests" — treated exactly like full.
  const isClosedToJoins = isFull || squad.join_requests_blocked;
  // A training camp past its last day can no longer be joined.
  const hasEnded = hasSquadEnded(squad.start_date, squad.end_date, squad.end_time);
  const isMySquad = squad.squad_owner_id === currentUserId;
  const hasJoined = squad.squad_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE");
  const hasRequested = squad.squad_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  // A Male Only/Female Only squad can't be joined by someone who doesn't
  // match — enforced server-side too (squad_members RLS).
  const isGenderRestricted =
    squad.gender !== "mixed" && (!myGender || myGender !== squad.gender) && !hasJoined && !hasRequested;

  const content = squadSlotContent(squad, individualFee);
  const joinPills = hasEnded ? (
    <BrandPill label="Ended" kind="mute" small={compact} />
  ) : isClosedToJoins && !hasJoined ? (
    <BrandPill label="Full" kind="mute" small={compact} />
  ) : !isMySquad && isGenderRestricted ? (
    <BrandPill label={squad.gender === "male" ? "Male Only" : "Female Only"} kind="mute" small={compact} />
  ) : hasRequested && !hasJoined && !isMySquad ? (
    <View className="flex-row" style={{ gap: 6 }}>
      <BrandPill label="Requested" kind="mute" small={compact} />
      <Bouncy onPress={onCancelRequestPress} scaleTo={0.94}>
        <BrandPill label="Cancel" kind="line" small={compact} />
      </Bouncy>
    </View>
  ) : (
    <Bouncy onPress={hasJoined || isMySquad ? undefined : onJoinPress} scaleTo={0.94}>
      {hasJoined || isMySquad ? (
        <BrandPill label="Joined" kind="soft" small={compact} />
      ) : (
        <BrandPill label="Join" kind="pri" small={compact} />
      )}
    </Bouncy>
  );
  const challengePills = onChallengePress ? (
    challengePending ? (
      <View className="flex-row" style={{ gap: 6 }}>
        <BrandPill label="Pending" kind="mute" small={compact} />
        {onCancelChallengePress ? (
          <Bouncy onPress={onCancelChallengePress} scaleTo={0.94}>
            <BrandPill label="Cancel" kind="line" small={compact} />
          </Bouncy>
        ) : null}
      </View>
    ) : (
      <Bouncy onPress={onChallengePress} scaleTo={0.94}>
        <BrandPill label="Challenge" kind="outline" small={compact} />
      </Bouncy>
    )
  ) : null;

  return (
    <Entrance index={index}>
      <SlotCard
        {...content}
        compact={compact}
        // Challenge sits on the left of Join, both in the card's top-right.
        topRight={
          challengePills ? (
            <View className="flex-row items-center" style={{ gap: 6 }}>
              {challengePills}
              {joinPills}
            </View>
          ) : (
            joinPills
          )
        }
        footerRight={content.duration ? <DurationText text={content.duration} /> : null}
        onPress={onPress}
        // Squads have no separate Join tab — "+ Open" opens the details page.
        onPlus={onPress}
        plusDisabled={hasEnded}
      />
    </Entrance>
  );
}

// Join / withdraw-request actions behind the squad card's buttons.
export function useSquadCardActions() {
  const userId = useAuthStore((s) => s.session?.user.id);
  const joinSquad = useJoinSquad();
  const leaveSquad = useLeaveSquad();
  const cancelRequest = (squad: SquadListItem) => {
    if (!userId) return;
    Alert.alert("Cancel Request", `Withdraw your request to join "${squad.name}"?`, [
      { text: "Keep Request", style: "cancel" },
      {
        text: "Withdraw",
        style: "destructive",
        onPress: () =>
          leaveSquad.mutate(
            { squadId: squad.id, userId },
            { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not withdraw. Try again.")) }
          ),
      },
    ]);
  };
  // "Join" sends the request straight away — no extra sheet.
  const join = (target: SquadListItem) => {
    if (!userId || joinSquad.isPending) return;
    joinSquad.mutate(
      { squadId: target.id, userId, skillLevel: null, location: "" },
      { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request.")) }
    );
  };
  return { join, cancelRequest };
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export function EventListingCard({
  event,
  onPress,
  onJoinPress,
  onCancelRequestPress,
  currentUserId,
  myGender,
  individualFee,
  index,
  compact,
}: {
  event: EventListItem;
  individualFee?: number | null;
  onPress: () => void;
  onJoinPress: () => void;
  // Withdraws the user's own pending join request.
  onCancelRequestPress: () => void;
  currentUserId?: string;
  myGender?: string | null;
  index?: number;
  // Half-width Home card (smaller buttons in their own row).
  compact?: boolean;
}) {
  // Owner-closed via "Block New Join Requests" on the event's own page.
  const isClosedToJoins = event.join_requests_blocked;
  const isMyEvent = event.event_owner_id === currentUserId;
  const hasJoined = event.event_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE");
  const hasRequested = event.event_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  // A Male Only/Female Only event can't be joined by someone who doesn't
  // match — enforced server-side too (event_members RLS).
  const isGenderRestricted =
    event.gender !== "mixed" && (!myGender || myGender !== event.gender) && !hasJoined && !hasRequested;

  const ended = hasEventEnded(event.event_date, event.end_date, event.end_time);
  const content = eventSlotContent(event, individualFee);
  const joinPills = ended ? (
    <BrandPill label="Ended" kind="mute" small={compact} />
  ) : isClosedToJoins && !hasJoined ? (
    <BrandPill label="Closed" kind="mute" small={compact} />
  ) : !isMyEvent && isGenderRestricted ? (
    <BrandPill label={event.gender === "male" ? "Male Only" : "Female Only"} kind="mute" small={compact} />
  ) : hasRequested && !hasJoined && !isMyEvent ? (
    <View className="flex-row" style={{ gap: 6 }}>
      <BrandPill label="Requested" kind="mute" small={compact} />
      <Bouncy onPress={onCancelRequestPress} scaleTo={0.94}>
        <BrandPill label="Cancel" kind="line" small={compact} />
      </Bouncy>
    </View>
  ) : (
    <Bouncy onPress={hasJoined || isMyEvent ? undefined : onJoinPress} scaleTo={0.94}>
      {hasJoined || isMyEvent ? <BrandPill label="Joined" kind="soft" small={compact} /> : <BrandPill label="Join" kind="pri" small={compact} />}
    </Bouncy>
  );

  return (
    <Entrance index={index}>
      <SlotCard
        {...content}
        compact={compact}
        topRight={joinPills}
        footerRight={content.duration ? <DurationText text={content.duration} /> : null}
        onPress={onPress}
        // Events have no separate Join tab — "+ Open" opens the details page.
        onPlus={onPress}
        plusDisabled={ended}
      />
    </Entrance>
  );
}

// Join / withdraw-request actions behind the event card's buttons.
export function useEventCardActions() {
  const userId = useAuthStore((s) => s.session?.user.id);
  const joinEvent = useJoinEvent();
  const leaveEvent = useLeaveEvent();
  const cancelRequest = (event: EventListItem) => {
    if (!userId) return;
    Alert.alert("Cancel Request", `Withdraw your request to join "${event.name}"?`, [
      { text: "Keep Request", style: "cancel" },
      {
        text: "Withdraw",
        style: "destructive",
        onPress: () =>
          leaveEvent.mutate(
            { eventId: event.id, userId },
            { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not withdraw. Try again.")) }
          ),
      },
    ]);
  };
  // "Join" sends the request straight away — no extra sheet.
  const join = (target: EventListItem) => {
    if (!userId || joinEvent.isPending) return;
    joinEvent.mutate(
      { eventId: target.id, userId, location: "" },
      { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request.")) }
    );
  };
  return { join, cancelRequest };
}
