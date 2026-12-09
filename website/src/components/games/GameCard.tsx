import type { MouseEvent } from "react";
import { colors } from "@app/constants/theme";
import type { GameListItem } from "@app/lib/api/games";
import { timeBadgeColor } from "@app/lib/badgeColors";
import { teamFills } from "@app/lib/gameCardSummary";
import { CardCountText } from "../home/HomeCards";
import { Ionicon } from "../icons/Icon";
import { BrandGameTile, BrandPill } from "../home/BrandVisuals";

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

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onPress}
      onKeyDown={(e) => e.key === "Enter" && onPress()}
      className="press lift flex h-full animate-fadeUp cursor-pointer items-center gap-3 rounded-card border border-border bg-surface p-3 shadow-card md:items-start md:gap-4 md:rounded-[22px] md:p-5"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      <span className="md:hidden"><BrandGameTile id={game.id} sport={sportName} imageUrl={game.icon_url} size={62} /></span>
      <span className="hidden md:block"><BrandGameTile id={game.id} sport={sportName} imageUrl={game.icon_url} size={76} /></span>
      <div className="flex min-w-0 flex-1 flex-col self-stretch">
        <div className="flex items-center gap-1.5">
          <p className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-ink md:text-[19px] md:font-black">{game.title}</p>
          <span className="flex h-5 shrink-0 items-center truncate rounded-tag px-[7px] font-display text-[12px] font-extrabold tracking-[0.09em] text-white" style={{ backgroundColor: badgeColor }}>
            {multiDay ? formatDateRange(game.game_date, game.end_date!) : cardDayLabel(game.game_date)}
          </span>
        </div>
        <p className="mt-[3px] flex items-center gap-[5px] text-[11.5px] text-muted md:mt-2 md:text-[13px]">
          <Ionicon name="location-outline" size={12} color={colors.muted} />
          <span className="truncate">{game.venues ? `${game.venues.name}${game.venues.city ? ` · ${game.venues.city}` : ""}` : (game.custom_venue_name ?? "Location not set")}</span>
        </p>
        <p className="mt-[3px] flex items-center gap-[5px] text-[11.5px] text-muted md:mt-1 md:text-[13px]">
          <Ionicon name="time-outline" size={12} color={colors.muted} />
          <span className="truncate">
            {fmtTime(game.start_time)} - {fmtTime(game.end_time)}
          </span>
        </p>
        <div aria-hidden className="hidden min-h-[14px] flex-1 md:block" />
        <div className="mt-2 flex items-center justify-between gap-2 md:mt-0 md:border-t md:border-border md:pt-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <CardCountText
              game={game}
              joinedCount={joined.length}
              tournamentCounts={isTournament ? { joined: approvedTeams.length, total: requiredTeams } : null}
              fills={isTeamBased && !isTournament ? teamFills(game) : []}
            />
          </div>
          <div className="shrink-0">
            {isMyGame ? (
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
