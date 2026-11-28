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
import { useAllSquads, useDisbandSquadAsSuperadmin, useDeleteAllAsSuperadmin } from "../../hooks/useSuperadmin";
import type { SquadGroupType } from "../../lib/api/squads";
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

type Nav = NativeStackNavigationProp<SuperAdminStackParamList>;

const GROUP_TYPE_LABEL: Record<string, string> = {
  team: "Team",
  club: "Club",
  training_camp: "Training Camp",
  group: "Group",
};

// Mirrors AllVenuesListScreen's layout exactly — the only way a superadmin
// can disband ANY group regardless of who owns it, via the
// squads_delete_superadmin (is_superadmin()) RLS policy added alongside the
// existing owner/host-only disbandSquad hard delete.
// The Groups tab lists every kind; the Teams / Clubs / Training Camps tabs
// are the same screen narrowed to one kind (see the exports at the bottom).
type KindTab = { groupType: SquadGroupType; section: "teams" | "clubs" | "trainingCamps"; title: string; noun: string; plural: string; icon: keyof typeof Ionicons.glyphMap };
const KIND_TABS: Record<"team" | "club" | "training_camp", KindTab> = {
  team: { groupType: "team", section: "teams", title: "All Teams", noun: "team", plural: "teams", icon: "shield-outline" },
  club: { groupType: "club", section: "clubs", title: "All Clubs", noun: "club", plural: "clubs", icon: "people-circle-outline" },
  training_camp: { groupType: "training_camp", section: "trainingCamps", title: "All Training Camps", noun: "training camp", plural: "training camps", icon: "flame-outline" },
};

function GroupsList({ kind }: { kind?: KindTab }) {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: unreadCount } = useUnreadNotificationCount(userId);
  const deleteAll = useDeleteAllAsSuperadmin(kind?.section ?? "groups");
  const [search, setSearch] = useState("");
  const { data: squads, isLoading, refetch, isRefetching } = useAllSquads(search || undefined, kind?.groupType);
  const noun = kind?.noun ?? "group";
  const disbandSquad = useDisbandSquadAsSuperadmin();

  const handleDelete = (squadId: string, name: string) => {
    Alert.alert(
      `Delete ${GROUP_TYPE_LABEL[kind?.groupType ?? "group"]}`,
      `Permanently delete "${name}"? This removes the ${noun} and its members for everyone — this cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            disbandSquad.mutate(squadId, {
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, `Could not delete ${noun}.`)),
            }),
        },
      ]
    );
  };

  const listPage = useIncrementalList(squads ?? []);

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook superadmin header: caption + title, bell, Sign Out,
          section pills and search. */}
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 16, marginBottom: 20 }}>
        <View className="flex-row items-center" style={{ gap: 8, minHeight: 40 }}>
          <View className="flex-1">
            <Text className="font-bold" style={{ fontSize: 10.5, letterSpacing: 1.5, color: colors.blaze }}>SUPERADMIN</Text>
            <Text numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, color: "#FFFFFF", textTransform: "uppercase" }}>{kind?.title ?? "All Groups"}</Text>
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
        <SuperAdminSectionPills active={kind?.section ?? "groups"} />
        <View style={{ marginTop: 12 }}>
        <SearchField containerStyle={brandHeaderSearchStyle} value={search} onChangeText={setSearch} prefix="Search by " variants={[`${noun} name`, `${noun} code`]} />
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
              <Ionicons name={kind?.icon ?? "people-outline"} size={32} color={colors.border} />
              <Text className="text-muted text-sm text-center mt-2">No {kind?.plural ?? "groups"} found.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View className="flex-row items-center bg-surface border border-border rounded-2xl p-4">
              <View className="flex-1 mr-3">
                <View className="flex-row items-center" style={{ gap: 6 }}>
                  <Text className="text-ink font-semibold text-sm flex-1" numberOfLines={1}>
                    {item.name}
                  </Text>
                  <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: colors.primaryLight }}>
                    <Text className="text-[10px] font-bold" style={{ color: colors.primaryDark }}>
                      {GROUP_TYPE_LABEL[item.group_type] ?? "Group"}
                    </Text>
                  </View>
                </View>
                <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
                  {item.sports?.name ?? item.custom_sport_name ?? "Sport not set"} · {item.location ?? "Location not set"}
                </Text>
                <Text className="text-xs mt-1" style={{ color: colors.primaryDark }} numberOfLines={1}>
                  {item.profiles ? `Owner: ${item.profiles.full_name ?? item.profiles.email}` : "Owner unknown"}
                </Text>
              </View>
              <Pressable onPress={() => handleDelete(item.id, item.name)} hitSlop={8}>
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </Pressable>
            </View>
          )}
        />
      )}
    </View>
  );
}

export default function AllGroupsListScreen() {
  return <GroupsList />;
}

export function AllTeamsListScreen() {
  return <GroupsList kind={KIND_TABS.team} />;
}

export function AllClubsListScreen() {
  return <GroupsList kind={KIND_TABS.club} />;
}

export function AllTrainingCampsListScreen() {
  return <GroupsList kind={KIND_TABS.training_camp} />;
}
