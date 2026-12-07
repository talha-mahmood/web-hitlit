import PullToRefresh from "../../components/PullToRefresh";
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactElement } from "react";
import BrandHeader from "../../components/BrandHeader";
import BrandMark from "../../components/BrandMark";
import { View, Text, Pressable, ScrollView, ActivityIndicator, FlatList, Dimensions, Alert } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused, useNavigation, type CompositeNavigationProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import { useProfileStore } from "../../store/profileStore";
import { useSports } from "../../hooks/useSports";
import { useGames } from "../../hooks/useGames";
import { useSquads, useTeamChallenges, useConfirmCancelChallengeTo, useJoinSquad } from "../../hooks/useSquads";
import { useEvents, useJoinEvent } from "../../hooks/useEvents";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { useVenues } from "../../hooks/useVenues";
import { useUnreadNotificationCount } from "../../hooks/useNotifications";
import { useDeviceLocation } from "../../hooks/useDeviceLocation";
import { distanceKm, formatDistanceKm } from "../../lib/distance";
import { isVenueBoosted, type VenueListItem } from "../../lib/api/venues";
import type { GameListItem } from "../../lib/api/games";
import { hasGameEnded, toPlaceholderGameDetail } from "../../lib/api/games";
import { useQueryClient } from "@tanstack/react-query";
import { hasSquadEnded, type SquadListItem } from "../../lib/api/squads";
import { hasEventEnded, type EventListItem } from "../../lib/api/events";
import VenueCard from "../../components/VenueCard";
import { HomeSportTile, BrandPill } from "../../components/HomeWideCards";
import SlotCard, { gameSlotContent, squadSlotContent, eventSlotContent, DurationText } from "../../components/SlotCard";
import { useEntryFees } from "../../hooks/useEntryFees";
import Bouncy from "../../components/Bouncy";
import { NearbyEmptyRow } from "../../components/NearbyCards";
import PromoCarousel, { type PromoSlide } from "../../components/PromoCarousel";
import NotificationBell from "../../components/NotificationBell";
import { useAuthStore } from "../../store/authStore";
import { LinearGradient } from "expo-linear-gradient";
import { colors } from "../../constants/theme";
import { SkeletonBlock, SkeletonCardRows } from "../../components/Skeleton";
import { useThemeStore } from "../../store/themeStore";
import { useSportFilterStore } from "../../store/sportFilterStore";
import { prefetchImages } from "../../services/images/imagePrefetch";
import { useMyOwnedSquads } from "../../hooks/useSquadTeamFill";
import { challengeFormatsForSport } from "../../lib/teamChallengeFormats";
import TeamManagerRequiredModal from "../../components/challenges/TeamManagerRequiredModal";
import TeamChallengeComposerModal from "../../components/challenges/TeamChallengeComposerModal";
import LitText from "../../components/LitText";
import CreateFab from "../../components/CreateFab";
import { SquadIcon, FindPlayersIcon, ChallengeIcon, TrophyIcon, TurfIcon } from "../../components/CommunityIcons";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
// "Venues near you" tiles — a little smaller than the other near-you cards.
const VENUE_CARD_WIDTH = Math.min(148, Math.round((SCREEN_WIDTH - 14 - 10) * 0.37));
const SQUAD_CARD_WIDTH = Math.min(176, Math.round((SCREEN_WIDTH - 14 - 10) * 0.44)) + 4;
// Teams / Clubs / Training camps / Events near you cards are exactly as wide
// as the Games near you cards (full content width: screen minus Home's 14px
// side padding each side).
const GAME_CARD_WIDTH = SCREEN_WIDTH - 28;
const SPORT_TILE_WIDTH = 56;
// Fixed hero header: just the top bar (the promo card scrolls below it).
const HERO_TOP_PAD = 6;
const HERO_BAR_HEIGHT = 36;
const HERO_BOTTOM_PAD = 12;
// Home's "near you" rows show this many cards at most; "See all" has the rest.
const NEARBY_MAX_CARDS = 7;

type HomeScreenNavigationProp = CompositeNavigationProp<
  NativeStackNavigationProp<HomeStackParamList, "HomeFeed">,
  BottomTabNavigationProp<MainTabParamList>
>;

// A distance (km) is attached to each item from the device's current
// coordinates, then the list is sorted nearest-first — items whose own
// location is unknown (no coords on the venue/game-venue/squad-owner's
// profile) sort to the end instead of being hidden.
function withDistance<T>(
  items: T[],
  coords: { latitude: number; longitude: number } | null,
  getLatLng: (item: T) => { lat: number | null; lng: number | null }
): { item: T; km: number | null }[] {
  const withKm = items.map((item) => {
    const { lat, lng } = getLatLng(item);
    const km = coords && lat != null && lng != null ? distanceKm(coords.latitude, coords.longitude, lat, lng) : null;
    return { item, km };
  });
  return withKm.sort((a, b) => {
    if (a.km === null && b.km === null) return 0;
    if (a.km === null) return 1;
    if (b.km === null) return -1;
    return a.km - b.km;
  });
}

function NearbySection<T>({
  title,
  titleIcon,
  data,
  isLoading,
  emptyIcon,
  emptyLabel,
  keyExtractor,
  renderItem,
  onSeeAll,
  seeAllLabel = "See all",
  // Venues/Squads stay a horizontal scroll (unchanged interaction — just a
  // restyled card). Games/Tournaments render as a short vertical preview
  // instead, matching the wide row-card layout — capped at previewCount
  // with the rest still reachable via "See all", same as before.
  horizontal = true,
  previewCount = 3,
}: {
  title: string;
  titleIcon: keyof typeof Ionicons.glyphMap;
  data: { item: T; km: number | null }[];
  isLoading: boolean;
  emptyIcon: ComponentProps<typeof NearbyEmptyRow>["icon"];
  emptyLabel: string;
  keyExtractor: (item: T) => string;
  renderItem: (entry: { item: T; km: number | null }) => ReactElement;
  onSeeAll: () => void;
  seeAllLabel?: string;
  horizontal?: boolean;
  previewCount?: number;
}) {
  return (
    <View style={{ marginBottom: 16 }}>
      <View className="flex-row items-center justify-between" style={{ marginBottom: 10 }}>
        <View className="flex-row items-center flex-1" style={{ gap: 7 }}>
          <Ionicons name={titleIcon} size={17} color={colors.primaryDark} />
          <Text className="text-ink font-black" style={{ fontSize: 18.5 }} numberOfLines={1}>{title}</Text>
        </View>
        <Pressable onPress={onSeeAll} className="flex-row items-center" hitSlop={8} style={{ gap: 2 }}>
          <Text className="font-bold" style={{ fontSize: 12.5, color: colors.primaryDark }}>{seeAllLabel}</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.primaryDark} />
        </Pressable>
      </View>
      {isLoading ? (
        horizontal ? (
          <View className="flex-row" style={{ gap: 10 }}>
            <SkeletonBlock width={164} height={112} borderRadius={18} />
            <SkeletonBlock width={164} height={112} borderRadius={18} />
          </View>
        ) : (
          <SkeletonCardRows count={2} />
        )
      ) : data.length === 0 ? (
        <NearbyEmptyRow icon={emptyIcon} label={emptyLabel} />
      ) : horizontal ? (
        <FlatList
          // At most 7 cards per "near you" row — the rest are under See all.
          data={data.slice(0, NEARBY_MAX_CARDS)}
          keyExtractor={(entry) => keyExtractor(entry.item)}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginRight: -14 }}
          contentContainerStyle={{ paddingRight: 14, paddingBottom: 4 }}
          ItemSeparatorComponent={() => <View style={{ width: 10 }} />}
          renderItem={({ item }) => renderItem(item)}
        />
      ) : (
        <View>
          {data.slice(0, Math.min(previewCount, NEARBY_MAX_CARDS)).map((entry) => (
            <View key={keyExtractor(entry.item)}>{renderItem(entry)}</View>
          ))}
        </View>
      )}
    </View>
  );
}

export default function HomeScreen() {
  const navigation = useNavigation<HomeScreenNavigationProp>();
  const qc = useQueryClient();
  const profile = useProfileStore((s) => s.profile);
  const userId = useAuthStore((s) => s.session?.user.id);
  // "Join" on a Teams/Clubs/Events near-you card sends the join request
  // straight away — the same inline join the Teams/Clubs and Events lists use.
  const joinSquad = useJoinSquad();
  const joinEvent = useJoinEvent();
  const handleJoinSquad = (squad: SquadListItem) => {
    if (!userId || joinSquad.isPending) return;
    joinSquad.mutate(
      { squadId: squad.id, userId, skillLevel: null, location: "" },
      { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request.")) }
    );
  };
  const handleJoinEvent = (event: EventListItem) => {
    if (!userId || joinEvent.isPending) return;
    joinEvent.mutate(
      { eventId: event.id, userId, location: "" },
      { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request.")) }
    );
  };
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const themePreference = useThemeStore((s) => s.preference);
  const setThemePreference = useThemeStore((s) => s.setPreference);
  const isLightTheme = themePreference === "light" || (themePreference === "system" && colors.background === "#F5F7FA");
  const profileInitials = (profile?.full_name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  // App-wide, saved sport filter (see sportFilterStore.ts).
  const selectedSportId = useSportFilterStore((s) => s.sportId);
  const setSelectedSportId = useSportFilterStore((s) => s.setSportId);
  const [challengeOpponent, setChallengeOpponent] = useState<SquadListItem | null>(null);
  const [managerRequiredVisible, setManagerRequiredVisible] = useState(false);
  const [challengeComposerVisible, setChallengeComposerVisible] = useState(false);
  const [resumeChallengeAfterTeamCreate, setResumeChallengeAfterTeamCreate] = useState(false);
  const leftHomeForTeamCreation = useRef(false);

  const { data: sports } = useSports();
  const { data: venues, isLoading: venuesLoading, refetch: refetchVenues, isRefetching: venuesRefetching } = useVenues({
    sportId: selectedSportId ?? undefined,
  });
  const { data: unreadCount } = useUnreadNotificationCount(userId);

  const { coords } = useDeviceLocation();
  const { data: games, isLoading: gamesLoading, refetch: refetchGames, isRefetching: gamesRefetching } = useGames({
    sportId: selectedSportId ?? undefined,
  });
  const { data: squads, isLoading: squadsLoading, refetch: refetchSquads, isRefetching: squadsRefetching } = useSquads({
    sportId: selectedSportId ?? undefined,
  });
  const { data: ownedSquads = [], refetch: refetchOwnedSquads } = useMyOwnedSquads(userId);
  const managedTeams = useMemo(
    () => ownedSquads.filter((squad) => squad.group_type === "team" && challengeFormatsForSport(squad.sports?.name).length > 0),
    [ownedSquads]
  );
  const managerIds = useMemo(() => managedTeams.map((team) => team.id).sort(), [managedTeams]);
  const { data: myTeamChallenges = [] } = useTeamChallenges(managerIds);
  // A team I manage has already challenged this squad and is still waiting
  // on their response — send_team_challenge blocks a second pending
  // challenge to the same team, so the "Challenge" button reflects that.
  const confirmCancelChallenge = useConfirmCancelChallengeTo(managerIds, myTeamChallenges);
  const pendingChallengeReceiverIds = useMemo(
    () => new Set(myTeamChallenges.filter((c) => c.status === "pending" && managerIds.includes(c.sender_squad_id)).map((c) => c.receiver_squad_id)),
    [myTeamChallenges, managerIds]
  );
  const { data: events, isLoading: eventsLoading, refetch: refetchEvents, isRefetching: eventsRefetching } = useEvents();
  // Pull-to-refresh refetches everything this screen shows at once rather
  // than picking one "main" query — there isn't a single source of truth
  // here, just four independent lists.
  const isRefreshing = venuesRefetching || gamesRefetching || squadsRefetching || eventsRefetching;
  const handleRefresh = () => {
    refetchVenues();
    refetchGames();
    refetchSquads();
    refetchEvents();
  };

  // "Near you" is for things you can still take part in — a game that's
  // completed, cancelled or already past its end time is left out here
  // (the Games list still shows it under "Completed").
  const activeGames = useMemo(
    () =>
      (games ?? []).filter(
        (g) => g.status !== "COMPLETED" && g.status !== "CANCELLED" && !hasGameEnded(g.game_date, g.end_date, g.end_time)
      ),
    [games]
  );
  const nearbyRegularGames = useMemo(
    () =>
      withDistance(
        activeGames.filter((g) => g.game_type !== "TOURNAMENT"),
        coords,
        (g: GameListItem) => ({ lat: g.venues?.latitude ?? null, lng: g.venues?.longitude ?? null })
      ),
    [activeGames, coords]
  );
  const nearbyTournaments = useMemo(
    () =>
      withDistance(
        activeGames.filter((g) => g.game_type === "TOURNAMENT"),
        coords,
        (g: GameListItem) => ({ lat: g.venues?.latitude ?? null, lng: g.venues?.longitude ?? null })
      ),
    [activeGames, coords]
  );
  const nearbySquads = useMemo(
    () =>
      withDistance((squads ?? []).filter((s) => !hasSquadEnded(s.start_date, s.end_date, s.end_time)), coords, (s: SquadListItem) => ({
        lat: s.profiles?.latitude ?? null,
        lng: s.profiles?.longitude ?? null,
      })),
    [squads, coords]
  );
  const nearbyClubs = useMemo(
    () => nearbySquads.filter(({ item }) => item.group_type === "club"),
    [nearbySquads]
  );
  const nearbyTrainingCamps = useMemo(
    () => nearbySquads.filter(({ item }) => item.group_type === "training_camp"),
    [nearbySquads]
  );
  // Plain browse-only listing — unlike nearbyChallengeTeams, this isn't
  // scoped to teams you can challenge (same unfiltered shape nearbyClubs
  // already uses for "Clubs near you").
  const nearbyTeams = useMemo(
    () => nearbySquads.filter(({ item }) => item.group_type === "team"),
    [nearbySquads]
  );
  const nearbyEvents = useMemo(
    () =>
      withDistance((events ?? []).filter((e) => !hasEventEnded(e.event_date, e.end_date, e.end_time)), coords, (e: EventListItem) => ({
        lat: e.profiles?.latitude ?? null,
        lng: e.profiles?.longitude ?? null,
      })),
    [events, coords]
  );
  const nearbyVenues = useMemo(() => {
    const sorted = withDistance(venues ?? [], coords, (v: VenueListItem) => ({
      lat: v.latitude,
      lng: v.longitude,
    }));
    // A boosted venue ("Boost Your Venue") is meant to come out on top for
    // its area regardless of exact distance, so it's pulled ahead of the
    // distance ordering rather than folded into it.
    return [...sorted].sort((a, b) => Number(isVenueBoosted(b.item)) - Number(isVenueBoosted(a.item)));
  }, [venues, coords]);

  const { data: entryFees } = useEntryFees([
    ...activeGames.map((g) => g.id),
    ...nearbySquads.map(({ item }) => item.id),
    ...nearbyEvents.map(({ item }) => item.id),
  ]);
  const openGame = (item: GameListItem, joinTab: boolean) => {
    if (item.number_of_teams != null) {
      qc.setQueryData(["game", item.id], toPlaceholderGameDetail(item));
      qc.invalidateQueries({ queryKey: ["game", item.id] });
      navigation.navigate("TournamentMatches", joinTab ? { gameId: item.id, initialTab: "JOIN" } : { gameId: item.id });
    } else {
      navigation.navigate("GameDetail", { gameId: item.id });
    }
  };
  const renderSquadCard = (item: SquadListItem, km: number | null, extra?: React.ReactNode, topRight?: React.ReactNode) => {
    const content = squadSlotContent(item, entryFees?.get(item.id));
    return (
      <View style={{ width: GAME_CARD_WIDTH }}>
        <SlotCard
          {...content}
          location={[content.location, km !== null ? formatDistanceKm(km) : null].filter(Boolean).join(" · ") || null}
          footerRight={extra ?? (content.duration ? <DurationText text={content.duration} /> : null)}
          topRight={topRight}
          onPress={() => navigation.navigate("SquadDetail", { squadId: item.id })}
          onPlus={() => navigation.navigate("SquadDetail", { squadId: item.id })}
        />
      </View>
    );
  };

  useEffect(() => {
    if (!resumeChallengeAfterTeamCreate) return;
    if (!isFocused) {
      leftHomeForTeamCreation.current = true;
      return;
    }
    if (!leftHomeForTeamCreation.current || !challengeOpponent) return;
    leftHomeForTeamCreation.current = false;
    void refetchOwnedSquads().then(({ data }) => {
      setResumeChallengeAfterTeamCreate(false);
      if (data?.some((team) => team.group_type === "team" && team.sport_id === challengeOpponent.sport_id)) {
        setChallengeComposerVisible(true);
      }
    });
  }, [isFocused, resumeChallengeAfterTeamCreate, challengeOpponent, refetchOwnedSquads]);

  const beginChallenge = (opponent: SquadListItem) => {
    setChallengeOpponent(opponent);
    if (managedTeams.some((team) => team.sport_id === opponent.sport_id)) {
      setChallengeComposerVisible(true);
    } else {
      setManagerRequiredVisible(true);
    }
  };

  useEffect(() => {
    const likelyVisibleImages = [
      ...nearbyVenues.slice(0, 2).map(({ item }) => ({ url: item.venue_images?.[0]?.image_url, fit: "cover" as const })),
      ...nearbyRegularGames.slice(0, 2).map(({ item }) => ({ url: item.icon_url, fit: "cover" as const })),
      ...nearbySquads.slice(0, 2).map(({ item }) => ({ url: item.icon_url, fit: "cover" as const })),
      ...nearbyEvents.slice(0, 2).map(({ item }) => ({ url: item.icon_url, fit: "cover" as const })),
    ];
    void prefetchImages(likelyVisibleImages).catch(() => undefined);
  }, [nearbyVenues, nearbyRegularGames, nearbySquads, nearbyEvents]);

  const promoSlides: PromoSlide[] = [
    {
      key: "squads",
      title: "Build Your Squad",
      subtitle: "Find your regular crew and never play solo again.",
      cta: "Find Squads",
      onPress: () => navigation.navigate("ExploreTeams", undefined),
      icon: "people",
      bgColor: "#0B0B14",
      bgGradient: ["#3A1609", "#0B0B14"],
      accentColor: "#FF5A1F",
      textColor: "#F4F3F0",
      ctaBg: "#FF5A1F",
      ctaTextColor: "#0B0B14",
      artIcon: (sz) => <SquadIcon size={sz} c="#FFFFFF" k="#FF5A1F" />,
    },
    {
      key: "nearby-players",
      title: "Find Players near you",
      subtitle: "Connect with local players and be part of the community",
      cta: "",
      onPress: () => navigation.navigate("PlayersDashboard", undefined),
      icon: "people-outline",
      bgColor: "#FFC21A",
      bgGradient: ["#FFC21A", "#E09A00"],
      accentColor: "#0B0B14",
      textColor: "#0B0B14",
      artIcon: (sz) => <FindPlayersIcon size={sz} c="#0B0B14" k="#FFC21A" />,
    },
    {
      key: "challenge-team",
      title: "Challenge a team",
      subtitle: "Find and challenge teams to play your favourite sports",
      cta: "",
      onPress: () => navigation.navigate("ChallengeTeams", { sportId: selectedSportId ?? undefined }),
      icon: "people-outline",
      bgColor: "#23233A",
      bgGradient: ["#2C2C44", "#0B0B14"],
      accentColor: "#FF5A1F",
      textColor: "#F4F3F0",
      artIcon: (sz) => <ChallengeIcon size={sz} c="#FF8A2A" k="#14141F" />,
    },
    {
      key: "tournaments",
      title: "Enter a Tournament",
      subtitle: "Join tournaments near you and compete for the title.",
      cta: "View Tournaments",
      onPress: () => navigation.navigate("GamesList", { gameType: "TOURNAMENT" }),
      icon: "trophy",
      bgColor: "#E0481A",
      bgGradient: ["#E0481A", "#9E2C07"],
      accentColor: "#F4F3F0",
      textColor: "#F4F3F0",
      artIcon: (sz) => <TrophyIcon size={sz} c="#FFFFFF" k="#FFC21A" />,
    },
    {
      key: "venues",
      title: "Book Premium Turfs",
      subtitle: "Top-rated venues, instant booking, zero hassle.",
      cta: "Explore Venues",
      onPress: () => navigation.navigate("Venues", { screen: "VenuesList" }),
      icon: "flash",
      bgColor: "#FF5A1F",
      bgGradient: [...colors.sunset],
      accentColor: "#0B0B14",
      textColor: "#0B0B14",
      artIcon: (sz) => <TurfIcon size={sz} c="#0B0B14" k="#FF8A2A" />,
    },
  ];

  return (
    <View className="flex-1 bg-app">
      {/* Fixed hero header (brandbook): one dark rounded band holding just the
          top bar — it stays put while the content (promo card included)
          scrolls underneath it. */}
      <BrandHeader stripes style={{ paddingTop: insets.top + HERO_TOP_PAD, paddingHorizontal: 16, paddingBottom: HERO_BOTTOM_PAD, zIndex: 2 }}>
        <View className="flex-row items-center justify-between" style={{ minHeight: HERO_BAR_HEIGHT }}>
          <Pressable
            onPress={() => setThemePreference(isLightTheme ? "dark" : "light")}
            accessibilityRole="switch"
            accessibilityLabel="Toggle light and dark theme"
            accessibilityState={{ checked: isLightTheme }}
            hitSlop={8}
            style={{
              width: 62,
              height: 34,
              borderRadius: 17,
              backgroundColor: isLightTheme ? "#ECEAE4" : "#0B0B14",
              borderWidth: 1,
              borderColor: isLightTheme ? "#D4D2CC" : "#3A3A52",
              justifyContent: "center",
              paddingHorizontal: 3,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: isLightTheme ? 0.14 : 0.24,
              shadowRadius: 3,
              elevation: 3,
            }}
          >
            <Ionicons
              name={isLightTheme ? "sunny" : "moon"}
              size={16}
              color="#FFC21A"
              style={{ position: "absolute", left: isLightTheme ? 9 : 38 }}
            />
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                alignSelf: isLightTheme ? "flex-end" : "flex-start",
                backgroundColor: "#FFFFFF",
                borderWidth: 1,
                borderColor: isLightTheme ? "#F4F4F4" : "#D5D7D9",
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.16,
                shadowRadius: 2,
                elevation: 2,
              }}
            />
          </Pressable>
          <View className="absolute left-0 right-0 items-center" pointerEvents="none">
            <View className="flex-row items-center" style={{ gap: 6 }}>
              <BrandMark size={28} />
              <View className="flex-row" style={{ alignItems: "baseline" }}>
                <Text className="text-ink font-black" style={{ fontSize: 22 }}>Hit</Text>
                <LitText size={22} />
              </View>
            </View>
          </View>
          <View className="flex-row items-center" style={{ gap: 10 }}>
            <NotificationBell
              size={21}
              color={colors.ink}
              unreadCount={unreadCount}
              onPress={() => navigation.navigate("Notifications")}
            />
            <Pressable
              onPress={() => navigation.navigate("Profile", { screen: "ProfileHome" })}
              hitSlop={8}
              className="items-center justify-center"
              style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.blaze }}
            >
              {profile?.avatar ? (
                <Image source={{ uri: profile.avatar }} style={{ width: 32, height: 32, borderRadius: 16 }} />
              ) : (
                <LinearGradient
                  colors={["#2F5BFF", "#6D28D9"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" }}
                >
                  {profileInitials ? (
                    <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 16, color: "#FFFFFF" }}>{profileInitials}</Text>
                  ) : (
                    <Ionicons name="person" size={17} color="#FFFFFF" />
                  )}
                </LinearGradient>
              )}
            </Pressable>
          </View>
        </View>
      </BrandHeader>
      <ScrollView
        className="flex-1"
        // Room under the last card for the floating Create (+) button.
        contentContainerStyle={{ paddingBottom: 92 }}
        refreshControl={<PullToRefresh refreshing={isRefreshing} onRefresh={handleRefresh} />}
      >
      <View className="px-3.5" style={{ paddingTop: 10 }}>
        {/* Advertisement card — part of the scrolling content, right under
            the header. A slim banner, so the Teams near you cards fit on the
            first screen without scrolling. */}
        <View style={{ marginBottom: 14 }}>
          <PromoCarousel slides={promoSlides} height={82} dotsOnLight />
        </View>

        <View className="flex-row items-center" style={{ gap: 7, marginBottom: 10 }}>
          <Ionicons name="filter" size={17} color={colors.primaryDark} />
          <Text className="text-ink font-black" style={{ fontSize: 18.5 }}>Pick a Sport</Text>
        </View>
        <FlatList
          data={sports ?? []}
          keyExtractor={(s) => s.id}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginRight: -14, marginBottom: 16 }}
          contentContainerStyle={{ gap: 8, paddingRight: 14, paddingBottom: 4 }}
          renderItem={({ item }) => (
            <HomeSportTile
              name={item.name}
              width={SPORT_TILE_WIDTH}
              labelWidth={64}
              selected={selectedSportId === item.id}
              onPress={() => setSelectedSportId(selectedSportId === item.id ? null : item.id)}
            />
          )}
        />

        <NearbySection
          title="Venues near you"
          titleIcon="location"
          data={nearbyVenues}
          isLoading={venuesLoading}
          emptyIcon="location-outline"
          emptyLabel="No venues near you yet"
          keyExtractor={(v: VenueListItem) => v.id}
          renderItem={({ item, km }) => (
            <View style={{ width: VENUE_CARD_WIDTH }}>
              <VenueCard
                venue={item}
                showFavorite={false}
                minimal
                distanceLabel={km !== null ? formatDistanceKm(km) : undefined}
                onPress={() => navigation.navigate("VenueDetail", { venueId: item.id })}
              />
            </View>
          )}
          onSeeAll={() => navigation.navigate("Venues", { screen: "VenuesList" })}
        />

        <NearbySection
          title="Teams near you"
          titleIcon="people"
          data={nearbyTeams}
          isLoading={squadsLoading}
          emptyIcon="people-outline"
          emptyLabel="No teams near you yet"
          keyExtractor={(s: SquadListItem) => s.id}
          renderItem={({ item, km }) => {
            // Challenge shows on teams I could challenge (a sport with
            // challenge formats, not my own team or one I play in).
            const canChallenge =
              challengeFormatsForSport(item.sports?.name).length > 0 &&
              item.squad_owner_id !== userId &&
              !managedTeams.some((team) => team.id === item.id) &&
              !item.squad_members.some((member) => member.status === "ACTIVE" && member.user_id === userId);
            const pending = pendingChallengeReceiverIds.has(item.id);
            // Join sits beside Challenge on every team card — same states
            // (Joined / Requested / Full / gender-only) as the Teams list.
            const joined = item.squad_owner_id === userId || item.squad_members.some((m) => m.user_id === userId && m.status === "ACTIVE");
            const requested = item.squad_members.some((m) => m.user_id === userId && m.status === "PENDING");
            const activeCount = item.squad_members.filter((m) => m.status === "ACTIVE").length;
            const closed = (!!item.max_players && activeCount >= item.max_players) || item.join_requests_blocked;
            const genderLocked = item.gender !== "mixed" && (!profile?.gender || profile.gender !== item.gender);
            const joinPill = joined ? (
              <BrandPill label="Joined" kind="soft" />
            ) : requested ? (
              <BrandPill label="Requested" kind="mute" />
            ) : closed ? (
              <BrandPill label="Full" kind="mute" />
            ) : genderLocked ? (
              <BrandPill label={item.gender === "male" ? "Male Only" : "Female Only"} kind="mute" />
            ) : (
              <Bouncy onPress={() => handleJoinSquad(item)} scaleTo={0.94}>
                <BrandPill label="Join" kind={canChallenge ? "outline" : "pri"} />
              </Bouncy>
            );
            const challengePills = canChallenge ? (
              pending ? (
                <>
                  <BrandPill label="Pending" kind="mute" />
                  <Bouncy onPress={() => confirmCancelChallenge(item.id, item.name)} scaleTo={0.94}>
                    <BrandPill label="Cancel" kind="line" />
                  </Bouncy>
                </>
              ) : (
                <Bouncy onPress={() => beginChallenge(item)} scaleTo={0.94}>
                  <BrandPill label="Challenge" kind="pri" />
                </Bouncy>
              )
            ) : null;
            // Challenge sits on the left of Join, both in the card's top-right.
            return renderSquadCard(
              item,
              km,
              undefined,
              <View className="flex-row items-center" style={{ gap: 6 }}>
                {challengePills}
                {joinPill}
              </View>
            );
          }}
          onSeeAll={() => navigation.navigate("ExploreTeams", undefined)}
        />

        <NearbySection
          title="Games near you"
          titleIcon="calendar"
          horizontal={false}
          data={nearbyRegularGames}
          isLoading={gamesLoading}
          emptyIcon="tennisball-outline"
          emptyLabel="No games near you yet"
          keyExtractor={(g: GameListItem) => g.id}
          renderItem={({ item, km }) => {
            const content = gameSlotContent(item, entryFees?.get(item.id));
            return (
              <SlotCard
                {...content}
                style={{ marginBottom: 12 }}
                location={[content.location, km !== null ? formatDistanceKm(km) : null].filter(Boolean).join(" · ") || null}
                footerRight={content.duration ? <DurationText text={content.duration} /> : null}
                onPress={() => openGame(item, false)}
                onPlus={() => openGame(item, true)}
              />
            );
          }}
          onSeeAll={() => navigation.navigate("GamesList", undefined)}
        />

        <NearbySection
          title="Tournaments near you"
          titleIcon="trophy"
          horizontal={false}
          data={nearbyTournaments}
          isLoading={gamesLoading}
          emptyIcon="trophy-outline"
          emptyLabel="No tournaments near you yet"
          keyExtractor={(g: GameListItem) => g.id}
          renderItem={({ item, km }) => {
            const content = gameSlotContent(item, entryFees?.get(item.id));
            return (
              <SlotCard
                {...content}
                style={{ marginBottom: 12 }}
                location={[content.location, km !== null ? formatDistanceKm(km) : null].filter(Boolean).join(" · ") || null}
                footerRight={content.duration ? <DurationText text={content.duration} /> : null}
                onPress={() => openGame(item, false)}
                onPlus={() => openGame(item, true)}
              />
            );
          }}
          onSeeAll={() => navigation.navigate("GamesList", { gameType: "TOURNAMENT" })}
        />

        <NearbySection
          title="Clubs near you"
          titleIcon="people"
          data={nearbyClubs}
          isLoading={squadsLoading}
          emptyIcon="people-outline"
          emptyLabel="No clubs near you yet"
          keyExtractor={(s: SquadListItem) => s.id}
          renderItem={({ item, km }) => renderSquadCard(item, km)}
          onSeeAll={() => navigation.navigate("ExploreClubs", undefined)}
        />

        <NearbySection
          title="Training camps near you"
          titleIcon="fitness"
          data={nearbyTrainingCamps}
          isLoading={squadsLoading}
          emptyIcon="fitness-outline"
          emptyLabel="No training camps near you yet"
          keyExtractor={(s: SquadListItem) => s.id}
          renderItem={({ item, km }) => renderSquadCard(item, km)}
          onSeeAll={() => navigation.navigate("ExploreTrainingCamps", undefined)}
        />

        <NearbySection
          title="Events near you"
          titleIcon="calendar-outline"
          data={nearbyEvents}
          isLoading={eventsLoading}
          emptyIcon="calendar-outline"
          emptyLabel="No events near you yet"
          keyExtractor={(e: EventListItem) => e.id}
          renderItem={({ item, km }) => {
            const content = eventSlotContent(item, entryFees?.get(item.id));
            return (
              <View style={{ width: GAME_CARD_WIDTH }}>
                <SlotCard
                  {...content}
                  location={[content.location, km !== null ? formatDistanceKm(km) : null].filter(Boolean).join(" · ") || null}
                  footerRight={content.duration ? <DurationText text={content.duration} /> : null}
                  onPress={() => navigation.navigate("EventDetail", { eventId: item.id })}
                  onPlus={() => navigation.navigate("EventDetail", { eventId: item.id })}
                />
              </View>
            );
          }}
          onSeeAll={() => navigation.navigate("ExploreEvents", undefined)}
        />
      </View>
      </ScrollView>
      {/* Keeps the status bar readable once the banner scrolls away. */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.header, zIndex: 10 }} />
      <TeamManagerRequiredModal
        visible={managerRequiredVisible}
        onClose={() => { setManagerRequiredVisible(false); setChallengeOpponent(null); }}
        onCreateTeam={() => {
          setManagerRequiredVisible(false);
          leftHomeForTeamCreation.current = false;
          setResumeChallengeAfterTeamCreate(true);
          navigation.navigate("CreateSquad", {
            presetType: "team",
            lockType: true,
            presetSportId: challengeOpponent?.sport_id ?? undefined,
            lockSport: Boolean(challengeOpponent?.sport_id),
          });
        }}
      />
      <TeamChallengeComposerModal
        visible={challengeComposerVisible}
        senderTeams={managedTeams}
        opponent={challengeOpponent}
        onClose={() => { setChallengeComposerVisible(false); setChallengeOpponent(null); }}
        onSent={() => {
          setChallengeComposerVisible(false);
          setChallengeOpponent(null);
          Alert.alert("Challenge sent", "The other team’s managers have been notified.");
        }}
      />
      {/* Create (+) — Home screen only, bottom-right above the tab bar. */}
      <CreateFab />
    </View>
  );
}
