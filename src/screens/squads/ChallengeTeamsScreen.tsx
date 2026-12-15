import { useEffect, useMemo, useRef, useState } from "react";
import { useSportFilterStore } from "../../store/sportFilterStore";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton, brandHeaderSearchStyle, listSearchStyle } from "../../components/BrandHeaderParts";
import { BrandGameTile } from "../../components/BrandSportVisual";
import { BrandPill } from "../../components/HomeWideCards";
import { FlatList, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useIsFocused, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import TeamManagerRequiredModal from "../../components/challenges/TeamManagerRequiredModal";
import TeamChallengeComposerModal from "../../components/challenges/TeamChallengeComposerModal";
import { SkeletonBlock } from "../../components/Skeleton";
import SelectChallengeCityModal from "../../components/SelectChallengeCityModal";
import SelectSportModal from "../../components/SelectSportModal";
import { useSquads, useTeamChallenges, useConfirmCancelChallengeTo } from "../../hooks/useSquads";
import { useMyOwnedSquads } from "../../hooks/useSquadTeamFill";
import { useSports } from "../../hooks/useSports";
import { useDeviceLocation } from "../../hooks/useDeviceLocation";
import { useAuthStore } from "../../store/authStore";
import { colors, cardShadow } from "../../constants/theme";
import { distanceKm, formatDistanceKm } from "../../lib/distance";
import { challengeFormatsForSport } from "../../lib/teamChallengeFormats";
import type { SquadListItem } from "../../lib/api/squads";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import { useIncrementalList } from "../../hooks/useIncrementalList";
import ListLoadingFooter from "../../components/ListLoadingFooter";

type Nav = NativeStackNavigationProp<HomeStackParamList, "ChallengeTeams">;
type Scope = "near" | "city";

// Same shape as a real team row below, with DB-driven text swapped for
// skeleton blocks — the list of cards appears immediately on open instead
// of a bare spinner, then just fills in once teams load.
function TeamRowSkeleton() {
  return (
    <View className="mb-1.5 flex-row items-center rounded-2xl border border-border bg-surface px-2 py-1.5" style={{ minHeight: 56, ...cardShadow }}>
      <SkeletonBlock width={36} height={36} borderRadius={9} />
      <View className="ml-2 mr-1.5 flex-1 justify-center" style={{ gap: 6 }}>
        <SkeletonBlock width="55%" height={13} />
        <SkeletonBlock width="70%" height={11} />
      </View>
      <SkeletonBlock width={70} height={32} borderRadius={8} />
    </View>
  );
}

export default function ChallengeTeamsScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<HomeStackParamList, "ChallengeTeams">>();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const userId = useAuthStore((state) => state.session?.user.id);
  const { coords } = useDeviceLocation();
  const { data: sports = [], isLoading: sportsLoading } = useSports();
  const { data: managedTeams = [], refetch: refetchManagedTeams } = useMyOwnedSquads(userId);
  // App-wide, saved sport filter (sportFilterStore.ts); a sport passed in
  // by the caller becomes the selected one.
  const globalSportId = useSportFilterStore((s) => s.sportId);
  const setGlobalSportId = useSportFilterStore((s) => s.setSportId);
  const sportId = globalSportId ?? "";
  const setSportId = (id: string) => setGlobalSportId(id || null);
  useEffect(() => {
    if (route.params?.sportId) setGlobalSportId(route.params.sportId);
  }, [route.params?.sportId, setGlobalSportId]);
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<Scope>("near");
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [cityPickerVisible, setCityPickerVisible] = useState(false);
  const [sportPickerVisible, setSportPickerVisible] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [opponent, setOpponent] = useState<SquadListItem | null>(null);
  const [managerModalVisible, setManagerModalVisible] = useState(false);
  const [composerVisible, setComposerVisible] = useState(false);
  const pendingCreateOpponentId = useRef<string | null>(null);
  const sport = sports.find((item) => item.id === sportId);
  const { data: squads = [], isLoading, isFetching, error, refetch } = useSquads({ search, sportId: sportId || undefined });
  const managerIds = useMemo(() => managedTeams.map((team) => team.id).sort(), [managedTeams]);
  const { data: myChallenges = [] } = useTeamChallenges(managerIds);
  // Teams a managed team of mine has already challenged and is still
  // waiting on a response from — send_team_challenge blocks a second
  // pending challenge to the same team, so reflect that here too.
  const confirmCancelChallenge = useConfirmCancelChallengeTo(managerIds, myChallenges);
  const pendingReceiverIds = useMemo(
    () => new Set(myChallenges.filter((c) => c.status === "pending" && managerIds.includes(c.sender_squad_id)).map((c) => c.receiver_squad_id)),
    [myChallenges, managerIds]
  );

  useEffect(() => {
    if (!focused) return;
    void refetchManagedTeams();
  }, [focused, refetchManagedTeams]);

  useEffect(() => {
    if (!focused || !pendingCreateOpponentId.current) return;
    const selectedOpponent = squads.find((item) => item.id === pendingCreateOpponentId.current);
    if (selectedOpponent && managedTeams.some((team) => team.sport_id === selectedOpponent.sport_id)) {
      pendingCreateOpponentId.current = null;
      setOpponent(selectedOpponent);
      setComposerVisible(true);
    }
  }, [focused, managedTeams, squads]);

  const teams = useMemo(() => {
    const eligible = squads.filter((team) =>
      team.group_type === "team" && team.id !== opponent?.id && team.squad_owner_id !== userId &&
      !team.squad_members.some((member) => member.status === "ACTIVE" && member.user_id === userId) &&
      !managedTeams.some((managed) => managed.id === team.id) && challengeFormatsForSport(team.sports?.name).length > 0
    );
    const currentCity = selectedCity?.trim().toLocaleLowerCase();
    const filtered = currentCity
      ? eligible.filter((team) => [team.location, team.profiles?.city].some((value) => value?.toLocaleLowerCase().includes(currentCity)))
      : eligible;
    return filtered.map((team) => {
      const lat = team.profiles?.latitude;
      const lng = team.profiles?.longitude;
      const km = coords && lat != null && lng != null ? distanceKm(coords.latitude, coords.longitude, lat, lng) : null;
      return { team, km };
    }).sort((a, b) => {
      if (route.params?.opponentId === a.team.id) return -1;
      if (route.params?.opponentId === b.team.id) return 1;
      if (scope !== "near") return a.team.name.localeCompare(b.team.name);
      if (a.km == null) return b.km == null ? 0 : 1;
      if (b.km == null) return -1;
      return a.km - b.km;
    });
  }, [coords, managedTeams, opponent?.id, route.params?.opponentId, scope, selectedCity, squads, userId]);

  function startChallenge(team: SquadListItem) {
    setOpponent(team);
    if (managedTeams.some((managed) => managed.group_type === "team" && managed.sport_id === team.sport_id)) {
      setComposerVisible(true);
    } else {
      setManagerModalVisible(true);
    }
  }

  const selectedOpponent = opponent;
  const listPage = useIncrementalList(teams);

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook header: title, My Challenges, search and filter pills. */}
      <BrandHeader style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 11, marginBottom: 16 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle title="Challenge a Team" subtitle="Pick a team to challenge" />
          <BrandHeaderPill icon="list-outline" label="My Challenges" onPress={() => navigation.navigate("TeamChallenges", undefined)} />
        </View>
      </BrandHeader>
      {/* Search and filters sit on the page, right under the header. */}
      <View style={{ paddingHorizontal: 16, paddingTop: 2 }}>
        <View className="flex-row items-center" style={{ ...listSearchStyle, marginTop: 10, paddingHorizontal: 13, gap: 10 }}>
          <Ionicons name="search-outline" size={18} color={colors.muted} />
          <TextInput value={search} onChangeText={setSearch} placeholder="Team name or ID..." placeholderTextColor={colors.muted} style={{ flex: 1, color: colors.ink, fontSize: 14, paddingVertical: 10 }} returnKeyType="search" autoCapitalize="none" />
          {search ? <Pressable onPress={() => setSearch("")} hitSlop={8}><Ionicons name="close-circle" size={18} color={colors.muted} /></Pressable> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          <BrandHeaderPill tone="light" icon="navigate-outline" label="Near me" active={scope === "near"} onPress={() => { setScope("near"); setSelectedCity(null); }} />
          <BrandHeaderPill tone="light" label={selectedCity ?? "City"} trailingIcon="chevron-down" active={!!selectedCity} onPress={() => setCityPickerVisible(true)} />
          <BrandHeaderPill tone="light" label={sport?.name ?? "Sports"} trailingIcon="chevron-down" active={!!sportId} onPress={() => setSportPickerVisible(true)} />
        </ScrollView>
      </View>

      {sportsLoading || isLoading ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 2 }}>
          {Array.from({ length: 6 }, (_, i) => <TeamRowSkeleton key={i} />)}
        </View>
      ) : renderTeamList()}

      <TeamManagerRequiredModal visible={managerModalVisible} onClose={() => { setManagerModalVisible(false); setOpponent(null); }} onCreateTeam={() => {
        if (selectedOpponent) pendingCreateOpponentId.current = selectedOpponent.id;
        setManagerModalVisible(false);
        navigation.navigate("CreateSquad", { presetType: "team", lockType: true, presetSportId: selectedOpponent?.sport_id ?? sportId, lockSport: true });
      }} />
      <SelectChallengeCityModal visible={cityPickerVisible} value={selectedCity} onClose={() => setCityPickerVisible(false)} onSelect={(city) => {
        setSelectedCity(city);
        setScope(city ? "city" : "near");
        setCityPickerVisible(false);
      }} />
      <SelectSportModal visible={sportPickerVisible} onClose={() => setSportPickerVisible(false)} sports={sports} selectedSportId={sportId || undefined} onApply={(id) => {
        setSportId(id ?? "");
        setSportPickerVisible(false);
      }} />
      <TeamChallengeComposerModal visible={composerVisible} senderTeams={managedTeams.filter((team) => team.group_type === "team")} opponent={selectedOpponent} onClose={() => { setComposerVisible(false); setOpponent(null); }} onSent={() => { setComposerVisible(false); setOpponent(null); navigation.navigate("TeamChallenges", undefined); }} />
    </View>
  );

  function renderTeamList() {
    return (
      <FlatList
        data={listPage.visible}
        // Cards appear 10 at a time as the list is scrolled.
        onEndReached={listPage.loadMore}
        onEndReachedThreshold={0.6}
        ListFooterComponent={<ListLoadingFooter visible={listPage.hasMore} />}
        keyExtractor={({ team }) => team.id}
        onRefresh={() => void refetch()}
        refreshing={isFetching && !isLoading}
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 20, flexGrow: 1 }}
        ListHeaderComponent={error ? <Text className="mb-3 text-center" style={{ color: colors.danger }}>Could not load teams. Pull to refresh and try again.</Text> : null}
        ListEmptyComponent={<View className="flex-1 items-center justify-center py-16"><Ionicons name="search-outline" size={38} color={colors.muted} /><Text className="mt-3 text-ink font-semibold">No teams found</Text><Text className="mt-1 text-center text-muted">Try another name, sport, or location filter.</Text></View>}
        renderItem={({ item: { team, km } }) => {
          const alreadyPending = pendingReceiverIds.has(team.id);
          return (
            <Pressable
              onPress={() => navigation.navigate("SquadDetail", { squadId: team.id, showChallengeCta: true })}
              className="flex-row items-center border border-border bg-surface"
              style={{ ...cardShadow, borderRadius: 18, padding: 12, gap: 12, marginBottom: 10 }}
            >
              <BrandGameTile id={team.id} sport={team.sports?.name} imageUrl={team.icon_url} size={60} />
              <View className="flex-1">
                <Text className="text-ink font-black" numberOfLines={1} style={{ fontSize: 17 }}>{team.name}</Text>
                <Text className="text-muted" numberOfLines={1} style={{ fontSize: 11.5, marginTop: 2 }}>
                  {[team.sports?.name, (() => { const n = team.squad_members.filter((m) => m.status === "ACTIVE").length; return `${n}${team.max_players ? `/${team.max_players}` : ""} ${n === 1 && !team.max_players ? "member" : "members"}`; })(), km !== null ? formatDistanceKm(km) : team.location || team.profiles?.city].filter(Boolean).join(" · ")}
                </Text>
                <View className="flex-row" style={{ marginTop: 8 }}>
                  {alreadyPending ? (
                    <View className="flex-row" style={{ gap: 6 }}>
                      <BrandPill label="Pending" kind="line" />
                      <Pressable onPress={() => confirmCancelChallenge(team.id, team.name)}>
                        <BrandPill label="Cancel" kind="line" />
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable onPress={() => startChallenge(team)}>
                      <BrandPill label="Challenge" kind="pri" />
                    </Pressable>
                  )}
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    );
  }
}
