import { BrandLabel, BrandInputBox } from "../../components/BrandForm";
import { useState, type ReactNode } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, Pressable, ScrollView, TextInput, Alert, ActivityIndicator, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useCreateEvent } from "../../hooks/useEvents";
import { useAuthStore } from "../../store/authStore";
import { colors, primaryButtonShadow } from "../../constants/theme";
import type { CommunityStackParamList } from "../../navigation/CommunityStackNavigator";
import LocationMapPicker from "../../components/LocationMapPicker";
import CalendarPickerModal from "../../components/CalendarPickerModal";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter, NAME_MAX_LENGTH, TITLE_MAX_LENGTH } from "../../lib/nameValidation";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import type { ImagePickerAsset } from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import CreateImagePickerCard, { uploadCreatedImage } from "../../components/CreateImagePickerCard";
import { BrandGameTile } from "../../components/BrandSportVisual";
import { supabase } from "../../lib/supabase";
import { reverseGeocodeViaNominatim } from "../../lib/locationPicker";
import { addMinutesWithOverflow, addDays } from "../../lib/gameFormHelpers";
import PaymentDetailsField, { EntryFeeField } from "../../components/PaymentDetailsField";
import { EMPTY_PAYMENT_DETAILS, savePaymentDetailsAfterCreate, type PaymentDetailsInput } from "../../lib/api/paymentReceipts";

type Nav = NativeStackNavigationProp<CommunityStackParamList, "HostEvent">;

// Same compact, single-screen, underlined-field style Create Tournament/
// Create Game/Create Squad use — duplicated here rather than shared, to
// keep those already-stable popups completely untouched.

function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  // Same boxed-form label as Create Game / Create Tournament (BrandForm kit).
  return <BrandLabel required={required}>{label}</BrandLabel>;
}

function UnderlineRow({ children }: { children: ReactNode }) {
  // Rounded input box, matching the rest of the app's forms.
  return <BrandInputBox>{children}</BrandInputBox>;
}

function TapField({ value, placeholder, onPress }: { value: string | null; placeholder: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      <Text style={{ color: value ? colors.ink : colors.muted, fontSize: 16, fontWeight: value ? "600" : "400" }} numberOfLines={1}>
        {value ?? placeholder}
      </Text>
    </Pressable>
  );
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function formatDateDisplay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function HostEventScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const createEvent = useCreateEvent();
  const queryClient = useQueryClient();
  const [imageAsset, setImageAsset] = useState<ImagePickerAsset | null>(null);

  const [name, setName] = useState("");
  const [eventType, setEventType] = useState("");
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState<string | null>(null);
  const [startDatePickerVisible, setStartDatePickerVisible] = useState(false);
  const [endDatePickerVisible, setEndDatePickerVisible] = useState(false);
  const [location, setLocation] = useState<string | null>(null);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [confirmingLocation, setConfirmingLocation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsInput>(EMPTY_PAYMENT_DETAILS);

  const handleConfirmMapLocation = async (lat: number, lng: number) => {
    setConfirmingLocation(true);
    try {
      const label = await reverseGeocodeViaNominatim(lat, lng);
      setLocation(label);
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, "Could not look up an address for this location."));
    } finally {
      setConfirmingLocation(false);
    }
  };

  const handleCreate = async () => {
    if (!userId) return;
    if (!isValidName(name)) {
      Alert.alert("Invalid Name", `Event name must be ${NAME_REQUIREMENT_HINT}.`);
      return;
    }
    if (!eventType.trim()) {
      Alert.alert("Missing Info", "Please enter the event type.");
      return;
    }
    if (!endDate) {
      Alert.alert("Missing Info", "Please select an end date.");
      return;
    }

    setSubmitting(true);

    // Daily timing isn't collected in this simplified form — default to a
    // 2-hour single-day window, or (when an End Date was actually chosen)
    // the same multi-day convention Create Tournament uses: the final day
    // closes at 23:59:59 rather than a fixed hour. dailyHours stays null
    // either way until the host deliberately sets a real time via "Select
    // Time" on the event's own page.
    const defaultStartTime = "09:00";
    const isMultiDay = !!endDate && endDate !== startDate;
    const singleDayEnd = !isMultiDay ? addMinutesWithOverflow(defaultStartTime, 120) : null;
    const endDateValue = isMultiDay
      ? endDate
      : singleDayEnd!.daysOverflow > 0
        ? addDays(startDate, singleDayEnd!.daysOverflow)
        : null;
    const endTimeValue = isMultiDay ? "23:59:59" : `${singleDayEnd!.time}:00`;

    const finalName = capitalizeFirstLetter(name);
    try {
      const event = await createEvent.mutateAsync({
        ownerId: userId,
        name: finalName,
        eventType: eventType.trim(),
        location: location?.trim() ?? "",
        description: "",
        gender: "mixed",
        eventDate: startDate,
        startTime: `${defaultStartTime}:00`,
        endDate: endDateValue,
        endTime: endTimeValue,
        dailyHours: null,
      });

      // Optional custom image — uploaded once the event exists (event-icons
      // RLS checks the owner via this row). None picked → icon_url stays
      // null and the generated visual shows. A failed upload doesn't undo
      // the create.
      if (imageAsset) {
        try {
          const iconUrl = await uploadCreatedImage(imageAsset, "event-icons", event.id);
          const { error: iconError } = await supabase.from("events").update({ cover_url: iconUrl }).eq("id", event.id);
          if (iconError) throw new Error(iconError.message);
          queryClient.invalidateQueries({ queryKey: ["events"] });
          queryClient.invalidateQueries({ queryKey: ["event", event.id] });
        } catch (iconErr) {
          Alert.alert("Image not uploaded", getFriendlyErrorMessage(iconErr, "Your event was created, but the cover image couldn't be uploaded."));
        }
      }
      await savePaymentDetailsAfterCreate("event", event.id, paymentDetails, "event");
      navigation.replace("EventDetail", { eventId: event.id });
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, "Could not create event. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <BrandHeader style={{ paddingTop: insets.top, paddingBottom: 6, marginBottom: 12 }}>
        <View className="flex-row items-center px-4 py-3" style={{ gap: 12 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <Text className="flex-1 font-black" style={{ color: colors.ink, fontSize: 23 }}>
            Host Event
          </Text>
        </View>
      </BrandHeader>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ marginBottom: 18 }}>
          <CreateImagePickerCard
            asset={imageAsset}
            onChange={setImageAsset}
            title={name.trim() || "Your Event"}
            preview={<BrandGameTile id={name.trim() || "new-event"} sport={eventType} size={64} />}
          />
        </View>
        <FieldLabel label="Event Name" required />
        <UnderlineRow>
          <TextInput maxLength={TITLE_MAX_LENGTH}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Sunday Sports Fest"
            placeholderTextColor={colors.muted}
            style={{ color: colors.ink, fontSize: 16, fontWeight: "600", padding: 0 }}
          />
        </UnderlineRow>

        <View style={{ marginTop: 16 }}>
          <FieldLabel label="Event Type" required />
          <UnderlineRow>
            <TextInput maxLength={NAME_MAX_LENGTH}
              value={eventType}
              onChangeText={setEventType}
              placeholder="e.g. Cricket Tournament, Fitness Camp"
              placeholderTextColor={colors.muted}
              style={{ color: colors.ink, fontSize: 16, fontWeight: "600", padding: 0 }}
            />
          </UnderlineRow>
        </View>

        <View className="flex-row" style={{ gap: 16, marginTop: 16 }}>
          <View style={{ flex: 1 }}>
            <FieldLabel label="Start Date" />
            <UnderlineRow>
              <TapField value={formatDateDisplay(startDate)} placeholder="Select" onPress={() => setStartDatePickerVisible(true)} />
            </UnderlineRow>
          </View>
          <View style={{ flex: 1 }}>
            <FieldLabel label="End Date" required />
            <UnderlineRow>
              <TapField value={endDate ? formatDateDisplay(endDate) : null} placeholder="Select" onPress={() => setEndDatePickerVisible(true)} />
            </UnderlineRow>
          </View>
        </View>

        <View style={{ marginTop: 16 }}>
          <FieldLabel label="Location" />
          <UnderlineRow>
            <TapField value={location} placeholder="Tap to set location" onPress={() => setLocationModalVisible(true)} />
          </UnderlineRow>
        </View>

        <View style={{ marginTop: 6 }}>
          <EntryFeeField value={paymentDetails} onChange={setPaymentDetails} compact />
          <PaymentDetailsField value={paymentDetails} onChange={setPaymentDetails} compact />
        </View>

        <Pressable
          onPress={handleCreate}
          disabled={submitting}
          style={[{ marginTop: 28 }, primaryButtonShadow]}
        >
          <GradientFill className="items-center justify-center rounded-2xl" style={{ height: 54 }}>
            {submitting ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text className="text-jazba-white font-bold" style={{ fontSize: 16 }}>
                Host Event
              </Text>
            )}
          </GradientFill>
        </Pressable>
      </ScrollView>

      <CalendarPickerModal
        visible={startDatePickerVisible}
        onClose={() => setStartDatePickerVisible(false)}
        value={startDate}
        title="Select Start Date"
        minDateIso={todayIso()}
        onConfirm={(iso) => {
          setStartDate(iso);
          if (endDate && endDate < iso) setEndDate(null);
        }}
      />
      <CalendarPickerModal
        visible={endDatePickerVisible}
        onClose={() => setEndDatePickerVisible(false)}
        value={endDate ?? startDate}
        title="Select End Date"
        minDateIso={startDate}
        onConfirm={(iso) => setEndDate(iso)}
      />

      <Modal visible={locationModalVisible} animationType="fade" transparent onRequestClose={() => setLocationModalVisible(false)}>
        <View className="flex-1 items-center justify-center px-5" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
          <View className="w-full rounded-3xl p-5" style={{ backgroundColor: colors.surface, maxWidth: 420 }}>
            <View className="flex-row items-center justify-between mb-3">
              <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 18 }}>Set Location</Text>
              <Pressable onPress={() => setLocationModalVisible(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <LocationMapPicker onConfirm={handleConfirmMapLocation} confirming={confirmingLocation} selectedLabel={location} />
            <Pressable
              disabled={!location}
              onPress={() => setLocationModalVisible(false)}
              className="items-center justify-center rounded-2xl py-3.5 mt-3"
              style={{ backgroundColor: location ? colors.primary : colors.border }}
            >
              {location ? <SunsetBackdrop radius={16} /> : null}
              <Text className="font-bold text-sm text-jazba-white">Confirm Location</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}
