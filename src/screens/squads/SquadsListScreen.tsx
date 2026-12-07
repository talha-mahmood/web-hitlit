import PullToRefresh from "../../components/PullToRefresh";
import SlotCard, { squadSlotContent, DurationText } from "../../components/SlotCard";
import { useEntryFees } from "../../hooks/useEntryFees";
import { useGlobalSportFilter } from "../../store/sportFilterStore";
import { View, Text, FlatList, ScrollView, Pressable, ActivityIndicator, Alert } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton, brandHeaderSearchStyle, listSearchStyle } from "../../components/BrandHeaderParts";
import { BrandGameTile } from "../../components/BrandSportVisual";
import { BrandPill } from "../../components/HomeWideCards";
import Image from "../../components/images/OptimizedImage";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useState, useEffect, useMemo, useRef } from "react";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useSquads, useJoinSquad, useLeaveSquad, useTeamChallenges, useConfirmCancelChallengeTo } from "../../hooks/useSquads";
import { useMyOwnedSquads } from "../../hooks/useSquadTeamFill";
import { challengeFormatsForSport } from "../../lib/teamChallengeFormats";
import TeamManagerRequiredModal from "../../components/challenges/TeamManagerRequiredModal";
import TeamChallengeComposerModal from "../../components/challenges/TeamChallengeComposerModal";
import { useSports } from "../../hooks/useSports";
import { useDeviceLocation } from "../../hooks/useDeviceLocation";
import { distanceKm, sortNearestFirst } from "../../lib/distance";
import FieldInput from "../../components/FieldInput";
import SelectSportModal, { OTHER_SPORT_FILTER } from "../../components/SelectSportModal";
import SelectDistanceModal from "../../components/SelectDistanceModal";
import SelectLocationModal from "../../components/SelectLocationModal";
import SelectGroupTypeModal from "../../components/SelectGroupTypeModal";
import Bouncy from "../../components/Bouncy";
import AvatarStack from "../../components/AvatarStack";
import { colors, cardShadow, primaryButtonShadow, LIST_CARD_MIN_HEIGHT } from "../../constants/theme";
import GradientFill from "../../components/GradientFill";
import { SkeletonCardRows } from "../../components/Skeleton";
import type { SquadsStackParamList } from "../../navigation/SquadsStackNavigator";
import { hasSquadEnded, type SquadListItem, type SquadGroupType } from "../../lib/api/squads";
import type { Database } from "../../types/database.types";
import { useAuthStore } from "../../store/authStore";
import { useProfileStore } from "../../store/profileStore";
import { SQUAD_SKILL_COLORS } from "../../lib/badgeColors";
import { getSportImage } from "../../lib/sportImages";
import { getSportIcon } from "../../lib/sportIcons";
import { matchesLocationQuery } from "../../lib/locationFilter";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { useIncrementalList } from "../../hooks/useIncrementalList";
import ListLoadingFooter from "../../components/ListLoadingFooter";

type Nav = NativeStackNavigationProp<SquadsStackParamList, "SquadsList">;

const GROUP_TYPE_LABELS: Record<SquadGroupType, string> = {
  group: "Group",
  club: "Club",
  training_camp: "Training Camp",
  team: "Team",
};

function SquadCard({
  squad,
  onPress,
  onJoinPress,
  onCancelRequestPress,
  onChallengePress,
  challengePending = false,
  onCancelChallengePress,
  currentUserId,
  myGender,
  individualFee,
  index,
}: {
  squad: SquadListItem;
  individualFee?: number | null;
  onPress: () => void;
  onJoinPress: () => void;
  // Withdraws the user's own pending join request.
  onCancelRequestPress: () => void;
  // Teams list only: challenge this team (shown next to Join).
  onChallengePress?: () => void;
  challengePending?: boolean;
  onCancelChallengePress?: () => void;
  currentUserId?: string;
  myGender?: string | null;
  index: number;
}) {
  const active = squad.squad_members.filter((m) => m.status === "ACTIVE");
  const isFull = !!squad.max_players && active.length >= squad.max_players;
  // Owner-closed via "Block New Join Requests" on the squad's own page —
  // shown and treated exactly like being full.
  const isClosedToJoins = isFull || squad.join_requests_blocked;
  // A training camp past its last day can no longer be joined.
  const hasEnded = hasSquadEnded(squad.start_date, squad.end_date, squad.end_time);
  const isMySquad = squad.squad_owner_id === currentUserId;
  // A squad owner auto-joins their own squad as captain, so hasJoined
  // already covers them too — no separate "My Squad" badge needed, same as
  // the "isMyGame" case on the Games list doesn't get one either.
  const hasJoined = squad.squad_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE");
  const hasRequested = squad.squad_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  // A Male Only/Female Only squad can't be joined by someone who doesn't
  // match — enforced server-side too (squad_members RLS), this just keeps
  // the CTA from offering something that would be rejected.
  const isGenderRestricted =
    squad.gender !== "mixed" && (!myGender || myGender !== squad.gender) && !hasJoined && !hasRequested;
  const skill = squad.skill_level;
  const skillColor = skill ? SQUAD_SKILL_COLORS[skill] : null;

  const sportName = squad.sports?.name ?? "";
  const sportPhoto = getSportImage(sportName);
  const sportGlyph = getSportIcon(sportName);
  // The name/location/members rows keep clear of the sport picture on the right.
  const rightGutter = { paddingRight: 92 };

  const content = squadSlotContent(squad, individualFee);
  const joinPills = hasEnded ? (
    <BrandPill label="Ended" kind="mute" />
  ) : isClosedToJoins && !hasJoined ? (
    <BrandPill label="Full" kind="mute" />
  ) : !isMySquad && isGenderRestricted ? (
    <BrandPill label={squad.gender === "male" ? "Male Only" : "Female Only"} kind="mute" />
  ) : hasRequested && !hasJoined && !isMySquad ? (
    <View className="flex-row" style={{ gap: 6 }}>
      <BrandPill label="Requested" kind="mute" />
      <Bouncy onPress={onCancelRequestPress} scaleTo={0.94}>
        <BrandPill label="Cancel" kind="line" />
      </Bouncy>
    </View>
  ) : (
    <Bouncy onPress={hasJoined || isMySquad ? undefined : onJoinPress} scaleTo={0.94}>
      {hasJoined || isMySquad ? (
        <BrandPill label="Joined" kind="soft" />
      ) : (
        <BrandPill label="Join" kind={onChallengePress ? "outline" : "pri"} />
      )}
    </Bouncy>
  );
  const challengePills = onChallengePress ? (
    challengePending ? (
      <View className="flex-row" style={{ gap: 6 }}>
        <BrandPill label="Pending" kind="mute" />
        {onCancelChallengePress ? (
          <Bouncy onPress={onCancelChallengePress} scaleTo={0.94}>
            <BrandPill label="Cancel" kind="line" />
          </Bouncy>
        ) : null}
      </View>
    ) : (
      <Bouncy onPress={onChallengePress} scaleTo={0.94}>
        <BrandPill label="Challenge" kind="pri" />
      </Bouncy>
    )
  ) : null;

  return (
    <Animated.View entering={FadeInDown.duration(400).delay(Math.min(index, 8) * 60)}>
      <SlotCard
        {...content}
        // Challenge sits on the left of Join, both in the card's top-right.
        topRight={
          challengePills ? (
            <View className="flex-row items-center" style={{ gap: 6 }}>
              {challengePills}
              {joinPills}
            </View>
          ) : (
            joinPills
          )
        }
        footerRight={content.duration ? <DurationText text={content.duration} /> : null}
        onPress={onPress}
        // Squads have no separate Join tab — "+ Open" opens the details page.
        onPlus={onPress}
        plusDisabled={hasEnded}
      />
    </Animated.View>
  );
}

// lockedGroupType: renders this same screen scoped to one squad type only
// (e.g. Training Camps) — no type filter pill (there's nothing to pick),
// and Create jumps straight into CreateSquad pre-locked to that type. Used
// by the Community screen's "Explore Training Camps" card; omitted, this
// is the regular all-types Squads list.
export default function SquadsListScreen({ lockedGroupType }: { lockedGroupType?: SquadGroupType } = {}) {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const userId = useAuthStore((s) => s.session?.user.id);
  const myGender = useProfileStore((s) => s.profile?.gender);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sportSheetOpen, setSportSheetOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationTags, setLocationTags] = useState<string[]>([]);
  // App-wide, saved sport filter (sportFilterStore.ts); the list-only
  // "Other" pseudo-sport stays local to this screen.
  const [globalSportId, setGlobalSportId] = useGlobalSportFilter();
  const [otherSportSelected, setOtherSportSelected] = useState(false);
  const selectedSportId = otherSportSelected ? OTHER_SPORT_FILTER : globalSportId;
  const setSelectedSportId = (id: string | undefined) => {
    if (id === OTHER_SPORT_FILTER) {
      setOtherSportSelected(true);
    } else {
      setOtherSportSelected(false);
      setGlobalSportId(id);
    }
  };
  // "All" / "My Squads" pills, and the Distance dropdown beside them — same
  // row as the Games list, minus its Date pill (squads aren't scheduled).
  const [listFilter, setListFilter] = useState<"all" | "mine">("all");
  const myOnly = listFilter === "mine";
  const [groupTypeOpen, setGroupTypeOpen] = useState(false);
  const [groupTypeFilters, setGroupTypeFilters] = useState<SquadGroupType[]>([]);
  // Reflects whichever single kind is actually in view right now — the
  // route-level lock, or (now that filtering can narrow to just one kind
  // from the unlocked combined list too) the live in-screen filter. Only
  // falls back to the generic "Group" when more than one kind — or none —
  // is currently selected, since that's the one case with no single correct
  // individual name.
  const kindLabel = lockedGroupType
    ? GROUP_TYPE_LABELS[lockedGroupType]
    : groupTypeFilters.length === 1
      ? GROUP_TYPE_LABELS[groupTypeFilters[0]]
      : "Group";
  const kindLabelPlural = `${kindLabel}s`;
  const kindLabelPluralLower = kindLabelPlural.toLowerCase();
  const DISTANCE_OPTIONS_KM = [5, 10, 20, 30] as const;
  const [distanceKmFilter, setDistanceKmFilter] = useState<number | null>(null);
  const [distanceOpen, setDistanceOpen] = useState(false);
  const { coords: myCoords, status: locationStatus, requestLocation } = useDeviceLocation();

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data: sports } = useSports();
  const { data: squadsData, isLoading, isRefetching, refetch } = useSquads({
    search: debouncedSearch || undefined,
    sportId: selectedSportId === OTHER_SPORT_FILTER ? undefined : selectedSportId,
  });
  // "Other" = clubs whose sport was typed in by hand (no sport_id).
  const sportScoped = selectedSportId === OTHER_SPORT_FILTER
    ? (squadsData ?? []).filter((s) => !s.sport_id && !!s.custom_sport_name)
    : squadsData;
  const locationFiltered = locationTags.length > 0
    ? (sportScoped ?? []).filter((s) => matchesLocationQuery([s.location], locationTags))
    : sportScoped;
  const myScoped = myOnly
    ? (locationFiltered ?? []).filter(
        (s) =>
          s.squad_owner_id === userId ||
          s.squad_members.some((m) => m.user_id === userId && m.status === "ACTIVE")
      )
    : locationFiltered;
  const effectiveTypeFilters = lockedGroupType ? [lockedGroupType] : groupTypeFilters;
  const scoped =
    effectiveTypeFilters.length > 0
      ? (myScoped ?? []).filter((s) => effectiveTypeFilters.includes(s.group_type as SquadGroupType))
      : myScoped;
  // Squads don't carry their own coordinates (just a typed-in location
  // label), so "near me" is measured from the squad owner's own registered
  // location instead — the closest real coordinates available today.
  const squads =
    distanceKmFilter != null && myCoords
      ? (scoped ?? []).filter((s) => {
          const lat = s.profiles?.latitude;
          const lng = s.profiles?.longitude;
          if (lat == null || lng == null) return false;
          return distanceKm(myCoords.latitude, myCoords.longitude, lat, lng) <= distanceKmFilter;
        })
      : scoped;

  // Join-request modal is a single shared instance (not one per card) —
  // this tracks which squad (if any) it's currently open for.
  const joinSquad = useJoinSquad();
  const leaveSquad = useLeaveSquad();
  const handleCancelRequest = (squad: SquadListItem) => {
    if (!userId) return;
    Alert.alert("Cancel Request", `Withdraw your request to join "${squad.name}"?`, [
      { text: "Keep Request", style: "cancel" },
      {
        text: "Withdraw",
        style: "destructive",
        onPress: () =>
          leaveSquad.mutate(
            { squadId: squad.id, userId },
            { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not withdraw. Try again.")) }
          ),
      },
    ]);
  };
  // "Join" sends the request straight away — no extra sheet.
  const handleSubmitJoinRequest = (target: SquadListItem) => {
    if (!userId || joinSquad.isPending) return;
    joinSquad.mutate(
      { squadId: target.id, userId, skillLevel: null, location: "" },
      {
        onError: (err) =>
          Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request.")),
      }
    );
  };

  // Teams list: Challenge sits next to Join on every team I could challenge,
  // same flow as the Challenge a Team screen.
  const isTeamsList = lockedGroupType === "team";
  const { data: ownedSquads = [], refetch: refetchOwnedSquads } = useMyOwnedSquads(isTeamsList ? userId : undefined);
  const managedTeams = useMemo(
    () => ownedSquads.filter((t) => t.group_type === "team" && challengeFormatsForSport(t.sports?.name).length > 0),
    [ownedSquads]
  );
  const managerIds = useMemo(() => managedTeams.map((t) => t.id).sort(), [managedTeams]);
  const { data: myChallenges = [] } = useTeamChallenges(isTeamsList ? managerIds : []);
  const confirmCancelChallenge = useConfirmCancelChallengeTo(managerIds, myChallenges);
  const pendingReceiverIds = useMemo(
    () => new Set(myChallenges.filter((c) => c.status === "pending" && managerIds.includes(c.sender_squad_id)).map((c) => c.receiver_squad_id)),
    [myChallenges, managerIds]
  );
  // Challenges other teams sent mine that still need an answer.
  const incomingPendingCount = useMemo(
    () => myChallenges.filter((c) => c.status === "pending" && managerIds.includes(c.receiver_squad_id)).length,
    [myChallenges, managerIds]
  );
  const [challengeOpponent, setChallengeOpponent] = useState<SquadListItem | null>(null);
  const [managerRequiredVisible, setManagerRequiredVisible] = useState(false);
  const [composerVisible, setComposerVisible] = useState(false);
  const pendingCreateOpponentId = useRef<string | null>(null);
  const canChallengeTeam = (team: SquadListItem) =>
    isTeamsList &&
    challengeFormatsForSport(team.sports?.name).length > 0 &&
    team.squad_owner_id !== userId &&
    !team.squad_members.some((m) => m.status === "ACTIVE" && m.user_id === userId) &&
    !managerIds.includes(team.id);
  const startChallenge = (team: SquadListItem) => {
    setChallengeOpponent(team);
    if (managedTeams.some((t) => t.sport_id === team.sport_id)) setComposerVisible(true);
    else setManagerRequiredVisible(true);
  };
  useEffect(() => {
    if (!isTeamsList || !isFocused) return;
    void refetchOwnedSquads();
  }, [isTeamsList, isFocused, refetchOwnedSquads]);
  // Back from "Create Team" — carry on with the challenge that started it.
  useEffect(() => {
    if (!isFocused || !pendingCreateOpponentId.current) return;
    const target = (squadsData ?? []).find((t) => t.id === pendingCreateOpponentId.current);
    if (target && managedTeams.some((t) => t.sport_id === target.sport_id)) {
      pendingCreateOpponentId.current = null;
      setChallengeOpponent(target);
      setComposerVisible(true);
    }
  }, [isFocused, managedTeams, squadsData]);

  // Nearest first (same rule as Home's near-you rows — see sortNearestFirst).
  const nearestSquads = useMemo(
    () => sortNearestFirst(squads ?? [], myCoords, (s) => ({ lat: s.profiles?.latitude, lng: s.profiles?.longitude })),
    [squads, myCoords]
  );
  const listPage = useIncrementalList(nearestSquads);
  const { data: entryFees } = useEntryFees((squads ?? []).map((s) => s.id));

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook header: title, Create, search and the filter pills all
          sit inside the dark banner. Filters and actions are unchanged. */}
      <BrandHeader style={{ paddingTop: insets.top + 8, paddingBottom: 11, paddingHorizontal: 16 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          {navigation.canGoBack() && <BrandIconButton onPress={() => navigation.goBack()} />}
          <BrandHeaderTitle title={kindLabelPlural} subtitle={`Find and join ${kindLabelPluralLower} nearby`} />
          <BrandHeaderPill
            active
            icon="add"
            label="Create"
            onPress={() => navigation.navigate("CreateSquad", lockedGroupType ? { presetType: lockedGroupType, lockType: true } : undefined)}
          />
        </View>
      </BrandHeader>
      {/* Search and filters sit on the page, right under the header. */}
      <View style={{ paddingHorizontal: 16, paddingTop: 2 }}>

        <View style={{ marginTop: 10 }}>
          <FieldInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder={`Search ${kindLabelPluralLower}...`}
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            containerStyle={listSearchStyle}
            style={{ fontSize: 14 }}
            left={<Ionicons name="search-outline" size={18} color={colors.muted} style={{ marginRight: 10 }} />}
          />
        </View>

        {isTeamsList && (
          // "My Challenges" — prominent Blaze bar, opens the challenges
          // sent and received by the teams I manage.
          <View style={{ paddingTop: 14 }}>
          <Bouncy
            onPress={() => (navigation.navigate as (screen: string, params?: unknown) => void)("TeamChallenges", undefined)}
            scaleTo={0.98}
            style={{ borderRadius: 14, ...primaryButtonShadow }}
          >
            <GradientFill className="flex-row items-center" style={{ borderRadius: 14, paddingHorizontal: 14, height: 46, gap: 10 }}>
              <View className="items-center justify-center" style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(11,11,20,0.16)" }}>
                <Ionicons name="flash" size={16} color={colors.onPrimary} />
              </View>
              <Text className="flex-1 font-black" style={{ fontSize: 15, color: colors.onPrimary }} numberOfLines={1}>
                My Challenges
              </Text>
              {incomingPendingCount > 0 ? (
                <View className="items-center justify-center" style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.obsidian }}>
                  <Text style={{ color: colors.ink, fontSize: 11.5 }} className="font-extrabold">{incomingPendingCount}</Text>
                </View>
              ) : null}
              <Ionicons name="chevron-forward" size={18} color={colors.onPrimary} />
            </GradientFill>
          </Bouncy>
          </View>
        )}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 10, marginHorizontal: -16 }}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        >
          {(
            [
              { key: "all", label: "All" },
              { key: "mine", label: `My ${kindLabelPlural}` },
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
                  // Tapping the already-active pill again clears it back
                  // to "All" instead of re-selecting itself.
                  setListFilter(active && p.key !== "all" ? "all" : p.key);
                }}
              />
            );
          })}
          {/* "Group Type" — multi-select popup; hidden on a locked screen. */}
          {!lockedGroupType && (
            <BrandHeaderPill tone="light"
              active={groupTypeFilters.length > 0}
              trailingIcon="chevron-down"
              label={
                groupTypeFilters.length === 0
                  ? "Group Type"
                  : groupTypeFilters.length === 1
                    ? GROUP_TYPE_LABELS[groupTypeFilters[0]]
                    : `${groupTypeFilters.length} types`
              }
              onPress={() => {
                setDistanceOpen(false);
                setGroupTypeOpen(true);
              }}
            />
          )}
          <BrandHeaderPill tone="light"
            icon="location-outline"
            active={locationTags.length > 0}
            label={locationTags.length === 0 ? "Location" : locationTags.length === 1 ? locationTags[0] : `${locationTags.length} locations`}
            onPress={() => setLocationOpen(true)}
          />
          {/* "Sports" — hidden on the Training Camps list. */}
          {lockedGroupType !== "training_camp" && (
            <BrandHeaderPill tone="light"
              label="Sports"
              trailingIcon="chevron-down"
              active={!!selectedSportId}
              onPress={() => {
                setDistanceOpen(false);
                setSportSheetOpen(true);
              }}
            />
          )}
          <BrandHeaderPill tone="light"
            label={distanceKmFilter != null ? `${distanceKmFilter} km` : "Distance"}
            trailingIcon="chevron-down"
            active={distanceKmFilter != null}
            onPress={() => {
              if (locationStatus !== "granted") requestLocation();
              setDistanceOpen(true);
            }}
          />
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

      <SelectGroupTypeModal
        visible={groupTypeOpen}
        onClose={() => setGroupTypeOpen(false)}
        value={groupTypeFilters}
        onApply={(types) => {
          setGroupTypeFilters(types);
          setGroupTypeOpen(false);
        }}
      />

      <SelectSportModal
        visible={sportSheetOpen}
        onClose={() => setSportSheetOpen(false)}
        sports={sports ?? []}
        selectedSportId={selectedSportId}
        showOther={lockedGroupType === "club" || !lockedGroupType}
        onApply={(id) => {
          setSelectedSportId(id);
          setSportSheetOpen(false);
        }}
      />

      {isTeamsList && (
        <>
          <TeamManagerRequiredModal
            visible={managerRequiredVisible}
            onClose={() => { setManagerRequiredVisible(false); setChallengeOpponent(null); }}
            onCreateTeam={() => {
              if (challengeOpponent) pendingCreateOpponentId.current = challengeOpponent.id;
              setManagerRequiredVisible(false);
              navigation.navigate("CreateSquad", {
                presetType: "team",
                lockType: true,
                presetSportId: challengeOpponent?.sport_id ?? undefined,
                lockSport: Boolean(challengeOpponent?.sport_id),
              });
            }}
          />
          <TeamChallengeComposerModal
            visible={composerVisible}
            senderTeams={managedTeams}
            opponent={challengeOpponent}
            onClose={() => { setComposerVisible(false); setChallengeOpponent(null); }}
            onSent={() => {
              setComposerVisible(false);
              setChallengeOpponent(null);
              Alert.alert("Challenge sent", "The other team’s managers have been notified.");
            }}
          />
        </>
      )}

      {/* Squads list */}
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
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 20, paddingTop: 4, gap: 8 }}
          refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
          ListEmptyComponent={
            debouncedSearch || locationTags.length > 0 || selectedSportId || myOnly || distanceKmFilter != null || groupTypeFilters.length > 0 ? (
              <View className="items-center mt-16" style={{ gap: 12 }}>
                <Ionicons name="search-outline" size={48} color={colors.border} />
                <Text className="text-ink font-semibold text-base">No {kindLabelPluralLower} found</Text>
                <Text className="text-muted text-sm text-center px-8">
                  {debouncedSearch && locationTags.length > 0
                    ? `No ${kindLabelPluralLower} match "${debouncedSearch}" near "${locationTags.join(", ")}".`
                    : locationTags.length > 0
                      ? `No ${kindLabelPluralLower} found near "${locationTags.join(", ")}".`
                      : debouncedSearch
                        ? `No ${kindLabelPluralLower} match "${debouncedSearch}". Try a different name or ${kindLabel.toLowerCase()} ID.`
                        : myOnly
                          ? `You haven't created any ${kindLabelPluralLower} yet.`
                          : distanceKmFilter != null
                            ? `No ${kindLabelPluralLower} found within ${distanceKmFilter} km.`
                            : `No ${kindLabelPluralLower} match this sport filter yet.`}
                </Text>
              </View>
            ) : (
              <View className="items-center mt-16" style={{ gap: 12 }}>
                <Ionicons name="people-outline" size={48} color={colors.border} />
                <Text className="text-ink font-semibold text-base">No {kindLabelPluralLower} yet</Text>
                <Text className="text-muted text-sm text-center px-8">
                  Create a {kindLabel.toLowerCase()} to find regular playmates near you!
                </Text>
                <Pressable onPress={() => navigation.navigate("CreateSquad", lockedGroupType ? { presetType: lockedGroupType, lockType: true } : undefined)}>
                  <GradientFill className="rounded-xl px-6 py-3 mt-2">
                    <Text className="text-jazba-white font-semibold">Create a {kindLabel}</Text>
                  </GradientFill>
                </Pressable>
              </View>
            )
          }
          renderItem={({ item, index }) => (
            <SquadCard
              squad={item}
              currentUserId={userId}
              myGender={myGender}
              individualFee={entryFees?.get(item.id)}
              index={index}
              onPress={() => navigation.navigate("SquadDetail", { squadId: item.id })}
              onJoinPress={() => handleSubmitJoinRequest(item)}
              onCancelRequestPress={() => handleCancelRequest(item)}
              onChallengePress={canChallengeTeam(item) ? () => startChallenge(item) : undefined}
              challengePending={pendingReceiverIds.has(item.id)}
              onCancelChallengePress={() => confirmCancelChallenge(item.id, item.name)}
            />
          )}
        />
      )}

    </View>
  );
}
