import PullToRefresh from "../../components/PullToRefresh";
import { useSportFilterStore } from "../../store/sportFilterStore";
import { useEffect, useMemo, useState } from "react";
import { View, Text, FlatList, Pressable } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { Ionicons } from "@expo/vector-icons";
import { useSports } from "../../hooks/useSports";
import { useTopPlayersPaged } from "../../hooks/usePlayers";
import type { TopPlayer } from "../../lib/api/players";
import { computeRankingRating, formatRating, getRatingTierInfo } from "../../lib/playerRating";
import { colors, cardShadow } from "../../constants/theme";
import GradientFill from "../../components/GradientFill";
import SelectSportModal from "../../components/SelectSportModal";
import Bouncy from "../../components/Bouncy";
import FieldInput from "../../components/FieldInput";
import { SkeletonCardRows } from "../../components/Skeleton";
import ListLoadingFooter from "../../components/ListLoadingFooter";
import { PlayerRatingWrap } from "../../components/RatingBadge";

function PlayerRow({
  player,
  rank,
  onPress,
  divider = false,
}: {
  player: TopPlayer;
  rank: number;
  onPress: () => void;
  divider?: boolean;
}) {
  const rating = computeRankingRating(player);
  const tier = getRatingTierInfo(rating);
  const initials = (player.fullName ?? "?").charAt(0).toUpperCase();
  const rankLabel = rank < 10 ? `0${rank}` : `${rank}`;

  const avatarBg = ["#2F5BFF", "#C2370A", "#15803D", "#6D28D9", "#B45309", "#0369A1", "#BE185D"][(player.fullName ?? "").length % 7];
  const twoInitials = (player.fullName ?? "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || initials;

  // Brandbook player row: initials avatar, name, a short sub line and the
  // condensed rating with its tier flame on the right.
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center bg-surface"
      style={{ gap: 11, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: divider ? 1 : 0, borderTopColor: colors.border }}
      accessibilityLabel={`${player.fullName ?? "Player"}, rank ${rankLabel}`}
    >
      <PlayerRatingWrap userId={player.userId} size={38}>
      {player.avatar ? (
        <Image source={{ uri: player.avatar }} style={{ width: 38, height: 38, borderRadius: 19 }} />
      ) : (
        <View className="items-center justify-center" style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: avatarBg }}>
          <Text style={{ color: "#FFFFFF", fontSize: 12 }} className="font-extrabold">{twoInitials}</Text>
        </View>
      )}
      </PlayerRatingWrap>
      <View className="flex-1">
        <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>
          {player.fullName ?? "Player"}
        </Text>
        <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>
          {player.gamesPlayedTotal} games · {tier.label} · {player.followerCount} follower{player.followerCount === 1 ? "" : "s"}
        </Text>
      </View>
      <Ionicons name="flame" size={13} color={tier.color} />
      <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 21, minWidth: 30, textAlign: "right" }}>
        {formatRating(rating)}
      </Text>
    </Pressable>
  );
}

// Shared between the standalone PlayersDashboardScreen (pushed from Home)
// and the Community tab's in-place "Top Players" segment — same list, same
// filter, just embedded under whatever header the caller provides.
export default function PlayersDashboardContent({
  onPressPlayer,
}: {
  onPressPlayer: (userId: string, sport?: { id: string; name: string }) => void;
}) {
  // App-wide, saved sport filter (sportFilterStore.ts).
  const sportId = useSportFilterStore((s) => s.sportId);
  const setSportId = useSportFilterStore((s) => s.setSportId);
  const [search, setSearch] = useState("");
  const [sportSheetOpen, setSportSheetOpen] = useState(false);
  const { data: sports } = useSports();
  // Search runs on the server, a moment after typing stops.
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);
  // 20 players per page, ranked and searched by the database; the next page
  // loads as the list is scrolled.
  const {
    data: pages,
    isLoading,
    refetch,
    isRefetching,
    isPlaceholderData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useTopPlayersPaged(sportId ?? undefined, debouncedSearch);

  const selectedSport = useMemo(() => {
    const match = sportId ? (sports ?? []).find((s) => s.id === sportId) : undefined;
    return match ? { id: match.id, name: match.name } : undefined;
  }, [sportId, sports]);

  // A player keeps their real overall rank while searching, so "3" next to a
  // name always means third overall (for the selected sport).
  const visiblePlayers = useMemo(() => (pages?.pages ?? []).flat(), [pages]);

  // The search bar/filter button render immediately regardless of load
  // state — only the player list area below swaps between a skeleton and
  // the real FlatList, same pattern as every other list screen in the app
  // (SquadsListScreen, GamesListScreen, VenuesListScreen, …) rather than a
  // bare spinner replacing the whole screen.
  const searchAndFilterRow = (
    <View className="px-3.5 flex-row items-center" style={{ paddingTop: 14, marginBottom: 10, gap: 10 }}>
      <View className="flex-1">
        <FieldInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search players by name or ID"
          autoCorrect={false}
          returnKeyType="search"
          left={<Ionicons name="search-outline" size={18} color={colors.muted} style={{ marginRight: 8 }} />}
          right={
            search ? (
              <Ionicons name="close-circle" size={18} color={colors.muted} onPress={() => setSearch("")} />
            ) : undefined
          }
        />
      </View>
      {/* Sport filter — right of the search field. */}
      <Pressable
        onPress={() => setSportSheetOpen(true)}
        className="flex-row items-center bg-surface border border-border"
        style={{ height: 34, paddingHorizontal: 14, borderRadius: 999, gap: 6, maxWidth: 140, ...cardShadow }}
      >
        <Ionicons name="options-outline" size={14} color={colors.primaryDark} />
        <Text className="font-bold" numberOfLines={1} style={{ fontSize: 12.5, color: colors.inkSecondary, flexShrink: 1 }}>
          {sportId ? (sports ?? []).find((sp) => sp.id === sportId)?.name ?? "Sport" : "Sport"}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <>
    {searchAndFilterRow}
    {isLoading ? (
      <View className="px-3.5 pt-1">
        <SkeletonCardRows />
      </View>
    ) : (
      <FlatList
        data={visiblePlayers}
        // The next 20 players load as the list is scrolled.
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
        }}
        onEndReachedThreshold={0.6}
        ListFooterComponent={<ListLoadingFooter visible={!!hasNextPage} />}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.player.userId}
        style={{ marginHorizontal: 14 }}
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={<PullToRefresh refreshing={isRefetching && !isPlaceholderData && !isFetchingNextPage} onRefresh={refetch} />}
        ListEmptyComponent={
          <View className="items-center mt-16" style={{ gap: 12 }}>
            <Ionicons name="trophy-outline" size={48} color={colors.border} />
            <Text className="text-ink font-semibold text-base">
              {search.trim() ? "No players found" : "No players yet"}
            </Text>
            <Text className="text-muted text-sm text-center px-8">
              {search.trim()
                ? "Try a different name."
                : sportId
                  ? "No one has played this sport yet — be the first!"
                  : "Play a game to show up on the leaderboard."}
            </Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const first = index === 0;
          const last = index === visiblePlayers.length - 1;
          // Rows read as one grouped white card (brandbook): outer border
          // and rounded corners only on the first and last row.
          return (
            <View
              style={{
                overflow: "hidden",
                borderLeftWidth: 1,
                borderRightWidth: 1,
                borderTopWidth: first ? 1 : 0,
                borderBottomWidth: last ? 1 : 0,
                borderColor: colors.border,
                borderTopLeftRadius: first ? 18 : 0,
                borderTopRightRadius: first ? 18 : 0,
                borderBottomLeftRadius: last ? 18 : 0,
                borderBottomRightRadius: last ? 18 : 0,
              }}
            >
              <PlayerRow
                player={item.player}
                rank={item.rank}
                divider={!first}
                onPress={() => onPressPlayer(item.player.userId, selectedSport)}
              />
            </View>
          );
        }}
      />
    )}
    <SelectSportModal
      visible={sportSheetOpen}
      onClose={() => setSportSheetOpen(false)}
      sports={sports ?? []}
      selectedSportId={sportId ?? undefined}
      onApply={(id) => {
        setSportId(id ?? null);
        setSportSheetOpen(false);
      }}
    />
    </>
  );
}
