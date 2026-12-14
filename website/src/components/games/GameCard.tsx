import type { MouseEvent } from "react";
import { colors } from "@app/constants/theme";
import type { GameListItem } from "@app/lib/api/games";
import { timeBadgeColor } from "@app/lib/badgeColors";
import { teamFills } from "@app/lib/gameCardSummary";
import { CardCountText } from "../home/HomeCards";
import { Ionicon } from "../icons/Icon";
import { BrandGameTile, BrandPill, BrandTileBanner } from "../home/BrandVisuals";
import SquareCardBody from "../ui/SquareCardBody";

function fmtTime(t: string) {
  return new Date(`2000-01-01T${t}`).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
}

function cardDayLabel(dateStr: string): string {
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const same = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(date, today)) return "Today";
  if (same(date, tomorrow)) return "Tomorrow";
  return date.toLocaleDateString("en-PK", { month: "short", day: "numeric" });
}

function formatDateRange(gameDate: string, endDate: string): string {
  const [sy, sm, sd] = gameDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const fmt = (d: Date, withYear: boolean) => d.toLocaleDateString("en-PK", { month: "short", day: "numeric", year: withYear ? "numeric" : undefined });
  return `${fmt(new Date(sy, sm - 1, sd), sy !== ey)} - ${fmt(new Date(ey, em - 1, ed), true)}`;
}

// Port of GamesListScreen's GameCard (HitLit 2.0 brandbook row card, same
// as Home): sport tile · title + day badge · venue · time · people + the
// Join / Joined / Requested / Full / My Game / Completed pill.
export default function GameCard({
  game,
  onPress,
  onJoinPress,
  onTeamJoinPress,
  currentUserId,
  index = 0,
}: {
  game: GameListItem;
  onPress: () => void;
  onJoinPress: () => void;
  onTeamJoinPress: () => void;
  currentUserId?: string;
  index?: number;
}) {
  const isTournament = game.game_type === "TOURNAMENT";
  const isTeamBased = game.number_of_teams != null;
  const joined = game.game_players.filter((p) => p.status === "JOINED");
  const hasJoinedTeam =
    isTeamBased &&
    !!currentUserId &&
    game.tournament_teams.some((t) => t.status !== "REJECTED" && t.tournament_team_members.some((m) => m.user_id === currentUserId && m.status === "JOINED"));
  const hasJoined = isTeamBased ? hasJoinedTeam : game.game_players.some((p) => p.user_id === currentUserId && p.status === "JOINED");
  const hasRequested = !isTeamBased && game.game_players.some((p) => p.user_id === currentUserId && p.status === "PENDING");
  const approvedTeams = game.tournament_teams.filter((t) => t.status === "APPROVED");
  const requiredTeams = game.number_of_teams ?? 0;
  const spotsLeft = game.max_players - joined.length;
  const teamsLeft = requiredTeams - approvedTeams.length;
  const isFull = game.status === "FULL" || (isTeamBased ? teamsLeft <= 0 : spotsLeft <= 0);
  const isCompleted = game.status === "COMPLETED";
  const isMyGame = game.creator_id === currentUserId || (!!currentUserId && (game.co_host_ids ?? []).includes(currentUserId));
  const multiDay = isTournament && !!game.end_date && game.end_date !== game.game_date;
  const badgeColor = timeBadgeColor(game.start_time);
  const sportName = game.sports?.name ?? "";

  const stop = (fn: () => void) => (e: MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  const dayBadge = (
    <span className="flex h-5 shrink-0 items-center truncate rounded-tag px-[7px] font-display text-[12px] font-extrabold tracking-[0.09em] text-white" style={{ backgroundColor: badgeColor }}>
      {multiDay ? formatDateRange(game.game_date, game.end_date!) : cardDayLabel(game.game_date)}
    </span>
  );
  const placeText = game.venues ? `${game.venues.name}${game.venues.city ? ` · ${game.venues.city}` : ""}` : (game.custom_venue_name ?? "Location not set");
  const timeText = `${fmtTime(game.start_time)} - ${fmtTime(game.end_time)}`;
  const countText = (
    <CardCountText
      game={game}
      joinedCount={joined.length}
      tournamentCounts={isTournament ? { joined: approvedTeams.length, total: requiredTeams } : null}
      fills={isTeamBased && !isTournament ? teamFills(game) : []}
    />
  );
  const action = isMyGame ? (
    <BrandPill label={isTournament ? "My Tournament" : "My Game"} kind="soft" />
  ) : isCompleted ? (
    <BrandPill label="Completed" kind="line" />
  ) : isFull && !hasJoined ? (
    <BrandPill label="Full" kind="mute" />
  ) : (
    <button
      type="button"
      onClick={stop(isTeamBased ? (hasJoined ? onPress : onTeamJoinPress) : onJoinPress)}
      className="rounded-[10px] transition active:scale-95"
    >
      {hasJoined ? <BrandPill label="Joined" kind="soft" /> : hasRequested ? <BrandPill label="Requested" kind="line" /> : <BrandPill label="Join" kind="pri" />}
    </button>
  );

  // Phones: the app's compact row. Tablets and up: a square web card —
  // artwork banner with the day badge, title, place and time, then the
  // count and the action.
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onPress}
      onKeyDown={(e) => e.key === "Enter" && onPress()}
      className="group press lift flex h-full animate-fadeUp cursor-pointer flex-col rounded-card border border-border bg-surface p-3 shadow-card md:aspect-square md:h-auto md:overflow-hidden md:rounded-[22px] md:p-0"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      <div className="flex items-center gap-3 md:hidden">
        <BrandGameTile id={game.id} sport={sportName} imageUrl={game.icon_url} size={62} />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-1.5">
            <p className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-ink">{game.title}</p>
            {dayBadge}
          </div>
          <p className="mt-[3px] flex items-center gap-[5px] text-[11.5px] text-muted">
            <Ionicon name="location-outline" size={12} color={colors.muted} />
            <span className="truncate">{placeText}</span>
          </p>
          <p className="mt-[3px] flex items-center gap-[5px] text-[11.5px] text-muted">
            <Ionicon name="time-outline" size={12} color={colors.muted} />
            <span className="truncate">{timeText}</span>
          </p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">{countText}</div>
            <div className="shrink-0">{action}</div>
          </div>
        </div>
      </div>
      <div className="hidden h-full md:block">
        <SquareCardBody
          compact
          banner={<BrandTileBanner kind="game" id={game.id} sport={sportName} imageUrl={game.icon_url} className="h-full w-full" />}
          chip={[sportName, isTournament ? "Tournament" : null].filter(Boolean).join(" · ") || undefined}
          topRight={dayBadge}
          title={game.title}
          lines={[
            <>
              <Ionicon name="location-outline" size={14} color="currentColor" />
              <span className="truncate">{placeText}</span>
            </>,
            <>
              <Ionicon name="time-outline" size={14} color="currentColor" />
              <span className="truncate">{timeText}</span>
            </>,
          ]}
          footerLeft={countText}
          footerRight={action}
        />
      </div>
    </div>
  );
}
