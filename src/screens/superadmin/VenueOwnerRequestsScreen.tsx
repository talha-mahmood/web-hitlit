import PullToRefresh from "../../components/PullToRefresh";
import { useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, FlatList, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { SkeletonCardRows } from "../../components/Skeleton";
import { SuperAdminSectionPills, SuperAdminSignOutPill } from "../../components/SuperAdminSectionSwitcher";
import { BrandPill } from "../../components/HomeWideCards";
import Bouncy from "../../components/Bouncy";
import { useUnreadNotificationCount } from "../../hooks/useNotifications";
import { useAuthStore } from "../../store/authStore";
import { colors, cardShadow } from "../../constants/theme";
import { fetchVenueOwnerRequests } from "../../lib/api/venueOwnerRequests";
import type { SuperAdminStackParamList } from "../../navigation/SuperAdminNavigator";

type Nav = NativeStackNavigationProp<SuperAdminStackParamList, "VenueOwnerRequests">;
type Status = "pending" | "approved" | "rejected";
const STATUS_TABS: { key: Status; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

// "Requested Venue Owners" — venues sent from Login as Venue Owner, waiting
// for (or already given) a superadmin decision.
export default function VenueOwnerRequestsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const viewerId = useAuthStore((s) => s.session?.user.id);
  const { data: unreadCount } = useUnreadNotificationCount(viewerId);
  const [status, setStatus] = useState<Status>("pending");
  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["venueOwnerRequests", status],
    queryFn: () => fetchVenueOwnerRequests(status),
  });

  return (
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 16, marginBottom: 14 }}>
        <View className="flex-row items-center" style={{ gap: 8, minHeight: 40 }}>
          <View className="flex-1">
            <Text className="font-bold" style={{ fontSize: 10.5, letterSpacing: 1.5, color: colors.blaze }}>SUPERADMIN</Text>
            <Text numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, color: "#FFFFFF", textTransform: "uppercase" }}>Requested Venue Owners</Text>
          </View>
          <BrandIconButton icon="notifications-outline" accessibilityLabel="Notifications" badge={unreadCount || null} onPress={() => navigation.navigate("AdminNotifications")} />
          <SuperAdminSignOutPill />
        </View>
        <SuperAdminSectionPills active="ownerRequests" />
      </BrandHeader>

      <View className="flex-row" style={{ paddingHorizontal: 14, gap: 8, marginBottom: 12 }}>
        {STATUS_TABS.map((t) => (
          <Pressable key={t.key} onPress={() => setStatus(t.key)}>
            <BrandPill label={t.label} kind={status === t.key ? "pri" : "line"} />
          </Pressable>
        ))}
      </View>

      {isLoading ? (
        <View className="px-3.5"><SkeletonCardRows /></View>
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 40, gap: 10 }}
          refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
          ListEmptyComponent={
            <View className="items-center py-12">
              <Ionicons name="business-outline" size={32} color={colors.muted} />
              <Text className="text-muted text-sm mt-2">No {status} requests</Text>
            </View>
          }
          renderItem={({ item }) => (
            <Bouncy onPress={() => navigation.navigate("VenueOwnerRequestDetail", { requestId: item.id })} scaleTo={0.98} style={{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 16 }}>
              <View className="bg-surface border border-border flex-row items-center" style={{ borderRadius: 16, padding: 14, gap: 12 }}>
                <View className="items-center justify-center" style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: colors.primaryLight }}>
                  <Ionicons name="business" size={22} color={colors.primaryDark} />
                </View>
                <View className="flex-1" style={{ minWidth: 0 }}>
                  <Text className="text-ink font-black" style={{ fontSize: 16 }} numberOfLines={1}>{item.name}</Text>
                  <Text className="text-muted" style={{ fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                    {[item.profiles?.full_name, item.profiles?.email].filter(Boolean).join(" · ") || "Unknown applicant"}
                  </Text>
                  <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
                    {[item.city, new Date(item.created_at).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })].filter(Boolean).join(" · ")}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </View>
            </Bouncy>
          )}
        />
      )}
    </View>
  );
}
