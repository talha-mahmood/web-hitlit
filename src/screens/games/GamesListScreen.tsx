import PullToRefresh from "../../components/PullToRefresh";
import { View, Text, FlatList, Pressable, ActivityIndicator, Alert, ScrollView } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton, brandHeaderSearchStyle } from "../../components/BrandHeaderParts";
import Image from "../../components/images/OptimizedImage";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useState, useEffect, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useGames, useJoinGame, useLeaveGame } from "../../hooks/useGames";
import { hasGameEnded, isGameLive, toPlaceholderGameDetail } from "../../lib/api/games";
import { useRequestToJoinTeam } from "../../hooks/useTournamentTeams";
import { useSports } from "../../hooks/useSports";
import FieldInput from "../../components/FieldInput";
import SelectSportModal from "../../components/SelectSportModal";
import SelectDistanceModal from "../../components/SelectDistanceModal";
import SelectLocationModal from "../../components/SelectLocationModal";
import { SPORT_ICON_BADGE_SIZE } from "../../components/SportsBySportSection";
import JoinRequestModal from "../../components/JoinRequestModal";
import SelectJoinTeamModal, { type JoinableTeam } from "../../components/SelectJoinTeamModal";
import Bouncy from "../../components/Bouncy";
import AvatarStack from "../../components/AvatarStack";
import { BrandPill } from "../../components/HomeWideCards";
import { BrandGameTile } from "../../components/BrandSportVisual";
import { colors, cardShadow, primaryButtonShadow, LIST_CARD_MIN_HEIGHT } from "../../constants/theme";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";
import type { GameListItem } from "../../lib/api/games";
import type { Database } from "../../types/database.types";
import { useAuthStore } from "../../store/authStore";
import { GAME_SKILL_COLORS, timeBadgeColor } from "../../lib/badgeColors";
import { getSportCardThumb } from "../../lib/sportImages";
import { getSportIcon } from "../../lib/sportIcons";
import { matchesLocationQuery } from "../../lib/locationFilter";
import BookingsDateRangeModal, { type DateSelection } from "../../components/BookingsDateRangeModal";
import { useDeviceLocation } from "../../hooks/useDeviceLocation";
import { distanceKm } from "../../lib/distance";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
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

function formatTimeRange(startTime: string, endTime: string): string {
  const fmt = (t: string) =>
    new Date(`2000-01-01T${t}`).toLocaleTimeString("en-PK", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  return `${fmt(startTime)} - ${fmt(endTime)}`;
}

// Same "Today"/"Tomorrow"/date idea as badgeColors' dayLabel, but without
// the weekday — the card is tight on space, so just the date is enough
// here (the detail screen still shows the full day name).
function cardDayLabel(dateStr: string): string {
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  if (isSameDay(date, today)) return "Today";
  if (isSameDay(date, tomorrow)) return "Tomorrow";
  return date.toLocaleDateString("en-PK", { month: "short", day: "numeric" });
}

// A multi-day tournament shows a date range instead of a single day + time.
function formatDateRange(gameDate: string, endDate: string): string {
  const [sy, sm, sd] = gameDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const start = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  const fmt = (d: Date, withYear: boolean) =>
    d.toLocaleDateString("en-PK", { month: "short", day: "numeric", year: withYear ? "numeric" : undefined });
  const sameYear = sy === ey;
  return `${fmt(start, !sameYear)} - ${fmt(end, true)}`;
}

// Short label for the "Time" pill, e.g. "Sep 21".
function formatShortDate(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function GameCard({
  game,
  onPress,
  onJoinPress,
  onTeamJoinPress,
  onCancelRequestPress,
  currentUserId,
  index,
}: {
  game: GameListItem;
  onPress: () => void;
  // Regular games only — opens the join-request modal right from the card.
  onJoinPress: () => void;
  // Team-based games/tournaments — opens the "pick a team" sheet instead.
  onTeamJoinPress: () => void;
  // Withdraws the user's own pending join request (regular games).
  onCancelRequestPress: () => void;
  currentUserId?: string;
  index: number;
}) {
  const isTournament = game.game_type === "TOURNAMENT";
  // True for real tournaments and for regular games created with the newer
  // team-based join flow (2 teams by default) — false only for old-style
  // regular games that still use the flat game_players join list.
  const isTeamBased = game.number_of_teams != null;
  const joined = game.game_players.filter((p) => p.status === "JOINED");
  const hasJoinedTeam =
    isTeamBased &&
    !!currentUserId &&
    game.tournament_teams.some(
      (t) => t.status !== "REJECTED" && t.tournament_team_members.some((m) => m.user_id === currentUserId && m.status === "JOINED")
    );
  const hasJoined = isTeamBased ? hasJoinedTeam : game.game_players.some((p) => p.user_id === currentUserId && p.status === "JOINED");
  const hasRequested = !isTeamBased && game.game_players.some((p) => p.user_id === currentUserId && p.status === "PENDING");
  // Only teams the host has actually approved count toward the roster — a
  // team that's still forming or awaiting approval hasn't secured a slot
  // yet, so it shouldn't move the "X/Y teams" count.
  const approvedTeams = game.tournament_teams.filter((t) => t.status === "APPROVED");
  const requiredTeams = game.number_of_teams ?? 0;
  const spotsLeft = game.max_players - joined.length;
  const teamsLeft = requiredTeams - approvedTeams.length;
  const isFull = game.status === "FULL" || (isTeamBased ? teamsLeft <= 0 : spotsLeft <= 0);
  const isCompleted = game.status === "COMPLETED";
  const isMyGame = game.creator_id === currentUserId || (!!currentUserId && (game.co_host_ids ?? []).includes(currentUserId));
  const skill = game.skill_level;
  const skillColor = skill ? GAME_SKILL_COLORS[skill] : null;
  const skillLabel =
    skill === "BEGINNER" ? "Beginner" :
    skill === "INTERMEDIATE" ? "Intermediate" :
    skill === "ADVANCED" ? "Advanced" :
    skill === "PRO" ? "Pro" : null;

  const badgeLabel =
    isTournament && game.end_date && game.end_date !== game.game_date
      ? formatDateRange(game.game_date, game.end_date)
      : `${cardDayLabel(game.game_date)} · ${formatTimeRange(game.start_time, game.end_time)}`;
  // Varies by time of day for every card, tournament or not — a single
  // flat tournament color read as monotone next to the games' own variety.
  const badgeColor = timeBadgeColor(game.start_time);

  const sportName = game.sports?.name ?? "";
  const sportPhoto = getSportCardThumb(sportName);
  const sportGlyph = getSportIcon(sportName);
  // The title/location/people rows keep clear of the sport picture on the right.
  const rightGutter = { paddingRight: 92 };

  return (
    <Animated.View entering={FadeInDown.duration(400).delay(Math.min(index, 8) * 60)}>
      <Bouncy
        onPress={onPress}
        // Spacing between cards comes from the FlatList's own
        // contentContainerStyle gap below, not a className margin here —
        // Bouncy's explicit style prop (needed for the press animation)
        // takes priority over a className-derived margin, so a margin set
        // here never actually showed up.
        style={{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 18 }}
        scaleTo={0.98}
      >
        {/* Brandbook row card (same as Home): sport tile · title + day badge ·
            venue · time · people + action pill. */}
        <View
          className="border border-border bg-surface flex-row"
          style={{ borderRadius: 18, padding: 12, gap: 12, alignItems: "center" }}
        >
          <BrandGameTile id={game.id} sport={sportName} imageUrl={game.icon_url} size={62} />

          <View style={{ flex: 1, minWidth: 0 }}>
            <View className="flex-row items-center" style={{ gap: 6 }}>
              <Text className="text-ink font-bold flex-1" style={{ fontSize: 13.5 }} numberOfLines={1}>
                {game.title}
              </Text>
              <View className="items-center justify-center" style={{ backgroundColor: badgeColor, paddingHorizontal: 7, height: 20, borderRadius: 6, flexShrink: 0 }}>
                <Text style={{ color: "#FFFFFF", fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 12, letterSpacing: 1.1, textTransform: "uppercase" }} numberOfLines={1}>
                  {isTournament && game.end_date && game.end_date !== game.game_date ? formatDateRange(game.game_date, game.end_date) : cardDayLabel(game.game_date)}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center" style={{ gap: 5, marginTop: 3 }}>
              <Ionicons name="location-outline" size={12} color={colors.muted} />
              <Text className="text-muted flex-1" style={{ fontSize: 11.5 }} numberOfLines={1}>
                {game.venues
                  ? `${game.venues.name}${game.venues.city ? ` · ${game.venues.city}` : ""}`
                  : game.custom_venue_name ?? "Location not set"}
              </Text>
            </View>

            <View className="flex-row items-center" style={{ gap: 5, marginTop: 3 }}>
              <Ionicons name="time-outline" size={12} color={colors.muted} />
              <Text className="text-muted flex-1" style={{ fontSize: 11.5 }} numberOfLines={1}>
                {formatTimeRange(game.start_time, game.end_time)}
              </Text>
            </View>

            <View className="flex-row items-center justify-between" style={{ marginTop: 8, gap: 8 }}>
              <View className="flex-row items-center flex-1" style={{ gap: 6, minWidth: 0 }}>
                <AvatarStack
                  people={joined.map((p) => ({
                    avatar: p.profiles?.avatar ?? null,
                    name: p.profiles?.full_name ?? p.manual_name ?? null,
                  }))}
                  size={24}
                />
                <Text className="text-muted font-semibold" style={{ fontSize: 11, flexShrink: 1 }} numberOfLines={1}>
                  <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 17 }}>
                    {isTeamBased ? `${approvedTeams.length}/${requiredTeams}` : `${joined.length}/${game.max_players}`}
                  </Text>{" "}
                  {isTeamBased ? "teams" : "joined"}
                </Text>
              </View>
              <View style={{ flexShrink: 0 }}>
                {isMyGame ? (
                  <BrandPill label={isTournament ? "My Tournament" : "My Game"} kind="soft" />
                ) : isCompleted ? (
                  <BrandPill label="Completed" kind="line" />
                ) : isFull && !hasJoined ? (
                  <BrandPill label="Full" kind="mute" />
                ) : hasRequested && !hasJoined ? (
                  <View className="flex-row" style={{ gap: 6 }}>
                    <BrandPill label="Requested" kind="line" />
                    <Bouncy onPress={onCancelRequestPress} scaleTo={0.94}>
                      <BrandPill label="Cancel" kind="line" />
                    </Bouncy>
                  </View>
                ) : (
                  <Bouncy
                    onPress={isTeamBased ? (hasJoined ? onPress : onTeamJoinPress) : onJoinPress}
                    scaleTo={0.94}
                  >
                    {hasJoined ? (
                      <BrandPill label="Joined" kind="soft" />
                    ) : (
                      <BrandPill label="Join" kind="pri" />
                    )}
                  </Bouncy>
                )}
              </View>
            </View>
          </View>
        </View>
      </Bouncy>
    </Animated.View>
  );
}

export default function GamesListScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<GamesListRoute>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const userId = useAuthStore((s) => s.session?.user.id);
  const [selectedSportId, setSelectedSportId] = useState<string | undefined>(
    route.params?.sportId
  );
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
    setSelectedSportId(route.params?.sportId);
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
    ? (locationFiltered ?? []).filter((g) => g.status === "COMPLETED")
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

  // Join-request modal is a single shared instance (not one per card) —
  // this tracks which regular game (if any) it's currently open for.
  const [joinTargetGame, setJoinTargetGame] = useState<GameListItem | null>(null);
  const joinGame = useJoinGame();
  const leaveGame = useLeaveGame();
  const handleCancelRequest = (game: GameListItem) => {
    if (!userId) return;
    Alert.alert("Cancel Request", `Withdraw your request to join "${game.title}"?`, [
      { text: "Keep Request", style: "cancel" },
      {
        text: "Withdraw",
        style: "destructive",
        onPress: () =>
          leaveGame.mutate(
            { gameId: game.id, userId },
            { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not withdraw. Try again.")) }
          ),
      },
    ]);
  };
  // Same shared-instance pattern for team-based games/tournaments — picking
  // a team here joins it directly (see requestToJoinTeam's rejoin-safe
  // upsert), no host approval step needed.
  const [teamJoinTargetGame, setTeamJoinTargetGame] = useState<GameListItem | null>(null);
  const qc = useQueryClient();
  const requestToJoinTeam = useRequestToJoinTeam(teamJoinTargetGame?.id ?? "");
  const joinableTeams: JoinableTeam[] = teamJoinTargetGame
    ? teamJoinTargetGame.tournament_teams
        .filter((t) => t.status !== "REJECTED")
        .filter((t) => {
          const joinedCount = t.tournament_team_members.filter((m) => m.status === "JOINED").length;
          const requiredSize = teamJoinTargetGame.players_per_team ?? 0;
          return requiredSize <= 0 || joinedCount < requiredSize;
        })
        .map((t) => ({
          id: t.id,
          name: t.name,
          joinedCount: t.tournament_team_members.filter((m) => m.status === "JOINED").length,
          requiredSize: teamJoinTargetGame.players_per_team ?? 0,
        }))
    : [];
  const handleSelectJoinTeam = (teamId: string) => {
    if (!userId || !teamJoinTargetGame) return;
    requestToJoinTeam.mutate(
      { teamId, userId },
      {
        onSuccess: () => {
          setTeamJoinTargetGame(null);
          qc.invalidateQueries({ queryKey: ["games"] });
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not join this team.")),
      }
    );
  };
  const handleSubmitJoinRequest = (
    skillLevel: Database["public"]["Enums"]["skill_level_type"] | null,
    location: string
  ) => {
    if (!userId || !joinTargetGame) return;
    joinGame.mutate(
      { gameId: joinTargetGame.id, userId, skillLevel, location },
      {
        onSuccess: () => setJoinTargetGame(null),
        onError: (err) =>
          Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request.")),
      }
    );
  };

  const listPage = useIncrementalList(games ?? []);

  return (
    <View className="flex-1 bg-app">
      {/* Compact dark header; filter, create, and back actions are unchanged. */}
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingBottom: 14, paddingHorizontal: 16 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          {navigation.canGoBack() && <BrandIconButton onPress={() => navigation.goBack()} />}
          <BrandHeaderTitle
            title={gameType === "TOURNAMENT" ? "Tournaments" : "Games"}
            subtitle={isTournamentList ? "Find and join tournaments nearby" : "Find and join games nearby"}
          />
          <BrandHeaderPill active icon="add" label="Create" onPress={handleCreatePress} />
        </View>

        {/* Search — the sport filter used to sit as an icon button here; it's
            now the "Sports" pill in the filter row below instead. */}
        <View style={{ marginTop: 14 }}>
          <FieldInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder={isTournamentList ? "Search tournaments..." : "Search games, tournaments..."}
            placeholderTextColor="rgba(255,255,255,0.6)"
            autoCapitalize="none"
            autoCorrect={false}
            containerStyle={brandHeaderSearchStyle}
            style={{ fontSize: 14 }}
            left={<Ionicons name="search-outline" size={18} color="rgba(255,255,255,0.6)" style={{ marginRight: 10 }} />}
          />
        </View>

        {/* Status row: All / Upcoming / Live / Completed / My Games. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 14, marginHorizontal: -16 }}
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
              <BrandHeaderPill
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
          <BrandHeaderPill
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
          <BrandHeaderPill
            label="Sports"
            trailingIcon="chevron-down"
            active={!!selectedSportId}
            onPress={() => {
              setDistanceOpen(false);
              setSportSheetOpen(true);
            }}
          />
          <BrandHeaderPill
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
          <BrandHeaderPill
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
      </BrandHeader>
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
            <GameCard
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
              onJoinPress={() => setJoinTargetGame(item)}
              onCancelRequestPress={() => handleCancelRequest(item)}
              onTeamJoinPress={() => setTeamJoinTargetGame(item)}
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

      <JoinRequestModal
        visible={!!joinTargetGame}
        onClose={() => setJoinTargetGame(null)}
        onSubmit={handleSubmitJoinRequest}
        submitting={joinGame.isPending}
        title="Request to Join"
        subtitle={
          joinTargetGame && joinTargetGame.entry_fee > 0
            ? `Entry fee: Rs ${joinTargetGame.entry_fee.toLocaleString()} (pay at the venue). The host must approve your request before you're added.`
            : "The host must approve your request before you're added."
        }
      />

      <SelectJoinTeamModal
        visible={!!teamJoinTargetGame}
        onClose={() => setTeamJoinTargetGame(null)}
        teams={joinableTeams}
        submitting={requestToJoinTeam.isPending}
        onSelect={handleSelectJoinTeam}
      />
    </View>
  );
}
