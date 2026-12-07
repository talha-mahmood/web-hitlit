import PullToRefresh from "../../components/PullToRefresh";
import { View, Text, Pressable, FlatList } from "react-native";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle } from "../../components/BrandHeaderParts";
import { brandGroupedRow } from "../../components/BrandForm";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useAuthStore } from "../../store/authStore";
import { useMyVenues } from "../../hooks/useVenuesAdmin";
import { supabase } from "../../lib/supabase";
import { signOutGoogle } from "../../lib/googleAuth";
import { colors } from "../../constants/theme";
import type { VenueEditingParamList } from "../../navigation/adminTypes";
import { signOutWithPushCleanup } from "../../lib/pushNotifications";
import { SkeletonCardRows } from "../../components/Skeleton";

type Nav = NativeStackNavigationProp<VenueEditingParamList & { AdminVenueList: undefined }>;

export default function AdminVenueListScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: venues, isLoading, refetch, isRefetching } = useMyVenues(userId);

  // Deliberately no auto-advance to the dashboard when there's only one
  // venue: this screen is also reached mid-session via the sidebar's "My
  // Venues" item, and auto-replacing back to AdminDashboard made that menu
  // item look like it did nothing (same screen every time) for single-venue
  // admins — worse, since AdminDashboard was reached via replace(), this
  // screen was regenerated as a *new* instance in the stack, so the
  // auto-skip fired every visit, not just the first. Always show the list.
  const signOut = async () => {
    await signOutGoogle();
    signOutWithPushCleanup();
  };
  // Brandbook: title + "Sign out" pill in the header, venues as one
  // grouped card of rows.
  return (
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 18, marginBottom: 20 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandHeaderTitle title="Your Venues" subtitle="Venue admin" />
          <BrandHeaderPill label="Sign out" onPress={signOut} />
        </View>
      </BrandHeader>

      {isLoading ? (
        <View className="px-3.5">
          <SkeletonCardRows />
        </View>
      ) : (
      <FlatList
        data={venues ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 40 }}
        refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
        ListEmptyComponent={
          <View className="items-center" style={{ paddingVertical: 26, paddingHorizontal: 18, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.border }}>
            <View className="items-center justify-center" style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primaryLight, marginBottom: 10 }}>
              <Ionicons name="business-outline" size={24} color={colors.primaryDark} />
            </View>
            <Text className="text-muted text-center" style={{ fontSize: 12 }}>
              No venues assigned to you yet. Contact the app admin.
            </Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <Pressable onPress={() => navigation.navigate("AdminDashboard", { venueId: item.id })} style={brandGroupedRow(index, venues?.length ?? 0)}>
            {item.venue_images[0] ? (
              <Image source={{ uri: item.venue_images[0].image_url }} style={{ width: 36, height: 36, borderRadius: 11 }} />
            ) : (
              <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}>
                <Ionicons name="business-outline" size={17} color={colors.primaryDark} />
              </View>
            )}
            <View className="flex-1">
              <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>{item.name}</Text>
              <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>{item.city ?? "City not set"}</Text>
            </View>
            <Ionicons name="chevron-forward" size={15} color={colors.muted} />
          </Pressable>
        )}
      />
      )}
    </View>
  );
}
