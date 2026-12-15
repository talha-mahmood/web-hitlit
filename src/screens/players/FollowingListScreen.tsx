import { useState } from "react";
import { View, Text, Pressable, FlatList } from "react-native";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandAvatar, brandGroupedRow } from "../../components/BrandForm";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import { TeamRatingWrap } from "../../components/RatingBadge";
import GradientFill from "../../components/GradientFill";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useFollowingList } from "../../hooks/usePlayerFollows";
import { colors } from "../../constants/theme";
import type { ProfileStackParamList } from "../../navigation/ProfileStackNavigator";
import { SkeletonCardRows } from "../../components/Skeleton";

type Nav = NativeStackNavigationProp<ProfileStackParamList, "FollowingList">;
type Route = RouteProp<ProfileStackParamList, "FollowingList">;
type Tab = "players" | "teams" | "clubs";

const TABS: { key: Tab; label: string }[] = [
  { key: "players", label: "Players" },
  { key: "teams", label: "Teams" },
  { key: "clubs", label: "Clubs" },
];

// "Following" on a player's profile — every player, team and club they
// follow, in three tabs. Same list styling as Friends.
export default function FollowingListScreen() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>("players");
  const { data, isLoading } = useFollowingList(params.userId);

  const total = (data?.players.length ?? 0) + (data?.teams.length ?? 0) + (data?.clubs.length ?? 0);
  const counts: Record<Tab, number> = {
    players: data?.players.length ?? 0,
    teams: data?.teams.length ?? 0,
    clubs: data?.clubs.length ?? 0,
  };
  const squads = tab === "teams" ? data?.teams ?? [] : data?.clubs ?? [];
  const emptyNoun = tab === "players" ? "players" : tab === "teams" ? "teams" : "clubs";

  return (
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 11, marginBottom: 16 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle title="Following" subtitle={params.name ? `${params.name} · ${total} following` : `${total} following`} />
        </View>
      </BrandHeader>

      <View className="flex-row px-3.5" style={{ gap: 8, marginBottom: 14 }}>
        {TABS.map((t) =>
          tab === t.key ? (
            <Pressable key={t.key} onPress={() => setTab(t.key)} className="flex-1">
              <GradientFill className="rounded-full items-center py-2.5">
                <Text className="text-jazba-white font-bold text-xs">{t.label} · {counts[t.key]}</Text>
              </GradientFill>
            </Pressable>
          ) : (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              className="flex-1 rounded-full items-center py-2.5 bg-surface border border-border"
            >
              <Text className="font-bold text-xs" style={{ color: colors.inkSecondary }}>{t.label} · {counts[t.key]}</Text>
            </Pressable>
          )
        )}
      </View>

      {isLoading ? (
        <View className="px-5">
          <SkeletonCardRows />
        </View>
      ) : tab === "players" ? (
        <FlatList
          data={data?.players ?? []}
          keyExtractor={(item) => item.userId}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24 }}
          renderItem={({ item, index }) => (
            <Pressable
              onPress={() => navigation.navigate("PlayerProfile", { userId: item.userId })}
              style={brandGroupedRow(index, data?.players.length ?? 0)}
            >
              <BrandAvatar name={item.fullName} uri={item.avatar} />
              <View className="flex-1">
                <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>{item.fullName ?? "Player"}</Text>
                <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>
                  {item.userCode ? `Player · ID ${item.userCode}` : "Player"}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          )}
          ListEmptyComponent={<EmptyState noun={emptyNoun} />}
        />
      ) : (
        <FlatList
          data={squads}
          keyExtractor={(item) => item.squadId}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24 }}
          renderItem={({ item, index }) => (
            <Pressable
              onPress={() => navigation.navigate("SquadDetail", { squadId: item.squadId })}
              style={brandGroupedRow(index, squads.length)}
            >
              <TeamRatingWrap teamName={item.groupType === "team" ? item.name : null} sportName={item.sportName} size={38}>
                <GeneratedEntityVisual
                  id={item.squadId}
                  name={item.name}
                  sport={item.sportName}
                  kind={item.groupType === "club" ? "squad" : "team"}
                  imageUrl={item.iconUrl}
                  size={38}
                />
              </TeamRatingWrap>
              <View className="flex-1">
                <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>{item.name}</Text>
                <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>
                  {[item.groupType === "club" ? "Club" : "Team", item.sportName].filter(Boolean).join(" · ")}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          )}
          ListEmptyComponent={<EmptyState noun={emptyNoun} />}
        />
      )}
    </View>
  );
}

function EmptyState({ noun }: { noun: string }) {
  return (
    <View className="items-center mt-16" style={{ gap: 12 }}>
      <Ionicons name="heart-outline" size={48} color={colors.border} />
      <Text className="text-ink font-black" style={{ fontSize: 19 }}>Not following any {noun}</Text>
      <Text className="text-muted text-sm text-center px-8">
        Tap Follow on a {noun === "players" ? "player's profile" : noun === "teams" ? "team's page" : "club's page"} to see it here.
      </Text>
    </View>
  );
}
