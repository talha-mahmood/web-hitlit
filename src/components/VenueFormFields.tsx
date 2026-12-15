import { View, Text, Pressable, Switch, Alert } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors } from "../constants/theme";
import FieldInput from "./FieldInput";
import { AMENITY_OPTIONS } from "../lib/amenities";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter } from "../lib/nameValidation";
import { extractCoordsFromGoogleMapsLink } from "../lib/googleMapsLink";

// Every field of a venue's details — the one form behind Edit Venue, the
// superadmin's Create Venue, and a venue owner's sign-up request — so all
// three always offer exactly the same fields (amenities included; they're
// set once for the whole venue, not per court).

export type VenueFormState = {
  name: string;
  description: string;
  address: string;
  city: string;
  mapsLink: string;
  startTime: string;
  endTime: string;
  contactPhone: string;
  whatsappNumber: string;
  rating: string;
  rulesAndPolicies: string;
  amenities: string[];
  isactive: boolean;
};

export function emptyVenueForm(): VenueFormState {
  return {
    name: "",
    description: "",
    address: "",
    city: "",
    mapsLink: "",
    startTime: "06:00",
    endTime: "23:00",
    contactPhone: "",
    whatsappNumber: "",
    rating: "",
    rulesAndPolicies: "",
    amenities: [],
    isactive: true,
  };
}

export type VenueFormPayload = {
  name: string;
  description: string | null;
  address: string | null;
  city: string | null;
  maps_link: string | null;
  latitude: number | null;
  longitude: number | null;
  start_time: string | null;
  end_time: string | null;
  contact_phone: string | null;
  whatsapp_number: string | null;
  rating: number;
  rules_and_policies: string | null;
  amenities: string[];
  isactive: boolean;
};

// Address/City are plain descriptive text — the venue's actual Google Maps
// link belongs in the dedicated field, not pasted in there by mistake.
function looksLikeLink(value: string): boolean {
  return /https?:\/\/|www\.|\.(com|net|org|gl|co|io|ly|me|app|pk)\b/i.test(value);
}

// Validates the form (alerting on the first problem) and resolves the Google
// Maps link to coordinates. null = invalid, nothing to save.
// requireContact: a venue owner's sign-up request also needs the address,
// city and a contact number so the superadmin can verify the venue.
export async function buildVenuePayload(form: VenueFormState, opts: { requireContact?: boolean } = {}): Promise<VenueFormPayload | null> {
  if (!isValidName(form.name)) {
    Alert.alert("Invalid Name", `Venue name must be ${NAME_REQUIREMENT_HINT}.`);
    return null;
  }
  if (opts.requireContact) {
    if (!form.address.trim()) {
      Alert.alert("Address Required", "Please enter your venue's address.");
      return null;
    }
    if (!form.city.trim()) {
      Alert.alert("City Required", "Please enter your venue's city.");
      return null;
    }
    if (form.contactPhone.replace(/\D/g, "").length < 7) {
      Alert.alert("Contact Phone Required", "Please enter a valid contact phone number.");
      return null;
    }
  }
  if (looksLikeLink(form.address)) {
    Alert.alert("Invalid Address", "Address can't contain a link. Paste the Google Maps link in the field below instead.");
    return null;
  }
  if (looksLikeLink(form.city)) {
    Alert.alert("Invalid City", "City can't contain a link. Paste the Google Maps link in the field below instead.");
    return null;
  }
  if (form.startTime && !/^\d{2}:\d{2}$/.test(form.startTime)) {
    Alert.alert("Invalid Time", "Start time must be in HH:MM format, e.g. 06:00.");
    return null;
  }
  if (form.endTime && !/^\d{2}:\d{2}$/.test(form.endTime)) {
    Alert.alert("Invalid Time", "End time must be in HH:MM format, e.g. 23:00.");
    return null;
  }
  const trimmedRating = form.rating.trim();
  const ratingValue = trimmedRating ? Number(trimmedRating) : 0;
  if (trimmedRating && (Number.isNaN(ratingValue) || ratingValue < 0 || ratingValue > 5)) {
    Alert.alert("Invalid Rating", "Rating must be a number between 0 and 5, e.g. 4.5.");
    return null;
  }
  const trimmedLink = form.mapsLink.trim();
  let coords: { lat: number; lng: number } | null = null;
  if (trimmedLink) {
    coords = await extractCoordsFromGoogleMapsLink(trimmedLink);
    if (!coords) {
      Alert.alert(
        "Couldn't Read That Link",
        "No location could be found in this Google Maps link. Open the pin in Google Maps, use Share, and paste that link here."
      );
      return null;
    }
  }
  return {
    name: capitalizeFirstLetter(form.name),
    description: form.description.trim() || null,
    address: form.address.trim() || null,
    city: form.city.trim() || null,
    maps_link: trimmedLink || null,
    latitude: coords?.lat ?? null,
    longitude: coords?.lng ?? null,
    start_time: form.startTime || null,
    end_time: form.endTime || null,
    contact_phone: form.contactPhone.trim() || null,
    whatsapp_number: form.whatsappNumber.trim() || null,
    rating: ratingValue,
    rules_and_policies: form.rulesAndPolicies.trim() || null,
    amenities: form.amenities,
    isactive: form.isactive,
  };
}

function Label({ children }: { children: string }) {
  return <Text className="text-muted text-xs font-semibold mb-1.5">{children}</Text>;
}

export default function VenueFormFields({
  value,
  onChange,
  showRating = true,
  showActive = true,
  requireContact = false,
}: {
  value: VenueFormState;
  onChange: (next: VenueFormState) => void;
  showRating?: boolean;
  showActive?: boolean;
  // Marks Address / City / Contact Phone as required (venue owner request).
  requireContact?: boolean;
}) {
  const req = requireContact ? " *" : "";
  const set = <K extends keyof VenueFormState>(key: K, v: VenueFormState[K]) => onChange({ ...value, [key]: v });
  const toggleAmenity = (label: string) =>
    set("amenities", value.amenities.includes(label) ? value.amenities.filter((a) => a !== label) : [...value.amenities, label]);

  return (
    <>
      <Label>Venue Name *</Label>
      <FieldInput value={value.name} onChangeText={(v) => set("name", v)} placeholder="e.g. Elite Sports Arena" containerStyle={{ marginBottom: 16 }} maxLength={80} />

      <Label>Description</Label>
      <FieldInput
        value={value.description}
        onChangeText={(v) => set("description", v)}
        placeholder="Describe your venue..."
        multiline
        numberOfLines={3}
        maxLength={500}
        style={{ height: 88, textAlignVertical: "top" }}
        containerStyle={{ marginBottom: 16 }}
      />

      <Label>{`Address${req}`}</Label>
      <FieldInput value={value.address} onChangeText={(v) => set("address", v)} placeholder="Street address" containerStyle={{ marginBottom: 16 }} maxLength={200} />

      <Label>{`City${req}`}</Label>
      <FieldInput value={value.city} onChangeText={(v) => set("city", v)} placeholder="e.g. Karachi" containerStyle={{ marginBottom: 16 }} maxLength={60} />

      <Label>Google Maps Link</Label>
      <Text className="text-muted text-[11px] mb-2">
        Open this venue's pin in Google Maps, tap Share, and paste the link here. Shown to customers so they can open it
        directly, and also sets where this venue shows up in "Venues near you" distance sorting.
      </Text>
      <FieldInput
        value={value.mapsLink}
        onChangeText={(v) => set("mapsLink", v)}
        placeholder="https://maps.google.com/..."
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        containerStyle={{ marginBottom: 16 }}
      />

      <View className="flex-row" style={{ gap: 12 }}>
        <View className="flex-1">
          <Label>Opens (HH:MM)</Label>
          <FieldInput value={value.startTime} onChangeText={(v) => set("startTime", v)} placeholder="06:00" containerStyle={{ marginBottom: 16 }} maxLength={5} keyboardType="numbers-and-punctuation" />
        </View>
        <View className="flex-1">
          <Label>Closes (HH:MM)</Label>
          <FieldInput value={value.endTime} onChangeText={(v) => set("endTime", v)} placeholder="23:00" containerStyle={{ marginBottom: 16 }} maxLength={5} keyboardType="numbers-and-punctuation" />
        </View>
      </View>

      <Label>{`Contact Phone${req}`}</Label>
      <FieldInput value={value.contactPhone} onChangeText={(v) => set("contactPhone", v)} placeholder="e.g. 03001234567" keyboardType="phone-pad" containerStyle={{ marginBottom: 16 }} maxLength={20} />

      <Label>WhatsApp Number</Label>
      <FieldInput value={value.whatsappNumber} onChangeText={(v) => set("whatsappNumber", v)} placeholder="e.g. 03001234567" keyboardType="phone-pad" containerStyle={{ marginBottom: 16 }} maxLength={20} />

      {showRating ? (
        <>
          <Label>Rating (optional)</Label>
          <Text className="text-muted text-[11px] mb-2">A number from 0 to 5, e.g. 4.5. Shown to customers on this venue's page.</Text>
          <FieldInput
            value={value.rating}
            onChangeText={(v) => set("rating", v.replace(/[^\d.]/g, ""))}
            placeholder="e.g. 4.5"
            keyboardType="decimal-pad"
            containerStyle={{ marginBottom: 16 }}
            maxLength={3}
          />
        </>
      ) : null}

      <Label>Amenities (optional)</Label>
      <View className="flex-row flex-wrap mb-4" style={{ gap: 10 }}>
        {AMENITY_OPTIONS.map(({ label, icon }) => {
          const selected = value.amenities.includes(label);
          return (
            <Pressable
              key={label}
              onPress={() => toggleAmenity(label)}
              className="flex-row items-center rounded-xl px-3 py-2.5"
              style={{
                width: "47%",
                gap: 8,
                borderWidth: 1.5,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected ? colors.primaryLight : colors.surface,
              }}
            >
              <MaterialCommunityIcons name={icon} size={20} color={selected ? colors.primary : colors.muted} />
              <Text className="text-sm flex-1" style={{ color: selected ? colors.primary : colors.ink, fontWeight: selected ? "700" : "500" }} numberOfLines={1}>
                {label}
              </Text>
              {selected && <Ionicons name="checkmark-circle" size={16} color={colors.primary} />}
            </Pressable>
          );
        })}
      </View>

      <Label>Rules & Policies</Label>
      <FieldInput
        value={value.rulesAndPolicies}
        onChangeText={(v) => set("rulesAndPolicies", v)}
        placeholder="e.g. Cancellations must be made 2 hours in advance. Proper sports shoes required."
        multiline
        numberOfLines={4}
        maxLength={1000}
        style={{ height: 100, textAlignVertical: "top" }}
        containerStyle={{ marginBottom: 16 }}
      />

      {showActive ? (
        <View className="flex-row items-center justify-between border border-border rounded-xl px-4 py-3">
          <View className="flex-1 mr-3">
            <Text className="text-ink font-medium">Open for bookings</Text>
            <Text className="text-muted text-xs mt-0.5">Turn off to temporarily hide this venue from customers.</Text>
          </View>
          <Switch value={value.isactive} onValueChange={(v) => set("isactive", v)} trackColor={{ true: colors.primary, false: colors.border }} />
        </View>
      ) : null}
    </>
  );
}
