import { useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { colors } from "@app/constants/theme";
import { usePlayerPublicProfile } from "@app/hooks/usePlayers";
import { useFollowState, useToggleFollow, useFollowingList } from "@app/hooks/usePlayerFollows";
import { useBlockUser, useBlockedUserIds, useReportMessage } from "@app/hooks/useModeration";
import {
  useFriendStatus,
  useSendFriendRequest,
  useCancelFriendRequest,
  useAcceptFriendRequest,
  useDeclineFriendRequest,
  useRemoveFriend,
} from "@app/hooks/useFriends";
import { useDirectChatUnreadCount } from "@app/hooks/useDirectMessages";
import { useImportedCricketTotalsBySport, importedTotalsForFilter, addImportedToBreakdown } from "@app/hooks/useImportedCricketStats";
import { useSports } from "@app/hooks/useSports";
import { useGlobalSportFilter } from "@app/store/sportFilterStore";
import { primarySportOf } from "@app/lib/playerShare/playerShareData";
import { useAuthStore } from "@app/store/authStore";
import { useProfileStore } from "@app/store/profileStore";
import { computeRating, computeRankingRating, getRatingTierInfo } from "@app/lib/playerRating";
import { sportChartColor } from "@app/lib/sportIcons";
import { classifySportKind, aggregateGeneric, type GenericSport } from "@app/lib/genericSportStats";
import { computePlayerFigures } from "@app/lib/playerCricketStats";
import { showReportBlockActions } from "@app/lib/moderationActions";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { Alert } from "@/lib/alert";
import { Ionicon, MCIcon } from "@/components/icons/Icon";
import Spinner from "@/components/ui/Spinner";
import { ChatIcon } from "@/components/ui/Decor";
import { SkeletonDetailHeader } from "@/components/ui/Skeleton";
import { SelectSportSheet } from "@/components/filters/FilterSheets";
import { ALL_SPORTS_TABS, PlayerAllSportsMatches, PlayerAllSportsTournaments } from "@/components/players/PlayerAllSports";
import PlayerShareModal from "@/components/players/PlayerShareModal";
import PlayerStatCards, { JerseyNumberCard } from "@/components/players/PlayerStatCards";
import AddFriendNoteModal from "@/components/players/AddFriendNoteModal";
import {
  PlayerCricketOverview,
  PlayerCricketStatistics,
  PlayerCricketMatches,
  PlayerCricketTournaments,
  PlayerCricketClubs,
  PlayerCricketInsights,
  PlayerCricketCompare,
  PlayerClubs,
} from "@/components/players/PlayerCricketTabs";
import {
  PlayerSportOverview,
  PlayerSportStatistics,
  PlayerSportMatches,
  PlayerSportTournaments,
  PlayerSportClubs,
  PlayerSportInsights,
  PlayerSportCompare,
} from "@/components/players/PlayerSportTabs";
import PlayerTeamSquadsList from "@/components/players/PlayerTeamSquadsList";
import { usePlayerCricketMatches, usePlayerGenericFigures } from "@/hooks/usePlayerSportStats";
import { useAppNavigate, useGoBack } from "@/routes/navigation";
import { paths } from "@/routes/paths";
import SelectSportPrompt from "@/components/players/SelectSportPrompt";

export type ProfileTab = "profile" | "overview" | "statistics" | "matches" | "teams" | "tournaments" | "clubs" | "insights" | "compare";

const TABS: [ProfileTab, string][] = [
  ["profile", "Player Profile"],
  ["overview", "Player Overview"],
  ["statistics", "Statistics"],
  ["matches", "Matches"],
  ["teams", "Teams"],
  ["tournaments", "Tournaments"],
  ["clubs", "Clubs"],
  ["insights", "Insights"],
  ["compare", "Compare"],
];

const glassBtn = "flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-white/10 transition hover:bg-white/15";
const pillBase = "press flex h-[30px] items-center gap-[5px] rounded-full px-3 text-xs font-bold";

// Port of PlayerProfileScreen (brandbook): dark header with back, title, the
// sport filter pill, message (friends) and the options menu; the identity
// block on the Player Profile tab; friend + follow pills; the nine tabs.
export default function PlayerProfilePage() {
  const { userId = "" } = useParams();
  const [search] = useSearchParams();
  const navigate = useAppNavigate();
  const goBack = useGoBack("/community/players");
  const viewerId = useAuthStore((s) => s.session?.user.id);

  // Starts on the sport this profile was opened for, else the site-wide sport
  // filter; picking a sport here also updates that filter.
  const [globalSportId, setGlobalSportId] = useGlobalSportFilter();
  const [filterSportId, setLocalSportId] = useState<string | undefined>(search.get("sport") ?? globalSportId);
  const setFilterSportId = (id: string | undefined) => {
    setLocalSportId(id);
    setGlobalSportId(id);
  };
  const { data: allSports } = useSports();
  const openedSportName = filterSportId === search.get("sport") ? (search.get("sportName") ?? undefined) : undefined;
  const filterSportName = filterSportId ? ((allSports ?? []).find((s) => s.id === filterSportId)?.name ?? openedSportName) : undefined;
  const { data: player, isLoading } = usePlayerPublicProfile(userId, filterSportId);
  // "Sports Played" always lists every sport (the filtered profile above
  // only returns the selected one).
  const { data: allSportsProfile } = usePlayerPublicProfile(userId);
  const { data: followState } = useFollowState(viewerId, userId);
  // Players, teams and clubs this player follows — the "Following" button.
  const { data: following } = useFollowingList(userId);
  const followingCount = (following?.players.length ?? 0) + (following?.teams.length ?? 0) + (following?.clubs.length ?? 0);
  const toggleFollow = useToggleFollow(userId, viewerId);
  const reportMessage = useReportMessage();
  const blockUser = useBlockUser(viewerId);
  const { data: blockedIds } = useBlockedUserIds(viewerId);
  const isOwnProfile = viewerId === userId;

  const { data: friendStatus } = useFriendStatus(viewerId, userId);
  const sendFriendRequest = useSendFriendRequest(userId);
  const cancelFriendRequest = useCancelFriendRequest(userId);
  const acceptFriendRequest = useAcceptFriendRequest(userId);
  const declineFriendRequest = useDeclineFriendRequest(userId);
  const removeFriend = useRemoveFriend(userId);
  const { data: directChatUnreadCount } = useDirectChatUnreadCount(friendStatus?.state === "friends" ? friendStatus.friendshipId : undefined, viewerId);
  const [friendNoteModalOpen, setFriendNoteModalOpen] = useState(false);
  const friendActionPending =
    sendFriendRequest.isPending || cancelFriendRequest.isPending || acceptFriendRequest.isPending || declineFriendRequest.isPending || removeFriend.isPending;
  // Add Friend is hidden once the viewer has blocked this player (the
  // server also rejects it either way).
  const isBlockedByViewer = !!blockedIds?.has(userId);

  const handleSendFriendRequest = (note: string) =>
    sendFriendRequest.mutate(note || undefined, {
      onSuccess: () => setFriendNoteModalOpen(false),
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send friend request.")),
    });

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
          onPress: () => cancelFriendRequest.mutate(friendStatus.requestId, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not cancel request.")) }),
        },
      ]);
    } else if (friendStatus.state === "friends") {
      Alert.alert("Remove Friend", `Remove ${player?.fullName ?? "this player"} as a friend?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => removeFriend.mutate(undefined, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not remove friend.")) }),
        },
      ]);
    }
  };

  const handleAcceptFriendRequest = () => {
    if (!friendStatus || friendStatus.state !== "request_received" || friendActionPending) return;
    acceptFriendRequest.mutate(friendStatus.requestId, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not accept request.")) });
  };

  const handleRejectFriendRequest = () => {
    if (!friendStatus || friendStatus.state !== "request_received" || friendActionPending) return;
    declineFriendRequest.mutate(friendStatus.requestId, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not reject request.")) });
  };

  // Report / block from the profile's options menu (App Store guideline 1.2).
  const openProfileMenu = () => {
    if (!viewerId) return;
    showReportBlockActions({
      targetName: player?.fullName ?? "this player",
      onReport: (reason) =>
        reportMessage.mutate(
          { reporterId: viewerId, reportedUserId: userId, source: "profile", sourceId: userId, contextId: userId, messageSnapshot: "", reason },
          { onSuccess: () => Alert.alert("Reported", "Thanks — we'll review this profile."), onError: (e) => Alert.alert("Error", getFriendlyErrorMessage(e, "Could not submit report.")) }
        ),
      onBlock: () => blockUser.mutate(userId, { onSuccess: goBack, onError: (e) => Alert.alert("Error", getFriendlyErrorMessage(e, "Could not block user.")) }),
    });
  };

  // Sport tabs show content only once a specific sport is filtered to.
  const sportKind: "cricket" | GenericSport | null = filterSportName ? classifySportKind(filterSportName) : null;
  const genericSport: GenericSport | null = sportKind && sportKind !== "cricket" ? sportKind : null;
  const [activeTab, setActiveTab] = useState<ProfileTab>("profile");
  const [sportSheetOpen, setSportSheetOpen] = useState(false);

  const handleSelectSportCard = (id: string) => setFilterSportId(filterSportId === id ? undefined : id);

  // With a sport filtered, this tab's numbers come from the same per-sport
  // match queries the Overview tab uses, so the two can't drift apart.
  const { data: genericFigures } = usePlayerGenericFigures(genericSport, player?.fullName);
  const genericTotals = genericFigures ? aggregateGeneric(genericFigures) : null;
  const { data: cricketMatchesForTotals } = usePlayerCricketMatches(sportKind === "cricket" ? player?.fullName : undefined, filterSportId);
  const cricketFiguresForTotals = sportKind === "cricket" && cricketMatchesForTotals && player?.fullName ? computePlayerFigures(cricketMatchesForTotals, player.fullName) : null;
  const matchesWon = genericTotals ? genericTotals.wins : cricketFiguresForTotals ? cricketFiguresForTotals.filter((f) => f.won === true).length : (player?.matchesWonTotal ?? 0);
  const matchesPlayed = genericTotals ? genericTotals.matches : cricketFiguresForTotals ? cricketFiguresForTotals.length : (player?.matchesPlayedTotal ?? 0);
  // Career stats a super admin imported count towards Games Played, Sports
  // Played and the cricket totals.
  const importedBySport = useImportedCricketTotalsBySport(userId);
  const importedForFilter = importedTotalsForFilter(importedBySport, filterSportId);
  const rating = computeRankingRating(player);
  const tier = getRatingTierInfo(rating);
  const name = player?.fullName ?? "Player";
  // Share Profile: only ever shown on your own profile, as in the app.
  const ownVisibility = useProfileStore((s) => s.profile?.visibility);
  const [shareOpen, setShareOpen] = useState(false);
  const shareBreakdown = addImportedToBreakdown(allSportsProfile?.sportBreakdown ?? [], importedBySport, allSports);
  const shareSport = primarySportOf(filterSportId, filterSportName, shareBreakdown);

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <header className="brand-banner rounded-b-[26px] px-4 pt-[calc(env(safe-area-inset-top)+10px)] sm:px-6 lg:rounded-hero lg:px-8 lg:pt-5">
        <div className="flex min-h-10 items-center gap-2">
          <button type="button" onClick={goBack} aria-label="Back" className={glassBtn}>
            <Ionicon name="chevron-back" size={20} color="#FFFFFF" />
          </button>
          <h1 className="min-w-0 flex-1 truncate font-display text-[23px] font-black uppercase italic text-white">Player Profile</h1>
          <button type="button" onClick={() => setSportSheetOpen(true)} className={`${pillBase} max-w-[46%] bg-blaze text-obsidian`}>
            <span className="truncate">{filterSportName ?? "All Sports"}</span>
            <Ionicon name="chevron-down" size={13} color="#0B0B14" />
          </button>
          {!isOwnProfile && friendStatus?.state === "friends" && (
            <button
              type="button"
              aria-label="Message"
              onClick={() => navigate(paths.directChat(friendStatus.friendshipId, { userId, name: player?.fullName }))}
              className={glassBtn}
            >
              <ChatIcon size={20} unreadCount={directChatUnreadCount} />
            </button>
          )}
          {!isOwnProfile && (
            <button type="button" aria-label="More options" onClick={openProfileMenu} className={glassBtn}>
              <Ionicon name="ellipsis-vertical" size={18} color="#FFFFFF" />
            </button>
          )}
        </div>

        {player && activeTab === "profile" && (
          <div className="mt-[18px] flex items-center">
            <div className="relative mr-4 shrink-0">
              {player.avatar ? (
                <img src={player.avatar} alt="" className="h-[72px] w-[72px] rounded-full border-[3px] border-blaze object-cover shadow-[0_0_14px_rgba(255,90,31,0.55)]" />
              ) : (
                <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-[3px] border-blaze bg-brand font-display text-[28px] font-black italic text-obsidian shadow-[0_0_14px_rgba(255,90,31,0.55)]">
                  {(player.fullName ?? "?").charAt(0).toUpperCase()}
                </span>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#FF7A45] bg-surface shadow-card">
                <MCIcon name="crown" size={13} color={tier.color} />
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate pt-0.5 font-display text-[26px] font-black uppercase italic leading-tight text-white sm:text-[32px]">{name}</p>
              <p className="mt-1 text-xs text-white/75">Play Together, Stay Connected</p>
            </div>
          </div>
        )}

        {/* Friend + follow pills, reachable from every tab. */}
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
          {!isOwnProfile && (
            <>
            {friendStatus?.state === "request_received" && !isBlockedByViewer && (
              <>
                <button type="button" onClick={handleRejectFriendRequest} disabled={friendActionPending} className={`${pillBase} border-[1.5px] border-danger bg-surface text-danger`}>
                  {declineFriendRequest.isPending ? <Spinner size={14} color={colors.danger} /> : <><Ionicon name="close" size={14} color={colors.danger} />Reject</>}
                </button>
                <button type="button" onClick={handleAcceptFriendRequest} disabled={friendActionPending} className={`${pillBase} bg-blaze text-obsidian`}>
                  {acceptFriendRequest.isPending ? <Spinner size={14} color="#0B0B14" /> : <><Ionicon name="checkmark" size={14} color="#0B0B14" />Accept</>}
                </button>
              </>
            )}
            {friendStatus && friendStatus.state !== "request_received" && !isBlockedByViewer && (
              <button type="button" onClick={handleFriendPillPress} disabled={friendActionPending} className={`${pillBase} border-[1.5px] border-primary bg-surface text-primary`}>
                {friendActionPending ? (
                  <Spinner size={14} color={colors.primary} />
                ) : (
                  <>
                    <Ionicon name={friendStatus.state === "friends" ? "people" : friendStatus.state === "request_sent" ? "time-outline" : "person-add"} size={14} color={colors.primary} />
                    {friendStatus.state === "friends" ? "Friends" : friendStatus.state === "request_sent" ? "Request Sent" : "Add Friend"}
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => toggleFollow.mutate(!followState?.isFollowing)}
              disabled={toggleFollow.isPending || !viewerId}
              aria-pressed={!!followState?.isFollowing}
              className={`${pillBase} ${followState?.isFollowing ? "border-[1.5px] border-border bg-surface text-ink" : "font-sans-only bg-brand text-white"}`}
            >
              {toggleFollow.isPending ? (
                <Spinner size={14} color={followState?.isFollowing ? colors.ink : "#FFFFFF"} />
              ) : followState?.isFollowing ? (
                <><Ionicon name="checkmark" size={14} color={colors.ink} />Following</>
              ) : (
                <><Ionicon name="add" size={14} color="#FFFFFF" />Follow</>
              )}
            </button>
            </>
          )}
          {isOwnProfile && !!player?.userCode && (
            <button type="button" onClick={() => setShareOpen(true)} className={`${pillBase} bg-blaze text-obsidian`}>
              <Ionicon name="share-social" size={14} color="#0B0B14" />
              Share Profile
            </button>
          )}
          <button type="button" onClick={() => navigate(paths.following(userId, player?.fullName))} aria-label="See who this player follows" className={`${pillBase} border-[1.5px] border-border bg-surface text-ink`}>
            <Ionicon name="heart-outline" size={14} color={colors.ink} />
            {followingCount} Following
          </button>
        </div>

        {!isLoading && player ? (
          <div role="tablist" className="no-scrollbar -mx-4 mt-4 flex gap-[18px] overflow-x-auto border-t border-white/10 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
            {TABS.map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={activeTab === key} onClick={() => setActiveTab(key)} className="shrink-0 pt-[13px]">
                <span className={`font-display text-[15px] font-extrabold uppercase italic tracking-[0.09em] ${activeTab === key ? "text-white" : "text-white/50 hover:text-white/80"}`}>{label}</span>
                <span className={`mt-2.5 block h-[3px] rounded-sm ${activeTab === key ? "bg-blaze" : "bg-transparent"}`} />
              </button>
            ))}
          </div>
        ) : (
          <div className="h-4" />
        )}
      </header>

      <SelectSportSheet
        open={sportSheetOpen}
        onClose={() => setSportSheetOpen(false)}
        sports={allSports ?? []}
        selectedSportId={filterSportId}
        onApply={(id) => {
          setFilterSportId(id);
          setSportSheetOpen(false);
        }}
      />

      {isOwnProfile && player && (
        <PlayerShareModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          userId={userId}
          player={player}
          sportId={shareSport.sportId}
          sportName={shareSport.sportName}
          breakdown={shareBreakdown}
          isPrivateOwnProfile={ownVisibility === "private"}
        />
      )}

      <AddFriendNoteModal
        open={friendNoteModalOpen}
        onClose={() => setFriendNoteModalOpen(false)}
        onSubmit={handleSendFriendRequest}
        submitting={sendFriendRequest.isPending}
        recipientName={player?.fullName ?? undefined}
      />

      {isLoading || !player ? (
        <div className="px-5 pt-4">
          <SkeletonDetailHeader />
        </div>
      ) : (
        <div className="px-5 pb-10 pt-5 lg:px-0">
          {activeTab !== "profile" && sportKind === "cricket" && player.fullName ? (
            <>
              {activeTab === "overview" && <PlayerCricketOverview fullName={player.fullName} sportId={filterSportId} userId={userId} />}
              {activeTab === "statistics" && <PlayerCricketStatistics fullName={player.fullName} sportId={filterSportId} userId={userId} />}
              {activeTab === "matches" && <PlayerCricketMatches fullName={player.fullName} sportId={filterSportId} />}
              {activeTab === "teams" && <PlayerTeamSquadsList userId={userId} sportId={filterSportId} />}
              {activeTab === "tournaments" && <PlayerCricketTournaments fullName={player.fullName} sportId={filterSportId} userId={userId} />}
              {activeTab === "clubs" && <PlayerCricketClubs userId={userId} />}
              {activeTab === "insights" && <PlayerCricketInsights fullName={player.fullName} sportId={filterSportId} />}
              {activeTab === "compare" && <PlayerCricketCompare fullName={player.fullName} displayName={player.fullName} sportId={filterSportId} />}
            </>
          ) : activeTab !== "profile" && genericSport && player.fullName ? (
            <>
              {activeTab === "overview" && <PlayerSportOverview sport={genericSport} fullName={player.fullName} />}
              {activeTab === "statistics" && <PlayerSportStatistics sport={genericSport} fullName={player.fullName} />}
              {activeTab === "matches" && <PlayerSportMatches sport={genericSport} fullName={player.fullName} />}
              {activeTab === "teams" && <PlayerTeamSquadsList userId={userId} sportId={filterSportId} />}
              {activeTab === "tournaments" && <PlayerSportTournaments sport={genericSport} fullName={player.fullName} userId={userId} sportId={filterSportId} />}
              {activeTab === "clubs" && <PlayerSportClubs sport={genericSport} userId={userId} />}
              {activeTab === "insights" && <PlayerSportInsights sport={genericSport} fullName={player.fullName} />}
              {activeTab === "compare" && <PlayerSportCompare sport={genericSport} fullName={player.fullName} displayName={player.fullName} />}
            </>
          ) : !filterSportId && player?.fullName && ALL_SPORTS_TABS.includes(activeTab) ? (
          <>
            {activeTab === "matches" && <PlayerAllSportsMatches fullName={player.fullName} />}
            {activeTab === "teams" && <PlayerTeamSquadsList userId={userId} />}
            {activeTab === "tournaments" && <PlayerAllSportsTournaments fullName={player.fullName} userId={userId} />}
            {activeTab === "clubs" && <PlayerClubs userId={userId} fallbackSport="cricket" />}
          </>
        ) : activeTab !== "profile" ? (
            <SelectSportPrompt onPickSport={() => setSportSheetOpen(true)} />
          ) : (
            <PlayerStatCards
              data={{
                rating,
                gamesPlayed: matchesPlayed + importedForFilter.matches,
                tournamentsPlayed: player.tournamentsPlayedTotal,
                gamesHosted: player.gamesHostedTotal,
                activeSquads: player.activeSquads,
                hoursPlayed: player.hoursPlayedTotal,
                participationScore: computeRating(player),
                followerCount: followState?.followerCount ?? 0,
                regularGamesPlayed: player.regularGamesPlayed,
                matchesWon,
                matchesPlayed,
                sportSegments: addImportedToBreakdown(player.sportBreakdown, importedBySport, allSports, filterSportId).map((sp, i) => ({ label: sp.sportName, value: sp.count, color: sportChartColor(i) })),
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
          )}
          {player.jerseyNumber != null && activeTab === "profile" && <JerseyNumberCard number={player.jerseyNumber} />}
        </div>
      )}
    </div>
  );
}
