import { useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, Pressable, RefreshControl, Alert } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { usePlayerPublicProfile } from "../../hooks/usePlayers";
import { useFollowState, useToggleFollow } from "../../hooks/usePlayerFollows";
import { useBlockUser, useBlockedUserIds, useReportMessage } from "../../hooks/useModeration";
import {
  useFriendStatus,
  useSendFriendRequest,
  useCancelFriendRequest,
  useAcceptFriendRequest,
  useDeclineFriendRequest,
  useRemoveFriend,
} from "../../hooks/useFriends";
import AddFriendNoteModal from "../../components/AddFriendNoteModal";
import { showReportBlockActions } from "../../lib/moderationActions";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { useAuthStore } from "../../store/authStore";
import { useSports } from "../../hooks/useSports";
import { computeRating, computeRankingRating, getRatingTierInfo } from "../../lib/playerRating";
import { sportChartColor } from "../../lib/sportIcons";
import { colors, cardShadow } from "../../constants/theme";
import GradientFill from "../../components/GradientFill";
import SelectSportModal from "../../components/SelectSportModal";
import PlayerStatCards from "../../components/PlayerStatCards";
import JerseyNumberCard from "../../components/JerseyNumberCard";
import PlayerCricketOverview, { usePlayerCricketMatches } from "../../components/PlayerCricketOverview";
import PlayerCricketStatistics from "../../components/PlayerCricketStatistics";
import PlayerCricketMatches from "../../components/PlayerCricketMatches";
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
import { SkeletonDetailHeader } from "../../components/Skeleton";
import ChatIcon from "../../components/ChatIcon";
import { useDirectChatUnreadCount } from "../../hooks/useDirectMessages";
import { classifySportKind, aggregateGeneric, type GenericSport } from "../../lib/genericSportStats";
import { computePlayerFigures } from "../../lib/playerCricketStats";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";

export type ProfileTab = "profile" | "overview" | "statistics" | "matches" | "teams" | "tournaments" | "clubs" | "insights" | "compare";

type Nav = NativeStackNavigationProp<HomeStackParamList, "PlayerProfile">;
type Route = RouteProp<HomeStackParamList, "PlayerProfile">;

// Same underlined-text tab bar TournamentHubScreen's own HubTabBar uses
// (ink/muted text, bottom underline on the active tab, horizontal scroll) —
// duplicated here rather than shared, to keep that already-stable screen
// completely untouched.
function ProfileTabBar({
  tabs,
  active,
  onChange,
}: {
  tabs: [ProfileTab, string][];
  active: ProfileTab;
  onChange: (t: ProfileTab) => void;
}) {
  return (
    <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12 }}>
        {tabs.map(([key, label]) => {
          const isActive = key === active;
          return (
            <Pressable key={key} onPress={() => onChange(key)} style={{ paddingHorizontal: 10, paddingTop: 12, paddingBottom: 10 }}>
              <Text style={{ fontSize: 12, fontWeight: isActive ? "800" : "600", color: isActive ? colors.ink : colors.muted, letterSpacing: 0.3 }}>
                {label.toUpperCase()}
              </Text>
              <View style={{ height: 2.5, marginTop: 8, borderRadius: 2, backgroundColor: isActive ? colors.ink : "transparent" }} />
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
function SelectSportPrompt() {
  return (
    <View className="items-center" style={{ paddingTop: 48, paddingHorizontal: 24 }}>
      <Ionicons name="stats-chart-outline" size={32} color={colors.border} />
      <Text className="text-center mt-3" style={{ color: colors.muted, fontSize: 13 }}>
        Select a specific sport to show results
      </Text>
    </View>
  );
}

export default function PlayerProfileScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const viewerId = useAuthStore((s) => s.session?.user.id);
  // If the list this was opened from had no sport filter on, tapping a
  // "Sports Played" card below applies that one sport's filter right here
  // instead — tapping the same one again clears it back to unfiltered.
  const [filterSportId, setFilterSportId] = useState(route.params.sportId);
  const [filterSportName, setFilterSportName] = useState(route.params.sportName);
  const { data: player, isLoading, refetch, isRefetching } = usePlayerPublicProfile(route.params.userId, filterSportId);
  // The "Filter By Sports" list is the sport selector, so it always lists every
  // sport (the filtered profile above only returns the selected one).
  const { data: allSportsProfile } = usePlayerPublicProfile(route.params.userId);
  const { data: followState } = useFollowState(viewerId, route.params.userId);
  const toggleFollow = useToggleFollow(route.params.userId, viewerId);
  const reportMessage = useReportMessage();
  const blockUser = useBlockUser(viewerId);
  const { data: blockedIds } = useBlockedUserIds(viewerId);
  const isOwnProfile = viewerId === route.params.userId;

  const { data: friendStatus } = useFriendStatus(viewerId, route.params.userId);
  const sendFriendRequest = useSendFriendRequest(route.params.userId);
  const cancelFriendRequest = useCancelFriendRequest(route.params.userId);
  const acceptFriendRequest = useAcceptFriendRequest(route.params.userId);
  const declineFriendRequest = useDeclineFriendRequest(route.params.userId);
  const removeFriend = useRemoveFriend(route.params.userId);
  const { data: directChatUnreadCount } = useDirectChatUnreadCount(
    friendStatus?.state === "friends" ? friendStatus.friendshipId : undefined,
    viewerId
  );
  const [friendNoteModalOpen, setFriendNoteModalOpen] = useState(false);
  const friendActionPending =
    sendFriendRequest.isPending ||
    cancelFriendRequest.isPending ||
    acceptFriendRequest.isPending ||
    declineFriendRequest.isPending ||
    removeFriend.isPending;
  // Hides the Add Friend pill when the viewer has blocked this player —
  // send_friend_request also rejects it server-side either direction (the
  // viewer can't see whether this player blocked *them*, so that direction
  // just surfaces as a friendly error from the RPC instead of being hidden).
  const isBlockedByViewer = !!blockedIds?.has(route.params.userId);

  const handleSendFriendRequest = (note: string) => {
    sendFriendRequest.mutate(note || undefined, {
      onSuccess: () => setFriendNoteModalOpen(false),
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send friend request.")),
    });
  };

  const handleFriendPillPress = () => {
    if (!friendStatus || friendActionPending) return;
    if (friendStatus.state === "none") {
      setFriendNoteModalOpen(true);
    } else if (friendStatus.state === "request_sent") {
      Alert.alert("Cancel Request", "Cancel this friend request?", [
        { text: "No", style: "cancel" },
        {
          text: "Yes, Cancel",
          style: "destructive",
          onPress: () =>
            cancelFriendRequest.mutate(friendStatus.requestId, {
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not cancel request.")),
            }),
        },
      ]);
    } else if (friendStatus.state === "friends") {
      Alert.alert("Remove Friend", `Remove ${player?.fullName ?? "this player"} as a friend?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () =>
            removeFriend.mutate(undefined, {
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not remove friend.")),
            }),
        },
      ]);
    }
  };

  // Accept/Reject are two separate buttons (not one pill like the other
  // states) so both actions are reachable right here on the profile, not
  // only from the Notifications screen.
  const handleAcceptFriendRequest = () => {
    if (!friendStatus || friendStatus.state !== "request_received" || friendActionPending) return;
    acceptFriendRequest.mutate(friendStatus.requestId, {
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not accept request.")),
    });
  };

  const handleRejectFriendRequest = () => {
    if (!friendStatus || friendStatus.state !== "request_received" || friendActionPending) return;
    declineFriendRequest.mutate(friendStatus.requestId, {
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not reject request.")),
    });
  };

  // Report/Block for guideline 1.2 — there's no message here to attach the
  // report to, so source_id/context_id both reuse the only real id
  // available: the reported user's own profile id.
  const handleOpenProfileMenu = () => {
    if (!viewerId) return;
    showReportBlockActions({
      targetName: player?.fullName ?? "this player",
      onReport: (reason) => {
        reportMessage.mutate(
          {
            reporterId: viewerId,
            reportedUserId: route.params.userId,
            source: "profile",
            sourceId: route.params.userId,
            contextId: route.params.userId,
            messageSnapshot: "",
            reason,
          },
          {
            onSuccess: () => Alert.alert("Reported", "Thanks — we'll review this profile."),
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not submit report.")),
          }
        );
      },
      onBlock: () => {
        blockUser.mutate(route.params.userId, {
          onSuccess: () => navigation.goBack(),
          onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not block user.")),
        });
      },
    });
  };
  // Which sport's tabs show real content: only once a specific sport is
  // explicitly filtered to (the tabs themselves are always shown — see
  // SelectSportPrompt below for "All Sports").
  const resolvedSportKind: "cricket" | GenericSport | null = filterSportName
    ? classifySportKind(filterSportName)
    : null;
  const genericSport: GenericSport | null = resolvedSportKind && resolvedSportKind !== "cricket" ? resolvedSportKind : null;
  const [activeTab, setActiveTab] = useState<ProfileTab>("profile");
  const [sportSheetOpen, setSportSheetOpen] = useState(false);
  const { data: allSports } = useSports();

  const handleSelectSportCard = (sportId: string, sportName: string) => {
    if (filterSportId === sportId) {
      setFilterSportId(undefined);
      setFilterSportName(undefined);
    } else {
      setFilterSportId(sportId);
      setFilterSportName(sportName);
    }
  };

  // Once a specific sport is filtered, this tab's own numbers are computed
  // exactly the same way the Overview tab's are — querying that sport's
  // match table directly by name (genericSportStats.ts/playerCricketStats.ts),
  // not the match_results/get_player_public_stats pipeline — so the two
  // tabs can never drift apart again (same query, same cache entry even,
  // since the queryKey matches PlayerSportOverview's own). "All Sports" (no
  // filter) has no single table to query this way, so it still falls back
  // to the RPC-backed totals below.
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
  // Participation Score: the old activity-based number (games, tournaments,
  // hosting) — shown on its own card.
  const participationScore = computeRating(player);
  // RATING: 70% Games Win percentage + 30% scored games played — the same
  // number the Top Players list ranks by.
  const rating = computeRankingRating(player);
  const tier = getRatingTierInfo(rating);

  return (
    <View className="flex-1" style={{ backgroundColor: colors.surface }}>
      {/* Plain top bar — same shape as TournamentHubScreen's own top bar
          (back arrow, centered title, one or two right-side icons) instead
          of a colored hero; the rich player info now lives in the Player
          Profile tab's own content, exactly like Tournament's Home tab. */}
      <View className="flex-row items-center px-4 pb-3" style={{ paddingTop: insets.top + 10 }}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} className="mr-3">
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <Text className="font-extrabold flex-1" style={{ color: colors.ink, fontSize: 17 }} numberOfLines={1}>
          Player Profile
        </Text>
        {!isOwnProfile && friendStatus?.state === "friends" && (
          <Pressable
            onPress={() =>
              navigation.navigate("DirectChat", {
                friendshipId: friendStatus.friendshipId,
                otherUserId: route.params.userId,
                otherUserName: player?.fullName ?? undefined,
              })
            }
            hitSlop={8}
            className="ml-3"
          >
            <ChatIcon size={22} unreadCount={directChatUnreadCount} />
          </Pressable>
        )}
        {!isOwnProfile && (
          <Pressable onPress={handleOpenProfileMenu} hitSlop={8} className="ml-3">
            <Ionicons name="ellipsis-vertical" size={20} color={colors.ink} />
          </Pressable>
        )}
      </View>

      {/* Action pills row — sport filter, friend action, Follow — kept
          reachable from every tab (not just Player Profile), since changing
          the sport filter is what decides which other tabs even show. */}
      <View className="flex-row flex-wrap items-center px-4 pb-3" style={{ gap: 6 }}>
        <Pressable onPress={() => setSportSheetOpen(true)}>
          <GradientFill className="flex-row items-center rounded-full px-3 py-1.5" style={{ gap: 5 }}>
            <Text className="text-xs font-bold text-jazba-white" numberOfLines={1}>
              {filterSportName ?? "All Sports"}
            </Text>
            <Ionicons name="chevron-down" size={13} color="white" />
          </GradientFill>
        </Pressable>

        {!isOwnProfile && friendStatus?.state === "request_received" && !isBlockedByViewer && (
          <>
            <Pressable onPress={handleRejectFriendRequest} disabled={friendActionPending}>
              <View
                className="flex-row items-center rounded-full px-3 py-1.5"
                style={{ gap: 4, borderWidth: 1.5, borderColor: colors.danger, backgroundColor: colors.surface }}
              >
                {declineFriendRequest.isPending ? (
                  <ActivityIndicator size="small" color={colors.danger} />
                ) : (
                  <>
                    <Ionicons name="close" size={14} color={colors.danger} />
                    <Text className="text-xs font-bold" style={{ color: colors.danger }}>
                      Reject
                    </Text>
                  </>
                )}
              </View>
            </Pressable>
            <Pressable onPress={handleAcceptFriendRequest} disabled={friendActionPending}>
              <GradientFill className="flex-row items-center rounded-full px-3 py-1.5" style={{ gap: 4 }}>
                {acceptFriendRequest.isPending ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={14} color="white" />
                    <Text className="text-xs font-bold text-jazba-white">Accept</Text>
                  </>
                )}
              </GradientFill>
            </Pressable>
          </>
        )}

        {!isOwnProfile && friendStatus && friendStatus.state !== "request_received" && !isBlockedByViewer && (
          <Pressable onPress={handleFriendPillPress} disabled={friendActionPending}>
            <View
              className="flex-row items-center rounded-full px-3 py-1.5"
              style={{ gap: 5, borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.surface }}
            >
              {friendActionPending ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <>
                  <Ionicons
                    name={
                      friendStatus.state === "friends"
                        ? "people"
                        : friendStatus.state === "request_sent"
                          ? "time-outline"
                          : "person-add"
                    }
                    size={14}
                    color={colors.primary}
                  />
                  <Text className="text-xs font-bold" style={{ color: colors.primary }} numberOfLines={1}>
                    {friendStatus.state === "friends"
                      ? "Friends"
                      : friendStatus.state === "request_sent"
                        ? "Request Sent"
                        : "Add Friend"}
                  </Text>
                </>
              )}
            </View>
          </Pressable>
        )}

        {!isOwnProfile && (
          <Pressable
            onPress={() => toggleFollow.mutate(!followState?.isFollowing)}
            disabled={toggleFollow.isPending || !viewerId}
          >
            {followState?.isFollowing ? (
              <View
                className="flex-row items-center rounded-full px-3 py-1.5"
                style={{ gap: 5, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface }}
              >
                {toggleFollow.isPending ? (
                  <ActivityIndicator size="small" color={colors.ink} />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={14} color={colors.ink} />
                    <Text className="text-xs font-bold" style={{ color: colors.ink }}>Following</Text>
                  </>
                )}
              </View>
            ) : (
              <GradientFill className="flex-row items-center rounded-full px-3 py-1.5" style={{ gap: 5 }}>
                {toggleFollow.isPending ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <>
                    <Ionicons name="add" size={14} color="white" />
                    <Text className="text-xs font-bold text-jazba-white">Follow</Text>
                  </>
                )}
              </GradientFill>
            )}
          </Pressable>
        )}
      </View>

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

      <AddFriendNoteModal
        visible={friendNoteModalOpen}
        onClose={() => setFriendNoteModalOpen(false)}
        onSubmit={handleSendFriendRequest}
        submitting={sendFriendRequest.isPending}
        recipientName={player?.fullName ?? undefined}
      />

      {isLoading || !player ? (
        <View className="px-5 pt-4">
          <SkeletonDetailHeader />
        </View>
      ) : (
        <>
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

          <ScrollView
            className="flex-1"
            style={{ backgroundColor: colors.surface }}
            contentContainerStyle={{ paddingBottom: 40 }}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
          >
            {/* Gradient hero — same dark-green treatment Tournament's own
                Home tab uses, shown only on the Player Profile tab (full
                player info); every other tab below is plain, exactly like
                Tournament's non-Home tabs. */}
            {activeTab === "profile" && (
              <LinearGradient
                colors={["#07301D", colors.primaryDark, "#18C66A"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ paddingVertical: 26, paddingHorizontal: 18 }}
              >
                <View className="flex-row items-center">
                  <View className="relative mr-4">
                    {player?.avatar ? (
                      <Image
                        source={{ uri: player.avatar }}
                        style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: "white" }}
                      />
                    ) : (
                      <GradientFill
                        className="items-center justify-center"
                        style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: "white" }}
                      >
                        <Text className="text-2xl font-bold text-jazba-white">
                          {(player?.fullName ?? "?").charAt(0).toUpperCase()}
                        </Text>
                      </GradientFill>
                    )}
                    <View
                      className="absolute items-center justify-center bg-surface rounded-full"
                      style={{ width: 24, height: 24, bottom: -2, right: -2, borderWidth: 2, borderColor: "white", ...cardShadow }}
                    >
                      <MaterialCommunityIcons name="crown" size={13} color={tier.color} />
                    </View>
                  </View>
                  <View className="flex-1">
                    <Text className="font-extrabold text-jazba-white" style={{ fontSize: 19 }} numberOfLines={1}>
                      {player?.fullName ?? "Player"}
                    </Text>
                    <Text className="text-xs mt-1" style={{ color: "rgba(255,255,255,0.75)" }}>Play Together, Stay Active</Text>
                  </View>
                </View>
              </LinearGradient>
            )}

            <View className="px-5 pt-5">
              {activeTab !== "profile" && resolvedSportKind === "cricket" && player.fullName ? (
                <>
                  {activeTab === "overview" && <PlayerCricketOverview fullName={player.fullName} sportId={filterSportId} />}
                  {activeTab === "statistics" && <PlayerCricketStatistics fullName={player.fullName} sportId={filterSportId} />}
                  {activeTab === "matches" && <PlayerCricketMatches fullName={player.fullName} sportId={filterSportId} />}
                  {activeTab === "teams" && <PlayerTeamSquadsList userId={route.params.userId} sportId={filterSportId} />}
                  {activeTab === "tournaments" && <PlayerCricketTournaments fullName={player.fullName} sportId={filterSportId} />}
                  {activeTab === "clubs" && <PlayerCricketClubs userId={route.params.userId} />}
                  {activeTab === "insights" && <PlayerCricketInsights fullName={player.fullName} sportId={filterSportId} />}
                  {activeTab === "compare" && (
                    <PlayerCricketCompare fullName={player.fullName} displayName={player.fullName} sportId={filterSportId} />
                  )}
                </>
              ) : activeTab !== "profile" && genericSport && player.fullName ? (
                <>
                  {activeTab === "overview" && <PlayerSportOverview sport={genericSport} fullName={player.fullName} />}
                  {activeTab === "statistics" && <PlayerSportStatistics sport={genericSport} fullName={player.fullName} />}
                  {activeTab === "matches" && <PlayerSportMatches sport={genericSport} fullName={player.fullName} />}
                  {activeTab === "teams" && <PlayerTeamSquadsList userId={route.params.userId} sportId={filterSportId} />}
                  {activeTab === "tournaments" && <PlayerSportTournaments sport={genericSport} fullName={player.fullName} />}
                  {activeTab === "clubs" && <PlayerSportClubs sport={genericSport} userId={route.params.userId} />}
                  {activeTab === "insights" && <PlayerSportInsights sport={genericSport} fullName={player.fullName} />}
                  {activeTab === "compare" && (
                    <PlayerSportCompare sport={genericSport} fullName={player.fullName} displayName={player.fullName} />
                  )}
                </>
              ) : activeTab !== "profile" ? (
                // "All Sports" (or a sport with no scorecard module) — the
                // tabs are always shown now, so this tells the viewer what
                // to do instead of rendering a blank tab.
                <SelectSportPrompt />
              ) : (
                // "Player Profile" tab (the default).
                <PlayerStatCards
                  data={{
                    rating,
                    gamesPlayed: matchesPlayed,
                    tournamentsPlayed: player.tournamentsPlayedTotal,
                    gamesHosted: player.gamesHostedTotal,
                    activeSquads: player.activeSquads,
                    hoursPlayed: player.hoursPlayedTotal,
                    participationScore,
                    followerCount: followState?.followerCount ?? 0,
                    regularGamesPlayed: player.regularGamesPlayed,
                    matchesWon,
                    matchesPlayed,
                    sportSegments: player.sportBreakdown.map((sp, i) => ({
                      label: sp.sportName,
                      value: sp.count,
                      color: sportChartColor(i),
                    })),
                    totals: {
                      runs: player.totalRuns,
                      wickets: player.totalWickets,
                      goals: genericTotals?.goals ?? player.totalGoals,
                      assists: genericTotals?.assists ?? player.totalAssists,
                    },
                  }}
                  filterSportId={filterSportId}
                  filterSportName={filterSportName}
                  sportsPlayed={allSportsProfile?.sportBreakdown ?? []}
                  onSelectSport={handleSelectSportCard}
                  hideSportsFilter
                />
              )}

              {player.jerseyNumber != null && activeTab === "profile" && (
                <JerseyNumberCard number={player.jerseyNumber} />
              )}
            </View>
          </ScrollView>
        </>
      )}
    </View>
  );
}
