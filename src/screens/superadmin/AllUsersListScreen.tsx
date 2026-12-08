import PullToRefresh from "../../components/PullToRefresh";
import { useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton, brandHeaderSearchStyle } from "../../components/BrandHeaderParts";
import { View, Text, Pressable, FlatList, Alert } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { SkeletonCardRows } from "../../components/Skeleton";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useAllUsers, useSetUserActive } from "../../hooks/useSuperadmin";
import { useUnreadNotificationCount } from "../../hooks/useNotifications";
import { useAuthStore } from "../../store/authStore";
import { colors } from "../../constants/theme";
import type { SuperAdminStackParamList } from "../../navigation/SuperAdminNavigator";
import type { AllUsersListItem } from "../../lib/api/superadmin";
import SearchField from "../../components/SearchField";
import { SuperAdminSectionPills, SuperAdminSignOutPill } from "../../components/SuperAdminSectionSwitcher";
import NotificationBell from "../../components/NotificationBell";
import GradientFill from "../../components/GradientFill";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { useIncrementalList } from "../../hooks/useIncrementalList";
import ListLoadingFooter from "../../components/ListLoadingFooter";
import { PlayerRatingWrap } from "../../components/RatingBadge";

type Nav = NativeStackNavigationProp<SuperAdminStackParamList, "AllUsersList">;

const TYPE_LABEL: Record<string, string> = { user: "Player", owner: "Venue Admin", superadmin: "Superadmin" };

function Avatar({ name, avatar }: { name: string | null; avatar: string | null }) {
  const initials = (name ?? "?").charAt(0).toUpperCase();
  if (avatar) {
    return <Image source={{ uri: avatar }} className="w-11 h-11 rounded-full bg-primary-light" />;
  }
  return (
    <GradientFill className="w-11 h-11 rounded-full items-center justify-center">
      <Text className="text-jazba-white font-bold text-sm">{initials}</Text>
    </GradientFill>
  );
}

// The full user directory — the only way to find and reactivate someone
// after they've been ejected from the Reports screen, since a resolved
// report (and the eject action taken on it) no longer appears there. Every
// user gets the same isactive toggle here regardless of how/why they were
// last ejected.
export default function AllUsersListScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const viewerId = useAuthStore((s) => s.session?.user.id);
  const { data: unreadCount } = useUnreadNotificationCount(viewerId);
  const [search, setSearch] = useState("");
  const { data: users, isLoading, refetch, isRefetching } = useAllUsers(search || undefined);
  const setActive = useSetUserActive();

  const handleEject = (user: AllUsersListItem) => {
    Alert.alert(
      `Eject ${user.full_name ?? "this user"}?`,
      "They'll be immediately signed out and unable to use the app again, until reactivated here.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Eject",
          style: "destructive",
          onPress: () =>
            setActive.mutate(
              { userId: user.id, isActive: false },
              { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not eject user.")) }
            ),
        },
      ]
    );
  };

  const handleReactivate = (user: AllUsersListItem) => {
    Alert.alert(`Reactivate ${user.full_name ?? "this user"}?`, "They'll be able to sign in and use the app again.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reactivate",
        onPress: () =>
          setActive.mutate(
            { userId: user.id, isActive: true },
            { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not reactivate user.")) }
          ),
      },
    ]);
  };

  const listPage = useIncrementalList(users ?? []);

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook superadmin header: caption + title, bell, Sign Out,
          section pills and search. */}
      <BrandHeader style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 11, marginBottom: 20 }}>
        <View className="flex-row items-center" style={{ gap: 8, minHeight: 40 }}>
          <View className="flex-1">
            <Text className="font-bold" style={{ fontSize: 10.5, letterSpacing: 1.5, color: colors.blaze }}>SUPERADMIN</Text>
            <Text numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, color: "#FFFFFF", textTransform: "uppercase" }}>All Users</Text>
          </View>
          <BrandIconButton icon="notifications-outline" accessibilityLabel="Notifications" badge={unreadCount || null} onPress={() => navigation.navigate("AdminNotifications")} />
          <SuperAdminSignOutPill />
        </View>
        <SuperAdminSectionPills active="users" />
        <View style={{ marginTop: 8 }}>
        <SearchField containerStyle={brandHeaderSearchStyle} value={search} onChangeText={setSearch} prefix="Search by " variants={["name", "email", "user code"]} />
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
              <Ionicons name="person-outline" size={32} color={colors.border} />
              <Text className="text-muted text-sm text-center mt-2">No users found.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const isEjected = item.isactive === false;
            return (
              <View className="flex-row items-center bg-surface border border-border rounded-2xl p-4" style={{ gap: 12 }}>
                <PlayerRatingWrap userId={item.id} size={44}><Avatar name={item.full_name} avatar={item.avatar} /></PlayerRatingWrap>
                <View className="flex-1 mr-2">
                  <View className="flex-row items-center" style={{ gap: 6 }}>
                    <Text className="text-ink font-semibold text-sm flex-1" numberOfLines={1}>
                      {item.full_name ?? "Unnamed"}
                    </Text>
                    {isEjected && (
                      <View className="rounded-[10px] px-2 py-0.5" style={{ backgroundColor: colors.dangerLight }}>
                        <Text className="" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase", color: colors.danger }}>
                          Ejected
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
                    {item.email ?? item.phone ?? "No contact info"}
                  </Text>
                  <Text className="text-xs mt-1" style={{ color: colors.primaryDark }} numberOfLines={1}>
                    {TYPE_LABEL[item.type] ?? item.type} · {item.user_code}
                  </Text>
                </View>
                {item.type === "superadmin" ? null : isEjected ? (
                  <Pressable
                    onPress={() => handleReactivate(item)}
                    className="rounded-lg px-3 py-2"
                    style={{ backgroundColor: colors.primaryLight }}
                  >
                    <Text className="text-xs font-semibold" style={{ color: colors.primaryDark }}>
                      Reactivate
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable onPress={() => handleEject(item)} hitSlop={8}>
                    <Ionicons name="person-remove-outline" size={20} color={colors.danger} />
                  </Pressable>
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}
