import { GameListingCard, useGameCardActions } from "../../components/ListingCards";
import { useEntryFees } from "../../hooks/useEntryFees";
import { useGlobalSportFilter } from "../../store/sportFilterStore";
import PullToRefresh from "../../components/PullToRefresh";
import { View, Text, FlatList, Pressable, ScrollView } from "react-native";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton, listSearchStyle } from "../../components/BrandHeaderParts";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useGames } from "../../hooks/useGames";
import { hasGameEnded, isGameLive, isGameCompleted, toPlaceholderGameDetail } from "../../lib/api/games";
import { useSports } from "../../hooks/useSports";
import FieldInput from "../../components/FieldInput";
import SelectSportModal from "../../components/SelectSportModal";
import SelectDistanceModal from "../../components/SelectDistanceModal";
import SelectLocationModal from "../../components/SelectLocationModal";
import Bouncy from "../../components/Bouncy";
import { colors } from "../../constants/theme";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";
import type { GameListItem } from "../../lib/api/games";
import type { Database } from "../../types/database.types";
import { useAuthStore } from "../../store/authStore";
import { matchesLocationQuery } from "../../lib/locationFilter";
import BookingsDateRangeModal, { type DateSelection } from "../../components/BookingsDateRangeModal";
import { useDeviceLocation } from "../../hooks/useDeviceLocation";
import { distanceKm, sortNearestFirst } from "../../lib/distance";
import GradientFill from "../../components/GradientFill";
import { SkeletonCardRows } from "../../components/Skeleton";
import CreateTournamentModal from "./CreateTournamentModal";
import CreateGameModal from "./CreateGameModal";
import { useIncrementalList } from "../../hooks/useIncrementalList";
import ListLoadingFooter from "../../components/ListLoadingFooter";

type Nav = NativeStackNavigationProp<GamesStackParamList, "GamesList">;
type GamesListRoute = RouteProp<GamesStackParamList, "GamesList">;

// Matches the header's Create button's rendered footprint (px-3 py-2 +
// "Create" text + its icon) so the card's Join CTA reads as the same size
// even though its own label has no icon and varies ("Join"/"Joined"/"Requested").
const JOIN_BUTTON_MIN_WIDTH = 96;

// Shared fill for the filter-row pills below (All/My Games, Tournaments,
// Location, Sports, Time, Distance) — an active pill renders the brand
// gradient, an inactive one stays flat white, same look as before just with
// a real gradient instead of a flat green.
function FilterPillFill({
  active,
  className,
  style,
  children,
}: {
  active: boolean;
  className?: string;
  style?: object;
  children: ReactNode;
}) {
  if (active) {
    return (
      <GradientFill className={className} style={style}>
        {children}
      </GradientFill>
    );
  }
  return (
    <View className={className} style={{ backgroundColor: colors.surface, ...style }}>
      {children}
    </View>
  );
}

// Short label for the "Time" pill, e.g. "Sep 21".
function formatShortDate(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function GamesListScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<GamesListRoute>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const userId = useAuthStore((s) => s.session?.user.id);
  // App-wide, saved sport filter (sportFilterStore.ts).
  const [selectedSportId, setSelectedSportId] = useGlobalSportFilter();
  const [sportSheetOpen, setSportSheetOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationTags, setLocationTags] = useState<string[]>([]);
  // "All" / "Upcoming" / "Live" / "Completed" / "My Games" pills, the "Time"
  // range pill, and the distance dropdown beside them.
  const [listFilter, setListFilter] = useState<"all" | "upcoming" | "live" | "completed" | "mine">("all");
  const [timeRange, setTimeRange] = useState<DateSelection | null>(null);
  const [timeModalOpen, setTimeModalOpen] = useState(false);
  const DISTANCE_OPTIONS_KM = [5, 10, 20, 30] as const;
  const [distanceKmFilter, setDistanceKmFilter] = useState<number | null>(null);
  const [distanceOpen, setDistanceOpen] = useState(false);
  const { coords: myCoords, status: locationStatus, requestLocation } = useDeviceLocation();
  const myOnly = listFilter === "mine";
  const upcomingOnlyFilter = listFilter === "upcoming";
  const liveOnlyFilter = listFilter === "live";
  const completedOnlyFilter = listFilter === "completed";
  const gameType = route.params?.gameType;
  // Off = only regular games, on = only tournaments — an entry point that
  // opens this screen already scoped to tournaments (e.g. "Explore
  // Tournaments") just starts the toggle on; the user can still flip it.
  const [showTournaments, setShowTournaments] = useState(gameType === "TOURNAMENT");
  const isTournamentList = showTournaments;
  const [createTournamentModalVisible, setCreateTournamentModalVisible] = useState(false);
  const [createGameModalVisible, setCreateGameModalVisible] = useState(false);
  const handleCreatePress = () => {
    if (isTournamentList) {
      setCreateTournamentModalVisible(true);
    } else {
      setCreateGameModalVisible(true);
    }
  };

  // navigation.navigate() re-focuses this screen (already mounted in the
  // stack) instead of remounting it, so a new sportId param wouldn't
  // otherwise reach the useState initializer above — sync it explicitly.
  useEffect(() => {
    if (route.params?.sportId) setSelectedSportId(route.params.sportId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params?.sportId]);

  useEffect(() => {
    setShowTournaments(gameType === "TOURNAMENT");
  }, [gameType]);

  // Arriving from the tab bar's Create (+) menu: open the same Create Game /
  // Create Tournament pop-up as this screen's own Create button.
  const openCreate = route.params?.openCreate;
  useEffect(() => {
    if (!openCreate) return;
    if (gameType === "TOURNAMENT") setCreateTournamentModalVisible(true);
    else setCreateGameModalVisible(true);
    navigation.setParams({ openCreate: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreate]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data: sports } = useSports();
  const { data: gamesData, isLoading, isRefetching, refetch } = useGames({
    sportId: selectedSportId,
    gameType: showTournaments ? "TOURNAMENT" : "REGULAR",
  });
  // The search box matches a game's name/ID, its sport, and its venue/location.
  const searched = debouncedSearch
    ? (gamesData ?? []).filter((g) =>
        [g.title, g.game_code, g.sports?.name, g.venues?.name, g.venues?.city, g.venues?.address, g.custom_venue_name].some(
          (v) => !!v && v.toLowerCase().includes(debouncedSearch.toLowerCase())
        )
      )
    : gamesData;
  const locationFiltered = locationTags.length > 0
    ? (searched ?? []).filter((g) =>
        matchesLocationQuery(
          [g.venues?.name, g.venues?.city, g.venues?.address, g.custom_venue_name],
          locationTags
        )
      )
    : searched;
  const scoped = myOnly
    ? (locationFiltered ?? []).filter(
        (g) =>
          g.creator_id === userId ||
          (!!userId && (g.co_host_ids ?? []).includes(userId)) ||
          g.game_players.some((p) => p.user_id === userId && p.status === "JOINED") ||
          g.tournament_teams.some((t) =>
            t.tournament_team_members.some((m) => m.user_id === userId && m.status === "JOINED")
          )
      )
    : upcomingOnlyFilter
    ? (locationFiltered ?? []).filter(
        (g) => !hasGameEnded(g.game_date, g.end_date, g.end_time) && !isGameLive(g.game_date, g.start_time, g.end_date, g.end_time)
      )
    : liveOnlyFilter
    ? (locationFiltered ?? []).filter((g) => isGameLive(g.game_date, g.start_time, g.end_date, g.end_time))
    : completedOnlyFilter
    ? (locationFiltered ?? []).filter((g) => isGameCompleted(g))
    : locationFiltered;
  // "Time": only games whose date falls inside the picked range (a
  // multi-day tournament counts if any of its days overlap the range).
  const upcomingOnly = timeRange
    ? (scoped ?? []).filter((g) => (g.end_date ?? g.game_date) >= timeRange.start && g.game_date <= timeRange.end)
    : scoped;
  // "Latest" = most recently posted first; "Soonest" = earliest start first (server order).
  const latestFirst = [...(upcomingOnly ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  // A game with no venue coordinates (custom/text-only venue) has no known
  // distance, so it's left out once a distance filter is on — same "unknown
  // distance is treated as not near you" rule the Home screen's distance
  // sort already uses (see withDistance there).
  const games =
    distanceKmFilter != null && myCoords
      ? latestFirst.filter((g) => {
          const lat = g.venues?.latitude;
          const lng = g.venues?.longitude;
          if (lat == null || lng == null) return false;
          return distanceKm(myCoords.latitude, myCoords.longitude, lat, lng) <= distanceKmFilter;
        })
      : latestFirst;

  // Join / pick-a-team actions behind each card's Join button (shared with
  // Home's near-you rows — ListingCards.tsx).
  const gameActions = useGameCardActions();
  const qc = useQueryClient();

  // Nearest first (same rule as Home's near-you rows — see sortNearestFirst).
  const nearestGames = useMemo(
    () => sortNearestFirst(games ?? [], myCoords, (g) => ({ lat: g.venues?.latitude ?? g.custom_venue_lat, lng: g.venues?.longitude ?? g.custom_venue_lng })),
    [games, myCoords]
  );
  const listPage = useIncrementalList(nearestGames);
  const { data: entryFees } = useEntryFees((games ?? []).map((g) => g.id));

  return (
    <View className="flex-1 bg-app">
      {/* Compact dark header; filter, create, and back actions are unchanged. */}
      <BrandHeader style={{ paddingTop: insets.top + 8, paddingBottom: 11, paddingHorizontal: 16 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          {navigation.canGoBack() && <BrandIconButton onPress={() => navigation.goBack()} />}
          <BrandHeaderTitle
            title={gameType === "TOURNAMENT" ? "Tournaments" : "Games"}
            subtitle={isTournamentList ? "Find and join tournaments nearby" : "Find and join games nearby"}
          />
          <BrandHeaderPill active icon="add" label="Create" onPress={handleCreatePress} />
        </View>
      </BrandHeader>
      {/* Search and filters sit on the page, right under the header. */}
      <View style={{ paddingHorizontal: 16, paddingTop: 2 }}>

        {/* Search — the sport filter used to sit as an icon button here; it's
            now the "Sports" pill in the filter row below instead. */}
        <View style={{ marginTop: 10 }}>
          <FieldInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder={isTournamentList ? "Search tournaments..." : "Search games, tournaments..."}
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            containerStyle={listSearchStyle}
            style={{ fontSize: 14 }}
            left={<Ionicons name="search-outline" size={18} color={colors.muted} style={{ marginRight: 10 }} />}
          />
        </View>

        {/* Status row: All / Upcoming / Live / Completed / My Games. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 10, marginHorizontal: -16 }}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        >
          {(
            [
              { key: "all", label: "All" },
              { key: "upcoming", label: "Upcoming" },
              { key: "live", label: "Live" },
              { key: "completed", label: "Completed" },
              { key: "mine", label: isTournamentList ? "My Tournaments" : "My Games" },
            ] as const
          ).map((p) => {
            const active = listFilter === p.key;
            return (
              <BrandHeaderPill tone="light"
                key={p.key}
                label={p.label}
                active={active}
                onPress={() => {
                  setDistanceOpen(false);
                  // Tapping the already-active pill again clears it back to
                  // "All" instead of just re-selecting itself — "All" has no
                  // pill of its own to tap, so it's the natural reset state.
                  setListFilter(active && p.key !== "all" ? "all" : p.key);
                }}
              />
            );
          })}
        </ScrollView>

        {/* Filter row: Location / Sports / Distance / Date sheets. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 10, marginHorizontal: -16 }}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        >
          <BrandHeaderPill tone="light"
            icon="location-outline"
            active={locationTags.length > 0}
            onPress={() => setLocationOpen(true)}
            label={
              locationTags.length > 0
                ? locationTags.length === 1
                  ? locationTags[0]
                  : `${locationTags.length} locations`
                : "Location"
            }
          />
          <BrandHeaderPill tone="light"
            label="Sports"
            trailingIcon="chevron-down"
            active={!!selectedSportId}
            onPress={() => {
              setDistanceOpen(false);
              setSportSheetOpen(true);
            }}
          />
          <BrandHeaderPill tone="light"
            label={distanceKmFilter != null ? `${distanceKmFilter} km` : "Distance"}
            trailingIcon="chevron-down"
            active={distanceKmFilter != null}
            onPress={() => {
              // Ask for location the first time this is opened, same as the
              // Home screen's "near you" sections — a denied/pending permission
              // just means the km options won't be able to filter anything yet.
              if (locationStatus !== "granted") requestLocation();
              setDistanceOpen(true);
            }}
          />
          <BrandHeaderPill tone="light"
            icon="calendar-outline"
            active={!!timeRange}
            onPress={() => {
              setDistanceOpen(false);
              setTimeModalOpen(true);
            }}
            label={
              timeRange
                ? timeRange.start === timeRange.end
                  ? formatShortDate(timeRange.start)
                  : `${formatShortDate(timeRange.start)} - ${formatShortDate(timeRange.end)}`
                : "Date"
            }
          >
            {timeRange ? (
              // Separate tap target from the pill itself — clears the range
              // without reopening the calendar.
              <Pressable onPress={() => setTimeRange(null)} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color="#0B0B14" />
              </Pressable>
            ) : null}
          </BrandHeaderPill>
        </ScrollView>
      </View>
      <View style={{ height: 16 }} />

      <SelectDistanceModal
        visible={distanceOpen}
        onClose={() => setDistanceOpen(false)}
        options={DISTANCE_OPTIONS_KM}
        selectedKm={distanceKmFilter}
        locationDenied={locationStatus === "denied"}
        onApply={(km) => {
          setDistanceKmFilter(km);
          setDistanceOpen(false);
        }}
      />

      <SelectLocationModal
        visible={locationOpen}
        onClose={() => setLocationOpen(false)}
        value={locationTags}
        onApply={(locs) => {
          setLocationTags(locs);
          setLocationOpen(false);
        }}
      />
      <SelectSportModal
        visible={sportSheetOpen}
        onClose={() => setSportSheetOpen(false)}
        sports={sports ?? []}
        selectedSportId={selectedSportId}
        onApply={(id) => {
          setSelectedSportId(id);
          setSportSheetOpen(false);
        }}
      />
      <BookingsDateRangeModal
        visible={timeModalOpen}
        initialSelection={timeRange}
        onClose={() => setTimeModalOpen(false)}
        onSave={(selection) => {
          setTimeRange(selection);
          setTimeModalOpen(false);
        }}
        onClear={() => {
          setTimeRange(null);
          setTimeModalOpen(false);
        }}
      />

      {/* Games list */}
      {isLoading ? (
        <View className="px-3.5 pt-1">
          <SkeletonCardRows />
        </View>
      ) : (
        <FlatList
          data={listPage.visible}
          // Cards appear 10 at a time as the list is scrolled.
          onEndReached={listPage.loadMore}
          onEndReachedThreshold={0.6}
          ListFooterComponent={<ListLoadingFooter visible={listPage.hasMore} />}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 20, paddingTop: 4, gap: 10 }}
          refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
          ListEmptyComponent={
            debouncedSearch || locationTags.length > 0 || listFilter !== "all" || timeRange ? (
              <View className="items-center mt-16" style={{ gap: 12 }}>
                <Ionicons name="search-outline" size={48} color={colors.border} />
                <Text className="text-ink font-semibold text-base">
                  No {isTournamentList ? "tournaments" : "games"} found
                </Text>
                <Text className="text-muted text-sm text-center px-8">
                  {debouncedSearch && locationTags.length > 0
                    ? `No ${isTournamentList ? "tournaments" : "games"} match "${debouncedSearch}" near "${locationTags.join(", ")}".`
                    : locationTags.length > 0
                      ? `No ${isTournamentList ? "tournaments" : "games"} found near "${locationTags.join(", ")}".`
                      : debouncedSearch
                        ? `No ${isTournamentList ? "tournaments" : "games"} match "${debouncedSearch}". Try a different name or ${isTournamentList ? "tournament" : "game"} ID.`
                        : `You haven't created any ${isTournamentList ? "tournaments" : "games"} yet.`}
                </Text>
              </View>
            ) : (
              <View className="items-center mt-16" style={{ gap: 12 }}>
                <Ionicons name="tennisball-outline" size={48} color={colors.border} />
                <Text className="text-ink font-semibold text-base">
                  No {isTournamentList ? "tournaments" : "games"} yet
                </Text>
                <Text className="text-muted text-sm text-center px-8">
                  Be the first to create a {isTournamentList ? "tournament" : "game"} and invite players to join!
                </Text>
                <Pressable onPress={handleCreatePress} className="mt-2">
                  <GradientFill className="rounded-xl px-6 py-3">
                    <Text className="text-jazba-white font-semibold">
                      Create a {isTournamentList ? "Tournament" : "Game"}
                    </Text>
                  </GradientFill>
                </Pressable>
              </View>
            )
          }
          renderItem={({ item, index }) => (
            <GameListingCard
              game={item}
              currentUserId={userId}
              index={index}
              onPress={() => {
                // Any team-based game (a real tournament, or a regular game
                // created with the team-join flow — every new one is) opens
                // into the Hub, same tabs either way; only an old-style flat
                // player-list game still has its own GameDetail page, since
                // the Hub has no fallback UI for that legacy shape.
                if (item.number_of_teams != null) {
                  // Seed the Hub's own query with what this card already has
                  // in memory so it renders instantly instead of a spinner,
                  // then invalidate so the real fetch still runs right
                  // behind it and fills in whatever this card didn't have.
                  qc.setQueryData(["game", item.id], toPlaceholderGameDetail(item));
                  qc.invalidateQueries({ queryKey: ["game", item.id] });
                  navigation.navigate("TournamentMatches", { gameId: item.id });
                } else {
                  navigation.navigate("GameDetail", { gameId: item.id });
                }
              }}
              individualFee={entryFees?.get(item.id)}
              onPlusPress={() => {
                if (item.number_of_teams != null) {
                  qc.setQueryData(["game", item.id], toPlaceholderGameDetail(item));
                  qc.invalidateQueries({ queryKey: ["game", item.id] });
                  navigation.navigate("TournamentMatches", { gameId: item.id, initialTab: "JOIN" });
                } else {
                  navigation.navigate("GameDetail", { gameId: item.id });
                }
              }}
              onJoinPress={() => gameActions.join(item)}
              onTeamJoinPress={() => gameActions.teamJoin(item)}
            />
          )}
        />
      )}

      <CreateTournamentModal
        visible={createTournamentModalVisible}
        onClose={() => setCreateTournamentModalVisible(false)}
      />

      <CreateGameModal
        visible={createGameModalVisible}
        onClose={() => setCreateGameModalVisible(false)}
      />

      {gameActions.modal}
    </View>
  );
}
