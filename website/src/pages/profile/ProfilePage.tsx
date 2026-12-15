import PlayerTeamSquadsList from "@/components/players/PlayerTeamSquadsList";
import { useState } from "react";
import { useProfileStore } from "@app/store/profileStore";
import { useAuthStore } from "@app/store/authStore";
import { useProfileStats } from "@app/hooks/useProfileStats";
import { usePlayerPublicProfile } from "@app/hooks/usePlayers";
import { useFollowState, useFollowingList } from "@app/hooks/usePlayerFollows";
import { useFriendsList } from "@app/hooks/useFriends";
import { useSports } from "@app/hooks/useSports";
import { useGlobalSportFilter } from "@app/store/sportFilterStore";
import { primarySportOf } from "@app/lib/playerShare/playerShareData";
import { computeRating, computeRankingRating, getRatingTierInfo } from "@app/lib/playerRating";
import { sportChartColor } from "@app/lib/sportIcons";
import { classifySportKind, aggregateGeneric, type GenericSport } from "@app/lib/genericSportStats";
import { computePlayerFigures } from "@app/lib/playerCricketStats";
import { useImportedCricketTotalsBySport, importedTotalsForFilter, addImportedToBreakdown } from "@app/hooks/useImportedCricketStats";
import { pickImages, uploadImage } from "@app/lib/upload";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { Alert } from "@/lib/alert";
import { Ionicon, MCIcon } from "@/components/icons/Icon";
import FilterPill from "@/components/filters/FilterPill";
import Spinner from "@/components/ui/Spinner";
import { SelectSportSheet } from "@/components/filters/FilterSheets";
import { ALL_SPORTS_TABS, PlayerAllSportsMatches, PlayerAllSportsTournaments } from "@/components/players/PlayerAllSports";
import PlayerShareModal from "@/components/players/PlayerShareModal";
import PlayerStatCards, { JerseyNumberCard } from "@/components/players/PlayerStatCards";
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
import { usePlayerCricketMatches, usePlayerGenericFigures } from "@/hooks/usePlayerSportStats";
import type { ProfileTab } from "@/pages/players/PlayerProfilePage";
import SelectSportPrompt from "@/components/players/SelectSportPrompt";
import { useAppNavigate, useGoBack } from "@/routes/navigation";
import { paths } from "@/routes/paths";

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

function formatMonthYear(iso: string): string {
  return new Date(iso).toLocaleDateString("en-PK", { month: "long", year: "numeric" });
}

// Port of ProfileScreen (the signed-in user's own profile): brand banner
// with back, sport filter pill and settings, then (Player Profile tab) the avatar (tap to change), name, copyable ID, member-since and
// followers, a settings button; then the stat cards — or, once filtered to a
// sport with scorecard data, the nine sport tabs — and the jersey card.
export default function ProfilePage() {
  const navigate = useAppNavigate();
  const goHome = useGoBack(paths.home);
  const profile = useProfileStore((s) => s.profile);
  const updateProfile = useProfileStore((s) => s.updateProfile);
  const userId = useAuthStore((s) => s.session?.user.id);

  // The site-wide sport filter: the sport picked on Home is already selected
  // here, and picking one here applies everywhere.
  const [filterSportId, setFilterSportId] = useGlobalSportFilter();
  const [sportSheetOpen, setSportSheetOpen] = useState(false);
  const { data: allSports } = useSports();
  const filterSportName = filterSportId ? (allSports ?? []).find((s) => s.id === filterSportId)?.name : undefined;
  const { data: stats, isLoading } = useProfileStats(userId, filterSportId);
  const { data: player } = usePlayerPublicProfile(userId, filterSportId);
  const { data: allSportsProfile } = usePlayerPublicProfile(userId);
  const { data: followState } = useFollowState(userId, userId);
  const { data: friends } = useFriendsList(userId);
  const { data: following } = useFollowingList(userId);
  const followingCount = (following?.players.length ?? 0) + (following?.teams.length ?? 0) + (following?.clubs.length ?? 0);
  const sportKind: "cricket" | GenericSport | null = filterSportName ? classifySportKind(filterSportName) : null;
  const genericSport: GenericSport | null = sportKind && sportKind !== "cricket" ? sportKind : null;
  // With a sport filtered, the Player Profile tab's numbers come from the
  // same per-sport match queries the Overview tab uses (as in the app).
  const { data: genericFigures } = usePlayerGenericFigures(genericSport, player?.fullName);
  const genericTotals = genericFigures ? aggregateGeneric(genericFigures) : null;
  const { data: cricketMatchesForTotals } = usePlayerCricketMatches(sportKind === "cricket" ? player?.fullName : undefined, filterSportId);
  const cricketFiguresForTotals = sportKind === "cricket" && cricketMatchesForTotals && player?.fullName ? computePlayerFigures(cricketMatchesForTotals, player.fullName) : null;
  const matchesWon = genericTotals ? genericTotals.wins : cricketFiguresForTotals ? cricketFiguresForTotals.filter((f) => f.won === true).length : (player?.matchesWonTotal ?? 0);
  const matchesPlayed = genericTotals ? genericTotals.matches : cricketFiguresForTotals ? cricketFiguresForTotals.length : (player?.matchesPlayedTotal ?? 0);
  // Career stats a super admin imported count towards Games Played, Sports
  // Played and the cricket totals (Games Win stays match-based).
  const importedBySport = useImportedCricketTotalsBySport(userId);
  const importedForFilter = importedTotalsForFilter(importedBySport, filterSportId);
  const [activeTab, setActiveTab] = useState<ProfileTab>("profile");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [userIdCopied, setUserIdCopied] = useState(false);
  const tab = activeTab;

  const [shareOpen, setShareOpen] = useState(false);
  const shareBreakdown = addImportedToBreakdown(allSportsProfile?.sportBreakdown ?? [], importedBySport, allSports);
  const shareSport = primarySportOf(filterSportId, filterSportName, shareBreakdown);

  const handleCopyUserId = async () => {
    if (!profile?.user_code) return;
    try {
      await navigator.clipboard.writeText(profile.user_code);
      setUserIdCopied(true);
      setTimeout(() => setUserIdCopied(false), 1500);
    } catch {
      // clipboard blocked — the ID is on screen
    }
  };

  const handleChangeAvatar = async () => {
    if (!userId) return;
    const assets = await pickImages({ allowsEditing: true, aspect: [1, 1] });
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
  };

  const followerCount = followState?.followerCount ?? 0;
  const friendCount = friends?.length ?? 0;
  const ratingTier = getRatingTierInfo(computeRankingRating(stats));

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <header className="brand-banner rounded-b-[26px] px-4 pt-[calc(env(safe-area-inset-top)+10px)] sm:px-6 lg:rounded-hero lg:px-8 lg:pt-5">
        <div className="flex min-h-10 items-center gap-2.5">
          <button type="button" onClick={goHome} aria-label="Back to Home" className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-white/10 transition hover:bg-white/15 active:scale-90">
            <Ionicon name="chevron-back" size={20} color="#FFFFFF" />
          </button>
          <h1 className="min-w-0 flex-1 truncate font-display text-[23px] font-black uppercase italic leading-tight text-white sm:text-[27px]">Profile</h1>
          <FilterPill active label={filterSportName ?? "All Sports"} trailingIcon="chevron-down" onPress={() => setSportSheetOpen(true)} />
          {!!player?.userCode && (
            <button type="button" onClick={() => setShareOpen(true)} aria-label="Share my player profile" className="press flex h-[30px] shrink-0 items-center gap-[5px] rounded-full bg-blaze px-3 text-xs font-bold text-obsidian">
              <Ionicon name="share-social" size={13} color="#0B0B14" />
              <span className="hidden sm:inline">Share Profile</span>
            </button>
          )}
          <button type="button" onClick={() => navigate(paths.accountSettings)} aria-label="Account settings" title="Account settings" className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-white/10 transition hover:bg-white/15 active:scale-90">
            <Ionicon name="settings-outline" size={19} color="#FFFFFF" />
          </button>
        </div>

        {tab === "profile" && (
          <div className="mt-[18px] flex items-center">
            <button type="button" onClick={handleChangeAvatar} disabled={uploadingAvatar} aria-label="Change profile photo" title="Change profile photo" className="group relative mr-4 shrink-0">
              {profile?.avatar ? (
                <img src={profile.avatar} alt="" className="h-[72px] w-[72px] rounded-full border-[3px] border-blaze object-cover shadow-[0_0_14px_rgba(255,90,31,0.55)] lg:h-20 lg:w-20" />
              ) : (
                <span className="font-sans-only flex h-[72px] w-[72px] items-center justify-center rounded-full border-[3px] border-blaze bg-brand font-display text-[28px] font-black italic text-obsidian shadow-[0_0_14px_rgba(255,90,31,0.55)] lg:h-20 lg:w-20">
                  {profile?.full_name?.charAt(0).toUpperCase() ?? "?"}
                </span>
              )}
              <span className="absolute -left-1 -top-1 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-ember bg-surface shadow-card">
                <MCIcon name="crown" size={11} color={ratingTier.color} />
              </span>
              {uploadingAvatar ? (
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/30">
                  <Spinner size={18} color="white" />
                </span>
              ) : (
                <span className="absolute bottom-0 right-0 flex h-[26px] w-[26px] items-center justify-center rounded-full border-2 border-obsidian bg-brand transition group-hover:scale-110">
                  <Ionicon name="camera" size={13} color="#0B0B14" />
                </span>
              )}
            </button>
            <div className="min-w-0 flex-1 text-white/75">
              <div className="flex items-center gap-1.5">
                <p className="truncate pt-0.5 font-display text-[26px] font-black uppercase italic leading-tight text-white lg:text-[30px]">{profile?.full_name ?? "Profile"}</p>
                <Ionicon name="checkmark-circle" size={14} color="#4ADE80" />
              </div>
              <button type="button" onClick={handleCopyUserId} title="Copy your player ID" className="mt-1 flex items-center gap-1 text-xs hover:underline">
                <Ionicon name="pricetag-outline" size={10} color="rgba(255,255,255,0.75)" />
                <span className="truncate">ID: {profile?.user_code ?? "—"}</span>
                <Ionicon name={userIdCopied ? "checkmark" : "copy-outline"} size={10} color="rgba(255,255,255,0.75)" />
              </button>
              {profile?.created_at && (
                <p className="mt-1 flex items-center gap-1 text-[10px]">
                  <Ionicon name="calendar-outline" size={10} color="rgba(255,255,255,0.75)" />
                  Member since {formatMonthYear(profile.created_at)}
                </p>
              )}
              {followerCount > 0 && (
                <p className="mt-1 flex items-center gap-1 text-[10px]">
                  <Ionicon name="people-outline" size={10} color="rgba(255,255,255,0.75)" />
                  {followerCount} follower{followerCount === 1 ? "" : "s"}
                </p>
              )}
              <button type="button" onClick={() => navigate(paths.friends)} className="mt-1 flex items-center gap-1 text-[10px] hover:underline">
                <Ionicon name="person-add-outline" size={10} color="rgba(255,255,255,0.75)" />
                {friendCount} friend{friendCount === 1 ? "" : "s"}
                <Ionicon name="chevron-forward" size={10} color="rgba(255,255,255,0.75)" />
              </button>
              {!!userId && (
                <button type="button" onClick={() => navigate(paths.following(userId, profile?.full_name))} className="mt-1 flex items-center gap-1 text-[10px] hover:underline">
                  <Ionicon name="heart-outline" size={10} color="rgba(255,255,255,0.75)" />
                  {followingCount} following
                  <Ionicon name="chevron-forward" size={10} color="rgba(255,255,255,0.75)" />
                </button>
              )}
            </div>
          </div>
        )}

        <div role="tablist" className="no-scrollbar -mx-4 mt-4 flex gap-[18px] overflow-x-auto border-t border-white/10 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
            {TABS.map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setActiveTab(key)} className={`shrink-0 pt-[13px] font-display text-[15px] font-extrabold uppercase italic tracking-[0.09em] transition ${tab === key ? "text-white" : "text-white/50 hover:text-white/80"}`}>
                {label}
                <span className={`mt-2.5 block h-[3px] rounded-sm ${tab === key ? "bg-blaze" : "bg-transparent"}`} />
              </button>
            ))}
          </div>
      </header>

      <div className="px-5 pb-10 pt-5 lg:px-0">
        {tab !== "profile" && sportKind === "cricket" && player?.fullName ? (
          <>
            {tab === "overview" && <PlayerCricketOverview fullName={player.fullName} sportId={filterSportId} userId={userId} />}
            {tab === "statistics" && <PlayerCricketStatistics fullName={player.fullName} sportId={filterSportId} userId={userId} />}
            {tab === "matches" && <PlayerCricketMatches fullName={player.fullName} sportId={filterSportId} />}
            {tab === "teams" && userId && <PlayerTeamSquadsList userId={userId} sportId={filterSportId} />}
            {tab === "tournaments" && <PlayerCricketTournaments fullName={player.fullName} sportId={filterSportId} userId={userId} />}
            {tab === "clubs" && userId && <PlayerCricketClubs userId={userId} />}
            {tab === "insights" && <PlayerCricketInsights fullName={player.fullName} sportId={filterSportId} />}
            {tab === "compare" && <PlayerCricketCompare fullName={player.fullName} displayName={player.fullName} sportId={filterSportId} />}
          </>
        ) : tab !== "profile" && genericSport && player?.fullName ? (
          <>
            {tab === "overview" && <PlayerSportOverview sport={genericSport} fullName={player.fullName} />}
            {tab === "statistics" && <PlayerSportStatistics sport={genericSport} fullName={player.fullName} />}
            {tab === "matches" && <PlayerSportMatches sport={genericSport} fullName={player.fullName} />}
            {tab === "teams" && userId && <PlayerTeamSquadsList userId={userId} sportId={filterSportId} />}
            {tab === "tournaments" && <PlayerSportTournaments sport={genericSport} fullName={player.fullName} userId={userId} sportId={filterSportId} />}
            {tab === "clubs" && userId && <PlayerSportClubs sport={genericSport} userId={userId} />}
            {tab === "insights" && <PlayerSportInsights sport={genericSport} fullName={player.fullName} />}
            {tab === "compare" && <PlayerSportCompare sport={genericSport} fullName={player.fullName} displayName={player.fullName} />}
          </>
        ) : !filterSportId && player?.fullName && ALL_SPORTS_TABS.includes(tab) ? (
          <>
            {tab === "matches" && <PlayerAllSportsMatches fullName={player.fullName} />}
            {tab === "teams" && userId && <PlayerTeamSquadsList userId={userId} />}
            {tab === "tournaments" && <PlayerAllSportsTournaments fullName={player.fullName} userId={userId} />}
            {tab === "clubs" && userId && <PlayerClubs userId={userId} fallbackSport="cricket" />}
          </>
        ) : tab !== "profile" ? (
          <SelectSportPrompt onPickSport={() => setSportSheetOpen(true)} />
        ) : (
          <PlayerStatCards
            data={{
              rating: computeRankingRating(stats),
              gamesPlayed: matchesPlayed + importedForFilter.matches,
              tournamentsPlayed: stats?.tournamentsPlayedTotal ?? 0,
              gamesHosted: stats?.gamesHostedTotal ?? 0,
              activeSquads: stats?.activeSquads.length ?? 0,
              hoursPlayed: stats?.hoursPlayedTotal ?? 0,
              participationScore: computeRating(stats),
              followerCount,
              regularGamesPlayed: stats?.regularGamesPlayedTotal ?? 0,
              matchesWon,
              matchesPlayed,
              sportSegments: addImportedToBreakdown(stats?.sportBreakdown ?? [], importedBySport, allSports, filterSportId).map((s, i) => ({ label: s.sportName, value: s.count, color: sportChartColor(i) })),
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
            sportsPlayed={addImportedToBreakdown(allSportsProfile?.sportBreakdown ?? [], importedBySport, allSports)}
            onSelectSport={(id) => setFilterSportId(filterSportId === id ? undefined : id)}
            hideSportsFilter
          />
        )}
        {profile?.jersey_number != null && tab === "profile" && <JerseyNumberCard number={profile.jersey_number} />}
      </div>

      {player && userId && (
        <PlayerShareModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          userId={userId}
          player={player}
          sportId={shareSport.sportId}
          sportName={shareSport.sportName}
          breakdown={shareBreakdown}
          isPrivateOwnProfile={profile?.visibility === "private"}
        />
      )}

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
    </div>
  );
}
