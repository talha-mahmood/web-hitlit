import type { ReactNode } from "react";
import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Bouncy from "./Bouncy";
import GeneratedEntityVisual from "./GeneratedEntityVisual";
import { colors, cardShadow } from "../constants/theme";
import type { GameListItem } from "../lib/api/games";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LOGO = 84;

// "2026-12-08" → "08 Dec 2026"
function fullDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  if (!y || !m || !d) return "—";
  return `${String(d).padStart(2, "0")} ${MONTHS[m - 1]} ${y}`;
}

// "19:00:00" → "19:00"
function time24(t: string | null | undefined): string {
  return t ? t.slice(0, 5) : "—";
}

type Team = GameListItem["tournament_teams"][number];

function TeamSide({ team, fallbackName, onOpenSlot, openDisabled }: { team: Team | undefined; fallbackName: string; onOpenSlot?: () => void; openDisabled?: boolean }) {
  const squad = team?.filled_by_squad ?? null;
  const name = squad?.name ?? team?.name ?? fallbackName;
  return (
    <View className="flex-1 items-center" style={{ gap: 12 }}>
      {squad ? (
        <View style={{ ...cardShadow, borderRadius: LOGO / 2, backgroundColor: colors.surface }}>
          <GeneratedEntityVisual
            id={squad.id}
            name={squad.name}
            sport={squad.sports?.name ?? null}
            kind={squad.group_type === "team" ? "team" : "squad"}
            imageUrl={squad.icon_url}
            size={LOGO}
            style={{ borderRadius: LOGO / 2 }}
          />
        </View>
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
          <Ionicons name="add" size={30} color={colors.muted} />
        </Pressable>
      )}
      <Text className="font-bold text-center" style={{ color: colors.ink, fontSize: 15 }} numberOfLines={1}>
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
      <View className="bg-surface border border-border" style={{ borderRadius: 22, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 16 }}>
        {topRight ? <View style={{ position: "absolute", top: 12, right: 12, zIndex: 1 }}>{topRight}</View> : null}

        <View className="flex-row" style={{ gap: 12 }}>
          <TeamSide team={teams[0]} fallbackName="Team A" onOpenSlot={onPlus} openDisabled={plusDisabled} />
          <TeamSide team={teams[1]} fallbackName="Team B" onOpenSlot={onPlus} openDisabled={plusDisabled} />
        </View>

        <View style={{ marginTop: 18, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text className="text-center" style={{ color: colors.ink, fontSize: 17 }} numberOfLines={1}>
            {venue}
          </Text>
        </View>

        <View className="flex-row" style={{ gap: 12, marginTop: 14 }}>
          <View className="flex-1" style={{ paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text className="text-center" style={{ color: colors.ink, fontSize: 16 }} numberOfLines={1}>
              {fullDate(game.game_date)}
            </Text>
          </View>
          <View className="flex-1" style={{ paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text className="text-center" style={{ color: colors.ink, fontSize: 16 }} numberOfLines={1}>
              {time24(game.start_time)}
            </Text>
          </View>
        </View>

        {summary ? (
          <Text className="text-center" style={{ color: colors.ink, fontSize: 16, marginTop: 14 }} numberOfLines={1}>
            {summary}
          </Text>
        ) : null}
      </View>
    </Bouncy>
  );
}
