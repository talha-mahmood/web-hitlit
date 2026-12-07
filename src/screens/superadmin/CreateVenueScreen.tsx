import { useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandIconButton } from "../../components/BrandHeaderParts";
import { Text, ScrollView, KeyboardAvoidingView, Platform, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCreateVenue } from "../../hooks/useSuperadmin";
import type { SuperAdminStackParamList } from "../../navigation/SuperAdminNavigator";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import VenueFormFields, { buildVenuePayload, emptyVenueForm, type VenueFormState } from "../../components/VenueFormFields";

type Nav = NativeStackNavigationProp<SuperAdminStackParamList, "CreateVenue">;

// Same fields as Edit Venue (one shared form), so a venue can be fully set up
// — amenities included — right when it's created.
export default function CreateVenueScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const createVenue = useCreateVenue();
  const [form, setForm] = useState<VenueFormState>(emptyVenueForm);
  const [preparing, setPreparing] = useState(false);

  const handleCreate = async () => {
    if (!form.startTime || !form.endTime) {
      Alert.alert("Invalid Time", "Operating hours must be in HH:MM format, e.g. 06:00.");
      return;
    }
    setPreparing(true);
    const p = await buildVenuePayload(form);
    setPreparing(false);
    if (!p) return;

    createVenue.mutate(
      {
        name: p.name,
        description: p.description ?? "",
        address: p.address ?? "",
        city: p.city ?? "",
        startTime: p.start_time ?? form.startTime,
        endTime: p.end_time ?? form.endTime,
        latitude: p.latitude,
        longitude: p.longitude,
        isactive: p.isactive,
        extra: {
          maps_link: p.maps_link,
          contact_phone: p.contact_phone,
          whatsapp_number: p.whatsapp_number,
          rating: p.rating,
          rules_and_policies: p.rules_and_policies,
          amenities: p.amenities,
        },
      },
      {
        onSuccess: (venue) => {
          navigation.replace("AssignAdmin", { venueId: venue.id, venueName: venue.name, currentAdminEmail: null });
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not create venue.")),
      }
    );
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-gray-100" behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <BrandHeader className="flex-row items-center px-4 pb-4" style={{ paddingTop: insets.top + 16 }}>
        <BrandIconButton onPress={() => navigation.goBack()} />
        <Text className="text-ink flex-1 font-black" style={{ fontSize: 23 }}>Create Venue</Text>
        <BrandHeaderPill active label="Create" onPress={createVenue.isPending || preparing ? undefined : handleCreate} />
      </BrandHeader>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 20, paddingBottom: 260 }} keyboardShouldPersistTaps="handled">
        <VenueFormFields value={form} onChange={setForm} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
