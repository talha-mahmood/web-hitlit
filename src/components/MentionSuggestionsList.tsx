import { View, Text, Pressable, ActivityIndicator, useWindowDimensions, ScrollView as RNScrollView } from "react-native";
import { SunsetBackdrop } from "./GradientFill";
import Image from "./images/OptimizedImage";
// Gesture Handler's ScrollView (not RN's) because this dropdown is
// absolutely placed outside the composer's bounds, and a plain RN
// ScrollView there has been unreliable for drags on Android. Deliberately
// *not* using `shouldActivateOnStart` here (an earlier attempt did): that
// flag makes the native pan handler activate immediately on touch-down,
// before a child Pressable's own tap gesture ever gets to complete — it
// fixed drags starting anywhere on the row, but it also broke every pill's
// onPress except the very first one. Plain RN Pressable children (same as
// every other filter row in the app) work correctly without it.
import { ScrollView } from "react-native-gesture-handler";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, heroShadow } from "../constants/theme";
import type { MentionSuggestion, MentionFilterType } from "../lib/api/mentions";
import type { MentionEntityType } from "../lib/mentionParser";
import { PlayerRatingWrap } from "./RatingBadge";

// "Team"/"Club" icons match CreateSquadScreen's own type-picker chips, for
// the same kinds — kept consistent rather than inventing new iconography
// here. Every real squad kind now gets its own pill (Team/Club/Training
// Camp/Group), same granularity CreateSquadScreen/SquadsListScreen already
// expose, instead of folding them into one combined "Group" pill.
const TYPE_FILTERS: { type: MentionFilterType | undefined; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { type: undefined, label: "All", icon: "apps-outline" },
  { type: "player", label: "Players", icon: "person-outline" },
  { type: "game", label: "Games", icon: "game-controller-outline" },
  { type: "tournament", label: "Tournaments", icon: "trophy-outline" },
  { type: "team", label: "Team", icon: "shirt-outline" },
  { type: "club", label: "Club", icon: "people-outline" },
  { type: "training_camp", label: "Training Camp", icon: "barbell-outline" },
  { type: "group", label: "Group", icon: "person-circle-outline" },
  { type: "event", label: "Events", icon: "calendar-outline" },
];

// Per-type accent — a small colored badge on every row so the type reads at
// a glance even before you reach the subtitle text (matches the "⚽ Player /
// 🏆 Tournament" visual grouping from the spec). Keyed on the stored entity
// type (not the finer-grained filter pills above) — a squad's own badge
// still just reads "Group" regardless of which squad-kind pill found it,
// since that's what it's actually stored/navigated as (see mentions.ts).
const TYPE_META: Record<MentionEntityType, { icon: keyof typeof MaterialCommunityIcons.glyphMap; bg: string; fg: string; label: string }> = {
  player: { icon: "account", bg: colors.infoLight, fg: "#2F5BFF", label: "Player" },
  game: { icon: "calendar-star", bg: colors.primaryLight, fg: colors.primaryDark, label: "Game" },
  tournament: { icon: "trophy", bg: "#FFFBEB", fg: "#D97706", label: "Tournament" },
  squad: { icon: "account-group", bg: "#FDF2F8", fg: "#DB2777", label: "Group" },
  event: { icon: "calendar-star", bg: "#ECFDF5", fg: "#059669", label: "Event" },
  team: { icon: "shield-account", bg: "#FDF2F8", fg: "#DB2777", label: "Team" },
  all: { icon: "account-group", bg: colors.primaryLight, fg: colors.primaryDark, label: "Everyone" },
};

function SuggestionRow({ item, onPress }: { item: MentionSuggestion; onPress: () => void }) {
  const meta = TYPE_META[item.entityType];
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center px-3 py-2.5"
      style={{ gap: 10 }}
    >
      <PlayerRatingWrap userId={item.entityType === "player" ? item.entityId : null} size={36}>
      {item.entityType === "player" && item.avatar ? (
        <Image source={{ uri: item.avatar }} style={{ width: 36, height: 36, borderRadius: 18 }} />
      ) : (
        <View
          className="items-center justify-center rounded-full"
          style={{ width: 36, height: 36, backgroundColor: meta.bg }}
        >
          <MaterialCommunityIcons name={meta.icon} size={18} color={meta.fg} />
        </View>
      )}
      </PlayerRatingWrap>
      <View className="flex-1">
        <Text className="text-ink font-bold text-sm" numberOfLines={1}>
          {item.displayName}
        </Text>
        <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
          {item.subtitle}
        </Text>
      </View>
      <View className="rounded-full px-2 py-1" style={{ backgroundColor: meta.bg }}>
        <Text className="text-[10px] font-bold" style={{ color: meta.fg }}>
          {item.badgeLabel ?? meta.label}
        </Text>
      </View>
    </Pressable>
  );
}

export default function MentionSuggestionsList({
  visible,
  position,
  query,
  activeType,
  onChangeType,
  suggestions,
  isLoading,
  isError,
  onSelect,
}: {
  visible: boolean;
  // Anchored to the composer that owns it — "above" opens upward (composer
  // sits at the bottom of the screen), "below" opens downward (composer
  // sits at the top).
  position: "above" | "below";
  query: string;
  activeType: MentionFilterType | undefined;
  onChangeType: (type: MentionFilterType | undefined) => void;
  suggestions: MentionSuggestion[];
  isLoading: boolean;
  isError: boolean;
  onSelect: (item: MentionSuggestion) => void;
}) {
  const { height: windowHeight } = useWindowDimensions();

  if (!visible) return null;

  // Laid out in normal flow inside the composer's own box (the composer
  // renders it above or below its input row) — an absolutely placed
  // dropdown hanging outside the composer's bounds still got taps, but
  // native drags never reached its horizontal filter row, so it couldn't
  // scroll.
  const anchorStyle = position === "above" ? { marginTop: 8 } : { marginBottom: 8 };

  return (
    <View
      className="bg-surface"
      style={{
        ...anchorStyle,
        borderRadius: 16,
        height: windowHeight * 0.32,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: colors.border,
        ...heroShadow,
      }}
    >
      {/* Filter pills scroll exactly like the Clubs listing's filter row
          (SquadsListScreen): plain RN horizontal ScrollView, no directional
          lock. keyboardShouldPersistTaps stays so tapping a pill doesn't
          close the composer's keyboard. */}
      <RNScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 8, gap: 8, alignItems: "center" }}
        style={{ flexGrow: 0, height: 52, borderBottomWidth: 1, borderBottomColor: colors.border }}
      >
        {TYPE_FILTERS.map((f) => {
          const active = activeType === f.type;
          return (
            <Pressable
              key={f.label}
              onPress={() => onChangeType(f.type)}
              className="flex-row items-center rounded-full"
              style={{
                paddingHorizontal: 12,
                paddingVertical: 7,
                gap: 5,
                backgroundColor: active ? colors.primary : colors.surfaceOverlay,
              }}
            >
              {active ? <SunsetBackdrop radius={999} /> : null}
              <Ionicons name={f.icon} size={13} color={active ? "white" : colors.muted} />
              <Text className="text-xs font-semibold" style={{ color: active ? "white" : colors.muted }}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </RNScrollView>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      ) : isError ? (
        <View className="flex-1 items-center justify-center px-4">
          <Ionicons name="cloud-offline-outline" size={20} color={colors.muted} />
          <Text className="text-muted text-xs mt-1.5 text-center">Couldn't search right now.</Text>
        </View>
      ) : query.trim().length === 0 ? (
        <View className="flex-1 items-center justify-center px-4">
          <Text className="text-muted text-xs text-center">
            Keep typing a name to find a player, game, tournament, team, club, training camp, group, or event.
          </Text>
        </View>
      ) : suggestions.length === 0 ? (
        <View className="flex-1 items-center justify-center px-4">
          <Ionicons name="search-outline" size={20} color={colors.muted} />
          <Text className="text-muted text-xs mt-1.5 text-center">No matches for "{query.trim()}".</Text>
        </View>
      ) : (
        <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
          {suggestions.map((item) => (
            <SuggestionRow key={`${item.entityType}:${item.entityId}`} item={item} onPress={() => onSelect(item)} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}
