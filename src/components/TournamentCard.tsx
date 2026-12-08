import type { ReactNode } from "react";
import { View, Text } from "react-native";
import Bouncy from "./Bouncy";
import CoverImageBackdrop from "./CoverImageBackdrop";
import { BrandCourtArt } from "./BrandSportVisual";
import { colors, cardShadow } from "../constants/theme";
import type { GameListItem } from "../lib/api/games";

const FORMAT_LABEL: Record<string, string> = {
  KNOCKOUT: "Knockout",
  LEAGUE: "League",
  POOL: "Groups + Knockout",
  MANUAL: "Manual",
};

// Dark see-through pill on the banner (team size top-left, format top-right).
function BannerChip({ label }: { label: string }) {
  return (
    <View style={{ height: 28, paddingHorizontal: 11, borderRadius: 999, backgroundColor: "rgba(11,11,20,0.72)", justifyContent: "center" }}>
      <Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "700" }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

// Tournament card: banner image with team-size and format chips, then the
// name with the team entry fee on the right, venue · start date, and the
// teams count. `topRight` is the card's status pill (Joined, My Tournament,
// Full, Completed…), shown beside the teams count.
export default function TournamentCard({
  game,
  individualFee,
  topRight,
  onPress,
}: {
  game: GameListItem;
  // Team entry fee (tournaments are paid per team).
  individualFee?: number | null;
  topRight?: ReactNode;
  onPress: () => void;
}) {
  const teams = (game.tournament_teams ?? []).filter((t) => t.status !== "REJECTED");
  const approved = teams.filter((t) => t.status === "APPROVED").length;
  const size = game.players_per_team ? `${game.players_per_team}v${game.players_per_team}` : null;
  const format = game.tournament_format ? FORMAT_LABEL[game.tournament_format] ?? null : null;
  const venue = game.venues ? game.venues.name : game.custom_venue_name ?? "Location not added";
  const fee = individualFee && individualFee > 0 ? individualFee.toLocaleString("en-US") : null;

  return (
    <Bouncy onPress={onPress} scaleTo={0.98} style={{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 22 }}>
      <View className="bg-surface border border-border" style={{ borderRadius: 22, overflow: "hidden" }}>
        {/* Banner: the tournament's uploaded image, else sport artwork. */}
        <View style={{ height: 150, backgroundColor: colors.surfaceRaised }}>
          {game.cover_url ? <CoverImageBackdrop uri={game.cover_url} /> : <BrandCourtArt sport={game.sports?.name} />}
          <View className="absolute flex-row" style={{ top: 10, left: 10, right: 10 }}>
            {size ? <BannerChip label={size} /> : null}
            <View style={{ flex: 1 }} />
            {format ? <BannerChip label={format} /> : null}
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14 }}>
          <View className="flex-row items-end" style={{ gap: 12 }}>
            <Text className="text-ink font-extrabold flex-1" style={{ fontSize: 20, lineHeight: 26 }} numberOfLines={1}>
              {game.title}
            </Text>
            <View className="items-end">
              <Text className="text-muted" style={{ fontSize: 12.5 }}>Entry Fee</Text>
              <Text style={{ color: colors.warning, fontSize: 20, lineHeight: 26, fontWeight: "800" }} numberOfLines={1}>
                {fee ?? "Free"}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center" style={{ marginTop: 6, gap: 6 }}>
            <Text className="text-muted flex-1" style={{ fontSize: 13 }} numberOfLines={1}>
              {venue}
            </Text>
            <Text className="text-muted" style={{ fontSize: 13 }}>· {game.game_date}</Text>
          </View>

          <View className="flex-row items-center" style={{ marginTop: 10, gap: 8 }}>
            <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.border, justifyContent: "center" }}>
              <Text className="text-ink" style={{ fontSize: 12.5, fontWeight: "700" }}>
                {approved}/{game.number_of_teams ?? 0} teams
              </Text>
            </View>
            <View style={{ flex: 1 }} />
            {topRight}
          </View>
        </View>
      </View>
    </Bouncy>
  );
}
