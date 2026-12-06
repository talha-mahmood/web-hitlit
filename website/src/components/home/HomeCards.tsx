import { colors } from "@app/constants/theme";
import { getSportIcon } from "@app/lib/sportIcons";
import { getSportImage } from "@app/lib/sportImages";
import { formatDistanceKm } from "@app/lib/distance";
import { dayLabel, timeBadgeColor } from "@app/lib/badgeColors";
import type { GameListItem } from "@app/lib/api/games";
import type { SquadListItem } from "@app/lib/api/squads";
import type { EventListItem } from "@app/lib/api/events";
import { imageUrl } from "@/lib/cn";
import { Ionicon, MCIcon } from "../icons/Icon";
import { AvatarStack } from "../ui/Avatar";
import { BrandEventTile, BrandGameTile, BrandPill, BrandSquadTile, type PillKind } from "./BrandVisuals";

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

const cardCls = "card press lift w-full cursor-pointer p-3 text-left";

export function HomeSquadCard({
  squad,
  currentUserId,
  myGender,
  distanceLabel,
  onChallenge,
  challengePending = false,
  onPress,
}: {
  squad: SquadListItem;
  currentUserId?: string;
  myGender?: string | null;
  distanceLabel?: string;
  onChallenge?: () => void;
  challengePending?: boolean;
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
        : "Join";
  const statusKind: PillKind = isClosedToJoins || isGenderRestricted ? "mute" : "soft";

  return (
    <div role="link" tabIndex={0} onClick={onPress} onKeyDown={(e) => e.key === "Enter" && onPress()} className={cardCls}>
      <div className="flex items-center gap-2">
        <BrandSquadTile id={squad.id} sport={squad.sports?.name} imageUrl={squad.icon_url} size={38} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold text-ink">{squad.name}</p>
          <p className="mt-0.5 truncate text-[11px] text-muted">
            {active.length}
            {squad.max_players ? `/${squad.max_players}` : ""} members
          </p>
        </div>
      </div>
      {distanceLabel && (
        <p className="mt-2 flex items-center gap-[5px] text-[11.5px] text-muted">
          <Ionicon name="navigate-outline" size={12} color={colors.primaryDark} />
          <span className="truncate">{distanceLabel} away</span>
        </p>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <AvatarStack people={active.map((m) => ({ avatar: m.profiles?.avatar ?? null, name: m.profiles?.full_name ?? null }))} size={24} />
        {onChallenge && challengePending ? (
          <BrandPill label="Pending" kind="line" />
        ) : onChallenge ? (
          <button
            type="button"
            aria-label={`Challenge ${squad.name}`}
            onClick={(e) => (e.stopPropagation(), onChallenge())}
            className="rounded-[10px] transition hover:brightness-105 focus-visible:outline-offset-2"
          >
            <BrandPill label="Challenge" kind="pri" />
          </button>
        ) : (
          <BrandPill label={statusLabel} kind={statusKind} />
        )}
      </div>
    </div>
  );
}

// Port of HomeEventCard ("Events near you").
export function HomeEventCard({ event, currentUserId, myGender, onPress }: { event: EventListItem; currentUserId?: string; myGender?: string | null; onPress: () => void }) {
  const active = event.event_members.filter((m) => m.status === "ACTIVE");
  const isClosed = event.join_requests_blocked;
  const hasJoined = event.event_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE");
  const hasRequested = event.event_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  const isGenderRestricted = event.gender !== "mixed" && (!myGender || myGender !== event.gender) && !hasJoined && !hasRequested;
  const statusLabel = isClosed ? "Closed" : isGenderRestricted ? (event.gender === "male" ? "Male Only" : "Female Only") : hasJoined ? "Joined" : "Join";
  const statusKind: PillKind = isClosed || isGenderRestricted ? "mute" : "soft";
  return (
    <button type="button" onClick={onPress} className={cardCls}>
      <div className="flex items-center gap-2">
        <BrandEventTile id={event.id} imageUrl={event.icon_url} size={38} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold text-ink">{event.name}</p>
          <p className="mt-0.5 truncate text-[11px] text-muted">
            {active.length} member{active.length !== 1 ? "s" : ""}
          </p>
        </div>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <AvatarStack people={active.map((m) => ({ avatar: m.profiles?.avatar ?? null, name: m.profiles?.full_name ?? null }))} size={24} />
        <BrandPill label={statusLabel} kind={statusKind} />
      </div>
    </button>
  );
}

function formatTime(startTime: string): string {
  return new Date(`2000-01-01T${startTime}`).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
}

// Wide row card for games and tournaments: dark sport tile, title + day
// badge, place, time, joined avatars with a scoreboard count, status pill.
export function HomeGameRowCard({ game, distanceKm, onPress }: { game: GameListItem; distanceKm: number | null; onPress: () => void }) {
  const isTeamBased = game.number_of_teams != null;
  const joined = game.game_players.filter((p) => p.status === "JOINED");
  const badgeColor = timeBadgeColor(game.start_time);
  const placeName = game.venues?.name ?? game.custom_venue_name ?? "Location TBD";
  const isFull = game.status === "FULL" || (!isTeamBased && joined.length >= game.max_players);

  return (
    <button type="button" onClick={onPress} className="card press lift flex w-full items-center gap-3 p-3 text-left">
      <BrandGameTile id={game.id} sport={game.sports?.name} imageUrl={game.icon_url} size={62} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-ink">{game.title}</p>
          <span className="flex h-5 shrink-0 items-center rounded-tag px-[7px] font-display text-[12px] font-extrabold tracking-[0.09em] text-white" style={{ backgroundColor: badgeColor }}>
            {dayLabel(game.game_date)}
          </span>
        </div>
        <p className="mt-[3px] flex items-center gap-[5px] text-[11.5px] text-muted">
          <Ionicon name="location-outline" size={12} color={colors.muted} />
          <span className="truncate">
            {placeName}
            {distanceKm !== null ? ` · ${formatDistanceKm(distanceKm)}` : ""}
          </span>
        </p>
        <p className="mt-[3px] flex items-center gap-[5px] text-[11.5px] text-muted">
          <Ionicon name="time-outline" size={12} color={colors.muted} />
          {formatTime(game.start_time)}
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <AvatarStack people={joined.map((p) => ({ avatar: p.profiles?.avatar ?? null, name: p.profiles?.full_name ?? null }))} size={24} />
            <span className="truncate text-[11px] font-semibold text-muted">
              <span className="font-display text-[17px] font-extrabold text-ink">
                {joined.length}
                {!isTeamBased ? `/${game.max_players}` : ""}
              </span>{" "}
              joined
            </span>
          </div>
          <BrandPill label={isTeamBased ? "View Details" : isFull ? "Full" : "Join"} kind={isTeamBased ? "soft" : isFull ? "mute" : "pri"} />
        </div>
      </div>
    </button>
  );
}

export function NearbyEmptyRow({ icon, label }: { icon: string; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-border bg-surface py-[22px]">
      <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-surface-overlay">
        <Ionicon name={icon} size={20} color={colors.muted} />
      </span>
      <p className="text-center text-xs font-medium text-muted">{label}</p>
    </div>
  );
}
