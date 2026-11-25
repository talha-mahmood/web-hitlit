import PullToRefresh from "../../components/PullToRefresh";
import { View, Text, FlatList, ScrollView, Pressable, ActivityIndicator, Alert } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton, brandHeaderSearchStyle } from "../../components/BrandHeaderParts";
import { BrandGameTile } from "../../components/BrandSportVisual";
import { BrandPill } from "../../components/HomeWideCards";
import Image from "../../components/images/OptimizedImage";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useState, useEffect } from "react";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useSquads, useJoinSquad, useLeaveSquad } from "../../hooks/useSquads";
import { useSports } from "../../hooks/useSports";
import { useDeviceLocation } from "../../hooks/useDeviceLocation";
import { distanceKm } from "../../lib/distance";
import FieldInput from "../../components/FieldInput";
import SelectSportModal, { OTHER_SPORT_FILTER } from "../../components/SelectSportModal";
import SelectDistanceModal from "../../components/SelectDistanceModal";
import SelectLocationModal from "../../components/SelectLocationModal";
import SelectGroupTypeModal from "../../components/SelectGroupTypeModal";
import JoinRequestModal from "../../components/JoinRequestModal";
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
  currentUserId,
  myGender,
  index,
}: {
  squad: SquadListItem;
  onPress: () => void;
  onJoinPress: () => void;
  // Withdraws the user's own pending join request.
  onCancelRequestPress: () => void;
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
        {/* Brandbook list card: sport tile · condensed name · type/sport/
            members line · status pill. */}
        <View className="border border-border bg-surface flex-row" style={{ borderRadius: 18, padding: 12, gap: 12, alignItems: "center" }}>
          <BrandGameTile id={squad.id} sport={sportName} imageUrl={squad.icon_url} size={60} />

          <View style={{ flex: 1, minWidth: 0 }}>
            <Text className="text-ink font-black" style={{ fontSize: 17 }} numberOfLines={1}>
              {squad.name}
            </Text>
            <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
              {squad.group_type === "team" ? "Team" : squad.group_type === "club" ? "Club" : squad.group_type === "training_camp" ? "Training Camp" : "Squad"}{squad.sports ? ` · ${squad.sports.name}` : squad.custom_sport_name ? ` · ${squad.custom_sport_name}` : ""} · {active.length}{!!squad.max_players ? `/${squad.max_players}` : ""} {active.length === 1 && !squad.max_players ? "member" : "members"}
            </Text>
            <View className="flex-row" style={{ marginTop: 8 }}>
              {hasEnded ? (
                <BrandPill label="Ended" kind="mute" />
              ) : isClosedToJoins && !hasJoined ? (
                <BrandPill label="Full" kind="mute" />
              ) : !isMySquad && isGenderRestricted ? (
                <BrandPill label={squad.gender === "male" ? "Male Only" : "Female Only"} kind="mute" />
              ) : (
                hasRequested && !hasJoined && !isMySquad ? (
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
                      <BrandPill label="Join" kind="soft" />
                    )}
                  </Bouncy>
                )
              )}
            </View>
          </View>
        </View>
      </Bouncy>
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
  const [selectedSportId, setSelectedSportId] = useState<string | undefined>(undefined);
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
  const [joinTargetSquad, setJoinTargetSquad] = useState<SquadListItem | null>(null);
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
  const handleSubmitJoinRequest = (
    skillLevel: Database["public"]["Enums"]["skill_level_type"] | null,
    location: string
  ) => {
    if (!userId || !joinTargetSquad) return;
    joinSquad.mutate(
      { squadId: joinTargetSquad.id, userId, skillLevel, location },
      {
        onSuccess: () => setJoinTargetSquad(null),
        onError: (err) =>
          Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request.")),
      }
    );
  };

  const listPage = useIncrementalList(squads ?? []);

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook header: title, Create, search and the filter pills all
          sit inside the dark banner. Filters and actions are unchanged. */}
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingBottom: 14, paddingHorizontal: 16 }}>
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

        <View style={{ marginTop: 14 }}>
          <FieldInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder={`Search ${kindLabelPluralLower}...`}
            placeholderTextColor="rgba(255,255,255,0.6)"
            autoCapitalize="none"
            autoCorrect={false}
            containerStyle={brandHeaderSearchStyle}
            style={{ fontSize: 14 }}
            left={<Ionicons name="search-outline" size={18} color="rgba(255,255,255,0.6)" style={{ marginRight: 10 }} />}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 14, marginHorizontal: -16 }}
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
              <BrandHeaderPill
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
            <BrandHeaderPill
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
          <BrandHeaderPill
            icon="location-outline"
            active={locationTags.length > 0}
            label={locationTags.length === 0 ? "Location" : locationTags.length === 1 ? locationTags[0] : `${locationTags.length} locations`}
            onPress={() => setLocationOpen(true)}
          />
          {/* "Sports" — hidden on the Training Camps list. */}
          {lockedGroupType !== "training_camp" && (
            <BrandHeaderPill
              label="Sports"
              trailingIcon="chevron-down"
              active={!!selectedSportId}
              onPress={() => {
                setDistanceOpen(false);
                setSportSheetOpen(true);
              }}
            />
          )}
          <BrandHeaderPill
            label={distanceKmFilter != null ? `${distanceKmFilter} km` : "Distance"}
            trailingIcon="chevron-down"
            active={distanceKmFilter != null}
            onPress={() => {
              if (locationStatus !== "granted") requestLocation();
              setDistanceOpen(true);
            }}
          />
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
              index={index}
              onPress={() => navigation.navigate("SquadDetail", { squadId: item.id })}
              onJoinPress={() => setJoinTargetSquad(item)}
              onCancelRequestPress={() => handleCancelRequest(item)}
            />
          )}
        />
      )}

      <JoinRequestModal
        visible={!!joinTargetSquad}
        onClose={() => setJoinTargetSquad(null)}
        onSubmit={handleSubmitJoinRequest}
        submitting={joinSquad.isPending}
        title="Request to Join"
        subtitle={`The ${joinTargetSquad ? GROUP_TYPE_LABELS[joinTargetSquad.group_type as SquadGroupType].toLowerCase() : "group"} captain will see this and can approve or reject your request.`}
      />
    </View>
  );
}
