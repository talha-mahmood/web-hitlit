import { View, Text, Pressable, ScrollView, Alert } from "react-native";
import BrandHeader from "../../components/BrandHeader";
import { BrandGameTile } from "../../components/BrandSportVisual";
import { BrandPill } from "../../components/HomeWideCards";
import { BrandHeaderPill, BrandIconButton } from "../../components/BrandHeaderParts";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useAdminVenueDetail, useDeleteCourt } from "../../hooks/useVenuesAdmin";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import SportIconBadge from "../../components/SportIconBadge";
import type { VenueEditingParamList } from "../../navigation/adminTypes";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import GradientFill from "../../components/GradientFill";
import { SkeletonCardRows } from "../../components/Skeleton";

type Route = RouteProp<VenueEditingParamList, "ManageCourts">;
type Nav = NativeStackNavigationProp<VenueEditingParamList, "ManageCourts">;

export default function ManageCourtsScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { data: venue, isLoading } = useAdminVenueDetail(params.venueId);
  const deleteCourt = useDeleteCourt(params.venueId);

  const courts = venue?.court ?? [];

  const handleDeactivate = (courtId: string, name: string) => {
    Alert.alert("Deactivate Court", `Deactivate "${name}"? It'll be hidden from bookings and slot management.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Deactivate",
        style: "destructive",
        onPress: () =>
          deleteCourt.mutate(courtId, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not deactivate court.")),
          }),
      },
    ]);
  };

  return (
    <View className="flex-1 bg-gray-100">
      <BrandHeader
        className="flex-row items-center px-4 pb-4"
        style={{ paddingTop: insets.top + 16 }}
      >
        <BrandIconButton onPress={() => navigation.goBack()} />
        <Text className="text-ink flex-1 font-black" style={{ fontSize: 23 }}>Courts</Text>
        <BrandHeaderPill active icon="add" label="Add" onPress={() => navigation.navigate("EditCourt", { venueId: params.venueId })} />
      </BrandHeader>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 20, gap: 10, paddingBottom: 60 }}>
        {isLoading ? (
          <SkeletonCardRows />
        ) : courts.length === 0 ? (
          <View className="border border-dashed border-border rounded-2xl p-8 items-center">
            <Ionicons name="grid-outline" size={32} color={colors.border} />
            <Text className="text-muted text-sm text-center mt-2">
              No courts yet. Add one so players can book a time slot.
            </Text>
          </View>
        ) : (
          courts.map((court) => (
            // Brandbook court card: sport tile, condensed name, sport · price,
            // Edit / Photos / Slots pills and a delete icon.
            <Pressable
              key={court.id}
              onPress={() => navigation.navigate("EditCourt", { venueId: params.venueId, courtId: court.id })}
              className="bg-surface border border-border"
              style={{ ...cardShadow, borderRadius: 18, padding: 12 }}
            >
              <View className="flex-row items-center" style={{ gap: 12 }}>
                <BrandGameTile id={court.id} sport={court.sports?.name} size={56} />
                <View className="flex-1">
                  <Text className="text-ink font-black" style={{ fontSize: 16 }} numberOfLines={1}>{court.name}</Text>
                  <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                    {court.sports?.name ?? "Sport not set"} · Rs {court.price_per_hour.toLocaleString()}/hr
                  </Text>
                  {!court.isactive && (
                    <View className="flex-row" style={{ marginTop: 6 }}>
                      <BrandPill label="Inactive" kind="mute" />
                    </View>
                  )}
                </View>
              </View>
              <View className="flex-row items-center" style={{ gap: 6, marginTop: 12 }}>
                <Pressable onPress={() => navigation.navigate("EditCourt", { venueId: params.venueId, courtId: court.id })} hitSlop={6}>
                  <BrandPill label="Edit" kind="soft" />
                </Pressable>
                <Pressable onPress={() => navigation.navigate("ManageCourtImages", { venueId: params.venueId, courtId: court.id, courtName: court.name })} hitSlop={6}>
                  <BrandPill label="Photos" kind="mute" />
                </Pressable>
                <Pressable onPress={() => navigation.navigate("AdminSlots", { venueId: params.venueId, courtId: court.id, courtName: court.name })} hitSlop={6}>
                  <BrandPill label="Slots" kind="mute" />
                </Pressable>
                <View className="flex-1" />
                <Pressable onPress={() => handleDeactivate(court.id, court.name)} hitSlop={8} accessibilityLabel="Deactivate court">
                  <Ionicons name="trash-outline" size={17} color="#F43F5E" />
                </Pressable>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}
