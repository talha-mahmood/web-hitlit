import { BrandLabel, BrandInputBox } from "../../components/BrandForm";
import { useState, type ReactNode } from "react";
import { useSportFilterStore } from "../../store/sportFilterStore";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, Pressable, ScrollView, TextInput, Alert, ActivityIndicator, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useCreateSquad } from "../../hooks/useSquads";
import { useSports } from "../../hooks/useSports";
import { useAuthStore } from "../../store/authStore";
import { colors, primaryButtonShadow } from "../../constants/theme";
import type { SquadsStackParamList } from "../../navigation/SquadsStackNavigator";
import { getSportIcon } from "../../lib/sportIcons";
import type { ImagePickerAsset } from "expo-image-picker";
import CreateImagePickerCard, { uploadCreatedImage } from "../../components/CreateImagePickerCard";
import { BrandSquadTile } from "../../components/BrandSportVisual";
import { supabase } from "../../lib/supabase";
import { useQueryClient } from "@tanstack/react-query";
import LocationMapPicker from "../../components/LocationMapPicker";
import CalendarPickerModal from "../../components/CalendarPickerModal";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter, NAME_MAX_LENGTH, TITLE_MAX_LENGTH } from "../../lib/nameValidation";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { reverseGeocodeViaNominatim } from "../../lib/locationPicker";
import { addMinutesWithOverflow, addDays } from "../../lib/gameFormHelpers";
import type { SquadGroupType } from "../../lib/api/squads";
import type { AddTeamParams } from "../../navigation/addTeamTypes";
import PaymentDetailsField, { EntryFeeField } from "../../components/PaymentDetailsField";
import { EMPTY_PAYMENT_DETAILS, savePaymentDetailsAfterCreate, type PaymentDetailsInput } from "../../lib/api/paymentReceipts";

// This screen is registered identically in the Squads/Community/Home/Games
// stacks (same pattern as PlayerProfile etc.) — typed against
// SquadsStackParamList like the others, with "AddTeam" intersected in since
// only the Games/Community/Home stacks actually have that route (reached
// only via the returnTo branch below, never from the plain Squads tab).
type Route = RouteProp<SquadsStackParamList, "CreateSquad">;
type Nav = NativeStackNavigationProp<SquadsStackParamList & { AddTeam: AddTeamParams }, "CreateSquad">;

// Same compact, single-screen, underlined-field style Create Tournament/
// Create Game use — duplicated here rather than shared, to keep those
// already-stable popups completely untouched.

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

function CompactChip({
  icon,
  iconSet,
  label,
  selected,
  onPress,
}: {
  icon: string;
  iconSet: "ion" | "mci";
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center rounded-xl px-3.5 py-2.5"
      style={{
        gap: 6,
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primaryLight : colors.surface,
      }}
    >
      {iconSet === "ion" ? (
        <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={14} color={selected ? colors.primaryDark : colors.muted} />
      ) : (
        <MaterialCommunityIcons name={icon as keyof typeof MaterialCommunityIcons.glyphMap} size={14} color={selected ? colors.primaryDark : colors.muted} />
      )}
      <Text className="text-sm font-semibold" style={{ color: selected ? colors.primaryDark : colors.ink }} numberOfLines={1}>
        {label}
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

export default function CreateSquadScreen() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const createSquad = useCreateSquad();
  const queryClient = useQueryClient();
  const { data: sports } = useSports();

  const [groupType, setGroupType] = useState<SquadGroupType>(params?.presetType ?? "team");
  const lockType = !!params?.lockType;
  // Reached from the "Explore Training Camps" screen's Create button — the
  // Squad Type field is dropped entirely (not just locked to a badge, like
  // the "team" lock from AddTeamScreen keeps) since there's nothing to show
  // once it's the only reason this flow exists, and every other label reads
  // "Training Camp" instead of "Squad" to match.
  const isTrainingCampLocked = lockType && groupType === "training_camp";
  // Teams and training camps must have a banner (cover) image; clubs may skip it.
  const coverRequired = groupType === "team" || groupType === "training_camp";
  // "Squad" never appears to the user — a group is always either a Team or
  // a Club (or a Training Camp, locked from elsewhere).
  const noun = isTrainingCampLocked ? "Training Camp" : groupType === "club" ? "Club" : "Team";
  const [sportId, setSportId] = useState<string | null>(params?.presetSportId ?? useSportFilterStore.getState().sportId);
  const lockSport = !!params?.lockSport;
  // Clubs can be for a sport the app doesn't list (MMA, boxing, kabaddi…) —
  // "Other" lets the creator type it in instead of picking a sport chip.
  const [useCustomSport, setUseCustomSport] = useState(false);
  const [customSport, setCustomSport] = useState("");
  const customSportActive = groupType === "club" && !lockSport && useCustomSport;
  const [name, setName] = useState("");
  const [trainingCampType, setTrainingCampType] = useState("");
  const [location, setLocation] = useState<string | null>(null);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [confirmingLocation, setConfirmingLocation] = useState(false);
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState<string | null>(null);
  const [startDatePickerVisible, setStartDatePickerVisible] = useState(false);
  const [endDatePickerVisible, setEndDatePickerVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsInput>(EMPTY_PAYMENT_DETAILS);
  const [imageAsset, setImageAsset] = useState<ImagePickerAsset | null>(null);

  const selectedSportName = sports?.find((s) => s.id === sportId)?.name ?? null;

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
      Alert.alert("Invalid Name", `${noun} name must be ${NAME_REQUIREMENT_HINT}.`);
      return;
    }
    if (customSportActive && !customSport.trim()) {
      Alert.alert("Missing Info", "Please enter the sport.");
      return;
    }
    if (!isTrainingCampLocked && !customSportActive && !sportId) {
      Alert.alert("Missing Info", "Please select a sport.");
      return;
    }
    if (isTrainingCampLocked && !trainingCampType.trim()) {
      Alert.alert("Missing Info", "Please enter the training camp type.");
      return;
    }
    if (isTrainingCampLocked && !endDate) {
      Alert.alert("Missing Info", "Please select an end date.");
      return;
    }
    if (!location?.trim()) {
      Alert.alert("Missing Info", `Please set the location of your ${noun.toLowerCase()}.`);
      return;
    }
    if (coverRequired && !imageAsset) {
      Alert.alert("Missing Info", `Please upload a banner image for your ${noun.toLowerCase()}.`);
      return;
    }

    setSubmitting(true);

    // Daily timing isn't collected in this simplified form — default to a
    // 2-hour single-day window, or (when an End Date was actually chosen)
    // the same multi-day convention Create Tournament uses: the final day
    // closes at 23:59:59 rather than a fixed hour. dailyHours stays null
    // either way until the host deliberately sets a real time via "Select
    // Time" on the camp's own page. Team/club squads have no schedule at
    // all, so none of this applies to them.
    const defaultStartTime = "09:00";
    const isMultiDay = isTrainingCampLocked && !!endDate && endDate !== startDate;
    const singleDayEnd = isTrainingCampLocked && !isMultiDay ? addMinutesWithOverflow(defaultStartTime, 120) : null;
    const endDateValue = !isTrainingCampLocked
      ? null
      : isMultiDay
        ? endDate
        : singleDayEnd!.daysOverflow > 0
          ? addDays(startDate, singleDayEnd!.daysOverflow)
          : null;
    const endTimeValue = !isTrainingCampLocked ? null : isMultiDay ? "23:59:59" : `${singleDayEnd!.time}:00`;

    let navigatedAway = false;
    try {
      const squad = await createSquad.mutateAsync({
        ownerId: userId,
        name: capitalizeFirstLetter(name),
        sportId: customSportActive ? null : sportId,
        customSportName: customSportActive ? capitalizeFirstLetter(customSport.trim()) : null,
        // Dropped from this simplified form — "Select Level"/"Select
        // Gender" become tappable placeholders on the squad's own page
        // instead, same pattern Create Tournament's "Select Level"/"Select
        // Gender" pills use.
        skillLevel: null,
        location: location?.trim() ?? "",
        description: "",
        gender: "mixed",
        groupType,
        startDate: isTrainingCampLocked ? startDate : null,
        endDate: endDateValue,
        startTime: isTrainingCampLocked ? `${defaultStartTime}:00` : null,
        endTime: endTimeValue,
        dailyHours: null,
        trainingCampType: isTrainingCampLocked ? trainingCampType.trim() : null,
      });
      // A custom image (optional) uploads once the group exists — the
      // squad-icons bucket checks ownership via this row. Without one,
      // icon_url stays null and the generated visual shows everywhere.
      // A failed upload doesn't undo the create; the owner can add the
      // image later from Edit.
      if (imageAsset) {
        try {
          const iconUrl = await uploadCreatedImage(imageAsset, "squad-icons", squad.id);
          const { error: iconError } = await supabase.from("squads").update({ cover_url: iconUrl }).eq("id", squad.id);
          if (iconError) throw new Error(iconError.message);
          queryClient.invalidateQueries({ queryKey: ["squads"] });
          queryClient.invalidateQueries({ queryKey: ["myOwnedSquads"] });
          queryClient.invalidateQueries({ queryKey: ["squad", squad.id] });
        } catch (iconErr) {
          Alert.alert("Image not uploaded", getFriendlyErrorMessage(iconErr, `Your ${noun.toLowerCase()} was created, but the cover image couldn't be uploaded.`));
        }
      }
      if (groupType !== "team") {
        await savePaymentDetailsAfterCreate(
          "squad",
          squad.id,
          groupType === "training_camp" ? paymentDetails : { ...paymentDetails, refreshDay: "" },
          noun.toLowerCase()
        );
      }
      if (params?.returnTo) {
        navigation.replace("AddTeam", { ...params.returnTo, squadId: squad.id });
      } else {
        navigation.replace("SquadDetail", { squadId: squad.id });
      }
      navigatedAway = true;
    } catch (err) {
      Alert.alert(
        "Error",
        navigatedAway
          ? getFriendlyErrorMessage(err, `The ${noun.toLowerCase()} was created, but finishing setup failed. You can keep going from its page.`)
          : getFriendlyErrorMessage(err, `Could not create ${noun.toLowerCase()}. Please try again.`)
      );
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
            Create {noun}
          </Text>
        </View>
      </BrandHeader>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ marginBottom: 18 }}>
          <CreateImagePickerCard
            asset={imageAsset}
            onChange={setImageAsset}
            title={name.trim() || `Your ${noun}`}
            preview={<BrandSquadTile id={name.trim() || "new-squad"} sport={customSportActive ? customSport : selectedSportName} size={64} />}
            required={coverRequired}
          />
        </View>
        <FieldLabel label={`${noun} Name`} required />
        <UnderlineRow>
          <TextInput maxLength={TITLE_MAX_LENGTH}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Weekend Warriors"
            placeholderTextColor={colors.muted}
            style={{ color: colors.ink, fontSize: 16, fontWeight: "600", padding: 0 }}
          />
        </UnderlineRow>

        {!isTrainingCampLocked && !lockType && (
          <View style={{ marginTop: 18 }}>
            <FieldLabel label="Group Type" />
            <View className="flex-row" style={{ gap: 8 }}>
              <CompactChip icon="shirt-outline" iconSet="ion" label="Team" selected={groupType === "team"} onPress={() => setGroupType("team")} />
              <CompactChip icon="people-outline" iconSet="ion" label="Club" selected={groupType === "club"} onPress={() => setGroupType("club")} />
            </View>
          </View>
        )}

        {isTrainingCampLocked && (
          <View style={{ marginTop: 18 }}>
            <FieldLabel label="Training Camp Type" required />
            <UnderlineRow>
              <TextInput maxLength={NAME_MAX_LENGTH}
                value={trainingCampType}
                onChangeText={setTrainingCampType}
                placeholder="e.g. Football Academy, Fitness Bootcamp"
                placeholderTextColor={colors.muted}
                style={{ color: colors.ink, fontSize: 16, fontWeight: "600", padding: 0 }}
              />
            </UnderlineRow>
          </View>
        )}

        {!isTrainingCampLocked && (
          <View style={{ marginTop: 18 }}>
            <FieldLabel label="Sport Type" required />
            {lockSport ? (
              <View className="flex-row items-center rounded-xl border border-border bg-surface px-3.5 py-2.5" style={{ gap: 8 }}>
                <Ionicons name="football" size={16} color={colors.primary} />
                <Text className="text-ink font-semibold text-sm">{selectedSportName ?? "Sport"}</Text>
                <Text className="ml-auto text-muted" style={{ fontSize: 11 }}>Fixed</Text>
              </View>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {(sports ?? []).map((s) => {
                  const ic = getSportIcon(s.name);
                  return (
                    <CompactChip
                      key={s.id}
                      icon={ic.icon}
                      iconSet="mci"
                      label={s.name}
                      selected={!customSportActive && sportId === s.id}
                      onPress={() => {
                        setSportId(s.id);
                        setUseCustomSport(false);
                      }}
                    />
                  );
                })}
                {groupType === "club" && (
                  <CompactChip
                    icon="plus-circle-outline"
                    iconSet="mci"
                    label="Other"
                    selected={customSportActive}
                    onPress={() => setUseCustomSport(true)}
                  />
                )}
              </ScrollView>
            )}
            {customSportActive && (
              <View style={{ marginTop: 12 }}>
                <UnderlineRow>
                  <TextInput
                    value={customSport}
                    onChangeText={setCustomSport}
                    placeholder="Enter sport, e.g. MMA, Boxing"
                    placeholderTextColor={colors.muted}
                    maxLength={40}
                    style={{ color: colors.ink, fontSize: 16, fontWeight: "600", padding: 0 }}
                  />
                </UnderlineRow>
              </View>
            )}
          </View>
        )}

        <View style={{ marginTop: 16 }}>
          <FieldLabel label="Location" required />
          <UnderlineRow>
            <TapField value={location} placeholder="Tap to set location" onPress={() => setLocationModalVisible(true)} />
          </UnderlineRow>
        </View>

        {isTrainingCampLocked && (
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
        )}

        {/* Entry fee + payment details: clubs and training camps only, not teams. */}
        {groupType !== "team" && (
          <View style={{ marginTop: 6 }}>
            <EntryFeeField value={paymentDetails} onChange={setPaymentDetails} compact />
            <PaymentDetailsField value={paymentDetails} onChange={setPaymentDetails} compact allowMonthlyRefresh={groupType === "training_camp"} />
          </View>
        )}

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
                Create {noun}
              </Text>
            )}
          </GradientFill>
        </Pressable>
      </ScrollView>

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

      <CalendarPickerModal
        visible={startDatePickerVisible}
        onClose={() => setStartDatePickerVisible(false)}
        value={startDate}
        title="Select Start Date"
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
    </View>
  );
}
