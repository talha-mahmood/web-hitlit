import { View, Text } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, cardShadow } from "../constants/theme";
import { useSquadCricketFigures } from "../hooks/useSquadCricketStats";
import { usePlayerGenericFigures } from "./PlayerSportOverview";
import { aggregateGeneric, classifySportKind, type GenericSport } from "../lib/genericSportStats";
import { computeRankingRating, formatRating, getRatingTierInfo } from "../lib/playerRating";
import type { SquadDetail } from "../lib/api/squads";

// Team rating — the exact player rating formula (computeRankingRating:
// 70% win percentage + 30% matches played, 100 scored matches = full
// marks), fed with the team's own scored matches (the same records the
// team's Overview tab uses). Same card look as the player's Rating card
// (PlayerStatCards.tsx).
function RatingCard({ won, played }: { won: number; played: number }) {
  const rating = computeRankingRating({ matchesWonTotal: won, matchesPlayedTotal: played });
  const tier = getRatingTierInfo(rating);
  return (
    <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 16, marginTop: 12, position: "relative" }}>
      <View style={{ position: "absolute", right: 14, top: 16 }}>
        <View className="rounded-[10px] px-3 py-1.5" style={{ backgroundColor: tier.bg }}>
          <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase", color: tier.color }}>
            {tier.label}
          </Text>
        </View>
      </View>
      <Text className="text-xs font-bold mb-2" style={{ letterSpacing: 0.5, color: colors.muted }}>
        Team Rating
      </Text>
      <View className="flex-row items-center mb-2" style={{ gap: 10 }}>
        <View style={{ width: 52, height: 52, alignItems: "center", justifyContent: "center" }}>
          <MaterialCommunityIcons name="hexagon" size={52} color={tier.bg} style={{ position: "absolute" }} />
          <Ionicons name="trophy" size={22} color={tier.color} />
        </View>
        <Text className="text-ink font-extrabold" style={{ fontSize: 25, lineHeight: 29 }}>
          {formatRating(rating)}
        </Text>
        <Ionicons name="star" size={16} color="#FACC15" style={{ marginTop: -13 }} />
      </View>
      <View className="flex-row items-center mb-2" style={{ gap: 4 }}>
        <Text className="text-xs" style={{ color: colors.muted }}>
          {tier.nextLabel ? `${formatRating(tier.remaining)} ${tier.remaining === 10 ? "point" : "points"} to ${tier.nextLabel}` : "Top tier"}
        </Text>
        <Ionicons name="information-circle-outline" size={13} color={colors.muted} />
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceOverlay }}>
        <View style={{ height: 8, borderRadius: 4, width: `${tier.progress * 100}%`, backgroundColor: tier.color }} />
      </View>
    </View>
  );
}

function CricketTeamRating({ squad }: { squad: SquadDetail }) {
  const { data: figures, isLoading } = useSquadCricketFigures(squad.name, squad.sport_id);
  if (isLoading) return null;
  const all = figures ?? [];
  return <RatingCard won={all.filter((f) => f.won === true).length} played={all.length} />;
}

function GenericTeamRating({ squad, sport }: { squad: SquadDetail; sport: GenericSport }) {
  const { data: figures, isLoading } = usePlayerGenericFigures(sport, squad.name);
  if (isLoading) return null;
  const totals = aggregateGeneric(figures ?? []);
  return <RatingCard won={totals.wins} played={totals.matches} />;
}

export default function SquadTeamRatingCard({ squad }: { squad: SquadDetail }) {
  const sportKind = classifySportKind(squad.sports?.name);
  if (sportKind === "cricket") return <CricketTeamRating squad={squad} />;
  if (sportKind) return <GenericTeamRating squad={squad} sport={sportKind} />;
  // Sports without scorecards have no wins to rate on — same 0 start as a new player.
  return <RatingCard won={0} played={0} />;
}
