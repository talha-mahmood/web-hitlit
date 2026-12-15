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
