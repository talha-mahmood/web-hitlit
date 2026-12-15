import type { ReactNode } from "react";
import { View, Text, type StyleProp, type ViewStyle } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { colors } from "../constants/theme";
import { computeRankingRating, formatRating } from "../lib/playerRating";
import { fetchTeamRatingRecord, loadPlayerRatingRecord, type RatingRecord } from "../lib/ratingLoaders";

function ratingLabel(record: RatingRecord | null | undefined): string | null {
  if (!record) return null;
  return formatRating(computeRankingRating({ matchesWonTotal: record.won, matchesPlayedTotal: record.played }));
}

// A player's rating ("2.9") — the same number as their profile's Rating
// card. Batched with every other avatar on screen (see ratingLoaders).
export function usePlayerRatingBadgeLabel(userId: string | null | undefined): string | null {
  const { data } = useQuery({
    queryKey: ["playerRatingBadge", userId],
    queryFn: () => loadPlayerRatingRecord(userId as string),
    enabled: !!userId,
    staleTime: 5 * 60_000,
  });
  return ratingLabel(data);
}

// A team's rating — the same number as its Team Rating card.
export function useTeamRatingBadgeLabel(teamName: string | null | undefined, sportName: string | null | undefined): string | null {
  const { data } = useQuery({
    queryKey: ["teamRatingBadge", teamName?.trim().toLowerCase(), sportName ?? null],
    queryFn: () => fetchTeamRatingRecord((teamName as string).trim(), sportName ?? null),
    enabled: !!teamName && !!teamName.trim(),
    staleTime: 5 * 60_000,
  });
  return ratingLabel(data);
}

// Yellow rating circle on the bottom-right of a player/team icon, sized
// from the icon (same yellow as the venue cards' rating star).
export function RatingBadge({ label, iconSize }: { label: string; iconSize: number }) {
  const d = Math.round(Math.min(44, Math.max(15, iconSize * 0.4)));
  const fontSize = Math.max(7, Math.round(d * 0.4 * 10) / 10);
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        right: -Math.round(d * 0.12),
        bottom: -Math.round(d * 0.06),
        width: d,
        height: d,
        borderRadius: d / 2,
        backgroundColor: colors.ember,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ color: "#111111", fontSize, fontWeight: "800", includeFontPadding: false }} numberOfLines={1} allowFontScaling={false}>
        {label}
      </Text>
    </View>
  );
}

// Wraps a player's avatar (image or initials circle) and adds their rating.
export function PlayerRatingWrap({
  userId,
  size,
  children,
  style,
}: {
  userId: string | null | undefined;
  size: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const label = usePlayerRatingBadgeLabel(userId);
  return (
    <View style={[{ position: "relative" }, style]}>
      {children}
      {label ? <RatingBadge label={label} iconSize={size} /> : null}
    </View>
  );
}

// Wraps a team's icon and adds its rating.
export function TeamRatingWrap({
  teamName,
  sportName,
  size,
  children,
  style,
}: {
  teamName: string | null | undefined;
  sportName: string | null | undefined;
  size: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const label = useTeamRatingBadgeLabel(teamName, sportName);
  return (
    <View style={[{ position: "relative" }, style]}>
      {children}
      {label ? <RatingBadge label={label} iconSize={size} /> : null}
    </View>
  );
}
