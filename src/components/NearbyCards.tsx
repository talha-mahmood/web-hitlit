import { View, Text, Pressable, Dimensions } from "react-native";
import type { ReactNode } from "react";
import { LinearGradient } from "expo-linear-gradient";
import Image from "./images/OptimizedImage";
import GeneratedEntityVisual from "./GeneratedEntityVisual";
import { TeamRatingWrap } from "./RatingBadge";
import { Ionicons } from "@expo/vector-icons";
import Bouncy from "./Bouncy";
import { colors, cardShadow } from "../constants/theme";
import { getSportImage } from "../lib/sportImages";
import { getVenuePhoto } from "../lib/venuePhotos";
import { SPORT_ICON_BADGE_SIZE } from "./SportsBySportSection";
import { dayLabel, timeBadgeColor } from "../lib/badgeColors";
import { formatDistanceKm } from "../lib/distance";
import type { GameListItem } from "../lib/api/games";
import type { SquadListItem } from "../lib/api/squads";
import type { VenueListItem } from "../lib/api/venues";

// Every card in every "near you" row (games, tournaments, venues, squads) is
// sized to exactly match the Games/Tournaments/Venues/Squads/Players
// Dashboard action cards on the home screen (48% of the row width, 120 tall)
// so the two card families read as one consistent size language.
const { width: SCREEN_WIDTH } = Dimensions.get("window");
const SECTION_HORIZONTAL_PADDING = 14; // matches the home screen's px-3.5 wrapper
export const NEARBY_CARD_GAP = 10;
export const NEARBY_CARD_WIDTH = Math.round(
  (SCREEN_WIDTH - SECTION_HORIZONTAL_PADDING * 2) * 0.48
);
// Every card in every "near you" row (games, tournaments, venues, squads)
// uses this exact width + height — no card is ever taller/shorter or
// wider/narrower than another, regardless of how much content it holds.
export const NEARBY_CARD_HEIGHT = 120;
// Fixed footer height on the venue card's text block — the photo above it
// gets whatever's left of NEARBY_CARD_HEIGHT, so the two card styles still
// line up to the same total height. Computed as plain numbers (not
// flex/percentage) so the image always gets an exact, definite pixel size
// instead of depending on nested flex resolution.
const VENUE_TEXT_BLOCK_HEIGHT = 40;
const VENUE_IMAGE_HEIGHT = NEARBY_CARD_HEIGHT - VENUE_TEXT_BLOCK_HEIGHT;
// Horizontal padding inside the icon-led cards (px-2 on each side) — text
// gets an explicit maxWidth of the card minus this, so a long title/address
// truncates with an ellipsis instead of ever widening the card itself.
const CARD_INNER_PADDING = 8;
const CARD_TEXT_MAX_WIDTH = NEARBY_CARD_WIDTH - CARD_INNER_PADDING * 2;

function formatTimeRange(startTime: string, endTime: string): string {
  const fmt = (t: string) =>
    new Date(`2000-01-01T${t}`).toLocaleTimeString("en-PK", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  return `${fmt(startTime)} - ${fmt(endTime)}`;
}

function SportBadge({
  sportName,
  size = SPORT_ICON_BADGE_SIZE,
  iconUrl,
  id,
  name,
  kind,
}: {
  sportName: string;
  size?: number;
  iconUrl?: string | null;
  id: string;
  name: string;
  kind: "game" | "tournament" | "squad";
}) {
  return <GeneratedEntityVisual id={id} name={name} sport={sportName} kind={kind} imageUrl={iconUrl} size={size} style={{ borderRadius: size / 2 }} />;
}

function DistancePill({ km }: { km: number | null }) {
  if (km === null) return null;
  return (
    <View className="flex-row items-center justify-center" style={{ gap: 3 }}>
      <Ionicons name="location" size={10} color={colors.primary} />
      <Text className="text-primary text-[10px] font-semibold">{formatDistanceKm(km)}</Text>
    </View>
  );
}

// Card shown in place of a "near you" row when it has nothing to show — a
// regular white rounded card (same as the row's own cards) with an icon tile,
// the "nothing here yet" line and a short hint, so the section never looks
// blank.
export function NearbyEmptyRow({
  icon,
  label,
  hint = "Nothing here yet — check back soon or tap See all to explore more.",
  height,
  art,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  hint?: string;
  // Same height as the section's real cards (e.g. SLOT_CARD_HEIGHT), so an
  // empty section's placeholder is the same size as a card would be.
  height?: number;
  // Brandbook illustration (CommunityIcons) drawn at the given size — fills
  // the card's art panel above the text.
  art?: (size: number) => ReactNode;
}) {
  if (height && art) {
    return (
      <View className="bg-surface border border-border" style={{ ...cardShadow, height, borderRadius: 22, padding: 14 }}>
        {/* Brandbook art panel: Obsidian with the diagonal jersey stripes
            and a Blaze glow, same treatment as the Home ad banners. */}
        <LinearGradient
          colors={["#1C1C2B", colors.obsidian]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ flex: 1, borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center" }}
        >
          {Array.from({ length: 16 }).map((_, i) => (
            <View
              key={i}
              pointerEvents="none"
              style={{ position: "absolute", top: -60, left: -40 + i * 30, width: 2, height: 260, backgroundColor: "rgba(255,255,255,0.05)", transform: [{ rotate: "30deg" }] }}
            />
          ))}
          <View pointerEvents="none" style={{ position: "absolute", width: 150, height: 150, borderRadius: 75, backgroundColor: colors.blaze, opacity: 0.16 }} />
          <View style={{ transform: [{ rotate: "-8deg" }], shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 8 } }}>
            {art(84)}
          </View>
        </LinearGradient>
        <View style={{ marginTop: 10 }}>
          <Text className="text-ink font-extrabold" style={{ fontSize: 14.5 }} numberOfLines={1}>{label}</Text>
          <Text className="text-muted" style={{ fontSize: 12, lineHeight: 16, marginTop: 2 }} numberOfLines={2}>{hint}</Text>
        </View>
      </View>
    );
  }
  return (
    <View
      className={height ? "flex-row items-center bg-surface border border-border" : "flex-row items-center rounded-2xl bg-surface"}
      style={{ paddingVertical: 16, paddingHorizontal: height ? 18 : 14, gap: 12, ...cardShadow, ...(height ? { height, borderRadius: 22 } : null) }}
    >
      <View className="items-center justify-center rounded-2xl" style={{ width: 46, height: 46, backgroundColor: colors.primaryLight }}>
        <Ionicons name={icon} size={22} color={colors.primaryDark} />
      </View>
      <View className="flex-1">
        <Text className="text-ink font-extrabold" style={{ fontSize: 14.5 }} numberOfLines={2}>{label}</Text>
        <Text className="text-muted" style={{ fontSize: 12, lineHeight: 16, marginTop: 2 }} numberOfLines={2}>{hint}</Text>
      </View>
    </View>
  );
}

// Compact, centered "tile" card for a horizontally-scrollable "near you" row
// — sport icon up top, then title/meta stacked below. Used for both regular
// games and tournaments (the caller distinguishes via `game.game_type`).
export function NearbyGameCard({
  game,
  distanceKm,
  onPress,
}: {
  game: GameListItem;
  distanceKm: number | null;
  onPress: () => void;
}) {
  const isTournament = game.game_type === "TOURNAMENT";
  // Varies by time of day for every card, tournament or not — a single
  // flat tournament color read as monotone next to the games' own variety.
  const badgeColor = timeBadgeColor(game.start_time);
  const placeName = game.venues?.name ?? game.custom_venue_name ?? "Location TBD";

  return (
    <Bouncy
      onPress={onPress}
      style={{
        ...cardShadow,
        backgroundColor: colors.surface,
        borderRadius: 16,
        width: NEARBY_CARD_WIDTH,
        height: NEARBY_CARD_HEIGHT,
      }}
      scaleTo={0.97}
    >
      <View
        className="border border-border rounded-2xl bg-surface items-center"
        style={{
          width: NEARBY_CARD_WIDTH,
          height: NEARBY_CARD_HEIGHT,
          overflow: "hidden",
          justifyContent: "space-between",
          paddingHorizontal: CARD_INNER_PADDING,
          paddingTop: 10,
          paddingBottom: 8,
        }}
      >
        <View style={{ alignItems: "center", maxWidth: CARD_TEXT_MAX_WIDTH }}>
          <SportBadge id={game.id} name={game.title} sportName={game.sports?.name ?? ""} kind={isTournament ? "tournament" : "game"} iconUrl={game.icon_url} />
          <Text
            className="text-ink font-bold text-[11px] mt-2 text-center"
            numberOfLines={1}
            style={{ maxWidth: CARD_TEXT_MAX_WIDTH }}
          >
            {game.title}
          </Text>
          <Text
            className="text-muted text-[9px] mt-0.5 text-center"
            numberOfLines={1}
            style={{ maxWidth: CARD_TEXT_MAX_WIDTH }}
          >
            {placeName}
          </Text>
        </View>
        <View style={{ alignItems: "center", maxWidth: CARD_TEXT_MAX_WIDTH }}>
          <View
            style={{
              backgroundColor: badgeColor,
              paddingHorizontal: 7,
              paddingVertical: 2.5,
              borderRadius: 999,
              maxWidth: CARD_TEXT_MAX_WIDTH,
            }}
          >
            <Text
              style={{ color: "white", fontSize: 9, fontWeight: "700", maxWidth: CARD_TEXT_MAX_WIDTH - 14 }}
              numberOfLines={1}
            >
              {dayLabel(game.game_date)} · {formatTimeRange(game.start_time, game.end_time).split(" - ")[0]}
            </Text>
          </View>
          <View className="mt-1.5">
            <DistancePill km={distanceKm} />
          </View>
        </View>
      </View>
    </Bouncy>
  );
}

export function NearbySquadCard({
  squad,
  distanceKm,
  onPress,
}: {
  squad: SquadListItem;
  distanceKm: number | null;
  onPress: () => void;
}) {
  const approved = squad.squad_members.filter((m) => m.status === "ACTIVE");

  return (
    <Bouncy
      onPress={onPress}
      style={{
        ...cardShadow,
        backgroundColor: colors.surface,
        borderRadius: 16,
        width: NEARBY_CARD_WIDTH,
        height: NEARBY_CARD_HEIGHT,
      }}
      scaleTo={0.97}
    >
      <View
        className="border border-border rounded-2xl bg-surface items-center"
        style={{
          width: NEARBY_CARD_WIDTH,
          height: NEARBY_CARD_HEIGHT,
          overflow: "hidden",
          justifyContent: "space-between",
          paddingHorizontal: CARD_INNER_PADDING,
          paddingTop: 10,
          paddingBottom: 8,
        }}
      >
        <View style={{ alignItems: "center", maxWidth: CARD_TEXT_MAX_WIDTH }}>
          <TeamRatingWrap teamName={squad.group_type === "team" ? squad.name : null} sportName={squad.sports?.name} size={SPORT_ICON_BADGE_SIZE}>
            <SportBadge id={squad.id} name={squad.name} sportName={squad.sports?.name ?? ""} kind="squad" iconUrl={squad.icon_url} />
          </TeamRatingWrap>
          <Text
            className="text-ink font-bold text-[11px] mt-2 text-center"
            numberOfLines={1}
            style={{ maxWidth: CARD_TEXT_MAX_WIDTH }}
          >
            {squad.name}
          </Text>
          <Text
            className="text-muted text-[9px] mt-0.5 text-center"
            numberOfLines={1}
            style={{ maxWidth: CARD_TEXT_MAX_WIDTH }}
          >
            {squad.location ?? "Location not set"}
          </Text>
        </View>
        <View style={{ alignItems: "center" }}>
          <View className="flex-row items-center" style={{ gap: 3 }}>
            <Ionicons name="people" size={11} color={colors.muted} />
            <Text className="text-muted text-[10px] font-medium">{approved.length}</Text>
          </View>
          <View className="mt-1.5">
            <DistancePill km={distanceKm} />
          </View>
        </View>
      </View>
    </Bouncy>
  );
}

// Photo-led (rather than icon-led) compact card for the "Venues near you"
// row — venues are physical places, so a real photo carries more of the
// "which one is this" signal than a generic sport icon would.
export function NearbyVenueCard({
  venue,
  distanceKm,
  isFavorite,
  onPress,
  onToggleFavorite,
}: {
  venue: VenueListItem;
  distanceKm: number | null;
  isFavorite: boolean;
  onPress: () => void;
  onToggleFavorite: () => void;
}) {
  const coverImage = [...venue.venue_images]
    .sort((a, b) => a.display_order - b.display_order)
    .at(0)?.image_url;
  // No uploaded photo yet — prefer the curated demo photo for this specific
  // venue, else fall back to a real photo of the venue's own sport (same
  // bundled photos the admin dashboard uses) instead of a flat color block.
  const sportFallbackImage = getVenuePhoto(venue.id) ?? getSportImage(venue.court[0]?.sports?.name ?? "");

  return (
    <Bouncy
      onPress={onPress}
      style={{
        ...cardShadow,
        backgroundColor: colors.surface,
        borderRadius: 16,
        width: NEARBY_CARD_WIDTH,
        height: NEARBY_CARD_HEIGHT,
      }}
      scaleTo={0.97}
    >
      <View
        className="border border-border rounded-2xl bg-surface"
        style={{ width: NEARBY_CARD_WIDTH, height: NEARBY_CARD_HEIGHT, overflow: "hidden" }}
      >
        <View style={{ width: NEARBY_CARD_WIDTH, height: VENUE_IMAGE_HEIGHT, position: "relative" }}>
          {coverImage ? (
            <Image
              source={{ uri: coverImage }}
              style={{ width: NEARBY_CARD_WIDTH, height: VENUE_IMAGE_HEIGHT }}
              resizeMode="cover"
            />
          ) : sportFallbackImage ? (
            <Image
              source={sportFallbackImage}
              style={{ width: NEARBY_CARD_WIDTH, height: VENUE_IMAGE_HEIGHT }}
              resizeMode="cover"
            />
          ) : (
            <View style={{ width: NEARBY_CARD_WIDTH, height: VENUE_IMAGE_HEIGHT }} className="bg-primary-light" />
          )}
          <Pressable
            onPress={onToggleFavorite}
            hitSlop={6}
            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-surface/90 items-center justify-center"
          >
            <Ionicons
              name={isFavorite ? "heart" : "heart-outline"}
              size={12}
              color={isFavorite ? colors.danger : colors.ink}
            />
          </Pressable>
          {distanceKm !== null && (
            <View className="absolute bottom-1 left-1 bg-black/60 rounded-full px-1.5 py-0.5">
              <Text className="text-jazba-white text-[9px] font-semibold">{formatDistanceKm(distanceKm)}</Text>
            </View>
          )}
        </View>
        <View
          className="px-2 pt-1.5 pb-2 justify-center"
          style={{ width: NEARBY_CARD_WIDTH, height: VENUE_TEXT_BLOCK_HEIGHT }}
        >
          <Text className="text-ink font-bold text-[11px]" numberOfLines={1} style={{ maxWidth: CARD_TEXT_MAX_WIDTH }}>
            {venue.name}
          </Text>
          <View className="flex-row items-center mt-0.5" style={{ gap: 3 }}>
            <Ionicons name="star" size={10} color={colors.warning} />
            <Text className="text-muted text-[10px]">{venue.rating.toFixed(1)}</Text>
          </View>
        </View>
      </View>
    </Bouncy>
  );
}
