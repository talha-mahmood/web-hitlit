import { useState, type MouseEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { colors } from "@app/constants/theme";
import { useJoinEvent, useLeaveEvent } from "@app/hooks/useEvents";
import { useJoinGame } from "@app/hooks/useGames";
import { useJoinSquad, useLeaveSquad } from "@app/hooks/useSquads";
import { useRequestToJoinTeam } from "@app/hooks/useTournamentTeams";
import { hasEventEnded, type EventListItem } from "@app/lib/api/events";
import { isGameCompleted, type GameListItem } from "@app/lib/api/games";
import { hasSquadEnded, type SquadListItem } from "@app/lib/api/squads";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { usesTournamentJoinFlow } from "@app/lib/gameJoinMode";
import { useAuthStore } from "@app/store/authStore";
import { Alert } from "@/lib/alert";
import { SelectJoinTeamModal, type JoinableTeam } from "../games/JoinSheets";
import { BrandCourtArt, BrandPill, BrandSquadTile } from "../home/BrandVisuals";
import { Ionicon } from "../icons/Icon";
import { TeamRatingWrap } from "../ui/RatingBadge";
import SlotCard, { CardLink, eventSlotContent, gameSlotContent, slotTimeLabel } from "./SlotCard";

// Ports of the app's listing cards (ListingCards, TeamVsGameCard,
// TournamentCard and SquadTileCard): shared by the listing pages and Home so
// both look and behave the same.

function Action({ onPress, label, children }: { onPress: () => void; label: string; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={(e: MouseEvent) => (e.stopPropagation(), onPress())} className="rounded-[10px] transition hover:brightness-105 active:scale-95">
      {children}
    </button>
  );
}

const confirmWithdraw = (name: string, onWithdraw: () => void) =>
  Alert.alert("Cancel Request", `Withdraw your request to join "${name}"?`, [
    { text: "Keep Request", style: "cancel" },
    { text: "Withdraw", style: "destructive", onPress: onWithdraw },
  ]);
const withdrawFailed = (err: unknown) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not withdraw. Try again."));
const requestFailed = (err: unknown) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request."));

// --- Games and tournaments -------------------------------------------------

const FORMAT_LABEL: Record<string, string> = { KNOCKOUT: "Knockout", LEAGUE: "League", POOL: "Groups + Knockout", MANUAL: "Manual" };

function TournamentCard({ game, fee, topRight, onPress, index }: { game: GameListItem; fee?: number | null; topRight: ReactNode; onPress: () => void; index?: number }) {
  const approved = game.tournament_teams.filter((t) => t.status === "APPROVED").length;
  const chip = "rounded-full bg-[rgba(11,11,20,0.72)] px-2.5 py-1 text-[11.5px] font-bold text-white";
  return (
    <CardLink onPress={onPress} index={index} className="overflow-hidden">
      <div className="relative h-[112px] shrink-0 overflow-hidden rounded-t-[19px] bg-surface-raised">
        {game.cover_url ? (
          <img src={game.cover_url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        ) : (
          <BrandCourtArt sport={game.sports?.name} />
        )}
        <div className="absolute inset-x-2.5 top-2.5 flex justify-between gap-2">
          {game.players_per_team ? <span className={chip}>{`${game.players_per_team}v${game.players_per_team}`}</span> : <span />}
          {game.tournament_format && FORMAT_LABEL[game.tournament_format] ? <span className={chip}>{FORMAT_LABEL[game.tournament_format]}</span> : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col px-3.5 pb-3 pt-2.5">
        <div className="flex items-end gap-3">
          <p className="min-w-0 flex-1 truncate text-[16px] font-extrabold leading-[22px] text-ink">{game.title}</p>
          <div className="shrink-0 text-right">
            <p className="text-[11px] leading-tight text-muted">Entry Fee</p>
            <p className="text-[16px] font-extrabold leading-[22px]" style={{ color: colors.warning }}>
              {fee && fee > 0 ? fee.toLocaleString("en-US") : "Free"}
            </p>
          </div>
        </div>
        <p className="mt-0.5 flex gap-1 text-[12px] text-muted">
          <span className="truncate">{game.venues?.name ?? game.custom_venue_name ?? "Location not added"}</span>
          <span className="shrink-0">· {game.game_date}</span>
        </p>
        <div className="mt-auto flex min-h-[38px] items-end justify-between gap-2 pt-2">
          <span className="rounded-full border border-border px-2.5 py-1 text-[11.5px] font-bold text-ink">
            {approved}/{game.number_of_teams ?? 0} teams
          </span>
          {topRight}
        </div>
      </div>
    </CardLink>
  );
}

// "2026-12-15" → "Tue 15 Dec 2026", from the date itself (no timezone shift).
function fullDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "—";
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).replace(",", "");
}

const CELL = "min-w-0 flex-1 truncate border-b border-border pb-1 text-center text-[11.5px] leading-[15px] text-ink";

function TeamSide({ team, fallbackName, onOpenSlot, disabled }: { team: GameListItem["tournament_teams"][number] | undefined; fallbackName: string; onOpenSlot: () => void; disabled?: boolean }) {
  const squad = team?.filled_by_squad ?? null;
  const name = squad?.name ?? team?.name ?? fallbackName;
  const picture = squad?.cover_url ?? squad?.icon_url;
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
      {squad ? (
        <TeamRatingWrap teamName={squad.group_type === "team" ? squad.name : null} sportName={squad.sports?.name} size={56}>
          {picture ? (
            <img src={picture} alt="" loading="lazy" className="h-14 w-14 rounded-full object-cover shadow-card" />
          ) : (
            <span className="block overflow-hidden rounded-full shadow-card">
              <BrandSquadTile id={squad.id} sport={squad.sports?.name} size={56} />
            </span>
          )}
        </TeamRatingWrap>
      ) : (
        <button
          type="button"
          disabled={disabled}
          aria-label={`${name}, open slot, add a team`}
          onClick={(e) => (e.stopPropagation(), onOpenSlot())}
          className="flex h-14 w-14 items-center justify-center rounded-full border-[1.5px] border-dashed border-border bg-app transition enabled:hover:border-primary disabled:opacity-60"
        >
          <Ionicon name="add" size={24} color={colors.muted} />
        </button>
      )}
      <p className="w-full truncate text-center text-[12px] font-bold text-ink">{name}</p>
    </div>
  );
}

function TeamVsGameCard({
  game,
  topRight,
  onPress,
  onPlus,
  plusDisabled,
  index,
}: {
  game: GameListItem;
  topRight: ReactNode;
  onPress: () => void;
  onPlus: () => void;
  plusDisabled?: boolean;
  index?: number;
}) {
  const teams = [...(game.tournament_teams ?? [])].filter((t) => t.status !== "REJECTED").sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  return (
    <CardLink onPress={onPress} index={index} className="justify-between gap-1.5 px-3.5 pb-2.5 pt-3">
      <div className="flex min-h-[30px] items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[15px] font-extrabold text-ink">{game.title}</p>
        {topRight}
      </div>
      <div className="flex gap-2">
        <TeamSide team={teams[0]} fallbackName="Team A" onOpenSlot={onPlus} disabled={plusDisabled} />
        <span className="flex h-14 items-center font-display text-[17px] font-black italic text-muted">VS</span>
        <TeamSide team={teams[1]} fallbackName="Team B" onOpenSlot={onPlus} disabled={plusDisabled} />
      </div>
      <p className={`${CELL} flex-none`}>{game.venues?.name ?? game.custom_venue_name ?? "Venue"}</p>
      <div className="flex gap-3">
        <span className={CELL}>{fullDate(game.game_date)}</span>
        <span className={CELL}>{slotTimeLabel(game.start_time) ?? "—"}</span>
      </div>
      <p className="truncate text-center text-[11.5px] leading-[15px] text-ink">
        {[game.players_per_team ? `${game.players_per_team} Players` : null, game.sports?.name].filter(Boolean).join(" - ") || " "}
      </p>
    </CardLink>
  );
}

export function GameListingCard({
  game,
  fee,
  currentUserId,
  onPress,
  onPlusPress,
  onJoinPress,
  onTeamJoinPress,
  index,
}: {
  game: GameListItem;
  fee?: number | null;
  currentUserId?: string;
  onPress: () => void;
  /** An open spot: the details page on its Join tab. */
  onPlusPress: () => void;
  onJoinPress: () => void;
  onTeamJoinPress: () => void;
  index?: number;
}) {
  const isTournament = game.game_type === "TOURNAMENT";
  const isTeamBased = game.number_of_teams != null;
  const joined = game.game_players.filter((p) => p.status === "JOINED");
  const hasJoined =
    !!currentUserId &&
    (isTeamBased
      ? game.tournament_teams.some((t) => t.status !== "REJECTED" && t.tournament_team_members.some((m) => m.user_id === currentUserId && m.status === "JOINED"))
      : joined.some((p) => p.user_id === currentUserId));
  const hasRequested = !isTeamBased && game.game_players.some((p) => p.user_id === currentUserId && p.status === "PENDING");
  // Only teams the host has approved count toward the roster.
  const approvedTeams = game.tournament_teams.filter((t) => t.status === "APPROVED").length;
  const isFull = game.status === "FULL" || (isTeamBased ? approvedTeams >= (game.number_of_teams ?? 0) : joined.length >= game.max_players);
  const isCompleted = isGameCompleted(game);
  const isMine = !!currentUserId && (game.creator_id === currentUserId || (game.co_host_ids ?? []).includes(currentUserId));

  const pill = isMine ? (
    <BrandPill label={isTournament ? "My Tournament" : "My Game"} kind="soft" />
  ) : isCompleted ? (
    <BrandPill label="Completed" kind="line" />
  ) : isFull && !hasJoined ? (
    <BrandPill label="Full" kind="mute" />
  ) : hasJoined ? (
    <BrandPill label="Joined" kind="soft" />
  ) : hasRequested ? (
    <BrandPill label="Requested" kind="line" />
  ) : usesTournamentJoinFlow(game) ? null : ( // whole teams join with "Add Team" on the Join tab
    <Action label={`Join ${game.title}`} onPress={isTeamBased ? onTeamJoinPress : onJoinPress}>
      <BrandPill label="Join" kind="pri" />
    </Action>
  );

  if (isTournament) return <TournamentCard game={game} fee={fee} topRight={pill} onPress={onPress} index={index} />;
  if (usesTournamentJoinFlow(game)) return <TeamVsGameCard game={game} topRight={pill} onPress={onPress} onPlus={onPlusPress} plusDisabled={isCompleted} index={index} />;
  return <SlotCard content={gameSlotContent(game, fee)} topRight={pill} onPress={onPress} onPlus={onPlusPress} plusDisabled={isCompleted} index={index} />;
}

// Join / pick-a-team actions behind the card's Join button. Render `modal`
// once on the page.
export function useGameCardActions() {
  const userId = useAuthStore((s) => s.session?.user.id);
  const qc = useQueryClient();
  const joinGame = useJoinGame();
  const [target, setTarget] = useState<GameListItem | null>(null);
  const requestToJoinTeam = useRequestToJoinTeam(target?.id ?? "");
  const size = target?.players_per_team ?? 0;
  const teams: JoinableTeam[] = (target?.tournament_teams ?? [])
    .filter((t) => t.status !== "REJECTED")
    .map((t) => ({ id: t.id, name: t.name, joinedCount: t.tournament_team_members.filter((m) => m.status === "JOINED").length, requiredSize: size }))
    .filter((t) => size <= 0 || t.joinedCount < size);
  const modal = (
    <SelectJoinTeamModal
      open={!!target}
      onClose={() => setTarget(null)}
      teams={teams}
      submitting={requestToJoinTeam.isPending}
      onSelect={(teamId) => {
        if (!userId || !target) return;
        requestToJoinTeam.mutate(
          { teamId, userId },
          {
            onSuccess: () => {
              setTarget(null);
              qc.invalidateQueries({ queryKey: ["games"] });
            },
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not join this team.")),
          }
        );
      }}
    />
  );
  // "Join" sends the request straight away, with no extra sheet.
  const join = (game: GameListItem) => {
    if (!userId || joinGame.isPending) return;
    joinGame.mutate({ gameId: game.id, userId, skillLevel: null, location: "" }, { onError: requestFailed });
  };
  return { join, teamJoin: setTarget, modal };
}

// --- Teams, clubs and training camps ---------------------------------------

export function SquadTileCard({
  squad,
  currentUserId,
  myGender,
  onPress,
  onJoin,
  onCancelRequest,
  onChallenge,
  challengePending = false,
  onCancelChallenge,
  index,
}: {
  squad: SquadListItem;
  currentUserId?: string;
  myGender?: string | null;
  onPress: () => void;
  onJoin: () => void;
  /** Withdraws the user's own pending join request. */
  onCancelRequest: () => void;
  /** Teams this user could challenge. */
  onChallenge?: () => void;
  challengePending?: boolean;
  onCancelChallenge?: () => void;
  index?: number;
}) {
  const isTeam = squad.group_type === "team";
  const active = squad.squad_members.filter((m) => m.status === "ACTIVE");
  // Owner-closed ("Block New Join Requests") is shown the same as full.
  const isClosed = (!!squad.max_players && active.length >= squad.max_players) || squad.join_requests_blocked;
  const hasJoined = !!currentUserId && (squad.squad_owner_id === currentUserId || active.some((m) => m.user_id === currentUserId));
  const hasRequested = squad.squad_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  const isGenderRestricted = squad.gender !== "mixed" && (!myGender || myGender !== squad.gender) && !hasRequested;
  const noun = isTeam ? "player" : "member";
  const count = `${active.length}${squad.max_players ? `/${squad.max_players}` : ""} ${noun}${active.length === 1 && !squad.max_players ? "" : "s"}`;

  const join = hasJoined ? (
    <BrandPill small label="Joined" kind="soft" />
  ) : hasSquadEnded(squad.start_date, squad.end_date, squad.end_time) ? (
    <BrandPill small label="Ended" kind="mute" />
  ) : isClosed ? (
    <BrandPill small label="Full" kind="mute" />
  ) : isGenderRestricted ? (
    <BrandPill small label={squad.gender === "male" ? "Male Only" : "Female Only"} kind="mute" />
  ) : hasRequested ? (
    <Action label={`Cancel request to join ${squad.name}`} onPress={onCancelRequest}>
      <BrandPill small label="Requested · Cancel" kind="line" />
    </Action>
  ) : (
    <Action label={`Join ${squad.name}`} onPress={onJoin}>
      <BrandPill small label="Join" kind="pri" />
    </Action>
  );
  const challenge = !isTeam || !onChallenge ? (
    <span />
  ) : challengePending ? (
    <Action label={`Cancel challenge to ${squad.name}`} onPress={() => onCancelChallenge?.()}>
      <BrandPill small label="Pending · Cancel" kind="line" />
    </Action>
  ) : (
    <Action label={`Challenge ${squad.name}`} onPress={onChallenge}>
      <BrandPill small label="Challenge" kind="outline" />
    </Action>
  );
  // Training camps show the type the owner typed in, cut at 18 characters.
  const campType = squad.group_type === "training_camp" ? squad.training_camp_type?.trim() : null;
  const kind = campType ? (campType.length > 18 ? `${campType.slice(0, 17).trimEnd()}…` : campType) : (squad.sports?.name ?? squad.custom_sport_name ?? "—");
  const picture = squad.cover_url ?? squad.icon_url;

  return (
    <CardLink onPress={onPress} index={index} className="px-3 pb-2.5 pt-3">
      <div className="flex flex-col items-center gap-1.5">
        <TeamRatingWrap teamName={isTeam ? squad.name : null} sportName={squad.sports?.name} size={60}>
          <span className="relative block h-[60px] w-[60px] overflow-hidden rounded-full bg-surface-raised shadow-card">
            {picture ? <img src={picture} alt="" loading="lazy" className="h-full w-full object-cover" /> : <BrandCourtArt sport={squad.sports?.name} />}
          </span>
        </TeamRatingWrap>
        <p className="w-full truncate text-center text-[14px] font-bold leading-[18px] text-ink">{squad.name}</p>
      </div>
      <p className={`${CELL} mt-1.5 flex-none ${squad.location ? "" : "opacity-70"}`}>{squad.location || "Location not added"}</p>
      <div className="mt-1.5 flex gap-3">
        <span className={CELL}>{count}</span>
        <span className={CELL}>{kind}</span>
      </div>
      <div className="mt-auto flex items-center justify-between gap-1.5 pt-2.5">
        {challenge}
        {join}
      </div>
    </CardLink>
  );
}

export function useSquadCardActions() {
  const userId = useAuthStore((s) => s.session?.user.id);
  const joinSquad = useJoinSquad();
  const leaveSquad = useLeaveSquad();
  const join = (squad: SquadListItem) => {
    if (!userId || joinSquad.isPending) return;
    joinSquad.mutate({ squadId: squad.id, userId, skillLevel: null, location: "" }, { onError: requestFailed });
  };
  const cancelRequest = (squad: SquadListItem) => {
    if (userId) confirmWithdraw(squad.name, () => leaveSquad.mutate({ squadId: squad.id, userId }, { onError: withdrawFailed }));
  };
  return { join, cancelRequest };
}

// --- Events ----------------------------------------------------------------

export function EventListingCard({
  event,
  fee,
  currentUserId,
  myGender,
  onPress,
  onJoin,
  onCancelRequest,
  index,
}: {
  event: EventListItem;
  fee?: number | null;
  currentUserId?: string;
  myGender?: string | null;
  onPress: () => void;
  onJoin: () => void;
  onCancelRequest: () => void;
  index?: number;
}) {
  const hasJoined = !!currentUserId && (event.event_owner_id === currentUserId || event.event_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE"));
  const hasRequested = event.event_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  const isGenderRestricted = event.gender !== "mixed" && (!myGender || myGender !== event.gender) && !hasRequested;
  const ended = hasEventEnded(event.event_date, event.end_date, event.end_time);
  const pill = ended ? (
    <BrandPill label="Ended" kind="mute" />
  ) : hasJoined ? (
    <BrandPill label="Joined" kind="soft" />
  ) : event.join_requests_blocked ? (
    <BrandPill label="Closed" kind="mute" />
  ) : isGenderRestricted ? (
    <BrandPill label={event.gender === "male" ? "Male Only" : "Female Only"} kind="mute" />
  ) : hasRequested ? (
    <Action label={`Cancel request to join ${event.name}`} onPress={onCancelRequest}>
      <BrandPill small label="Requested · Cancel" kind="line" />
    </Action>
  ) : (
    <Action label={`Join ${event.name}`} onPress={onJoin}>
      <BrandPill label="Join" kind="pri" />
    </Action>
  );
  // Events have no separate Join tab, so an open spot opens the details page.
  return <SlotCard content={eventSlotContent(event, fee)} topRight={pill} onPress={onPress} onPlus={onPress} plusDisabled={ended} index={index} />;
}

export function useEventCardActions() {
  const userId = useAuthStore((s) => s.session?.user.id);
  const joinEvent = useJoinEvent();
  const leaveEvent = useLeaveEvent();
  const join = (event: EventListItem) => {
    if (!userId || joinEvent.isPending) return;
    joinEvent.mutate({ eventId: event.id, userId, location: "" }, { onError: requestFailed });
  };
  const cancelRequest = (event: EventListItem) => {
    if (userId) confirmWithdraw(event.name, () => leaveEvent.mutate({ eventId: event.id, userId }, { onError: withdrawFailed }));
  };
  return { join, cancelRequest };
}
