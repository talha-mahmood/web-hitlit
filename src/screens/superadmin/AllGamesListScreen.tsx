import PullToRefresh from "../../components/PullToRefresh";
import { useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton, brandHeaderSearchStyle } from "../../components/BrandHeaderParts";
import { View, Text, Pressable, FlatList, Alert, ActivityIndicator } from "react-native";
import { SkeletonCardRows } from "../../components/Skeleton";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useAllGames, useDeleteGameAsSuperadmin, useDeleteAllAsSuperadmin } from "../../hooks/useSuperadmin";
import { useUnreadNotificationCount } from "../../hooks/useNotifications";
import { useAuthStore } from "../../store/authStore";
import { colors } from "../../constants/theme";
import type { SuperAdminStackParamList } from "../../navigation/SuperAdminNavigator";
import SearchField from "../../components/SearchField";
import { SuperAdminSectionPills, SuperAdminSignOutPill } from "../../components/SuperAdminSectionSwitcher";
import NotificationBell from "../../components/NotificationBell";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { useIncrementalList } from "../../hooks/useIncrementalList";
import ListLoadingFooter from "../../components/ListLoadingFooter";

type Nav = NativeStackNavigationProp<SuperAdminStackParamList, "AllGamesList">;

// Mirrors AllVenuesListScreen's layout exactly (search + delete-icon rows) —
// the only way a superadmin can delete ANY game/tournament regardless of who
// created it, since games_delete_superadmin (is_superadmin()) is a true hard
// delete, distinct from the creator-only "Cancel" status flip elsewhere.
export default function AllGamesListScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: unreadCount } = useUnreadNotificationCount(userId);
  const deleteAll = useDeleteAllAsSuperadmin("games");
  const [search, setSearch] = useState("");
  const { data: games, isLoading, refetch, isRefetching } = useAllGames(search || undefined);
  const deleteGame = useDeleteGameAsSuperadmin();

  const handleDelete = (gameId: string, title: string) => {
    Alert.alert(
      "Delete Game/Tournament",
      `Permanently delete "${title}"? This removes it and all its teams/matches/invites for everyone — this cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            deleteGame.mutate(gameId, {
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not delete game.")),
            }),
        },
      ]
    );
  };

  const listPage = useIncrementalList(games ?? []);

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook superadmin header: caption + title, bell, Sign Out,
          section pills and search. */}
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 16, marginBottom: 20 }}>
        <View className="flex-row items-center" style={{ gap: 8, minHeight: 40 }}>
          <View className="flex-1">
            <Text className="font-bold" style={{ fontSize: 10.5, letterSpacing: 1.5, color: colors.blaze }}>SUPERADMIN</Text>
            <Text numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, color: "#FFFFFF", textTransform: "uppercase" }}>All Games</Text>
          </View>
          {/* Delete every entry of this tab (asks twice). */}
          {deleteAll.running ? (
            <ActivityIndicator color={colors.danger} style={{ width: 40 }} />
          ) : (
            <BrandIconButton icon="trash-outline" accessibilityLabel="Delete all" onPress={deleteAll.start} />
          )}
          <BrandIconButton icon="notifications-outline" accessibilityLabel="Notifications" badge={unreadCount || null} onPress={() => navigation.navigate("AdminNotifications")} />
          <SuperAdminSignOutPill />
        </View>
        <SuperAdminSectionPills active="games" />
        <View style={{ marginTop: 12 }}>
        <SearchField containerStyle={brandHeaderSearchStyle} value={search} onChangeText={setSearch} prefix="Search by " variants={["title", "game code"]} />
        </View>
      </BrandHeader>

      {isLoading ? (
        <View className="px-3.5"><SkeletonCardRows /></View>
      ) : (
        <FlatList
          data={listPage.visible}
          // Cards appear 10 at a time as the list is scrolled.
          onEndReached={listPage.loadMore}
          onEndReachedThreshold={0.6}
          ListFooterComponent={<ListLoadingFooter visible={listPage.hasMore} />}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 40, gap: 10 }}
          refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
          ListEmptyComponent={
            <View className="border border-dashed border-border rounded-2xl p-8 items-center">
              <Ionicons name="trophy-outline" size={32} color={colors.border} />
              <Text className="text-muted text-sm text-center mt-2">No games found.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View className="flex-row items-center bg-surface border border-border rounded-2xl p-4">
              <View className="flex-1 mr-3">
                <View className="flex-row items-center" style={{ gap: 8 }}>
                  <Text className="text-ink font-semibold text-sm flex-1" numberOfLines={1}>
                    {item.title}
                  </Text>
                  <View className="bg-gray-100 px-2 py-0.5 rounded-full">
                    <Text className="text-muted text-xs font-medium">
                      {item.game_type === "TOURNAMENT" ? "Tournament" : "Game"}
                    </Text>
                  </View>
                </View>
                <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
                  {item.sports?.name ?? "Sport not set"} · {item.game_date} · {item.status}
                </Text>
                <Text className="text-xs mt-1" style={{ color: colors.primaryDark }} numberOfLines={1}>
                  {item.profiles ? `By: ${item.profiles.full_name ?? item.profiles.email}` : "Creator unknown"}
                </Text>
              </View>
              <Pressable onPress={() => handleDelete(item.id, item.title)} hitSlop={8}>
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </Pressable>
            </View>
          )}
        />
      )}
    </View>
  );
}
