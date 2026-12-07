import PullToRefresh from "../../components/PullToRefresh";
import { useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandIconButton, brandHeaderSearchStyle } from "../../components/BrandHeaderParts";
import { View, Text, Pressable, FlatList, Alert } from "react-native";
import { SkeletonCardRows } from "../../components/Skeleton";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useAllVenues, useDeleteVenue } from "../../hooks/useSuperadmin";
import { useUnreadNotificationCount } from "../../hooks/useNotifications";
import { useAuthStore } from "../../store/authStore";
import { colors, primaryButtonShadow } from "../../constants/theme";
import type { SuperAdminStackParamList } from "../../navigation/SuperAdminNavigator";
import SearchField from "../../components/SearchField";
import { SuperAdminSectionPills, SuperAdminSignOutPill } from "../../components/SuperAdminSectionSwitcher";
import NotificationBell from "../../components/NotificationBell";
import GradientFill from "../../components/GradientFill";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { useIncrementalList } from "../../hooks/useIncrementalList";
import ListLoadingFooter from "../../components/ListLoadingFooter";

type Nav = NativeStackNavigationProp<SuperAdminStackParamList, "AllVenuesList">;

export default function AllVenuesListScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: unreadCount } = useUnreadNotificationCount(userId);
  const [search, setSearch] = useState("");
  const { data: venues, isLoading, refetch, isRefetching } = useAllVenues(search || undefined);
  const deleteVenue = useDeleteVenue();

  const handleDelete = (venueId: string, venueName: string) => {
    Alert.alert(
      "Delete Venue",
      `Delete "${venueName}"? It'll be hidden from customers and its admin immediately — this can only be undone from the database.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            deleteVenue.mutate(venueId, {
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not delete venue.")),
            }),
        },
      ]
    );
  };

  const listPage = useIncrementalList(venues ?? []);

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook superadmin header: caption + title, bell, Sign Out,
          section pills and search. */}
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 16, marginBottom: 20 }}>
        <View className="flex-row items-center" style={{ gap: 8, minHeight: 40 }}>
          <View className="flex-1">
            <Text className="font-bold" style={{ fontSize: 10.5, letterSpacing: 1.5, color: colors.blaze }}>SUPERADMIN</Text>
            <Text numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, color: "#FFFFFF", textTransform: "uppercase" }}>All Venues</Text>
          </View>
          <BrandIconButton icon="notifications-outline" accessibilityLabel="Notifications" badge={unreadCount || null} onPress={() => navigation.navigate("AdminNotifications")} />
          <SuperAdminSignOutPill />
        </View>
        <SuperAdminSectionPills active="venues" />
        <View className="flex-row" style={{ marginTop: 10 }}>
          <BrandHeaderPill active icon="add" label="New Venue" onPress={() => navigation.navigate("CreateVenue")} />
        </View>
        <View style={{ marginTop: 12 }}>
        <SearchField containerStyle={brandHeaderSearchStyle} value={search} onChangeText={setSearch} prefix="Search by " variants={["venue name"]} />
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
              <Ionicons name="business-outline" size={32} color={colors.border} />
              <Text className="text-muted text-sm text-center mt-2">No venues found.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => navigation.navigate("AdminDashboard", { venueId: item.id })}
              className="flex-row items-center border border-border rounded-2xl p-4"
            >
              <View className="flex-1 mr-3">
                <View className="flex-row items-center" style={{ gap: 8 }}>
                  <Text className="text-ink font-semibold text-sm" numberOfLines={1}>
                    {item.name}
                  </Text>
                  {!item.isactive && (
                    <View className="bg-gray-100 px-2 py-0.5 rounded-full">
                      <Text className="text-muted text-xs font-medium">Closed</Text>
                    </View>
                  )}
                </View>
                <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
                  {item.city ?? "City not set"}
                </Text>
                <Text className="text-xs mt-1" style={{ color: item.profiles ? colors.primaryDark : colors.warning }}>
                  {item.profiles ? `Admin: ${item.profiles.full_name ?? item.profiles.email}` : "No admin assigned"}
                </Text>
              </View>
              <Pressable
                onPress={() =>
                  navigation.navigate("AssignAdmin", {
                    venueId: item.id,
                    venueName: item.name,
                    currentAdminEmail: item.profiles?.email ?? null,
                  })
                }
                hitSlop={8}
                className="mr-2"
              >
                <Ionicons name="person-add-outline" size={20} color={colors.primary} />
              </Pressable>
              <Pressable onPress={() => handleDelete(item.id, item.name)} hitSlop={8} className="mr-2">
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </Pressable>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
