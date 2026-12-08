import { useState, type ReactNode } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Image from "./images/OptimizedImage";
import Bouncy from "./Bouncy";
import { colors, cardShadow } from "../constants/theme";
import type { GameListItem } from "../lib/api/games";
import type { SquadListItem } from "../lib/api/squads";
import type { EventListItem } from "../lib/api/events";
import { PlayerRatingWrap } from "./RatingBadge";

// The listing card used for games, tournaments, teams, clubs, training camps
// and events (Home's "near you" rows and every listing page): a bold
// date/time (or name) header, the location, a row of people — avatars of
// who's in, "+ Open" circles for the spots still free, split by a divider
// between the two sides of a team game — and a footer with the price (or
// count) and the duration.
//
// Tapping the card opens the details page (Home tab); tapping a "+ Open"
// spot or the final "+N" circle opens the details page on its Join tab
// (onPlus) — separate tap targets, so neither triggers the other.
//
// Every card keeps the same rows (title, subtitle, location, people, footer)
// even when some data is missing — a placeholder keeps the row's height — so
// cards in one section are always the same size.

export type SlotPerson = { key: string; name: string | null; avatar: string | null; userId?: string | null };
// fillOpen (teams, clubs, training camps, events): the empty part of the
// row is filled with plain "+ Open" circles, up to nine circles in all (or
// the spots actually left, when there's a limit) — never a "+N" circle for
// open spots.
export type SlotGroup = { people: SlotPerson[]; capacity: number | null; fillOpen?: boolean };

const AVATAR = 42;
// Each person/slot column; wide enough for a whole first name.
const SLOT_WIDTH = 62;
// At most nine circles per card; past that the last one is "+N".
const MAX_VISIBLE = 9;
const PEOPLE_ROW_HEIGHT = AVATAR + 24;
// Title (24) + gap (3) + subtitle (19).
const HEADER_HEIGHT = 46;
const LOCATION_ROW_HEIGHT = 20;
// Footer content row: the members/price and duration text.
const FOOTER_ROW_HEIGHT = 18;
const FOOTER_TEXT_SIZE = 12.5;
// The card's full, fixed height (borders + padding + every row) — Home's
// "No … near you yet" placeholder uses it to be exactly the same size.
export const SLOT_CARD_HEIGHT =
  2 + 16 + HEADER_HEIGHT + (8 + LOCATION_ROW_HEIGHT) + (14 + PEOPLE_ROW_HEIGHT) + (8 + FOOTER_ROW_HEIGHT + 9) + 10;
// Half-width card (Home's Teams / Clubs / Training camps / Events rows): the
// buttons move from the top-right into their own row under the footer.
const COMPACT_ACTION_ROW_HEIGHT = 26;
// Full (non-compact) card content height: header + location + people row +
// footer, with their gaps — shared so other game cards (TeamVsGameCard)
// come out exactly the same size.
export const SLOT_CARD_CONTENT_HEIGHT = HEADER_HEIGHT + 8 + LOCATION_ROW_HEIGHT + 14 + PEOPLE_ROW_HEIGHT + 8 + FOOTER_ROW_HEIGHT + 9;
export const SLOT_CARD_COMPACT_HEIGHT =
  2 + 12 + HEADER_HEIGHT + (6 + LOCATION_ROW_HEIGHT) + (10 + PEOPLE_ROW_HEIGHT) + (6 + FOOTER_ROW_HEIGHT + 9) + (8 + COMPACT_ACTION_ROW_HEIGHT) + 10;

function initials(name: string | null) {
  return (name ?? "?")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";
}

function firstName(name: string | null) {
  return (name ?? "Player").trim().split(/\s+/)[0] ?? "Player";
}

function PersonCircle({ person }: { person: SlotPerson }) {
  return (
    <View style={{ width: SLOT_WIDTH, alignItems: "center" }} accessible accessibilityLabel={person.name ?? "Player"}>
      <PlayerRatingWrap userId={person.userId} size={AVATAR}>
      {person.avatar ? (
        <Image source={{ uri: person.avatar }} style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: colors.border }} />
      ) : (
        <View
          className="items-center justify-center"
          style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: colors.primaryLight }}
        >
          <Text className="font-extrabold" style={{ fontSize: 14.5, color: colors.primaryDark }}>{initials(person.name)}</Text>
        </View>
      )}
      </PlayerRatingWrap>
      {/* The whole first name — a long one shrinks a little instead of
          being cut off ("Hamza", never "Hamz…"). */}
      <Text className="text-ink" style={{ fontSize: 12.5, marginTop: 5, maxWidth: SLOT_WIDTH - 2 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {firstName(person.name)}
      </Text>
    </View>
  );
}

function OpenCircle({ onPress, disabled }: { onPress?: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={(e) => {
        e.stopPropagation();
        onPress?.();
      }}
      disabled={disabled || !onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel="Join an open spot"
      style={{ width: SLOT_WIDTH, alignItems: "center" }}
    >
      <View
        className="items-center justify-center"
        style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, borderWidth: 1.5, borderColor: colors.muted, opacity: disabled ? 0.5 : 1 }}
      >
        <Ionicons name="add" size={20} color={colors.muted} />
      </View>
      <Text className="text-muted" style={{ fontSize: 12.5, marginTop: 5, opacity: 0.8 }} numberOfLines={1}>
        Open
      </Text>
    </Pressable>
  );
}

function MoreCircle({ count, label, onPress }: { count: number; label: string; onPress?: () => void }) {
  return (
    <Pressable
      onPress={(e) => {
        e.stopPropagation();
        onPress?.();
      }}
      disabled={!onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`${count} more — open the Join tab`}
      style={{ width: SLOT_WIDTH, alignItems: "center" }}
    >
      <View
        className="items-center justify-center"
        style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: colors.surfaceRaised }}
      >
        <Text className="font-extrabold text-ink" style={{ fontSize: 13 }}>+{count}</Text>
      </View>
      <Text className="text-muted" style={{ fontSize: 12.5, marginTop: 5 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function GroupSlots({ group, visible, onPlus, plusDisabled }: { group: SlotGroup; visible: number; onPlus?: () => void; plusDisabled?: boolean }) {
  const left = group.capacity != null ? Math.max(0, group.capacity - group.people.length) : null;
  if (group.fillOpen) {
    const items: ReactNode[] = [];
    // Every circle that fits is filled: the last one becomes "More".
    const peopleOverflow = group.people.length >= visible && group.people.length > 0;
    const shown = group.people.slice(0, peopleOverflow ? visible - 1 : visible);
    shown.forEach((p) => items.push(<PersonCircle key={p.key} person={p} />));
    if (peopleOverflow) {
      items.push(<MoreCircle key="more" count={group.people.length - shown.length} label="More" onPress={onPlus} />);
    } else {
      const openShown = Math.min(visible - shown.length, left ?? Infinity);
      for (let i = 0; i < openShown; i++) items.push(<OpenCircle key={`open-${i}`} onPress={onPlus} disabled={plusDisabled} />);
    }
    return <View className="flex-row" style={{ gap: 2 }}>{items}</View>;
  }
  const open = left ?? 0;
  const total = group.people.length + open;
  const items: ReactNode[] = [];
  const overflow = total > visible;
  const room = overflow ? visible - 1 : visible;
  const shownPeople = group.people.slice(0, room);
  shownPeople.forEach((p) => items.push(<PersonCircle key={p.key} person={p} />));
  const openShown = Math.min(open, room - shownPeople.length);
  for (let i = 0; i < openShown; i++) items.push(<OpenCircle key={`open-${i}`} onPress={onPlus} disabled={plusDisabled} />);
  if (overflow) {
    const hiddenPeople = group.people.length - shownPeople.length;
    const hiddenOpen = open - openShown;
    items.push(
      <MoreCircle
        key="more"
        count={hiddenPeople + hiddenOpen}
        label={hiddenOpen > 0 && hiddenPeople === 0 ? "Open" : "More"}
        onPress={onPlus}
      />
    );
  }
  return <View className="flex-row" style={{ gap: 2 }}>{items}</View>;
}

export type SlotCardProps = {
  header: string;
  subtitle?: string | null;
  location?: string | null;
  groups: SlotGroup[];
  // Bold value + muted unit, e.g. "Rs. 1,875" + "/player" or "4/8" + "teams".
  footerLeft?: { value: string; unit?: string } | null;
  footerRight?: ReactNode;
  topRight?: ReactNode;
  onPress: () => void;
  onPlus?: () => void;
  plusDisabled?: boolean;
  style?: object;
  // Half-width layout (see SLOT_CARD_COMPACT_HEIGHT).
  compact?: boolean;
};

export default function SlotCard({ header, subtitle, location, groups, footerLeft, footerRight, topRight, onPress, onPlus, plusDisabled, style, compact }: SlotCardProps) {
  const nonEmpty = groups.filter((g) => g.people.length > 0 || (g.capacity ?? 0) > 0 || (g.fillOpen && g.capacity == null));
  // Teams, clubs, training camps and events (fillOpen): only as many circles
  // as fit the card's width — no sideways scrolling.
  const fitToWidth = nonEmpty.length > 0 && nonEmpty.every((g) => g.fillOpen);
  const [rowWidth, setRowWidth] = useState(0);
  const fitCount = rowWidth > 0 ? Math.max(1, Math.floor((rowWidth + 2) / (SLOT_WIDTH + 2))) : 0;
  const perGroup = fitToWidth
    ? fitCount
    : nonEmpty.length > 1 ? Math.max(2, Math.floor(MAX_VISIBLE / nonEmpty.length)) : MAX_VISIBLE;
  const headerParts = header.split(" · ");

  return (
    <Bouncy onPress={onPress} scaleTo={0.98} style={[{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 22 }, style]}>
      <View className="bg-surface border border-border" style={{ borderRadius: 22, paddingHorizontal: compact ? 12 : 18, paddingTop: compact ? 12 : 16, paddingBottom: 10 }}>
        {/* Fixed-height header (title + subtitle, with an optional pill on
            the right) so a pill never makes one card taller than another. */}
        <View className="flex-row items-start" style={{ gap: 8, height: HEADER_HEIGHT }}>
          <View className="flex-1">
            <Text className="text-ink font-extrabold" style={{ fontSize: compact ? 15.5 : 18, lineHeight: 24 }} numberOfLines={1} adjustsFontSizeToFit={compact} minimumFontScale={0.8}>
              {headerParts.map((part, i) => (
                <Text key={i}>
                  {i > 0 ? <Text className="text-muted" style={{ fontWeight: "400" }}> · </Text> : null}
                  {part}
                </Text>
              ))}
            </Text>
            <Text className="text-ink" style={{ fontSize: compact ? 12.5 : 13.5, lineHeight: 19, marginTop: 3 }} numberOfLines={1}>
              {subtitle || " "}
            </Text>
          </View>
          {compact ? null : topRight}
        </View>
        <View className="flex-row items-center" style={{ gap: compact ? 4 : 6, marginTop: compact ? 6 : 8, height: LOCATION_ROW_HEIGHT }}>
          <Ionicons name="location-outline" size={compact ? 15 : 17} color={colors.muted} />
          <Text className="text-muted flex-1" style={{ fontSize: compact ? 12.5 : 14, opacity: location ? 1 : 0.7 }} numberOfLines={1}>
            {location || "Location not added"}
          </Text>
        </View>

        {/* People row: fixed height (scrolls sideways when the circles don't
            fit), so every card in a section lines up. */}
        <View style={{ marginTop: compact ? 10 : 14, height: PEOPLE_ROW_HEIGHT }} onLayout={fitToWidth ? (e) => setRowWidth(e.nativeEvent.layout.width) : undefined}>
          {fitToWidth ? (
            <View className="flex-row items-start" style={{ overflow: "hidden" }}>
              {fitCount > 0
                ? nonEmpty.map((g, i) => <GroupSlots key={i} group={g} visible={perGroup} onPlus={onPlus} plusDisabled={plusDisabled} />)
                : null}
            </View>
          ) : nonEmpty.length > 0 ? (
            <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: "flex-start" }}>
              {nonEmpty.map((g, i) => (
                <View key={i} className="flex-row items-start">
                  {i > 0 ? <View style={{ width: 1, height: AVATAR, backgroundColor: colors.border, marginHorizontal: 8 }} /> : null}
                  <GroupSlots group={g} visible={perGroup} onPlus={onPlus} plusDisabled={plusDisabled} />
                </View>
              ))}
            </ScrollView>
          ) : (
            <View className="flex-row items-center" style={{ height: AVATAR, gap: 8 }}>
              <Ionicons name="people-outline" size={18} color={colors.muted} />
              <Text className="text-muted" style={{ fontSize: 13.5 }}>No one has joined yet</Text>
            </View>
          )}
        </View>

        {/* Footer always present so cards keep the same height. */}
        <View
            className="flex-row items-center justify-between"
            style={{ marginTop: compact ? 6 : 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border, gap: 8, height: FOOTER_ROW_HEIGHT + 9 }}
          >
            {footerLeft ? (
              <Text className="text-ink font-extrabold" style={{ fontSize: FOOTER_TEXT_SIZE, lineHeight: FOOTER_ROW_HEIGHT, flexShrink: 1 }} numberOfLines={1}>
                {footerLeft.value}
                {footerLeft.unit ? <Text className="text-muted" style={{ fontWeight: "400" }}> {footerLeft.unit}</Text> : null}
              </Text>
            ) : (
              <View />
            )}
            {footerRight}
          </View>
        {compact ? (
          <View style={{ marginTop: 8, height: COMPACT_ACTION_ROW_HEIGHT }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: "center" }}>
              {topRight}
            </ScrollView>
          </View>
        ) : null}
      </View>
    </Bouncy>
  );
}

// ---------------------------------------------------------------------------
// Builders: turn each list item into SlotCard content.
// ---------------------------------------------------------------------------

const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export function slotDateLabel(isoDate: string | null | undefined): string | null {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d);
  return `${DAYS[date.getDay()]} ${String(d).padStart(2, "0")} ${MONTHS[m - 1]}`;
}

export function slotTimeLabel(time: string | null | undefined): string | null {
  if (!time) return null;
  const [h, min] = time.split(":").map(Number);
  if (Number.isNaN(h)) return null;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(min ?? 0).padStart(2, "0")} ${period}`;
}

// "90 min" / "2 hr" / "3 days".
export function slotDurationLabel(start: string | null | undefined, end: string | null | undefined, startDate?: string | null, endDate?: string | null): string | null {
  if (startDate && endDate && endDate > startDate) {
    const days = Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86_400_000) + 1;
    return `${days} days`;
  }
  if (!start || !end) return null;
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + (m || 0);
  };
  let diff = toMin(end) - toMin(start);
  if (diff <= 0) diff += 24 * 60;
  if (diff % 60 === 0 && diff >= 120) return `${diff / 60} hr`;
  return `${diff} min`;
}

export function DurationText({ text, icon = "time-outline" }: { text: string; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <View className="flex-row items-center" style={{ gap: 5 }}>
      <Ionicons name={icon} size={14} color={colors.muted} />
      <Text className="text-muted" style={{ fontSize: FOOTER_TEXT_SIZE, lineHeight: FOOTER_ROW_HEIGHT }} numberOfLines={1}>{text}</Text>
    </View>
  );
}

const rs = (n: number) => `Rs. ${Math.round(n).toLocaleString("en-US")}`;

export function gameSlotContent(game: GameListItem, individualFee?: number | null): Pick<SlotCardProps, "header" | "subtitle" | "location" | "groups" | "footerLeft"> & { duration: string | null } {
  const isTournament = game.game_type === "TOURNAMENT";
  const isTeamBased = game.number_of_teams != null;
  const date = slotDateLabel(game.game_date);
  const time = slotTimeLabel(game.start_time);
  // Name · sport on top (bold), date · time beneath it.
  const header = [game.title, game.sports?.name].filter(Boolean).join(" · ") || game.title;
  const subtitle = [date, time].filter(Boolean).join(" · ");
  const location = game.venues ? `${game.venues.name}${game.venues.city ? `, ${game.venues.city}` : ""}` : game.custom_venue_name ?? null;
  const duration = slotDurationLabel(game.start_time, game.end_time, isTournament ? game.game_date : null, isTournament ? game.end_date : null);

  let groups: SlotGroup[];
  let footerLeft: SlotCardProps["footerLeft"];
  const fee = individualFee && individualFee > 0 ? individualFee : null;

  if (isTournament) {
    const teams = (game.tournament_teams ?? []).filter((t) => t.status !== "REJECTED");
    groups = [
      {
        people: teams.map((t) => ({ key: t.id, name: t.name, avatar: null })),
        capacity: game.number_of_teams ?? null,
      },
    ];
    footerLeft = fee ? { value: rs(fee), unit: "/team" } : { value: `${teams.filter((t) => t.status === "APPROVED").length}/${game.number_of_teams ?? 0}`, unit: "teams" };
  } else if (isTeamBased) {
    const teams = [...(game.tournament_teams ?? [])]
      .filter((t) => t.status !== "REJECTED")
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    groups = teams.map((t) => ({
      people: (t.tournament_team_members ?? [])
        .filter((m) => m.status === "JOINED" && !m.deleted_at)
        .map((m, i) => ({ key: `${t.id}-${m.user_id ?? m.manual_name ?? i}`, name: m.profiles?.full_name ?? m.manual_name ?? null, avatar: m.profiles?.avatar ?? null, userId: m.user_id ?? null })),
      capacity: game.players_per_team ?? null,
    }));
    // Each team's own count: "1/10 vs 3/10".
    const perTeam = game.players_per_team ?? null;
    const teamCounts = groups.map((g) => `${g.people.length}/${perTeam ?? "–"}`).join(" vs ");
    footerLeft = fee ? { value: rs(fee), unit: "/player" } : { value: teamCounts || "0", unit: teams.length ? undefined : "players" };
  } else {
    const players = game.game_players.filter((p) => p.status === "JOINED");
    groups = [
      {
        people: players.map((p) => ({ key: p.id, name: p.profiles?.full_name ?? p.manual_name ?? null, avatar: p.profiles?.avatar ?? null, userId: p.user_id ?? null })),
        capacity: game.max_players,
      },
    ];
    footerLeft = fee ? { value: rs(fee), unit: "/player" } : { value: `${players.length}/${game.max_players}`, unit: "players" };
  }
  return { header, subtitle, location, groups, footerLeft, duration };
}

const GROUP_LABEL: Record<string, string> = { team: "Team", club: "Club", training_camp: "Training Camp", squad: "Squad" };

export function squadSlotContent(squad: SquadListItem, individualFee?: number | null): Pick<SlotCardProps, "header" | "subtitle" | "location" | "groups" | "footerLeft"> & { duration: string | null } {
  const members = squad.squad_members.filter((m) => m.status === "ACTIVE");
  const date = slotDateLabel(squad.start_date);
  const time = slotTimeLabel(squad.start_time);
  const isCamp = squad.group_type === "training_camp";
  // Camps: name · type · sport on top (bold), date · time beneath it.
  const nameLine = [
    isCamp && date ? squad.name : null,
    GROUP_LABEL[squad.group_type ?? ""] ?? null,
    squad.sports?.name ?? squad.custom_sport_name,
  ]
    .filter(Boolean)
    .join(" · ");
  const header = isCamp && date ? nameLine : squad.name;
  const subtitle = isCamp && date ? [date, time].filter(Boolean).join(" · ") : nameLine;
  return {
    header,
    subtitle,
    location: squad.location ?? null,
    groups: [
      {
        people: members.map((m) => ({ key: m.id, name: m.profiles?.full_name ?? null, avatar: m.profiles?.avatar ?? null, userId: m.user_id ?? null })),
        capacity: squad.max_players ?? null,
        fillOpen: true,
      },
    ],
    footerLeft:
      individualFee && individualFee > 0
        ? { value: rs(individualFee), unit: isCamp ? "/month" : "/player" }
        : { value: squad.max_players ? `${members.length}/${squad.max_players}` : `${members.length}`, unit: members.length === 1 && !squad.max_players ? "member" : "members" },
    duration: isCamp ? slotDurationLabel(squad.start_time, squad.end_time) : null,
  };
}

export function eventSlotContent(event: EventListItem, individualFee?: number | null): Pick<SlotCardProps, "header" | "subtitle" | "location" | "groups" | "footerLeft"> & { duration: string | null } {
  const members = event.event_members.filter((m) => m.status === "ACTIVE");
  const date = slotDateLabel(event.event_date);
  const time = slotTimeLabel(event.start_time);
  return {
    // Name · type on top (bold), date · time beneath it.
    header: [event.name, event.event_type].filter(Boolean).join(" · ") || event.name,
    subtitle: [date, time].filter(Boolean).join(" · "),
    location: event.location ?? null,
    groups: [
      {
        people: members.map((m) => ({ key: m.id, name: m.profiles?.full_name ?? null, avatar: m.profiles?.avatar ?? null, userId: m.user_id ?? null })),
        capacity: null,
        fillOpen: true,
      },
    ],
    footerLeft: individualFee && individualFee > 0 ? { value: rs(individualFee), unit: "/player" } : { value: `${members.length}`, unit: "going" },
    duration: slotDurationLabel(event.start_time, event.end_time, event.event_date, event.end_date),
  };
}
