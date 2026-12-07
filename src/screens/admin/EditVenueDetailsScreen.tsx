import { useEffect, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useAdminVenueDetail, useUpdateVenue } from "../../hooks/useVenuesAdmin";
import { colors } from "../../constants/theme";
import type { VenueEditingParamList } from "../../navigation/adminTypes";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import VenueFormFields, { buildVenuePayload, emptyVenueForm, type VenueFormState } from "../../components/VenueFormFields";

type Route = RouteProp<VenueEditingParamList, "EditVenueDetails">;
type Nav = NativeStackNavigationProp<VenueEditingParamList, "EditVenueDetails">;

export default function EditVenueDetailsScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { data: venue, isLoading } = useAdminVenueDetail(params.venueId);
  const updateVenue = useUpdateVenue(params.venueId);

  const [form, setForm] = useState<VenueFormState>(emptyVenueForm);
  const [savingLocation, setSavingLocation] = useState(false);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (venue && !initialized) {
      setForm({
        name: venue.name ?? "",
        description: venue.description ?? "",
        address: venue.address ?? "",
        city: venue.city ?? "",
        mapsLink: venue.maps_link ?? "",
        startTime: venue.start_time?.slice(0, 5) ?? "",
        endTime: venue.end_time?.slice(0, 5) ?? "",
        contactPhone: venue.contact_phone ?? "",
        whatsappNumber: venue.whatsapp_number ?? "",
        rating: venue.rating > 0 ? String(venue.rating) : "",
        rulesAndPolicies: venue.rules_and_policies ?? "",
        amenities: venue.amenities ?? [],
        isactive: venue.isactive,
      });
      setInitialized(true);
    }
  }, [venue, initialized]);

  const handleSave = async () => {
    setSavingLocation(true);
    const payload = await buildVenuePayload(form);
    setSavingLocation(false);
    if (!payload) return;
    updateVenue.mutate(payload, {
      onSuccess: () => navigation.goBack(),
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save venue.")),
    });
  };

  if (isLoading || !initialized) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-100">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView className="flex-1 bg-gray-100" behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <BrandHeader className="flex-row items-center px-4 pb-4" style={{ paddingTop: insets.top + 16 }}>
        <BrandIconButton onPress={() => navigation.goBack()} />
        <Text className="text-ink flex-1 font-black" style={{ fontSize: 23 }}>Edit Venue</Text>
        <BrandHeaderPill active label="Save" onPress={updateVenue.isPending || savingLocation ? undefined : handleSave} />
      </BrandHeader>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 20, paddingBottom: 260 }} keyboardShouldPersistTaps="handled">
        <VenueFormFields value={form} onChange={setForm} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
