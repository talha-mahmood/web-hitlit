import type { ReactNode } from "react";
import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Bouncy from "./Bouncy";
import GeneratedEntityVisual from "./GeneratedEntityVisual";
import { TeamRatingWrap } from "./RatingBadge";
import { colors, cardShadow } from "../constants/theme";
import type { GameListItem } from "../lib/api/games";
import { formatTime12 } from "../lib/gameFormHelpers";
import { SLOT_CARD_CONTENT_HEIGHT } from "./SlotCard";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LOGO = 70;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// "2026-12-15" → "Tue 15 Dec 2026" (weekday worked out from the date itself, in
// UTC, so the device's timezone can't shift it to the wrong day).
function fullDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  if (!y || !m || !d) return "—";
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday} ${d} ${MONTHS[m - 1]} ${y}`;
}

// "19:00:00" → "7:00 PM"
function timeLabel(t: string | null | undefined): string {
  return t ? formatTime12(t) : "—";
}

type Team = GameListItem["tournament_teams"][number];

function TeamSide({ team, fallbackName, onOpenSlot, openDisabled }: { team: Team | undefined; fallbackName: string; onOpenSlot?: () => void; openDisabled?: boolean }) {
  const squad = team?.filled_by_squad ?? null;
  const name = squad?.name ?? team?.name ?? fallbackName;
  return (
    <View className="flex-1 items-center" style={{ gap: 4 }}>
      {squad ? (
        <TeamRatingWrap teamName={squad.group_type === "team" ? squad.name : null} sportName={squad.sports?.name ?? null} size={LOGO}>
        <View style={{ ...cardShadow, borderRadius: LOGO / 2, backgroundColor: colors.surface }}>
          <GeneratedEntityVisual
            id={squad.id}
            name={squad.name}
            sport={squad.sports?.name ?? null}
            kind={squad.group_type === "team" ? "team" : "squad"}
            // Same picture as the team page header (cover), else its icon.
            imageUrl={squad.cover_url ?? squad.icon_url}
            size={LOGO}
            style={{ borderRadius: LOGO / 2 }}
          />
        </View>
        </TeamRatingWrap>
      ) : (
        // Slot no team has claimed yet — same as the "+ Open" circles on the
        // other game cards: opens the game's Join tab.
        <Pressable
          onPress={onOpenSlot}
          disabled={openDisabled || !onOpenSlot}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`${name} — open slot, add a team`}
          className="items-center justify-center"
          style={{
            width: LOGO,
            height: LOGO,
            borderRadius: LOGO / 2,
            borderWidth: 1.5,
            borderStyle: "dashed",
            borderColor: colors.border,
            backgroundColor: colors.background,
          }}
        >
          <Ionicons name="add" size={28} color={colors.muted} />
        </Pressable>
      )}
      <Text className="font-bold text-center" style={{ color: colors.ink, fontSize: 12.5, lineHeight: 16 }} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

// Game card for games created "as a Team" (games.join_mode = 'team'):
// Team A vs Team B logos + names, venue, date | time, then the game's
// team size and sport. Tapping the card opens the game like any other card.
export default function TeamVsGameCard({
  game,
  topRight,
  onPress,
  onPlus,
  plusDisabled,
}: {
  game: GameListItem;
  topRight?: ReactNode;
  onPress: () => void;
  onPlus?: () => void;
  plusDisabled?: boolean;
}) {
  const teams = [...(game.tournament_teams ?? [])]
    .filter((t) => t.status !== "REJECTED")
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const venue = game.venues ? game.venues.name : game.custom_venue_name ?? "Venue";
  const summary = [game.players_per_team ? `${game.players_per_team} Players` : null, game.sports?.name ?? null]
    .filter(Boolean)
    .join(" - ");

  return (
    <Bouncy onPress={onPress} scaleTo={0.98} style={{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 22 }}>
      {/* Same padding and content height as the "Create as a Player" game
          card (SlotCard), so both kinds of card line up in a row/list. */}
      <View className="bg-surface border border-border" style={{ borderRadius: 22, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 10 }}>
        <View style={{ height: SLOT_CARD_CONTENT_HEIGHT, justifyContent: "space-between" }}>
          {/* Game name — the card's title, with the status pill beside it. */}
          <View className="flex-row items-center" style={{ gap: 8, height: 26 }}>
            <Text className="text-ink font-extrabold flex-1" style={{ fontSize: 18, lineHeight: 24 }} numberOfLines={1}>
              {game.title}
            </Text>
            {topRight}
          </View>

          <View className="flex-row" style={{ gap: 12 }}>
            <TeamSide team={teams[0]} fallbackName="Team A" onOpenSlot={onPlus} openDisabled={plusDisabled} />
            {/* "VS" centred on the two logos. */}
            <View className="items-center justify-center" style={{ height: LOGO }}>
              <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 18, color: colors.muted, letterSpacing: 0.5 }}>VS</Text>
            </View>
            <TeamSide team={teams[1]} fallbackName="Team B" onOpenSlot={onPlus} openDisabled={plusDisabled} />
          </View>

          <View style={{ paddingBottom: 3, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text className="text-center" style={{ color: colors.ink, fontSize: 10.75, lineHeight: 14 }} numberOfLines={1}>
              {venue}
            </Text>
          </View>

          <View className="flex-row" style={{ gap: 12 }}>
            <View className="flex-1" style={{ paddingBottom: 3, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Text className="text-center" style={{ color: colors.ink, fontSize: 10.75, lineHeight: 14 }} numberOfLines={1}>
                {fullDate(game.game_date)}
              </Text>
            </View>
            <View className="flex-1" style={{ paddingBottom: 3, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Text className="text-center" style={{ color: colors.ink, fontSize: 10.75, lineHeight: 14 }} numberOfLines={1}>
                {timeLabel(game.start_time)}
              </Text>
            </View>
          </View>

          <Text className="text-center" style={{ color: colors.ink, fontSize: 10.75, lineHeight: 14 }} numberOfLines={1}>
            {summary || " "}
          </Text>
        </View>
      </View>
    </Bouncy>
  );
}
