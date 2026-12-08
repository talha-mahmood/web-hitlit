import { BrandButton } from "../../components/BrandForm";
import PullToRefresh from "../../components/PullToRefresh";
import { useCallback, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, Pressable, ScrollView, ActivityIndicator, Modal, Alert, BackHandler } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useIsFocused, useNavigation, type CompositeNavigationProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import { supabase } from "../../lib/supabase";
import { useProfileStore } from "../../store/profileStore";
import { useAuthStore } from "../../store/authStore";
import { useProfileStats } from "../../hooks/useProfileStats";
import { usePlayerPublicProfile } from "../../hooks/usePlayers";
import { useFollowState, useFollowingList } from "../../hooks/usePlayerFollows";
import { useFriendsList } from "../../hooks/useFriends";
import { computeRating, computeRankingRating, getRatingTierInfo } from "../../lib/playerRating";
import PlayerStatCards from "../../components/PlayerStatCards";
import JerseyNumberCard from "../../components/JerseyNumberCard";
import SelectSportModal from "../../components/SelectSportModal";
import { useSports } from "../../hooks/useSports";
import { sportChartColor } from "../../lib/sportIcons";
import PlayerCricketOverview, { usePlayerCricketMatches } from "../../components/PlayerCricketOverview";
import PlayerCricketStatistics from "../../components/PlayerCricketStatistics";
import PlayerCricketMatches from "../../components/PlayerCricketMatches";
import { PlayerAllSportsMatches, PlayerAllSportsTournaments, PlayerAllSportsClubs } from "../../components/PlayerAllSportsLists";
import PlayerTeamSquadsList from "../../components/PlayerTeamSquadsList";
import PlayerCricketTournaments from "../../components/PlayerCricketTournaments";
import PlayerCricketClubs from "../../components/PlayerCricketClubs";
import PlayerCricketInsights from "../../components/PlayerCricketInsights";
import PlayerCricketCompare from "../../components/PlayerCricketCompare";
import PlayerSportOverview, { usePlayerGenericFigures } from "../../components/PlayerSportOverview";
import PlayerSportStatistics from "../../components/PlayerSportStatistics";
import PlayerSportMatches from "../../components/PlayerSportMatches";
import PlayerSportTournaments from "../../components/PlayerSportTournaments";
import PlayerSportClubs from "../../components/PlayerSportClubs";
import PlayerSportInsights from "../../components/PlayerSportInsights";
import PlayerSportCompare from "../../components/PlayerSportCompare";
import { classifySportKind, aggregateGeneric, type GenericSport } from "../../lib/genericSportStats";
import { computePlayerFigures } from "../../lib/playerCricketStats";
import {
  useImportedCricketTotalsBySport,
  importedTotalsForFilter,
  addImportedToBreakdown,
} from "../../hooks/useImportedCricketStats";
import type { ProfileTab } from "../../screens/players/PlayerProfileScreen";
import GradientFill from "../../components/GradientFill";
import { pickImages, uploadImage } from "../../lib/upload";
import { colors, cardShadow } from "../../constants/theme";
import type { ProfileStackParamList } from "../../navigation/ProfileStackNavigator";
import type { Database } from "../../types/database.types";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { useGlobalSportFilter } from "../../store/sportFilterStore";
import { PlayerRatingWrap } from "../../components/RatingBadge";

type SkillLevel = Database["public"]["Enums"]["skill_level_type"];

const SKILL_LEVELS: { value: SkillLevel; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "expert", label: "Expert" },
];

const CARD_SHADOW = {
  borderWidth: 1,
  borderColor: "rgba(17, 24, 39, 0.06)",
  shadowColor: "#0F172A",
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.1,
  shadowRadius: 14,
  elevation: 4,
} as const;

function formatMonthYear(iso: string): string {
  return new Date(iso).toLocaleDateString("en-PK", { month: "long", year: "numeric" });
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function EnrolledRow({
  title,
  subtitle,
  onPress,
}: {
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center justify-between bg-surface border border-border rounded-xl px-4 py-3 mb-2"
    >
      <View className="flex-1 mr-2">
        <Text className="text-ink font-semibold" numberOfLines={1}>
          {title}
        </Text>
        <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

function SquadChip({ name, onPress }: { name: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center rounded-xl px-3 py-2.5 mr-2"
      style={{ backgroundColor: colors.surface, ...CARD_SHADOW, gap: 8, width: 160 }}
    >
      <View
        className="items-center justify-center rounded-full"
        style={{ width: 34, height: 34, backgroundColor: colors.primaryLight }}
      >
        <Ionicons name="people" size={16} color={colors.primaryDark} />
      </View>
      <View className="flex-1">
        <Text className="text-ink font-semibold text-xs" numberOfLines={1}>
          {name}
        </Text>
        <Text className="text-muted text-[10px] mt-0.5" numberOfLines={1}>
          Active member
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={14} color={colors.muted} />
    </Pressable>
  );
}

type ProfileScreenNavigationProp = CompositeNavigationProp<
  NativeStackNavigationProp<ProfileStackParamList>,
  BottomTabNavigationProp<MainTabParamList>
>;

// Same underlined-text tab bar TournamentHubScreen's own HubTabBar (and
// PlayerProfileScreen's own ProfileTabBar) use — duplicated here rather
// than shared, to keep those already-stable screens completely untouched.
function ProfileTabBar({
  tabs,
  active,
  onChange,
}: {
  tabs: [ProfileTab, string][];
  active: ProfileTab;
  onChange: (t: ProfileTab) => void;
}) {
  // Brandbook: tabs inside the dark header.
  return (
    <View style={{ marginTop: 8, marginHorizontal: -16, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 18 }}>
        {tabs.map(([key, label]) => {
          const isActive = key === active;
          return (
            <Pressable key={key} onPress={() => onChange(key)} style={{ paddingTop: 10 }}>
              <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 15, color: isActive ? "#FFFFFF" : "rgba(255,255,255,0.5)", letterSpacing: 1.4, textTransform: "uppercase" }}>
                {label.toUpperCase()}
              </Text>
              <View style={{ height: 3, marginTop: 8, borderRadius: 2, backgroundColor: isActive ? colors.blaze : "transparent" }} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// Shown on any non-"profile" tab while "All Sports" is selected (or the
// selected sport has no scorecard module) — the tabs are always visible
// now, so this tells the viewer what to do instead of a blank tab.
function SelectSportPrompt({ onPickSport }: { onPickSport: () => void }) {
  return (
    <View className="items-center" style={{ paddingTop: 48, paddingHorizontal: 24 }}>
      <Ionicons name="stats-chart-outline" size={32} color={colors.border} />
      <Text className="text-center mt-3" style={{ color: colors.muted, fontSize: 13 }}>
        Select a specific sport to show results
      </Text>
      {/* Opens the same sport picker as the header's "All Sports" pill. */}
      <BrandButton small label="All Sports" icon="options-outline" onPress={onPickSport} style={{ marginTop: 16 }} />
    </View>
  );
}

export default function ProfileScreen() {
  const profile = useProfileStore((s) => s.profile);
  const updateProfile = useProfileStore((s) => s.updateProfile);
  const userId = useAuthStore((s) => s.session?.user.id);
  const navigation = useNavigation<ProfileScreenNavigationProp>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();

  // Profile is a bottom-tab root — the phone's hardware/gesture back button
  // should take the user to the Home tab instead of exiting the app.
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        if (navigation.canGoBack()) return false;
        navigation.getParent()?.navigate("Home");
        return true;
      };
      const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress);
      return () => subscription.remove();
    }, [navigation])
  );

  // The profile's sport pick is the app-wide sport filter (sportFilterStore):
  // whatever sport is picked on Home is already selected here, and picking
  // one here applies everywhere.
  const [filterSportId, setFilterSportId] = useGlobalSportFilter();
  const [pickedSportName, setFilterSportName] = useState<string | undefined>(undefined);
  const [sportSheetOpen, setSportSheetOpen] = useState(false);
  const { data: allSports } = useSports();
  const filterSportName = filterSportId
    ? (allSports ?? []).find((s) => s.id === filterSportId)?.name ?? pickedSportName
    : undefined;
  // Every card below (rating, stat grid, sports chart, activity, Games Win)
  // follows the selected sport, so they're all fetched narrowed to it.
  const { data: stats, isLoading, refetch, isRefetching } = useProfileStats(userId, filterSportId);
  // The same public-profile numbers other players see on this person's
  // Top Players detail page (Games Win, sport totals, Sports Played, followers).
  // Tapping a "Sports Played" card narrows Games Win + the sport totals to that
  // one sport; tapping it again clears the filter.
  const { data: player } = usePlayerPublicProfile(userId, filterSportId);
  // The Sports Played list is the sport selector, so it always lists every
  // sport (the filtered profile above only returns the selected one).
  const { data: allSportsProfile } = usePlayerPublicProfile(userId);
  // Career stats a superadmin imported from Excel (Super Admin → Import
  // Profile) — counted in Games Played / Sports Played and the cricket
  // totals. Games Win stays match-based (the sheet has no win/loss data).
  const importedBySport = useImportedCricketTotalsBySport(userId);
  const importedForFilter = importedTotalsForFilter(importedBySport, filterSportId);
  const sportsPlayed = addImportedToBreakdown(allSportsProfile?.sportBreakdown ?? [], importedBySport, allSports);
  const { data: followState } = useFollowState(userId, userId);
  const { data: following } = useFollowingList(userId);
  const followingCount = (following?.players.length ?? 0) + (following?.teams.length ?? 0) + (following?.clubs.length ?? 0);
  const { data: friends } = useFriendsList(userId);
  // Same tab-set resolution PlayerProfileScreen uses when viewing someone
  // else's profile — the Overview/Statistics/etc. tabs show real content
  // only once a specific sport is explicitly filtered to (the tabs
  // themselves are always shown — see SelectSportPrompt below).
  const resolvedSportKind: "cricket" | GenericSport | null = filterSportName
    ? classifySportKind(filterSportName)
    : null;
  const genericSport: GenericSport | null = resolvedSportKind && resolvedSportKind !== "cricket" ? resolvedSportKind : null;
  const [activeTab, setActiveTab] = useState<ProfileTab>("profile");
  const handleSelectSportCard = (sportId: string, sportName: string) => {
    if (filterSportId === sportId) {
      setFilterSportId(undefined);
      setFilterSportName(undefined);
    } else {
      setFilterSportId(sportId);
      setFilterSportName(sportName);
    }
  };
  // Once a specific sport is filtered, the "Player Profile" tab's own
  // numbers are computed exactly the same way the Overview tab's are —
  // querying that sport's match table directly by name (genericSportStats.ts/
  // playerCricketStats.ts), not the match_results/get_player_public_stats
  // pipeline — so the two tabs can never drift apart again (same query, same
  // cache entry even, since the queryKey matches PlayerSportOverview's own).
  // "All Sports" (no filter) has no single table to query this way, so it
  // still falls back to the RPC-backed totals below.
  const { data: genericFigures } = usePlayerGenericFigures(genericSport, player?.fullName);
  const genericTotals = genericFigures ? aggregateGeneric(genericFigures) : null;
  const { data: cricketMatchesForTotals } = usePlayerCricketMatches(
    resolvedSportKind === "cricket" ? player?.fullName : undefined,
    filterSportId
  );
  const cricketFiguresForTotals =
    resolvedSportKind === "cricket" && cricketMatchesForTotals && player?.fullName
      ? computePlayerFigures(cricketMatchesForTotals, player.fullName)
      : null;

  const matchesWon = genericTotals
    ? genericTotals.wins
    : cricketFiguresForTotals
      ? cricketFiguresForTotals.filter((f) => f.won === true).length
      : (player?.matchesWonTotal ?? 0);
  const matchesPlayed = genericTotals
    ? genericTotals.matches
    : cricketFiguresForTotals
      ? cricketFiguresForTotals.length
      : (player?.matchesPlayedTotal ?? 0);
  const [skillPickerOpen, setSkillPickerOpen] = useState(false);
  const [savingSkill, setSavingSkill] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [userIdCopied, setUserIdCopied] = useState(false);

  const handleCopyUserId = async () => {
    if (!profile?.user_code) return;
    await Clipboard.setStringAsync(profile.user_code);
    setUserIdCopied(true);
    setTimeout(() => setUserIdCopied(false), 1500);
  };

  async function handleChangeAvatar() {
    if (!userId) return;
    const assets = await pickImages();
    if (assets.length === 0) return;

    setUploadingAvatar(true);
    try {
      const { publicUrl } = await uploadImage(assets[0], { bucket: "avatars", pathPrefix: userId });
      await updateProfile(userId, { avatar: publicUrl });
    } catch (err) {
      Alert.alert("Upload failed", getFriendlyErrorMessage(err, "Could not upload photo."));
    } finally {
      setUploadingAvatar(false);
    }
  }

  const effectiveSkillLevel = profile?.skill_level ?? stats?.computedSkillLevel ?? null;
  // Same rating (and tier) the Top Players list shows for this person.
  const rating = computeRankingRating(stats);
  const ratingTier = getRatingTierInfo(rating);

  const sportSegments = addImportedToBreakdown(stats?.sportBreakdown ?? [], importedBySport, allSports, filterSportId).map((s, i) => ({
    label: s.sportName,
    value: s.count,
    color: sportChartColor(i),
  }));

  const regularGamesPlayed = stats?.regularGamesPlayedTotal ?? 0;

  async function handlePickSkillLevel(level: SkillLevel) {
    if (!userId) return;
    setSavingSkill(true);
    try {
      await updateProfile(userId, { skill_level: level });
      setSkillPickerOpen(false);
    } finally {
      setSavingSkill(false);
    }
  }

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      {/* Brandbook header: back, title, sport filter pill, settings, the
          identity block (Player Profile tab) and the tabs. */}
      <BrandHeader style={{ paddingTop: insets.top + 6, paddingHorizontal: 16 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => {
              // Profile is a bottom-tab root, so there's usually nothing to
              // pop to — fall back to the Home tab in that case.
              if (navigation.canGoBack()) navigation.goBack();
              else navigation.getParent()?.navigate("Home");
            }} />
          {/* Compact header (max ~20% of the screen): the identity sits in
              the top row instead of a separate block. */}
          <Pressable onPress={handleChangeAvatar} disabled={uploadingAvatar} className="relative">
            <PlayerRatingWrap userId={profile?.id} size={42}>
            {profile?.avatar ? (
              <Image source={{ uri: profile.avatar }} style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: colors.blaze }} />
            ) : (
              <GradientFill className="items-center justify-center" style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: colors.blaze }}>
                <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 18, color: "#0B0B14" }}>
                  {profile?.full_name?.charAt(0).toUpperCase() ?? "?"}
                </Text>
              </GradientFill>
            )}
            </PlayerRatingWrap>
            <View
              className="absolute items-center justify-center bg-surface rounded-full"
              style={{ width: 16, height: 16, top: -3, left: -3, borderWidth: 1.5, borderColor: colors.ember }}
            >
              <MaterialCommunityIcons name="crown" size={9} color={ratingTier.color} />
            </View>
            {uploadingAvatar ? (
              <View className="absolute inset-0 items-center justify-center bg-black/30 rounded-full">
                <ActivityIndicator color="#fff" size="small" />
              </View>
            ) : (
              <GradientFill
                className="absolute items-center justify-center rounded-full"
                style={{ width: 17, height: 17, right: -3, bottom: -3, borderWidth: 1.5, borderColor: colors.obsidian }}
              >
                <Ionicons name="camera" size={9} color="white" />
              </GradientFill>
            )}
          </Pressable>
          <View className="flex-1">
            <View className="flex-row items-center" style={{ gap: 4 }}>
              <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 20, lineHeight: 22, color: "#FFFFFF", textTransform: "uppercase", flexShrink: 1, paddingTop: 2 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
                {profile?.full_name ?? "Profile"}
              </Text>
              <Ionicons name="checkmark-circle" size={13} color="#4ADE80" style={{ flexShrink: 0 }} />
            </View>
            <Pressable onPress={handleCopyUserId} className="flex-row items-center" style={{ gap: 3, marginTop: 1 }} hitSlop={6}>
              <Text style={{ fontSize: 11, color: "rgba(255,255,255,0.75)", flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                ID: {profile?.user_code ?? "—"}
                {profile?.created_at ? ` · Since ${formatMonthYear(profile.created_at)}` : ""}
              </Text>
              <Ionicons name={userIdCopied ? "checkmark" : "copy-outline"} size={10} color="rgba(255,255,255,0.75)" />
            </Pressable>
          </View>
          <BrandIconButton icon="settings-outline" accessibilityLabel="Account settings" onPress={() => navigation.navigate("AccountSettings")} />
        </View>
        {/* Sport filter + Share Profile on their own row, so the name, ID
            and counts above/below always have the full width. */}
        <View className="flex-row items-center justify-between" style={{ marginTop: 8, gap: 10 }}>
          <BrandHeaderPill active label={filterSportName ?? "All Sports"} trailingIcon="chevron-down" onPress={() => setSportSheetOpen(true)} />
          {activeTab === "profile" && !!userId && !!profile?.user_code && (
            <Pressable
              onPress={() => navigation.navigate("Home", { screen: "PlayerProfile", params: { userId, openShare: true } })}
              className="flex-row items-center rounded-full"
              style={{ gap: 5, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: colors.blaze }}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Share my player profile"
            >
              <Ionicons name="share-social" size={12} color={colors.onPrimary} />
              <Text className="font-extrabold" style={{ fontSize: 11, color: colors.onPrimary }}>Share Profile</Text>
            </Pressable>
          )}
        </View>
        {activeTab === "profile" && (
          <View className="flex-row items-center" style={{ marginTop: 8 }}>
            <View className="flex-row flex-wrap items-center" style={{ flex: 1, columnGap: 14, rowGap: 4 }}>
              {(followState?.followerCount ?? 0) > 0 && (
                <View className="flex-row items-center" style={{ gap: 3 }}>
                  <Ionicons name="people-outline" size={11} color="rgba(255,255,255,0.75)" />
                  <Text style={{ fontSize: 11, color: "rgba(255,255,255,0.75)" }}>
                    {followState!.followerCount} follower{followState!.followerCount === 1 ? "" : "s"}
                  </Text>
                </View>
              )}
              <Pressable onPress={() => navigation.navigate("FriendsList")} className="flex-row items-center" style={{ gap: 3 }} hitSlop={6}>
                <Ionicons name="person-add-outline" size={11} color="rgba(255,255,255,0.75)" />
                <Text style={{ fontSize: 11, color: "rgba(255,255,255,0.75)" }}>
                  {friends?.length ?? 0} friend{(friends?.length ?? 0) === 1 ? "" : "s"}
                </Text>
                <Ionicons name="chevron-forward" size={10} color="rgba(255,255,255,0.75)" />
              </Pressable>
              {!!userId && (
                <Pressable
                  onPress={() => navigation.navigate("FollowingList", { userId, name: profile?.full_name ?? undefined })}
                  className="flex-row items-center"
                  style={{ gap: 3 }}
                  hitSlop={6}
                >
                  <Ionicons name="heart-outline" size={11} color="rgba(255,255,255,0.75)" />
                  <Text style={{ fontSize: 11, color: "rgba(255,255,255,0.75)" }}>{followingCount} following</Text>
                  <Ionicons name="chevron-forward" size={10} color="rgba(255,255,255,0.75)" />
                </Pressable>
              )}
            </View>
          </View>
        )}
        <ProfileTabBar
        tabs={[
          ["profile", "Player Profile"],
          ["overview", "Player Overview"],
          ["statistics", "Statistics"],
          ["matches", "Matches"],
          ["teams", "Teams"],
          ["tournaments", "Tournaments"],
          ["clubs", "Clubs"],
          ["insights", "Insights"],
          ["compare", "Compare"],
        ]}
        active={activeTab}
        onChange={setActiveTab}
      />
      </BrandHeader>

      <ScrollView
        className="flex-1"
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
      >
      {/* Gradient hero — same dark-green treatment Tournament's own Home
          tab uses, shown only on the Player Profile tab (full player info);
          every other tab below is plain, exactly like Tournament's
          non-Home tabs. */}

      <View className="px-5" style={{ paddingTop: 20 }}>
        {activeTab !== "profile" && resolvedSportKind === "cricket" && player?.fullName ? (
          <>
            {activeTab === "overview" && <PlayerCricketOverview fullName={player.fullName} sportId={filterSportId} userId={userId} />}
            {activeTab === "statistics" && <PlayerCricketStatistics fullName={player.fullName} sportId={filterSportId} userId={userId} />}
            {activeTab === "matches" && <PlayerCricketMatches fullName={player.fullName} sportId={filterSportId} />}
            {activeTab === "teams" && userId && <PlayerTeamSquadsList userId={userId} sportId={filterSportId} />}
            {activeTab === "tournaments" && <PlayerCricketTournaments fullName={player.fullName} sportId={filterSportId} userId={userId} />}
            {activeTab === "clubs" && userId && <PlayerCricketClubs userId={userId} />}
            {activeTab === "insights" && <PlayerCricketInsights fullName={player.fullName} sportId={filterSportId} />}
            {activeTab === "compare" && (
              <PlayerCricketCompare fullName={player.fullName} displayName={player.fullName} sportId={filterSportId} />
            )}
          </>
        ) : activeTab !== "profile" && genericSport && player?.fullName ? (
          <>
            {activeTab === "overview" && <PlayerSportOverview sport={genericSport} fullName={player.fullName} />}
            {activeTab === "statistics" && <PlayerSportStatistics sport={genericSport} fullName={player.fullName} />}
            {activeTab === "matches" && <PlayerSportMatches sport={genericSport} fullName={player.fullName} />}
            {activeTab === "teams" && userId && <PlayerTeamSquadsList userId={userId} sportId={filterSportId} />}
            {activeTab === "tournaments" && <PlayerSportTournaments sport={genericSport} fullName={player.fullName} userId={userId} sportId={filterSportId} />}
            {activeTab === "clubs" && userId && <PlayerSportClubs sport={genericSport} userId={userId} />}
            {activeTab === "insights" && <PlayerSportInsights sport={genericSport} fullName={player.fullName} />}
            {activeTab === "compare" && (
              <PlayerSportCompare sport={genericSport} fullName={player.fullName} displayName={player.fullName} />
            )}
          </>
        ) : activeTab !== "profile" && !filterSportId && player?.fullName && ["matches", "teams", "tournaments", "clubs"].includes(activeTab) ? (
          // "All Sports": these four tabs list every sport's items together.
          <>
            {activeTab === "matches" && <PlayerAllSportsMatches fullName={player.fullName} />}
            {activeTab === "teams" && userId && <PlayerTeamSquadsList userId={userId} />}
            {activeTab === "tournaments" && <PlayerAllSportsTournaments fullName={player.fullName} userId={userId} />}
            {activeTab === "clubs" && userId && <PlayerAllSportsClubs userId={userId} />}
          </>
        ) : activeTab !== "profile" ? (
          // "All Sports" (or a sport with no scorecard module) — the tabs
          // are always shown now, so this tells the viewer what to do
          // instead of rendering a blank tab.
          <SelectSportPrompt onPickSport={() => setSportSheetOpen(true)} />
        ) : (
          <PlayerStatCards
            data={{
              rating,
              gamesPlayed: matchesPlayed + importedForFilter.matches,
              tournamentsPlayed: stats?.tournamentsPlayedTotal ?? 0,
              gamesHosted: stats?.gamesHostedTotal ?? 0,
              activeSquads: stats?.activeSquads.length ?? 0,
              hoursPlayed: stats?.hoursPlayedTotal ?? 0,
              participationScore: computeRating(stats),
              followerCount: followState?.followerCount ?? 0,
              regularGamesPlayed,
              matchesWon,
              matchesPlayed,
              sportSegments,
              totals: player
                ? {
                    runs: player.totalRuns + importedForFilter.runs,
                    wickets: player.totalWickets + importedForFilter.wickets,
                    goals: genericTotals?.goals ?? player.totalGoals,
                    assists: genericTotals?.assists ?? player.totalAssists,
                  }
                : null,
            }}
            isLoading={isLoading}
            filterSportId={filterSportId}
            filterSportName={filterSportName}
            sportsPlayed={sportsPlayed}
            onSelectSport={handleSelectSportCard}
            hideSportsFilter
          />
        )}

        <SelectSportModal
          visible={sportSheetOpen}
          onClose={() => setSportSheetOpen(false)}
          sports={allSports ?? []}
          selectedSportId={filterSportId}
          onApply={(id) => {
            const match = id ? (allSports ?? []).find((s) => s.id === id) : undefined;
            setFilterSportId(id);
            setFilterSportName(match?.name);
            setSportSheetOpen(false);
          }}
        />

        {profile?.jersey_number != null && activeTab === "profile" && (
          <JerseyNumberCard number={profile.jersey_number} />
        )}
      </View>

      <Modal visible={skillPickerOpen} transparent animationType="fade" onRequestClose={() => setSkillPickerOpen(false)}>
        <Pressable
          className="flex-1 items-center justify-center px-8"
          style={{ backgroundColor: "rgba(0,0,0,0.4)" }}
          onPress={() => setSkillPickerOpen(false)}
        >
          <Pressable className="bg-surface rounded-2xl p-5 w-full" onPress={(e) => e.stopPropagation()}>
            <Text className="text-ink font-black mb-1" style={{ fontSize: 21 }}>Your Skill Level</Text>
            <Text className="text-muted text-sm mb-4">Helps hosts match you to the right games.</Text>
            {SKILL_LEVELS.map((level) => {
              const selected = effectiveSkillLevel === level.value;
              return (
                <Pressable
                  key={level.value}
                  disabled={savingSkill}
                  onPress={() => handlePickSkillLevel(level.value)}
                  className={`flex-row items-center justify-between rounded-xl px-4 py-3 mb-2 border ${
                    selected ? "bg-primary-light border-primary" : "bg-surface border-border"
                  }`}
                >
                  <Text className={`font-medium ${selected ? "text-primary-dark" : "text-ink"}`}>{level.label}</Text>
                  {selected ? <Ionicons name="checkmark-circle" size={18} color={colors.primaryDark} /> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
      </ScrollView>
    </View>
  );
}
