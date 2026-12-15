import { useMemo, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandVsRow } from "../../components/BrandForm";
import { BrandPill } from "../../components/HomeWideCards";
import { OnPrimaryContext } from "../../lib/fontPolyfill";
import { Alert, FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { SunsetBackdrop } from "../../components/GradientFill";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import { TeamRatingWrap } from "../../components/RatingBadge";
import { SkeletonBlock } from "../../components/Skeleton";
import { useTeamChallenges, useTeamFixtures, useRespondToTeamChallenge, useCancelTeamChallenge } from "../../hooks/useSquads";
import { useMyOwnedSquads, useMySquads } from "../../hooks/useSquadTeamFill";
import { useAuthStore } from "../../store/authStore";
import { colors, cardShadow } from "../../constants/theme";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import type { TeamChallenge } from "../../lib/api/teamChallenges";
import { challengeFormatsForSport } from "../../lib/teamChallengeFormats";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";

type Tab = "received" | "sent" | "fixtures" | "history";
const formatDate = (value: string) => new Intl.DateTimeFormat("en-PK", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" }).format(new Date(value));
const formatTime = (value: string) => new Intl.DateTimeFormat("en-PK", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Karachi" }).format(new Date(value));

function TeamBadge({ team }: { team: TeamChallenge["sender"] }) {
  return (
    <View className="flex-1 items-center" style={{ gap: 6 }}>
      <TeamRatingWrap teamName={team.name} sportName={team.sports?.name} size={28}>
        <GeneratedEntityVisual id={team.id} name={team.name} sport={team.sports?.name} kind="team" imageUrl={team.icon_url} size={28} />
      </TeamRatingWrap>
      <Text className="text-center text-ink font-semibold" numberOfLines={1} style={{ fontSize: 10.5 }}>{team.name}</Text>
    </View>
  );
}

// Same shapes as renderItem/renderFixture below, with DB-driven text swapped
// for skeleton blocks — cards appear immediately on open instead of a bare
// spinner, then just fill in once challenges/fixtures load.
function ChallengeCardSkeleton() {
  return (
    <View className="mb-2 overflow-hidden rounded-xl border border-border bg-surface p-2.5">
      <View className="flex-row items-center">
        <View className="flex-1 items-center" style={{ gap: 6 }}>
          <SkeletonBlock width={28} height={28} borderRadius={8} />
          <SkeletonBlock width={60} height={10} />
        </View>
        <View className="items-center px-1.5"><Ionicons name="arrow-forward" size={17} color={colors.muted} /></View>
        <View className="flex-1 items-center" style={{ gap: 6 }}>
          <SkeletonBlock width={28} height={28} borderRadius={8} />
          <SkeletonBlock width={60} height={10} />
        </View>
      </View>
      <View className="mt-2" style={{ gap: 6 }}>
        <View className="flex-row items-center" style={{ gap: 5 }}><Ionicons name="location-outline" size={13} color={colors.primary} /><SkeletonBlock width="60%" height={11} /></View>
        <View className="flex-row items-center" style={{ gap: 5 }}><Ionicons name="calendar-outline" size={13} color={colors.primary} /><SkeletonBlock width="75%" height={10} /></View>
      </View>
    </View>
  );
}

function FixtureCardSkeleton() {
  return (
    <View className="mb-2 rounded-xl border border-border bg-surface p-2.5">
      <View className="flex-row items-center">
        <View className="flex-1 items-center"><SkeletonBlock width="70%" height={14} /></View>
        <View className="px-3"><Ionicons name="trophy" size={19} color={colors.primary} /></View>
        <View className="flex-1 items-center"><SkeletonBlock width="70%" height={14} /></View>
      </View>
      <View className="mt-2 items-center"><SkeletonBlock width="55%" height={11} /></View>
      <View className="mt-2 flex-row items-center" style={{ gap: 6 }}><Ionicons name="location-outline" size={14} color={colors.primary} /><SkeletonBlock width="60%" height={13} /></View>
      <View className="mt-1.5 flex-row items-center" style={{ gap: 6 }}><Ionicons name="calendar-outline" size={14} color={colors.primary} /><SkeletonBlock width="50%" height={12} /></View>
    </View>
  );
}

export default function TeamChallengesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const route = useRoute<RouteProp<HomeStackParamList, "TeamChallenges">>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((state) => state.session?.user.id);
  const { data: memberships = [], isLoading: membershipsLoading } = useMySquads(userId);
  const participantTeams = useMemo(() => memberships.filter((team) => team.group_type === "team" && challengeFormatsForSport(team.sports?.name).length > 0 && (team.squad_owner_id === userId || team.squad_members.some((member) => member.status === "ACTIVE" && member.user_id === userId))), [memberships, userId]);
  const participantIds = useMemo(() => participantTeams.map((team) => team.id).sort(), [participantTeams]);
  const { data: fixtures = [], isLoading: fixturesLoading, refetch: refetchFixtures } = useTeamFixtures(participantIds);
  const { data: managedTeams = [], isLoading: teamsLoading } = useMyOwnedSquads(userId);
  const managerTeams = useMemo(() => managedTeams.filter((team) => team.group_type === "team" && challengeFormatsForSport(team.sports?.name).length > 0), [managedTeams]);
  const managerIds = useMemo(() => managerTeams.map((team) => team.id).sort(), [managerTeams]);
  const { data: challenges = [], isLoading, refetch } = useTeamChallenges(managerIds);
  const respond = useRespondToTeamChallenge(managerIds);
  const cancel = useCancelTeamChallenge(managerIds);
  const [tab, setTab] = useState<Tab>(route.params?.focusChallengeId ? "received" : "received");

  const visibleChallenges = useMemo(() => {
    const selected = challenges.filter((challenge) => {
      const received = managerIds.includes(challenge.receiver_squad_id);
      const sent = managerIds.includes(challenge.sender_squad_id);
      // Pending or just-accepted, so the card stays put (now showing "Go to
      // Game") right where it was accepted instead of jumping to History.
      if (tab === "received") return received && (challenge.status === "pending" || challenge.status === "accepted");
      if (tab === "sent") return sent && (challenge.status === "pending" || challenge.status === "accepted");
      return challenge.status !== "pending";
    });
    if (route.params?.focusChallengeId) {
      const focus = challenges.find((challenge) => challenge.id === route.params?.focusChallengeId);
      if (focus && !selected.some((challenge) => challenge.id === focus.id)) return [focus, ...selected];
    }
    return selected;
  }, [challenges, managerIds, route.params?.focusChallengeId, tab]);

  // A fixture is "upcoming" until a few hours after its start time (time to
  // play and score it); after that, or once it's no longer scheduled, it
  // moves to History instead of sitting under Fixtures forever.
  const FIXTURE_GRACE_MS = 3 * 60 * 60 * 1000;
  const { upcomingFixtures, pastFixtures } = useMemo(() => {
    const now = Date.now();
    const isUpcoming = (f: (typeof fixtures)[number]) =>
      f.status === "scheduled" && new Date(f.scheduled_at).getTime() + FIXTURE_GRACE_MS > now;
    return { upcomingFixtures: fixtures.filter(isUpcoming), pastFixtures: fixtures.filter((f) => !isUpcoming(f)) };
  }, [fixtures]);

  async function answer(challenge: TeamChallenge, accept: boolean) {
    try {
      await respond.mutateAsync({ challengeId: challenge.id, accept });
      Alert.alert(accept ? "Challenge accepted" : "Challenge declined", accept ? "The fixture has been confirmed for both teams." : "The sender has been notified.");
    } catch (error) {
      Alert.alert("Could not update challenge", getFriendlyErrorMessage(error, "Please try again."));
    }
  }

  function cancelPending(challenge: TeamChallenge) {
    Alert.alert("Cancel Challenge", "Cancel this challenge? The other team will be told it's off.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel",
        style: "destructive",
        onPress: async () => {
          try {
            await cancel.mutateAsync(challenge.id);
          } catch (error) {
            Alert.alert("Could not cancel challenge", getFriendlyErrorMessage(error, "Please try again."));
          }
        },
      },
    ]);
  }

  async function refresh() {
    await Promise.all([refetch(), refetchFixtures()]);
  }

  // Brandbook fixture / challenge cards: caps label, matchup row, meta
  // line and action pills.
  const renderFixture = ({ item }: { item: (typeof fixtures)[number] }) => (
    <Pressable onPress={() => navigation.navigate("TeamFixtureDetails", { fixtureId: item.id })} className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 14, marginBottom: 10 }}>
      <Text className="text-muted font-bold" style={{ fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase", marginBottom: 12 }}>
        {item.status === "completed" ? "Completed" : item.status === "cancelled" ? "Cancelled" : "Confirmed fixture"} · {item.sportName} · {item.match_format}
      </Text>
      <BrandVsRow home={item.home.name} away={item.away.name} />
      <View className="flex-row items-center" style={{ gap: 5, marginTop: 10 }}>
        <Ionicons name="calendar-outline" size={12} color={colors.muted} />
        <Text className="text-muted flex-1" numberOfLines={1} style={{ fontSize: 11.5 }}>{formatDate(item.scheduled_at)} · {formatTime(item.scheduled_at)}{item.scheduled_end_at ? `–${formatTime(item.scheduled_end_at)}` : ""} · {item.venue}</Text>
      </View>
      {item.result ? <Text className="text-ink font-bold" style={{ fontSize: 13, marginTop: 8 }}>{item.result}</Text> : null}
    </Pressable>
  );

  const renderItem = ({ item }: { item: TeamChallenge }) => {
    const received = managerIds.includes(item.receiver_squad_id);
    const busy = respond.isPending || cancel.isPending;
    return (
      <Pressable onPress={() => navigation.navigate("TeamChallengeDetails", { challengeId: item.id })} className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 14, marginBottom: 10 }}>
        <View className="flex-row items-center" style={{ marginBottom: 12 }}>
          <Text className="text-muted font-bold flex-1" style={{ fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase" }}>
            {received ? "Incoming" : "Sent"} · {item.sender.sports?.name} · {item.match_format}
          </Text>
          {item.status !== "pending" ? <BrandPill label={item.status} kind={item.status === "accepted" ? "soft" : "mute"} /> : null}
        </View>
        <BrandVsRow home={item.sender.name} away={item.receiver.name} />
        <View className="flex-row items-center" style={{ gap: 5, marginTop: 10 }}>
          <Ionicons name="calendar-outline" size={12} color={colors.muted} />
          <Text className="text-muted flex-1" numberOfLines={1} style={{ fontSize: 11.5 }}>{formatDate(item.scheduled_at)} · {formatTime(item.scheduled_at)}{item.scheduled_end_at ? `–${formatTime(item.scheduled_end_at)}` : ""} · {item.venue}</Text>
        </View>
        {item.fixture ? <Text className="font-semibold" style={{ fontSize: 11, marginTop: 4, color: colors.primaryDark }}>Confirmed fixture · {item.fixture.id.slice(0, 8).toUpperCase()}</Text> : null}
        {item.status === "pending" ? (
          <View className="flex-row" style={{ gap: 6, marginTop: 12 }}>
            {received ? (
              <>
                <Pressable disabled={busy} onPress={(event) => { event.stopPropagation(); void answer(item, true); }}><BrandPill label="Accept" kind="pri" /></Pressable>
                <Pressable disabled={busy} onPress={(event) => { event.stopPropagation(); void answer(item, false); }}><BrandPill label="Decline" kind="line" /></Pressable>
              </>
            ) : (
              <>
                <BrandPill label="Pending" kind="line" />
                <Pressable disabled={busy} onPress={(event) => { event.stopPropagation(); void cancelPending(item); }}><BrandPill label="Cancel Challenge" kind="line" /></Pressable>
              </>
            )}
          </View>
        ) : item.status === "accepted" && item.fixture?.game_id ? (
          <View className="flex-row" style={{ marginTop: 12 }}>
            <Pressable onPress={(event) => { event.stopPropagation(); navigation.navigate("GameDetail", { gameId: item.fixture!.game_id! }); }}>
              <BrandPill label="Go to Game" kind="pri" />
            </Pressable>
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 11, marginBottom: 20 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle title="Team Challenges" subtitle="Requests and confirmed fixtures" />
        </View>
      </BrandHeader>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: 12 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 8 }}>
        {(["received", "sent", "fixtures", "history"] as const).map((key) => {
          const on = tab === key;
          return (
            <OnPrimaryContext.Provider key={key} value={on}>
              <Pressable
                onPress={() => setTab(key)}
                style={{ height: 34, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", backgroundColor: on ? colors.primary : colors.surface, borderWidth: on ? 0 : 1, borderColor: colors.border }}
              >
                {on ? <SunsetBackdrop radius={999} /> : null}
                <Text className="font-bold" style={{ fontSize: 12.5, textTransform: "capitalize", color: on ? colors.onPrimary : colors.inkSecondary }}>{key}</Text>
              </Pressable>
            </OnPrimaryContext.Provider>
          );
        })}
      </ScrollView>
      {!userId || teamsLoading || membershipsLoading || (tab === "fixtures" ? fixturesLoading : managerIds.length > 0 && isLoading) ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 2 }}>
          {Array.from({ length: 4 }, (_, i) => (tab === "fixtures" ? <FixtureCardSkeleton key={i} /> : <ChallengeCardSkeleton key={i} />))}
        </View>
      ) : tab !== "fixtures" && managerIds.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8"><Ionicons name="shield-outline" size={42} color={colors.muted} /><Text className="mt-3 text-center text-ink font-bold text-lg">No managed team yet</Text><Text className="mt-2 text-center text-muted">Team owners and active hosts can manage challenges for supported sports.</Text><Pressable onPress={() => navigation.navigate("CreateSquad", { presetType: "team", lockType: true })} className="mt-5 rounded-2xl px-5 py-3 overflow-hidden" style={{ backgroundColor: colors.primary }}><SunsetBackdrop radius={16} /><Text className="text-[#0B0B14]" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 16, letterSpacing: 0.8, textTransform: "uppercase" }}>Create Team</Text></Pressable></View>
      ) : (
        tab === "fixtures" ? (
          <FlatList
            data={upcomingFixtures}
            keyExtractor={(item) => item.id}
            renderItem={renderFixture}
            contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 20, flexGrow: 1 }}
            onRefresh={() => void refresh()}
            refreshing={false}
            ListEmptyComponent={<View className="flex-1 items-center justify-center py-16"><Ionicons name="trophy-outline" size={42} color={colors.muted} /><Text className="mt-3 text-center text-ink font-semibold">No confirmed fixtures yet</Text><Text className="mt-1 text-center text-muted">Fixtures involving your sports teams will appear here.</Text></View>}
          />
        ) : (
          <FlatList<{ kind: "fixture"; fixture: (typeof fixtures)[number] } | { kind: "challenge"; challenge: TeamChallenge }>
            data={[
              ...(tab === "history" ? pastFixtures.map((fixture) => ({ kind: "fixture" as const, fixture })) : []),
              ...visibleChallenges.map((challenge) => ({ kind: "challenge" as const, challenge })),
            ]}
            keyExtractor={(row) => (row.kind === "fixture" ? `f-${row.fixture.id}` : row.challenge.id)}
            renderItem={({ item: row }) => (row.kind === "fixture" ? renderFixture({ item: row.fixture }) : renderItem({ item: row.challenge }))}
            contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 20, flexGrow: 1 }}
            onRefresh={() => void refresh()}
            refreshing={false}
            ListEmptyComponent={<View className="flex-1 items-center justify-center py-16"><Ionicons name="trophy-outline" size={42} color={colors.muted} /><Text className="mt-3 text-center text-ink font-semibold">No {tab} challenges yet</Text><Text className="mt-1 text-center text-muted">Challenges to your managed teams will show here.</Text></View>}
          />
        )
      )}
    </View>
  );
}
