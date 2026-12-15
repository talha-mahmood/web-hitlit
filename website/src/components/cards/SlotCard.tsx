import { useEffect, useRef, useState, type ReactNode } from "react";
import { colors } from "@app/constants/theme";
import type { GameListItem } from "@app/lib/api/games";
import type { EventListItem } from "@app/lib/api/events";
import { Ionicon } from "../icons/Icon";
import { PlayerRatingWrap } from "../ui/RatingBadge";

// Port of the app's SlotCard, used for games and events: name, date · time,
// location, a row of people with "+ Open" circles for the free spots, then
// the price (or count) and the duration. Tapping the card opens the details;
// tapping an open spot or "+N" opens its Join tab. On the web the row always
// shows as many circles as fit the card, with no sideways scrolling.
export type SlotPerson = { key: string; name: string | null; avatar: string | null; userId?: string | null };
// fillOpen: an entity with no limit fills the empty part of the row with
// plain "+ Open" circles.
export type SlotGroup = { people: SlotPerson[]; capacity: number | null; fillOpen?: boolean };

const AVATAR = 36;
const SLOT_WIDTH = 46;

export const initials = (name: string | null) =>
  (name ?? "?")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

function PersonCircle({ person }: { person: SlotPerson }) {
  return (
    <span className="flex shrink-0 flex-col items-center" style={{ width: SLOT_WIDTH }} title={person.name ?? "Player"}>
      <PlayerRatingWrap userId={person.userId} size={AVATAR}>
        {person.avatar ? (
          <img src={person.avatar} alt="" loading="lazy" className="h-9 w-9 rounded-full bg-border object-cover" />
        ) : (
          <span className="flex h-9 w-9 items-center justify-center font-sans-only rounded-full bg-primary-light text-[12.5px] font-extrabold text-primary-dark">{initials(person.name)}</span>
        )}
      </PlayerRatingWrap>
      <span className="mt-1 w-full truncate text-center text-[11px] text-ink">{(person.name ?? "Player").trim().split(/\s+/)[0]}</span>
    </span>
  );
}

function PlusCircle({ more, label, onPress, disabled }: { more?: number; label: string; onPress?: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled || !onPress}
      aria-label={more ? `${more} more, open the Join tab` : "Join an open spot"}
      onClick={(e) => (e.stopPropagation(), onPress?.())}
      className="group/slot flex shrink-0 flex-col items-center text-muted"
      style={{ width: SLOT_WIDTH }}
    >
      {more ? (
        <span className="flex h-9 w-9 items-center justify-center rounded-full font-sans-only bg-surface-raised text-xs font-extrabold text-ink">+{more}</span>
      ) : (
        <span className={`flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-muted transition ${disabled ? "opacity-50" : "group-hover/slot:border-primary"}`}>
          <Ionicon name="add" size={17} color={colors.muted} />
        </span>
      )}
      <span className="mt-1 text-[11px]">{label}</span>
    </button>
  );
}

function GroupSlots({ group, visible, onPlus, plusDisabled }: { group: SlotGroup; visible: number; onPlus?: () => void; plusDisabled?: boolean }) {
  const count = group.people.length;
  const left = group.capacity != null ? Math.max(0, group.capacity - count) : null;
  const items: ReactNode[] = [];
  const open = (n: number) => {
    for (let i = 0; i < n; i++) items.push(<PlusCircle key={`open-${i}`} label="Open" onPress={onPlus} disabled={plusDisabled} />);
  };
  const people = (n: number) => group.people.slice(0, n).forEach((p) => items.push(<PersonCircle key={p.key} person={p} />));
  if (group.fillOpen) {
    const overflow = count > 0 && count >= visible;
    const shown = Math.min(count, overflow ? visible - 1 : visible);
    people(shown);
    if (overflow) items.push(<PlusCircle key="more" more={count - shown} label="More" onPress={onPlus} />);
    else open(Math.min(visible - shown, left ?? Infinity));
  } else {
    const spots = left ?? 0;
    const overflow = count + spots > visible;
    const room = overflow ? visible - 1 : visible;
    const shown = Math.min(count, room);
    people(shown);
    const openShown = Math.min(spots, room - shown);
    open(openShown);
    if (overflow) {
      const hiddenPeople = count - shown;
      const hiddenOpen = spots - openShown;
      items.push(<PlusCircle key="more" more={hiddenPeople + hiddenOpen} label={hiddenOpen > 0 && hiddenPeople === 0 ? "Open" : "More"} onPress={onPlus} />);
    }
  }
  return <span className="flex gap-0.5">{items}</span>;
}

export type SlotContent = {
  header: string;
  subtitle: string;
  location: string | null;
  groups: SlotGroup[];
  footer: { value: string; unit?: string } | null;
  duration: string | null;
};

/** The card shell every listing card shares: whole-card link, lift on hover. */
export const CARD_SHELL = "group lift flex h-full w-full cursor-pointer flex-col rounded-[20px] border border-border bg-surface text-left shadow-card";
export function CardLink({ onPress, className = "", index, children }: { onPress: () => void; className?: string; index?: number; children: ReactNode }) {
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onPress}
      onKeyDown={(e) => e.target === e.currentTarget && e.key === "Enter" && onPress()}
      className={`${CARD_SHELL} ${index == null ? "" : "animate-fadeUp"} ${className}`}
      style={index == null ? undefined : { animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      {children}
    </div>
  );
}

export default function SlotCard({
  content,
  topRight,
  onPress,
  onPlus,
  plusDisabled,
  index,
}: {
  content: SlotContent;
  topRight?: ReactNode;
  onPress: () => void;
  onPlus?: () => void;
  plusDisabled?: boolean;
  index?: number;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [rowWidth, setRowWidth] = useState(0);
  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const measure = () => setRowWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const groups = content.groups.filter((g) => g.people.length > 0 || (g.capacity ?? 0) > 0 || (g.fillOpen && g.capacity == null));
  const dividers = Math.max(0, groups.length - 1) * 13;
  const fit = Math.floor((rowWidth - dividers + 2) / (SLOT_WIDTH + 2));
  const perGroup = Math.max(1, Math.min(9, Math.floor(fit / Math.max(1, groups.length))));

  return (
    <CardLink onPress={onPress} index={index} className="px-3.5 pb-2.5 pt-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-extrabold leading-[21px] text-ink" title={content.header}>
            {content.header}
          </p>
          <p className="mt-0.5 truncate text-[12px] leading-[17px] text-ink">{content.subtitle || " "}</p>
        </div>
        <div className="shrink-0">{topRight}</div>
      </div>
      <p className={`mt-1.5 flex items-center gap-1 text-[12px] text-muted ${content.location ? "" : "opacity-70"}`}>
        <Ionicon name="location-outline" size={14} color="currentColor" />
        <span className="truncate">{content.location || "Location not added"}</span>
      </p>
      <div ref={rowRef} className="mt-3 flex h-[56px] items-start overflow-hidden">
        {rowWidth === 0 ? null : groups.length ? (
          groups.map((g, i) => (
            <span key={i} className="flex items-start">
              {i > 0 ? <span className="mx-1.5 h-9 w-px bg-border" /> : null}
              <GroupSlots group={g} visible={perGroup} onPlus={onPlus} plusDisabled={plusDisabled} />
            </span>
          ))
        ) : (
          <span className="flex h-9 items-center gap-2 text-[12.5px] text-muted">
            <Ionicon name="people-outline" size={17} color="currentColor" />
            No one has joined yet
          </span>
        )}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-2 text-[12px] text-muted">
        <span className="min-w-0 truncate">
          <b className="font-sans-only font-extrabold text-ink">{content.footer?.value}</b> {content.footer?.unit}
        </span>
        {content.duration ? (
          <span className="flex shrink-0 items-center gap-1">
            <Ionicon name="time-outline" size={13} color="currentColor" />
            {content.duration}
          </span>
        ) : null}
      </div>
    </CardLink>
  );
}

// --- Builders: list item → card content -----------------------------------

const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function slotDateLabel(isoDate: string | null | undefined): string | null {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return `${DAYS[new Date(y, m - 1, d).getDay()]} ${String(d).padStart(2, "0")} ${MONTHS[m - 1]}`;
}

export function slotTimeLabel(time: string | null | undefined): string | null {
  if (!time) return null;
  const [h, min] = time.split(":").map(Number);
  if (Number.isNaN(h)) return null;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(min || 0).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

function slotDurationLabel(start: string | null | undefined, end: string | null | undefined, startDate?: string | null, endDate?: string | null): string | null {
  if (startDate && endDate && endDate > startDate) {
    return `${Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86_400_000) + 1} days`;
  }
  if (!start || !end) return null;
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + (m || 0);
  };
  let diff = toMin(end) - toMin(start);
  if (diff <= 0) diff += 24 * 60;
  return diff % 60 === 0 && diff >= 120 ? `${diff / 60} hr` : `${diff} min`;
}

const rs = (n: number) => `Rs. ${Math.round(n).toLocaleString("en-US")}`;

/** Regular games (tournaments and "as a Team" games have their own cards). */
export function gameSlotContent(game: GameListItem, fee?: number | null): SlotContent {
  const price = fee && fee > 0 ? { value: rs(fee), unit: "/player" } : null;
  let groups: SlotGroup[];
  let footer: SlotContent["footer"];
  if (game.number_of_teams != null) {
    const size = game.players_per_team ?? null;
    groups = [...(game.tournament_teams ?? [])]
      .filter((t) => t.status !== "REJECTED")
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((t) => ({
        people: (t.tournament_team_members ?? [])
          .filter((m) => m.status === "JOINED" && !m.deleted_at)
          .map((m, i) => ({
            key: `${t.id}-${m.user_id ?? m.manual_name ?? i}`,
            name: m.profiles?.full_name ?? m.manual_name ?? null,
            avatar: m.profiles?.avatar ?? null,
            userId: m.user_id ?? null,
          })),
        capacity: size,
      }));
    // Each team's own count: "1/10 vs 3/10".
    footer = price ?? { value: groups.map((g) => `${g.people.length}/${size ?? "–"}`).join(" vs ") || "0", unit: groups.length ? undefined : "players" };
  } else {
    const players = game.game_players.filter((p) => p.status === "JOINED");
    groups = [
      {
        people: players.map((p) => ({ key: p.id, name: p.profiles?.full_name ?? p.manual_name ?? null, avatar: p.profiles?.avatar ?? null, userId: p.user_id ?? null })),
        capacity: game.max_players,
      },
    ];
    footer = price ?? { value: `${players.length}/${game.max_players}`, unit: "players" };
  }
  return {
    header: [game.title, game.sports?.name].filter(Boolean).join(" · "),
    subtitle: [slotDateLabel(game.game_date), slotTimeLabel(game.start_time)].filter(Boolean).join(" · "),
    location: game.venues ? `${game.venues.name}${game.venues.city ? `, ${game.venues.city}` : ""}` : (game.custom_venue_name ?? null),
    groups,
    footer,
    duration: slotDurationLabel(game.start_time, game.end_time),
  };
}

export function eventSlotContent(event: EventListItem, fee?: number | null): SlotContent {
  const members = event.event_members.filter((m) => m.status === "ACTIVE");
  return {
    header: [event.name, event.event_type].filter(Boolean).join(" · "),
    subtitle: [slotDateLabel(event.event_date), slotTimeLabel(event.start_time)].filter(Boolean).join(" · "),
    location: event.location ?? null,
    groups: [
      {
        people: members.map((m) => ({ key: m.id, name: m.profiles?.full_name ?? null, avatar: m.profiles?.avatar ?? null, userId: m.user_id ?? null })),
        capacity: null,
        fillOpen: true,
      },
    ],
    footer: fee && fee > 0 ? { value: rs(fee), unit: "/player" } : { value: `${members.length}`, unit: "going" },
    duration: slotDurationLabel(event.start_time, event.end_time, event.event_date, event.end_date),
  };
}
