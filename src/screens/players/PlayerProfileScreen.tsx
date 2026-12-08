import { BrandButton } from "../../components/BrandForm";
import PullToRefresh from "../../components/PullToRefresh";
import { useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, ScrollView, ActivityIndicator, Pressable, Alert } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { usePlayerPublicProfile } from "../../hooks/usePlayers";
import { useFollowState, useToggleFollow, useFollowingList } from "../../hooks/usePlayerFollows";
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
import { useGlobalSportFilter } from "../../store/sportFilterStore";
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
import { SkeletonDetailHeader } from "../../components/Skeleton";
import ChatIcon from "../../components/ChatIcon";
import { useDirectChatUnreadCount } from "../../hooks/useDirectMessages";
import { classifySportKind, aggregateGeneric, type GenericSport } from "../../lib/genericSportStats";
import { computePlayerFigures } from "../../lib/playerCricketStats";
import {
  useImportedCricketTotalsBySport,
  importedTotalsForFilter,
  addImportedToBreakdown,
} from "../../hooks/useImportedCricketStats";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import { OnDarkBannerContext } from "../../lib/fontPolyfill";
import { useQuery } from "@tanstack/react-query";
import PlayerShareModal from "../../components/playerShare/PlayerShareModal";
import { fetchProfileVisibility, primarySportOf } from "../../lib/playerShare/playerShareData";
import { PlayerRatingWrap } from "../../components/RatingBadge";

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

export default function PlayerProfileScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const viewerId = useAuthStore((s) => s.session?.user.id);
  // If the list this was opened from had no sport filter on, tapping a
  // "Sports Played" card below applies that one sport's filter right here
  // instead — tapping the same one again clears it back to unfiltered.
  // Starts on the sport this profile was opened for, else the app-wide sport
  // filter (sportFilterStore); picking a sport here also updates that filter.
  const [globalSportId, setGlobalSportId] = useGlobalSportFilter();
  const [filterSportId, setLocalSportId] = useState(route.params.sportId ?? globalSportId);
  const [pickedSportName, setFilterSportName] = useState(route.params.sportId ? route.params.sportName : undefined);
  const setFilterSportId = (id: string | undefined) => {
    setLocalSportId(id);
    setGlobalSportId(id);
  };
  const { data: allSports } = useSports();
  const filterSportName = filterSportId
    ? pickedSportName ?? (allSports ?? []).find((s) => s.id === filterSportId)?.name
    : undefined;
  const { data: player, isLoading, refetch, isRefetching } = usePlayerPublicProfile(route.params.userId, filterSportId);
  // The "Filter By Sports" list is the sport selector, so it always lists every
  // sport (the filtered profile above only returns the selected one).
  const { data: allSportsProfile } = usePlayerPublicProfile(route.params.userId);
  const { data: followState } = useFollowState(viewerId, route.params.userId);
  const toggleFollow = useToggleFollow(route.params.userId, viewerId);
  // Players, teams and clubs this player follows — the "Following" button.
  const { data: following } = useFollowingList(route.params.userId);
  const followingCount = (following?.players.length ?? 0) + (following?.teams.length ?? 0) + (following?.clubs.length ?? 0);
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
  // Career stats a superadmin imported from Excel (Super Admin → Import
  // Profile) — counted in Games Played / Sports Played and the cricket
  // totals. Games Win stays match-based (the sheet has no win/loss data).
  const importedBySport = useImportedCricketTotalsBySport(route.params.userId);
  const importedForFilter = importedTotalsForFilter(importedBySport, filterSportId);
  const participationScore = computeRating(player);
  // RATING: 70% Games Win percentage + 30% scored games played — the same
  // number the Top Players list ranks by.
  const rating = computeRankingRating(player);
  const tier = getRatingTierInfo(rating);

  // Share Profile: a player can only share their OWN profile — the button
  // never shows on anyone else's profile. (A private profile still shares,
  // with a note that the link shows a private notice.)
  const [shareOpen, setShareOpen] = useState(!!route.params.openShare && isOwnProfile);
  const { data: profileVisibility } = useQuery({
    queryKey: ["profileVisibility", route.params.userId],
    queryFn: () => fetchProfileVisibility(route.params.userId),
    enabled: isOwnProfile,
    staleTime: 60_000,
  });
  const canShareProfile = !!player?.userCode && isOwnProfile;
  const shareBreakdown = addImportedToBreakdown(allSportsProfile?.sportBreakdown ?? [], importedBySport, allSports);
  const shareSport = primarySportOf(filterSportId, filterSportName, shareBreakdown);

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      {/* Brandbook header: back, title, sport filter pill, message / more,
          the identity block with the friend + follow actions, and tabs. */}
      <BrandHeader style={{ paddingTop: insets.top + 6, paddingHorizontal: 16 }}>
        <View className="flex-row items-center" style={{ gap: 8, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle title="Player Profile" />
          <BrandHeaderPill active label={filterSportName ?? "All Sports"} trailingIcon="chevron-down" onPress={() => setSportSheetOpen(true)} />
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
              accessibilityLabel="Message"
              className="items-center justify-center"
              style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.1)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }}
            >
              <ChatIcon size={20} unreadCount={directChatUnreadCount} />
            </Pressable>
          )}
          {!isOwnProfile && (
            <BrandIconButton icon="ellipsis-vertical" accessibilityLabel="More options" onPress={handleOpenProfileMenu} />
          )}
        </View>
        {player && activeTab === "profile" ? (
          <View style={{ marginTop: 18 }}>
                <View className="flex-row items-center">
                  <View className="relative mr-4">
                    <PlayerRatingWrap userId={route.params.userId} size={72}>
                    {player?.avatar ? (
                      <Image
                        source={{ uri: player.avatar }}
                        style={{ width: 72, height: 72, borderRadius: 36, borderWidth: 3, borderColor: colors.blaze, shadowColor: colors.blaze, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.55, shadowRadius: 14 }}
                      />
                    ) : (
                      <GradientFill
                        className="items-center justify-center"
                        style={{ width: 72, height: 72, borderRadius: 36, borderWidth: 3, borderColor: colors.blaze, shadowColor: colors.blaze, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.55, shadowRadius: 14 }}
                      >
                        <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 28, color: "#0B0B14" }}>
                          {(player?.fullName ?? "?").charAt(0).toUpperCase()}
                        </Text>
                      </GradientFill>
                    )}
                    </PlayerRatingWrap>
                    <View
                      className="absolute items-center justify-center bg-surface rounded-full"
                      style={{ width: 24, height: 24, top: -2, left: -2, borderWidth: 2, borderColor: colors.ember, ...cardShadow }}
                    >
                      <MaterialCommunityIcons name="crown" size={13} color={tier.color} />
                    </View>
                  </View>
                  <View className="flex-1">
                    <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 26, color: "#FFFFFF", textTransform: "uppercase", paddingTop: 2 }} numberOfLines={1}>
                      {player?.fullName ?? "Player"}
                    </Text>
                    <Text className="text-xs mt-1" style={{ color: "rgba(255,255,255,0.75)" }}>Play Together, Stay Connected</Text>
                  </View>
                </View>
          </View>
        ) : null}
        {/* Action pills row — sport filter, friend action, Follow — kept
            reachable from every tab (not just Player Profile), since changing
            the sport filter is what decides which other tabs even show. */}
        <View className="flex-row flex-wrap items-center" style={{ gap: 6, marginTop: 9 }}>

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
              <BrandHeaderPill active icon="checkmark" label="Accept" onPress={(friendActionPending) ? undefined : handleAcceptFriendRequest} />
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
                // Light pill inside the dark header: keep its ink text dark
                // (the banner otherwise lifts dark text to white).
                <OnDarkBannerContext.Provider value={false}>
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
                </OnDarkBannerContext.Provider>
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
          <Pressable
            onPress={() => navigation.navigate("FollowingList", { userId: route.params.userId, name: player?.fullName ?? undefined })}
            accessibilityRole="button"
            accessibilityLabel="See who this player follows"
          >
            {/* Light pill inside the dark header — keep its text dark. */}
            <OnDarkBannerContext.Provider value={false}>
            <View
              className="flex-row items-center rounded-full px-3 py-1.5"
              style={{ gap: 5, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface }}
            >
              <Ionicons name="heart-outline" size={14} color={colors.ink} />
              <Text className="text-xs font-bold" style={{ color: colors.ink }}>
                {followingCount} Following
              </Text>
            </View>
            </OnDarkBannerContext.Provider>
          </Pressable>
        </View>
        {!isLoading && player ? (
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
        ) : null}
      </BrandHeader>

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

          <ScrollView
            className="flex-1"
            style={{ backgroundColor: colors.background }}
            contentContainerStyle={{ paddingBottom: 40 }}
            showsVerticalScrollIndicator={false}
            refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
          >
            {/* Gradient hero — same dark-green treatment Tournament's own
                Home tab uses, shown only on the Player Profile tab (full
                player info); every other tab below is plain, exactly like
                Tournament's non-Home tabs. */}

            <View className="px-5 pt-5">
              {activeTab !== "profile" && resolvedSportKind === "cricket" && player.fullName ? (
                <>
                  {activeTab === "overview" && <PlayerCricketOverview fullName={player.fullName} sportId={filterSportId} userId={route.params.userId} />}
                  {activeTab === "statistics" && <PlayerCricketStatistics fullName={player.fullName} sportId={filterSportId} userId={route.params.userId} />}
                  {activeTab === "matches" && <PlayerCricketMatches fullName={player.fullName} sportId={filterSportId} />}
                  {activeTab === "teams" && <PlayerTeamSquadsList userId={route.params.userId} sportId={filterSportId} />}
                  {activeTab === "tournaments" && <PlayerCricketTournaments fullName={player.fullName} sportId={filterSportId} userId={route.params.userId} />}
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
                  {activeTab === "tournaments" && <PlayerSportTournaments sport={genericSport} fullName={player.fullName} userId={route.params.userId} sportId={filterSportId} />}
                  {activeTab === "clubs" && <PlayerSportClubs sport={genericSport} userId={route.params.userId} />}
                  {activeTab === "insights" && <PlayerSportInsights sport={genericSport} fullName={player.fullName} />}
                  {activeTab === "compare" && (
                    <PlayerSportCompare sport={genericSport} fullName={player.fullName} displayName={player.fullName} />
                  )}
                </>
              ) : activeTab !== "profile" && !filterSportId && player.fullName && ["matches", "teams", "tournaments", "clubs"].includes(activeTab) ? (
                // "All Sports": these four tabs list every sport's items together.
                <>
                  {activeTab === "matches" && <PlayerAllSportsMatches fullName={player.fullName} />}
                  {activeTab === "teams" && <PlayerTeamSquadsList userId={route.params.userId} />}
                  {activeTab === "tournaments" && <PlayerAllSportsTournaments fullName={player.fullName} userId={route.params.userId} />}
                  {activeTab === "clubs" && <PlayerAllSportsClubs userId={route.params.userId} />}
                </>
              ) : activeTab !== "profile" ? (
                // "All Sports" (or a sport with no scorecard module) — the
                // tabs are always shown now, so this tells the viewer what
                // to do instead of rendering a blank tab.
                <SelectSportPrompt onPickSport={() => setSportSheetOpen(true)} />
              ) : (
                // "Player Profile" tab (the default).
                <>
                {canShareProfile ? (
                  <Pressable
                    onPress={() => setShareOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Share player profile"
                    style={{ marginBottom: 14 }}
                  >
                    <GradientFill className="flex-row items-center rounded-2xl" style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 12 }}>
                      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(11,11,20,0.14)", alignItems: "center", justifyContent: "center" }}>
                        <Ionicons name="share-social" size={20} color={colors.onPrimary} />
                      </View>
                      <View className="flex-1">
                        <Text className="font-extrabold" style={{ color: colors.onPrimary, fontSize: 15 }}>Share Profile</Text>
                        <Text style={{ color: colors.onPrimary, opacity: 0.75, fontSize: 12, marginTop: 1 }} numberOfLines={1}>
                          Player card, stats & QR code
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.onPrimary} />
                    </GradientFill>
                  </Pressable>
                ) : null}
                <PlayerStatCards
                  data={{
                    rating,
                    gamesPlayed: matchesPlayed + importedForFilter.matches,
                    tournamentsPlayed: player.tournamentsPlayedTotal,
                    gamesHosted: player.gamesHostedTotal,
                    activeSquads: player.activeSquads,
                    hoursPlayed: player.hoursPlayedTotal,
                    participationScore,
                    followerCount: followState?.followerCount ?? 0,
                    regularGamesPlayed: player.regularGamesPlayed,
                    matchesWon,
                    matchesPlayed,
                    sportSegments: addImportedToBreakdown(player.sportBreakdown, importedBySport, allSports, filterSportId).map((sp, i) => ({
                      label: sp.sportName,
                      value: sp.count,
                      color: sportChartColor(i),
                    })),
                    totals: {
                      runs: player.totalRuns + importedForFilter.runs,
                      wickets: player.totalWickets + importedForFilter.wickets,
                      goals: genericTotals?.goals ?? player.totalGoals,
                      assists: genericTotals?.assists ?? player.totalAssists,
                    },
                  }}
                  filterSportId={filterSportId}
                  filterSportName={filterSportName}
                  sportsPlayed={addImportedToBreakdown(allSportsProfile?.sportBreakdown ?? [], importedBySport, allSports)}
                  onSelectSport={handleSelectSportCard}
                  hideSportsFilter
                />
                </>
              )}

              {player.jerseyNumber != null && activeTab === "profile" && (
                <JerseyNumberCard number={player.jerseyNumber} />
              )}
            </View>
          </ScrollView>
          {canShareProfile ? (
            <PlayerShareModal
              visible={shareOpen}
              onClose={() => setShareOpen(false)}
              userId={route.params.userId}
              player={player}
              sportId={shareSport.sportId}
              sportName={shareSport.sportName}
              breakdown={shareBreakdown}
              isPrivateOwnProfile={isOwnProfile && profileVisibility === "private"}
            />
          ) : null}
        </>
      )}
    </View>
  );
}
