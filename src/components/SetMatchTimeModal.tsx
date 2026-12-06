import { useEffect, useState } from "react";
import { Modal, View, Text, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import { BrandInputBox, BrandLabel } from "./BrandForm";
import LocationChoiceModal from "./LocationChoiceModal";
import SelectTimeRangeModal from "./SelectTimeRangeModal";
import { DAYS, TIME_SLOTS, isTimeSlotPast, formatTime12 } from "../lib/gameFormHelpers";

// Manual per-match scheduling — no automatic conflict-checking against
// venue slot/pitch availability, just "when (and optionally where) did you
// plan to play this one" for the match card to show. Reuses the same
// DAYS/TIME_SLOTS chip data CreateGameScreen's own date/time pickers are
// built from, so this reads as the same picker the host already knows from
// creating the tournament. The venue field uses the same Location picker as
// Create Tournament (one of the app's venues, or a manual map pin) — only
// the picked place's name is kept on the match card; nothing is booked.
export default function SetMatchTimeModal({
  visible,
  onClose,
  initialIso,
  initialVenueName,
  onConfirm,
  submitting,
  sportId,
}: {
  visible: boolean;
  onClose: () => void;
  initialIso: string | null;
  initialVenueName?: string | null;
  onConfirm: (iso: string, venueName: string | null) => void;
  submitting?: boolean;
  // Narrows the "App's Venue" list to this sport, same as Create Tournament.
  sportId?: string | null;
}) {
  const insets = useSafeAreaInsets();
  const [dateIso, setDateIso] = useState(DAYS[0].iso);
  const [timeValue, setTimeValue] = useState<string | null>(null);
  // Shown with the start time in the Time field (same as Create Game); the
  // match keeps its start time only.
  const [endTimeValue, setEndTimeValue] = useState<string | null>(null);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [venueName, setVenueName] = useState("");
  const [locationModalVisible, setLocationModalVisible] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (initialIso) {
      const d = new Date(initialIso);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      setDateIso(iso);
      setTimeValue(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
      setEndTimeValue(`${String((d.getHours() + 1) % 24).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
    } else {
      setDateIso(DAYS[0].iso);
      setTimeValue(null);
      setEndTimeValue(null);
    }
    setTimePickerVisible(false);
    setVenueName(initialVenueName ?? "");
  }, [visible, initialIso, initialVenueName]);

  const canConfirm = !!timeValue && !isTimeSlotPast(dateIso, timeValue);

  const handleConfirm = () => {
    if (!canConfirm || !timeValue) return;
    onConfirm(`${dateIso}T${timeValue}:00+05:00`, venueName.trim() || null);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="bg-sheet rounded-t-[26px] px-5 pt-5"
          style={{ paddingBottom: 20 + insets.bottom, maxHeight: "75%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="flex-row items-start justify-between mb-1">
            <View className="flex-1 mr-3">
              <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase", paddingTop: 2 }}>
                Set Match Time & Venue
              </Text>
              <Text className="text-muted text-xs mt-0.5">Shown on the match card — doesn't book the venue</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={16} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ paddingTop: 12, paddingBottom: 4 }} bounces={false}>
            <Text className="text-ink text-xs font-bold mb-2">Date</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {DAYS.filter((d) => TIME_SLOTS.some((t) => !isTimeSlotPast(d.iso, t.value))).map((d) => {
                const selected = dateIso === d.iso;
                return (
                  <Pressable
                    key={d.iso}
                    onPress={() => {
                      setDateIso(d.iso);
                      if (timeValue && isTimeSlotPast(d.iso, timeValue)) {
                        setTimeValue(null);
                        setEndTimeValue(null);
                      }
                    }}
                  >
                    {selected ? (
                      <GradientFill className="items-center px-3 py-2.5 rounded-2xl">
                        <Text className="text-xs text-jazba-white">{d.day}</Text>
                        <Text className="text-base font-bold mt-0.5 text-jazba-white">{d.label}</Text>
                      </GradientFill>
                    ) : (
                      <View className="items-center px-3 py-2.5 rounded-2xl" style={{ borderWidth: 1.5, borderColor: colors.border }}>
                        <Text className="text-xs text-muted">{d.day}</Text>
                        <Text className="text-base font-bold mt-0.5 text-ink">{d.label}</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Time — same field as Create Game: tap to pick a start and end
                time on the wheel picker. */}
            <BrandLabel required style={{ marginTop: 14 }}>Time</BrandLabel>
            <BrandInputBox icon="time-outline" onPress={() => setTimePickerVisible(true)}>
              <Text numberOfLines={1} style={{ fontSize: 13.5, color: timeValue ? colors.ink : colors.muted }}>
                {timeValue
                  ? endTimeValue
                    ? `${formatTime12(timeValue)} – ${formatTime12(endTimeValue)}`
                    : formatTime12(timeValue)
                  : "Select Time"}
              </Text>
            </BrandInputBox>
            {timeValue && isTimeSlotPast(dateIso, timeValue) ? (
              <Text className="text-xs mt-1.5" style={{ color: colors.danger }}>This time has already passed — pick a later time.</Text>
            ) : null}

            <BrandLabel style={{ marginTop: 14 }}>Venue (optional)</BrandLabel>
            <BrandInputBox
              icon="location-outline"
              onPress={() => setLocationModalVisible(true)}
              right={
                venueName.trim() ? (
                  <Pressable onPress={() => setVenueName("")} hitSlop={8} accessibilityLabel="Clear venue">
                    <Ionicons name="close-circle" size={18} color={colors.muted} />
                  </Pressable>
                ) : undefined
              }
            >
              <Text numberOfLines={1} style={{ fontSize: 13.5, color: venueName.trim() ? colors.ink : colors.muted }}>
                {venueName.trim() || "Tap to set location"}
              </Text>
            </BrandInputBox>
          </ScrollView>

          <View className="pt-3">
            <Pressable onPress={handleConfirm} disabled={!canConfirm || submitting} style={canConfirm ? primaryButtonShadow : undefined}>
              {canConfirm ? (
                <GradientFill className="items-center rounded-2xl py-4">
                  <Text className="text-jazba-white font-bold" style={{ fontSize: 16 }}>
                    {submitting ? "Saving…" : "Save"}
                  </Text>
                </GradientFill>
              ) : (
                <View className="items-center rounded-2xl py-4 bg-gray-200">
                  <Text className="text-muted font-bold" style={{ fontSize: 16 }}>
                    Save
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>
      </View>

      {/* Rendered inside this Modal so they open on top of the sheet on iOS. */}
      <SelectTimeRangeModal
        visible={timePickerVisible}
        onClose={() => setTimePickerVisible(false)}
        initialStartTime={timeValue ?? "09:00"}
        initialEndTime={endTimeValue ?? "10:00"}
        onConfirm={(start, end) => {
          setTimeValue(start);
          setEndTimeValue(end);
          setTimePickerVisible(false);
        }}
      />
      <LocationChoiceModal
        visible={locationModalVisible}
        onClose={() => setLocationModalVisible(false)}
        sportId={sportId ?? null}
        onConfirm={(result) => setVenueName((result.kind === "venue" ? result.label : result.name).slice(0, 80))}
      />
    </Modal>
  );
}
