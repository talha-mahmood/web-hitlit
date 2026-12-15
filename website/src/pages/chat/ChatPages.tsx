import { useLocation, useParams, useSearchParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useGameMessages, useSendGameMessage } from "@app/hooks/useGameMessages";
import { useTeamMessages, useSendTeamMessage } from "@app/hooks/useTeamMessages";
import { useSquadMessages, useSendSquadMessage } from "@app/hooks/useSquadMessages";
import { useEventMessages, useSendEventMessage } from "@app/hooks/useEventMessages";
import { useEventDetail } from "@app/hooks/useEvents";
import { markEventChatRead } from "@app/lib/api/eventMessages";
import { useGameDetail } from "@app/hooks/useGames";
import { useSquadDetail } from "@app/hooks/useSquads";
import { markGameChatRead } from "@app/lib/api/gameMessages";
import { markTeamChatRead } from "@app/lib/api/teamMessages";
import { markSquadChatRead } from "@app/lib/api/squadMessages";
import { useDirectMessages, useSendDirectMessage } from "@app/hooks/useDirectMessages";
import { useOtherParticipant } from "@app/hooks/useFriends";
import { markDirectChatRead } from "@app/lib/api/directMessages";
import type { Mention } from "@app/lib/mentionParser";
import { useAuthStore } from "@app/store/authStore";
import { Avatar } from "@/components/ui/Avatar";
import { PlayerRatingWrap } from "@/components/ui/RatingBadge";
import { useAppNavigate } from "@/routes/navigation";
import { getSportIcon } from "@app/lib/sportIcons";
import { MCIcon } from "@/components/icons/Icon";
import ChatRoom, { type ChatMessage } from "@/components/chat/ChatRoom";
import { useChatTagOptions, useGameTagOptions } from "@/components/chat/ChatTagging";
import { paths } from "@/routes/paths";

type ChatState = { gameTitle?: string; isTournament?: boolean; sportName?: string; teamName?: string; squadName?: string; eventName?: string } | null;

function SportWatermark({ sportName, iconName }: { sportName?: string; iconName?: string }) {
  const icon = iconName ?? getSportIcon(sportName ?? "").icon;
  return (
    <>
      <MCIcon name={icon} size={220} color={colors.primary} className="pointer-events-none absolute -right-12 -top-2.5 opacity-[0.08]" style={{ transform: "rotate(12deg)" }} />
      <MCIcon name={icon} size={130} color={colors.primary} className="pointer-events-none absolute bottom-32 right-2.5 opacity-[0.07]" style={{ transform: "rotate(-18deg)" }} />
    </>
  );
}

// @tagging for team / squad / event chats: "@all" and the chat's members.
function useMemberTagging(kind: "team" | "squad" | "event", id: string) {
  const navigate = useAppNavigate();
  const userId = useAuthStore((s) => s.session?.user.id);
  const tagOptions = useChatTagOptions(kind, id, userId);
  return {
    tagOptions,
    onPressMention: (mention: Mention) => {
      if (mention.entityType === "player") navigate(paths.player(mention.entityId));
    },
  };
}

export function GameChatPage() {
  const { gameId = "" } = useParams();
  const state = useLocation().state as ChatState;
  const { data: game } = useGameDetail(gameId);
  const isTournament = state?.isTournament ?? game?.game_type === "TOURNAMENT";
  const sportName = state?.sportName ?? game?.sports?.name ?? undefined;
  const title = state?.gameTitle ?? game?.title;
  const memberLabel = isTournament ? "tournament members" : "game members";
  const sport = getSportIcon(sportName ?? "");
  const navigate = useAppNavigate();
  const userId = useAuthStore((s) => s.session?.user.id);
  const tagOptions = useGameTagOptions(gameId, userId);
  return (
    <ChatRoom
      kind="game"
      tagOptions={tagOptions}
      onPressMention={(mention) => {
        if (mention.entityType === "player") navigate(paths.player(mention.entityId));
        else if (mention.entityType === "team") navigate(paths.tournamentTeam(gameId, mention.entityId));
      }}
      contextId={gameId}
      title={isTournament ? "Tournament Chat" : "Game Chat"}
      subtitle={title}
      subtitleIcon={<MCIcon name={sport.icon} size={13} color={sport.fg} />}
      watermarkIcon={<SportWatermark sportName={sportName} />}
      placeholder={`Message the ${memberLabel}... (@ to tag)`}
      emptyText={`No messages yet. Say hi to the ${memberLabel}!`}
      fallbackName="Player"
      reportSource="game_message"
      messagesQuery={useGameMessages(gameId)}
      send={useSendGameMessage(gameId)}
      markRead={markGameChatRead}
      unreadKey="gameChatUnread"
      backFallback={paths.game(gameId)}
    />
  );
}

export function TeamChatPage() {
  const { teamId = "" } = useParams();
  const tagging = useMemberTagging("team", teamId);
  const state = useLocation().state as ChatState;
  const sport = getSportIcon(state?.sportName ?? "");
  return (
    <ChatRoom
      kind="team"
      {...tagging}
      contextId={teamId}
      title="Team Chat"
      subtitle={state?.teamName}
      subtitleIcon={<MCIcon name={sport.icon} size={13} color={sport.fg} />}
      watermarkIcon={<SportWatermark sportName={state?.sportName} />}
      placeholder="Message your team... (@ to tag)"
      emptyText="No messages yet. Say hi to your team!"
      fallbackName="Member"
      reportSource="team_message"
      messagesQuery={useTeamMessages(teamId)}
      send={useSendTeamMessage(teamId)}
      markRead={markTeamChatRead}
      unreadKey="teamChatUnread"
      backFallback={paths.community}
    />
  );
}

export function SquadChatPage() {
  const { squadId = "" } = useParams();
  const tagging = useMemberTagging("squad", squadId);
  const state = useLocation().state as ChatState;
  const { data: squad } = useSquadDetail(squadId);
  return (
    <ChatRoom
      kind="squad"
      {...tagging}
      contextId={squadId}
      title="Squad Chat"
      subtitle={state?.squadName ?? squad?.name}
      subtitleIcon={<MCIcon name="account-group" size={13} color={colors.primaryDark} />}
      watermarkIcon={<SportWatermark iconName="account-group" />}
      placeholder="Message the squad... (@ to tag)"
      emptyText="No messages yet. Say hi to the squad!"
      fallbackName="Member"
      reportSource="squad_message"
      messagesQuery={useSquadMessages(squadId)}
      send={useSendSquadMessage(squadId)}
      markRead={markSquadChatRead}
      unreadKey="squadChatUnread"
      backFallback={paths.squad(squadId)}
    />
  );
}

// Port of EventChatScreen (same chat as the squad one, calendar motif).
export function EventChatPage() {
  const { eventId = "" } = useParams();
  const tagging = useMemberTagging("event", eventId);
  const state = useLocation().state as ChatState;
  const { data: event } = useEventDetail(eventId);
  return (
    <ChatRoom
      kind="event"
      {...tagging}
      contextId={eventId}
      title="Event Chat"
      subtitle={state?.eventName ?? event?.name}
      subtitleIcon={<MCIcon name="calendar" size={13} color={colors.primaryDark} />}
      watermarkIcon={<SportWatermark iconName="calendar-star" />}
      placeholder="Message the event... (@ to tag)"
      emptyText="No messages yet. Say hi to the event!"
      fallbackName="Member"
      reportSource="event_message"
      messagesQuery={useEventMessages(eventId)}
      send={useSendEventMessage(eventId)}
      markRead={markEventChatRead}
      unreadKey="eventChatUnread"
      backFallback={paths.event(eventId)}
    />
  );
}

export type { ChatMessage };

// Port of DirectChatScreen: a 1:1 chat between friends — replies, delete
// own, "Seen by", report / block; no polls. A notification link only
// carries the friendship id, so the other participant is looked up then
// (the profile's Message button passes ?user=&name= along).
export function DirectChatPage() {
  const { friendshipId = "" } = useParams();
  const [search] = useSearchParams();
  const navigate = useAppNavigate();
  const viewerId = useAuthStore((s) => s.session?.user.id);
  const paramUserId = search.get("user") ?? undefined;
  const { data: participant } = useOtherParticipant(friendshipId, viewerId, true);
  const otherUserId = paramUserId ?? participant?.userId;
  const otherUserName = search.get("name") ?? participant?.fullName ?? "Player";
  return (
    <ChatRoom
      kind="direct"
      contextId={friendshipId}
      title={otherUserName}
      titleContent={
        <button
          type="button"
          disabled={!otherUserId}
          onClick={() => otherUserId && navigate(paths.player(otherUserId))}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <PlayerRatingWrap userId={otherUserId} size={40}>
            <Avatar url={participant?.avatar ?? null} name={otherUserName} size={40} />
          </PlayerRatingWrap>
          <span className="truncate text-lg font-extrabold text-white">{otherUserName}</span>
        </button>
      }
      placeholder={`Message ${otherUserName}...`}
      emptyText={`No messages yet. Say hi to ${otherUserName}!`}
      fallbackName="Player"
      reportSource="direct_message"
      messagesQuery={useDirectMessages(friendshipId)}
      send={useSendDirectMessage(friendshipId)}
      markRead={markDirectChatRead}
      unreadKey="directChatUnread"
      backFallback={otherUserId ? paths.player(otherUserId) : paths.community}
      allowPolls={false}
      allowPhotos={false}
    />
  );
}
