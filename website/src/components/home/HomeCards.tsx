import { colors } from "@app/constants/theme";
import { getSportIcon } from "@app/lib/sportIcons";
import { getSportImage } from "@app/lib/sportImages";
import { formatDistanceKm } from "@app/lib/distance";
import { dayLabel, timeBadgeColor } from "@app/lib/badgeColors";
import { formatCardDateRange, formatCardTimeRange, teamFills, tournamentTeamCounts, type TeamFill } from "@app/lib/gameCardSummary";
import type { GameListItem } from "@app/lib/api/games";
import type { SquadListItem } from "@app/lib/api/squads";
import type { EventListItem } from "@app/lib/api/events";
import { imageUrl } from "@/lib/cn";
import { Ionicon, MCIcon } from "../icons/Icon";
import { AvatarStack } from "../ui/Avatar";
import { BrandEventTile, BrandGameTile, BrandPill, BrandSquadTile, BrandTileBanner, type PillKind } from "./BrandVisuals";
import SquareCardBody from "../ui/SquareCardBody";

// Ports of the app's HomeWideCards.tsx (HitLit 2.0 brandbook cards) — same
// data rules and labels.

// Website "Browse by sport" card: sport artwork on a soft tile with the full
// name below; lifts on hover. Selected: the brand sport tile — filled with
// the Blaze sunset, Obsidian label. `allSports` renders the "All sports"
// card (clears the filter).
export function SportFilterCard({ name, selected, onPress, allSports }: { name: string; selected: boolean; onPress: () => void; allSports?: boolean }) {
  const photo = allSports ? null : imageUrl(getSportImage(name));
  const { icon, bg, fg } = allSports ? { icon: "", bg: "", fg: "" } : getSportIcon(name);
  return (
    <button
      type="button"
      onClick={onPress}
      aria-pressed={selected}
      className={`group relative flex w-[108px] shrink-0 flex-col items-center rounded-card border px-2 pb-3 pt-3.5 text-center transition duration-200 sm:w-auto ${
        selected
          ? "border-transparent bg-brand shadow-[0_8px_20px_rgba(255,90,31,0.35)]"
          : "border-border bg-surface shadow-card hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_12px_24px_rgba(11,11,20,0.10)]"
      }`}
    >
      {selected && (
        <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-obsidian">
          <Ionicon name="checkmark" size={13} color="#FF7A45" />
        </span>
      )}
      <span className={`flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl transition-transform duration-200 group-hover:scale-105 ${selected ? "bg-white/25" : "bg-app"}`}>
        {allSports ? (
          <Ionicon name="apps" size={28} color={selected ? "#0B0B14" : colors.primary} />
        ) : photo ? (
          <img src={photo} alt="" className="h-full w-full object-contain p-1.5" />
        ) : (
          <span className="flex h-full w-full items-center justify-center" style={{ backgroundColor: bg }}>
            <MCIcon name={icon} size={30} color={fg} />
          </span>
        )}
      </span>
      <span className={`mt-2.5 line-clamp-2 text-[13px] leading-tight ${selected ? "font-sans-only font-extrabold text-obsidian" : "font-semibold text-ink"}`}>{name}</span>
    </button>
  );
}

// The app's HomeSportTile: square sport tile (surface, light border) with the
// name below; the selected one is filled with the Blaze sunset.
export function HomeSportTile({ name, selected, onPress, compact }: { name: string; selected: boolean; onPress: () => void; compact?: boolean }) {
  const photo = imageUrl(getSportImage(name));
  const { icon, bg, fg } = getSportIcon(name);
  return (
    <button type="button" onClick={onPress} aria-pressed={selected} className={`group flex shrink-0 flex-col items-center ${compact ? "w-[52px] sm:w-[60px]" : "w-[74px] sm:w-[84px]"}`}>
      <span
        className={`flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border transition ${photo ? "p-[7px]" : "p-2.5"} ${
          selected ? "border-transparent bg-brand shadow-[0_8px_12px_rgba(255,90,31,0.35)]" : "border-border bg-surface shadow-card group-hover:border-primary/40"
        }`}
      >
        {photo ? (
          <img src={photo} alt="" className="h-full w-full object-contain" />
        ) : (
          <span className="flex h-full w-full items-center justify-center rounded-full" style={{ backgroundColor: bg }}>
            <MCIcon name={icon} size={30} color={fg} />
          </span>
        )}
      </span>
      <span className={`mt-1.5 w-full truncate text-center text-xs ${selected ? "font-sans-only font-extrabold text-primary-dark" : "font-semibold text-ink-secondary"}`}>{name}</span>
    </button>
  );
}

const cardCls = "card press lift group w-full cursor-pointer p-3 text-left";
// Desktop (the Home grid): the card becomes a square tile.
const squareCls = "lg:aspect-square lg:overflow-hidden lg:p-0";

export function HomeSquadCard({
  squad,
  currentUserId,
  myGender,
  distanceLabel,
  onChallenge,
  challengePending = false,
  onCancelChallenge,
  onJoin,
  onPress,
}: {
  squad: SquadListItem;
  currentUserId?: string;
  myGender?: string | null;
  distanceLabel?: string;
  onChallenge?: () => void;
  challengePending?: boolean;
  // Takes back that pending challenge.
  onCancelChallenge?: () => void;
  // Sends the join request straight from the card (same as the Teams/Clubs
  // list's own Join) — turns the "Join" pill into a Blaze button.
  onJoin?: () => void;
  onPress: () => void;
}) {
  const active = squad.squad_members.filter((m) => m.status === "ACTIVE");
  const isFull = !!squad.max_players && active.length >= squad.max_players;
  const isClosedToJoins = isFull || squad.join_requests_blocked;
  const hasJoined = squad.squad_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE");
  const hasRequested = squad.squad_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  const isGenderRestricted =
    squad.gender !== "mixed" && (!myGender || myGender !== squad.gender) && !hasJoined && !hasRequested;

  const statusLabel = isClosedToJoins
    ? "Full"
    : isGenderRestricted
      ? squad.gender === "male"
        ? "Male Only"
        : "Female Only"
      : hasJoined
        ? "Joined"
        : hasRequested && onJoin
          ? "Requested"
          : "Join";
  const statusKind: PillKind = isClosedToJoins || isGenderRestricted || statusLabel === "Requested" ? "mute" : "soft";
  const canJoinFromCard = !!onJoin && statusLabel === "Join";

  const footerLeft = (
    <>
      {onChallenge && challengePending ? (
          // A pending challenge swaps the member photos for a small
          // "Pending" tag so it fits on one row with Cancel.
          <span className="flex min-w-0 items-center gap-1 text-[11.5px] font-bold text-primary-dark">
            <Ionicon name="time-outline" size={14} color={colors.primaryDark} />
            <span className="truncate">Pending</span>
          </span>
        ) : (
          <AvatarStack people={active.map((m) => ({ avatar: m.profiles?.avatar ?? null, name: m.profiles?.full_name ?? null }))} size={24} fit />
        )}
    </>
  );
  const footerRight = (
    <>
      {onChallenge && challengePending ? (
          onCancelChallenge ? (
            <button
              type="button"
              aria-label={`Cancel challenge to ${squad.name}`}
              onClick={(e) => (e.stopPropagation(), onCancelChallenge())}
              className="rounded-[10px] transition hover:brightness-95"
            >
              <BrandPill label="Cancel" kind="line" />
            </button>
          ) : (
            <BrandPill label="Pending" kind="line" />
          )
        ) : onChallenge ? (
          <button
            type="button"
            aria-label={`Challenge ${squad.name}`}
            onClick={(e) => (e.stopPropagation(), onChallenge())}
            className="rounded-[10px] transition hover:brightness-105 focus-visible:outline-offset-2"
          >
            <BrandPill label="Challenge" kind="pri" />
          </button>
        ) : canJoinFromCard ? (
          <button
            type="button"
            aria-label={`Join ${squad.name}`}
            onClick={(e) => (e.stopPropagation(), onJoin?.())}
            className="rounded-[10px] transition hover:brightness-105"
          >
            <BrandPill label="Join" kind="pri" />
          </button>
        ) : (
          <BrandPill label={statusLabel} kind={statusKind} />
        )}
    </>
  );
  const members = `${active.length}${squad.max_players ? `/${squad.max_players}` : ""} ${active.length === 1 && !squad.max_players ? "member" : "members"}`;

  // Phones/tablets: the app's compact card. Desktop grid: a square card —
  // artwork banner, name, members/distance and the same footer.
  return (
    <div role="link" tabIndex={0} onClick={onPress} onKeyDown={(e) => e.key === "Enter" && onPress()} className={`${cardCls} ${squareCls}`}>
      <div className="lg:hidden">
        <div className="flex items-center gap-2">
          <BrandSquadTile id={squad.id} sport={squad.sports?.name} imageUrl={squad.icon_url} size={38} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold text-ink">{squad.name}</p>
            <p className="mt-0.5 truncate text-[11px] text-muted">{members}</p>
          </div>
        </div>
        {distanceLabel && (
          <p className="mt-2 flex items-center gap-[5px] text-[11.5px] text-muted">
            <Ionicon name="navigate-outline" size={12} color={colors.primaryDark} />
            <span className="truncate">{distanceLabel} away</span>
          </p>
        )}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          {footerLeft}
          {footerRight}
        </div>
      </div>
      <div className="hidden h-full lg:block">
        <SquareCardBody
          compact
          banner={<BrandTileBanner kind="squad" id={squad.id} sport={squad.sports?.name} imageUrl={squad.icon_url} className="h-full w-full" />}
          chip={squad.sports?.name || undefined}
          topRight={distanceLabel ? <span className="flex h-6 items-center rounded-lg bg-brand px-2 font-display text-[14px] font-extrabold tracking-[0.03em] text-obsidian">{distanceLabel}</span> : undefined}
          title={squad.name}
          lines={[
            <>
              <Ionicon name="people-outline" size={13} color="currentColor" />
              <span className="truncate">{members}</span>
            </>,
          ]}
          footerLeft={footerLeft}
          footerRight={footerRight}
        />
      </div>
    </div>
  );
}

// Port of HomeEventCard ("Events near you").
export function HomeEventCard({
  event,
  currentUserId,
  myGender,
  onPress,
  onJoin,
}: {
  event: EventListItem;
  currentUserId?: string;
  myGender?: string | null;
  onPress: () => void;
  // Same inline join as the Events list — makes "Join" a Blaze button.
  onJoin?: () => void;
}) {
  const active = event.event_members.filter((m) => m.status === "ACTIVE");
  const isClosed = event.join_requests_blocked;
  const hasJoined = event.event_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE");
  const hasRequested = event.event_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  const isGenderRestricted = event.gender !== "mixed" && (!myGender || myGender !== event.gender) && !hasJoined && !hasRequested;
  const statusLabel = isClosed ? "Closed" : isGenderRestricted ? (event.gender === "male" ? "Male Only" : "Female Only") : hasJoined ? "Joined" : hasRequested && onJoin ? "Requested" : "Join";
  const statusKind: PillKind = isClosed || isGenderRestricted || statusLabel === "Requested" ? "mute" : "soft";
  const canJoinFromCard = !!onJoin && statusLabel === "Join";
  const people = active.map((m) => ({ avatar: m.profiles?.avatar ?? null, name: m.profiles?.full_name ?? null }));
  const action = (
    <>
      {canJoinFromCard ? (
          <button
            type="button"
            aria-label={`Join ${event.name}`}
            onClick={(e) => (e.stopPropagation(), onJoin?.())}
            className="rounded-[10px] transition hover:brightness-105"
          >
            <BrandPill label="Join" kind="pri" />
          </button>
        ) : (
          <BrandPill label={statusLabel} kind={statusKind} />
        )}
    </>
  );
  const members = `${active.length} member${active.length !== 1 ? "s" : ""}`;
  // Phones/tablets: the app's compact card. Desktop grid: a square card.
  return (
    <div role="link" tabIndex={0} onClick={onPress} onKeyDown={(e) => e.key === "Enter" && onPress()} className={`${cardCls} ${squareCls}`}>
      <div className="lg:hidden">
        <div className="flex items-center gap-2">
          <BrandEventTile id={event.id} imageUrl={event.icon_url} size={38} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold text-ink">{event.name}</p>
            <p className="mt-0.5 truncate text-[11px] text-muted">{members}</p>
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <AvatarStack people={people} size={24} fit />
          {action}
        </div>
      </div>
      <div className="hidden h-full lg:block">
        <SquareCardBody
          compact
          banner={<BrandTileBanner kind="event" id={event.id} imageUrl={event.icon_url} className="h-full w-full" />}
          title={event.name}
          lines={[
            <>
              <Ionicon name="people-outline" size={13} color="currentColor" />
              <span className="truncate">{members}</span>
            </>,
          ]}
          footerLeft={<AvatarStack people={people} size={24} fit />}
          footerRight={action}
        />
      </div>
    </div>
  );
}

// The card's count line: "2/4 teams" for a tournament, "4/11 vs 3/11" (each
// team's players) for a team-based game, "3/10 joined" for an older
// flat-list game.
export function CardCountText({
  game,
  joinedCount,
  tournamentCounts,
  fills,
}: {
  game: GameListItem;
  joinedCount: number;
  tournamentCounts: { joined: number; total: number } | null;
  fills: TeamFill[];
}) {
  const big = "font-sans-only text-[11.5px] font-extrabold text-ink";
  const cls = "min-w-0 truncate text-[11px] font-semibold text-muted";
  if (tournamentCounts)
    return (
      <span className={cls}>
        <span className={big}>
          {tournamentCounts.joined}/{tournamentCounts.total}
        </span>{" "}
        teams
      </span>
    );
  if (fills.length > 0)
    return (
      <span className={`${cls} whitespace-pre`}>
        {fills.map((f, i) => (
          <span key={f.id}>
            {i > 0 ? "  vs  " : ""}
            <span className={big}>
              {f.joined}/{f.size}
            </span>
          </span>
        ))}
      </span>
    );
  return (
    <span className={cls}>
      <span className={big}>
        {joinedCount}/{game.max_players}
      </span>{" "}
      joined
    </span>
  );
}

// Wide row card for games and tournaments: dark sport tile, title + day
// badge (a date range for a multi-day tournament), place, time range, the
// count line and a status pill — or a Blaze Join button for a game near you
// with room left that you're not in yet.
export function HomeGameRowCard({
  game,
  distanceKm,
  onPress,
  currentUserId,
  onJoin,
}: {
  game: GameListItem;
  distanceKm: number | null;
  onPress: () => void;
  currentUserId?: string;
  onJoin?: () => void;
}) {
  const isTournament = game.game_type === "TOURNAMENT";
  const isTeamBased = game.number_of_teams != null;
  const directPlayers = game.game_players.filter((p) => p.status === "JOINED");
  // A team-based game keeps its players on its teams — count both, each
  // person once (an app user by id, a host-added player by their row).
  const joined: { avatar: string | null; name: string | null }[] = [];
  const seen = new Set<string>();
  for (const p of directPlayers) {
    if (p.user_id) {
      if (seen.has(p.user_id)) continue;
      seen.add(p.user_id);
    }
    joined.push({ avatar: p.profiles?.avatar ?? null, name: p.profiles?.full_name ?? p.manual_name ?? null });
  }
  if (isTeamBased) {
    for (const team of game.tournament_teams ?? []) {
      if (team.status === "REJECTED") continue;
      for (const m of team.tournament_team_members ?? []) {
        if (m.status !== "JOINED" || m.deleted_at) continue;
        if (m.user_id) {
          if (seen.has(m.user_id)) continue;
          seen.add(m.user_id);
        }
        joined.push({ avatar: m.profiles?.avatar ?? null, name: m.profiles?.full_name ?? m.manual_name ?? null });
      }
    }
  }
  const badgeColor = timeBadgeColor(game.start_time);
  const placeName = game.venues?.name ?? game.custom_venue_name ?? "Location TBD";
  const isFull = game.status === "FULL" || (!isTeamBased && joined.length >= game.max_players);
  const tournamentCounts = isTournament ? tournamentTeamCounts(game) : null;
  const fills = isTeamBased && !isTournament ? teamFills(game) : [];
  const dateRange = isTournament ? formatCardDateRange(game.game_date, game.end_date) : null;
  const hasJoinedGame =
    !!currentUserId &&
    (directPlayers.some((p) => p.user_id === currentUserId) ||
      (game.tournament_teams ?? []).some(
        (t) => t.status !== "REJECTED" && (t.tournament_team_members ?? []).some((m) => m.user_id === currentUserId && m.status === "JOINED" && !m.deleted_at)
      ));
  const allTeamsFull = fills.length > 0 && fills.every((f) => f.size > 0 && f.joined >= f.size);
  const gameIsFull = isTeamBased ? game.status === "FULL" || allTeamsFull : isFull;
  const showJoinButton = !isTournament && !!onJoin && !hasJoinedGame && !gameIsFull;
  const pill: { label: string; kind: PillKind } =
    isTournament || !onJoin
      ? { label: isTeamBased ? "View Details" : isFull ? "Full" : "Join", kind: isTeamBased ? "soft" : isFull ? "mute" : "pri" }
      : hasJoinedGame
        ? { label: "Joined", kind: "soft" }
        : gameIsFull
          ? { label: "Full", kind: "mute" }
          : { label: "Join", kind: "pri" };

  const dayBadge = (
    <span className="flex h-5 shrink-0 items-center rounded-tag px-[7px] font-display text-[12px] font-extrabold tracking-[0.09em] text-white" style={{ backgroundColor: badgeColor }}>
      {dateRange ?? dayLabel(game.game_date)}
    </span>
  );
  const placeText = `${placeName}${distanceKm !== null ? ` · ${formatDistanceKm(distanceKm)}` : ""}`;
  const timeText = formatCardTimeRange(game.start_time, game.end_time);
  const countText = <CardCountText game={game} joinedCount={joined.length} tournamentCounts={tournamentCounts} fills={fills} />;
  const action = showJoinButton ? (
    <button type="button" aria-label={`Join ${game.title}`} onClick={(e) => (e.stopPropagation(), onJoin?.())} className="rounded-[10px] transition hover:brightness-105">
      <BrandPill label="Join" kind="pri" />
    </button>
  ) : (
    <BrandPill label={pill.label} kind={pill.kind} />
  );

  // Phones/tablets: the app's wide row card. Desktop grid: a square card like
  // the other Home sections — artwork banner with the day badge, title,
  // place and time, then the count and the action.
  return (
    <div role="link" tabIndex={0} onClick={onPress} onKeyDown={(e) => e.key === "Enter" && onPress()} className={`${cardCls} ${squareCls}`}>
      <div className="flex items-center gap-3 lg:hidden">
        <BrandGameTile id={game.id} sport={game.sports?.name} imageUrl={game.icon_url} size={62} />
        <div className="min-w-0 flex-1">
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
            {action}
          </div>
        </div>
      </div>
      <div className="hidden h-full lg:block">
        <SquareCardBody
          compact
          banner={<BrandTileBanner kind="game" id={game.id} sport={game.sports?.name} imageUrl={game.icon_url} className="h-full w-full" />}
          chip={game.sports?.name || undefined}
          topRight={dayBadge}
          title={game.title}
          lines={[
            <>
              <Ionicon name="location-outline" size={13} color="currentColor" />
              <span className="truncate">{placeText}</span>
            </>,
            <>
              <Ionicon name="time-outline" size={13} color="currentColor" />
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

// Card shown in place of a "near you" row when it has nothing to show: a
// regular card with an icon tile, the "nothing here yet" line and a hint.
export function NearbyEmptyRow({
  icon,
  label,
  hint = "Nothing here yet — check back soon or tap See all to explore more.",
}: {
  icon: string;
  label: string;
  hint?: string;
}) {
  return (
    <div className="card flex items-center gap-3 px-3.5 py-4">
      <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-2xl bg-primary-light">
        <Ionicon name={icon} size={22} color={colors.primaryDark} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="font-display line-clamp-2 block text-[17px] font-extrabold leading-tight text-ink">{label}</span>
        <span className="mt-0.5 line-clamp-2 block text-xs leading-4 text-muted">{hint}</span>
      </span>
    </div>
  );
}
