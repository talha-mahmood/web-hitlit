import { useEffect, useMemo } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandButton, BrandVsRow } from "../../components/BrandForm";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import { SkeletonBlock } from "../../components/Skeleton";
import { useCancelTeamChallenge, useRespondToTeamChallenge, useTeamChallenges } from "../../hooks/useSquads";
import { useMyOwnedSquads } from "../../hooks/useSquadTeamFill";
import { useAuthStore } from "../../store/authStore";
import { colors, cardShadow } from "../../constants/theme";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import { challengeFormatsForSport } from "../../lib/teamChallengeFormats";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";

const dateTime = (value: string) => new Intl.DateTimeFormat("en-PK", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Karachi" }).format(new Date(value));
const endTime = (value: string) => new Intl.DateTimeFormat("en-PK", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Karachi" }).format(new Date(value));

export default function TeamChallengeDetailsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const route = useRoute<RouteProp<HomeStackParamList, "TeamChallengeDetails">>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((state) => state.session?.user.id);
  const { data: squads = [], isLoading: squadsLoading } = useMyOwnedSquads(userId);
  const managerSquads = useMemo(() => squads.filter((squad) => squad.group_type === "team" && challengeFormatsForSport(squad.sports?.name).length > 0), [squads]);
  const managerIds = useMemo(() => managerSquads.map((squad) => squad.id).sort(), [managerSquads]);
  const { data: challenges = [], isLoading, isFetching, refetch } = useTeamChallenges(managerIds);
  const challenge = challenges.find((item) => item.id === route.params.challengeId);
  const challengeId = route.params.challengeId;

  // Opening this screen (e.g. from a push notification) for a challenge
  // that was created *after* this list was last cached won't be in it yet,
  // and react-query only auto-refetches a stale-enough cache on mount —
  // force one explicitly so a fresh-but-not-yet-stale cache doesn't leave
  // the shell up for the full 30s refetchInterval instead of a moment.
  useEffect(() => {
    if (managerIds.length > 0 && !challenge) void refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [managerIds.join(","), challengeId]);
  const respond = useRespondToTeamChallenge(managerIds);
  const cancel = useCancelTeamChallenge(managerIds);
  const isReceiver = challenge ? managerIds.includes(challenge.receiver_squad_id) : false;
  const isSender = challenge ? managerIds.includes(challenge.sender_squad_id) : false;

  async function handleResponse(accept: boolean) {
    if (!challenge) return;
    try {
      await respond.mutateAsync({ challengeId: challenge.id, accept });
      Alert.alert(accept ? "Challenge accepted" : "Challenge declined", accept ? "The fixture is confirmed." : "The sender has been notified.");
    } catch (error) {
      Alert.alert("Could not update challenge", getFriendlyErrorMessage(error, "Please try again."));
    }
  }

  function handleCancel() {
    if (!challenge) return;
    Alert.alert("Cancel Challenge", "Cancel this challenge? The other team will be told it's off.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel",
        style: "destructive",
        onPress: async () => {
          try {
            await cancel.mutateAsync(challenge.id);
            navigation.goBack();
          } catch (error) {
            Alert.alert("Could not cancel challenge", getFriendlyErrorMessage(error, "Please try again."));
          }
        },
      },
    ]);
  }

  // Two separate causes of the same flash, both covered here:
  // 1) useMyOwnedSquads/useTeamChallenges are disabled until userId/
  //    managerIds are known, and a disabled react-query reports
  //    isLoading: false (not "loaded empty", just not allowed to start
  //    yet) — `!userId` covers that window before auth settles.
  // 2) Opening a brand-new challenge (e.g. tapping its push notification)
  //    while this list is already cached from earlier in the session reads
  //    isLoading: false immediately too — react-query serves the stale
  //    cache without a loading state while it refetches in the background.
  //    That stale cache doesn't have the brand-new challenge yet, so
  //    `challenge` comes back not-found for a frame. Staying on the shell
  //    until that background refetch (isFetching) finishes — but only
  //    while the challenge is still missing — covers this without ever
  //    re-showing the shell over already-loaded real content.
  const loading = !userId || squadsLoading || (managerIds.length > 0 && (isLoading || (isFetching && !challenge)));

  return (
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 18, marginBottom: 20 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle title="Challenge Details" subtitle="Team match request" />
        </View>
      </BrandHeader>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 32 }}>
        {loading ? (
          <View className="rounded-3xl border border-border bg-surface p-5">
            <View className="flex-row items-center">
              {[0, 1].map((i) => (
                <View key={i} className="flex-1 items-center" style={{ gap: 8 }}>
                  <SkeletonBlock width={68} height={68} borderRadius={20} />
                  <SkeletonBlock width={80} height={14} />
                </View>
              ))}
            </View>
            <View className="mt-5 items-center rounded-xl px-3 py-2" style={{ backgroundColor: colors.primaryLight }}>
              <SkeletonBlock width={70} height={14} />
            </View>
            <View className="mt-5" style={{ gap: 16 }}>
              {([
                { icon: "location", label: "Venue" },
                { icon: "calendar", label: "Date and time" },
                { icon: "trophy", label: "Sport and format" },
                { icon: "time-outline", label: "Sent" },
              ] as const).map((row) => (
                <View key={row.label} className="flex-row items-center" style={{ gap: 12 }}>
                  <Ionicons name={row.icon} size={19} color={colors.primary} />
                  <View>
                    <Text className="text-muted text-xs">{row.label}</Text>
                    <SkeletonBlock width={140} height={14} style={{ marginTop: 4 }} />
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : !challenge ? (
          <View className="items-center rounded-2xl border border-border bg-surface p-6"><Ionicons name="alert-circle-outline" size={38} color={colors.muted} /><Text className="mt-3 text-ink font-bold">Challenge unavailable</Text><Text className="mt-1 text-center text-muted">It may have been removed or you may no longer manage either team.</Text></View>
        ) : (
          <>
            <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 14 }}>
              <BrandVsRow home={challenge.sender.name} away={challenge.receiver.name} />
            </View>
            <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, marginTop: 12, overflow: "hidden" }}>
              {([
                { icon: "location-outline", label: "Venue", value: challenge.venue },
                { icon: "calendar-outline", label: "Date and time", value: challenge.scheduled_end_at ? `${dateTime(challenge.scheduled_at)} – ${endTime(challenge.scheduled_end_at)}` : dateTime(challenge.scheduled_at) },
                { icon: "trophy-outline", label: "Sport and format", value: `${challenge.sender.sports?.name ?? "Sport"} · ${challenge.match_format}` },
                { icon: "time-outline", label: "Sent", value: dateTime(challenge.created_at) },
                { icon: "flag-outline", label: "Status", value: challenge.status.charAt(0).toUpperCase() + challenge.status.slice(1) },
              ] as const).map((row, i) => (
                <View key={row.label} className="flex-row items-center" style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
                  <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}>
                    <Ionicons name={row.icon} size={17} color={colors.primaryDark} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-ink font-bold" style={{ fontSize: 13.5 }}>{row.label}</Text>
                    <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>{row.value}</Text>
                  </View>
                </View>
              ))}
            </View>
            {challenge.status === "pending" && isReceiver ? (
              <View className="flex-row" style={{ gap: 8, marginTop: 12 }}>
                <BrandButton label="Decline" kind="out" disabled={respond.isPending} onPress={() => void handleResponse(false)} style={{ flex: 1 }} />
                <BrandButton label="Accept Challenge" disabled={respond.isPending} onPress={() => void handleResponse(true)} style={{ flex: 1.4 }} />
              </View>
            ) : null}
            {challenge.status === "pending" && isSender ? (
              <BrandButton label="Cancel Challenge" kind="dan" disabled={cancel.isPending} onPress={() => void handleCancel()} style={{ marginTop: 12 }} />
            ) : null}
            {challenge.status === "accepted" && challenge.fixture?.game_id ? (
              <BrandButton label="Go to Game" kind="soft" onPress={() => navigation.navigate("GameDetail", { gameId: challenge.fixture!.game_id! })} style={{ marginTop: 12 }} />
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}
