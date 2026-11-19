import { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, Modal, FlatList, type NativeSyntheticEvent, type NativeScrollEvent } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, cardShadow } from "../constants/theme";

// A Start Time / End Time wheel picker — the same shape across every
// "Select Time" screen (Game/Tournament Home, Event Home, Squad/Training
// Camp Home), per an explicit screenshot-matching request. Shared here
// (unlike this app's usual small per-file presentational pieces) because
// it's a real, nontrivial widget, same as CalendarPickerModal/
// SetMatchTimeModal/LocationChoiceModal.

const ROW_HEIGHT = 40;
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const AMPM = ["AM", "PM"];

// Minute is always ":00" everywhere this picker is used (every caller's
// own underlying time slots are hour-only, see TIME_SLOTS in
// gameFormHelpers.ts) — the middle column is a fixed display, not a real
// wheel, so there's nothing to scroll.
function parseTime12(time: string): { hourIndex: number; ampmIndex: number } {
  const h = parseInt(time.slice(0, 2), 10);
  const ampmIndex = h >= 12 ? 1 : 0;
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return { hourIndex: hour12 - 1, ampmIndex };
}

function toTime24(hourIndex: number, ampmIndex: number): string {
  const hour12 = hourIndex + 1;
  const isPM = ampmIndex === 1;
  const h24 = isPM ? (hour12 === 12 ? 12 : hour12 + 12) : hour12 === 12 ? 0 : hour12;
  return `${String(h24).padStart(2, "0")}:00`;
}

function WheelColumn({ items, index, onChange }: { items: string[]; index: number; onChange: (i: number) => void }) {
  const listRef = useRef<FlatList<string>>(null);

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: index * ROW_HEIGHT, animated: true });
  }, [index]);

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.max(0, Math.min(items.length - 1, Math.round(e.nativeEvent.contentOffset.y / ROW_HEIGHT)));
    if (i !== index) onChange(i);
    else listRef.current?.scrollToOffset({ offset: i * ROW_HEIGHT, animated: true });
  };

  return (
    <FlatList
      ref={listRef}
      data={items}
      keyExtractor={(_, i) => String(i)}
      showsVerticalScrollIndicator={false}
      snapToInterval={ROW_HEIGHT}
      decelerationRate="fast"
      bounces={false}
      getItemLayout={(_, i) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * i, index: i })}
      contentContainerStyle={{ paddingVertical: ROW_HEIGHT }}
      onMomentumScrollEnd={handleMomentumEnd}
      style={{ height: ROW_HEIGHT * 3 }}
      renderItem={({ item, index: i }) => {
        const selected = i === index;
        return (
          <View style={{ height: ROW_HEIGHT, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontSize: selected ? 20 : 15, fontWeight: selected ? "800" : "600", color: selected ? colors.ink : colors.muted }}>
              {item}
            </Text>
          </View>
        );
      }}
    />
  );
}

function StaticMinuteColumn() {
  return (
    <View style={{ height: ROW_HEIGHT * 3, justifyContent: "center" }}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ height: ROW_HEIGHT, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: i === 1 ? 20 : 15, fontWeight: i === 1 ? "800" : "600", color: i === 1 ? colors.ink : colors.muted, opacity: i === 1 ? 1 : 0.5 }}>
            00
          </Text>
        </View>
      ))}
    </View>
  );
}

function ChevronCell({ dir, disabled, onPress }: { dir: "up" | "down"; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={{ flex: 1, alignItems: "center", paddingVertical: 6, opacity: disabled ? 0.3 : 1 }} hitSlop={6}>
      <Ionicons name={dir === "up" ? "chevron-up" : "chevron-down"} size={16} color={colors.primaryDark} />
    </Pressable>
  );
}

function TimeWheelCard({
  label,
  hourIndex,
  ampmIndex,
  onChangeHour,
  onChangeAmPm,
}: {
  label: string;
  hourIndex: number;
  ampmIndex: number;
  onChangeHour: (i: number) => void;
  onChangeAmPm: (i: number) => void;
}) {
  return (
    <View>
      <View className="flex-row items-center mb-2" style={{ gap: 8 }}>
        <Ionicons name="time-outline" size={16} color={colors.ink} />
        <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 15 }}>{label}</Text>
      </View>
      <View className="rounded-2xl" style={{ backgroundColor: colors.primaryLight, paddingVertical: 4 }}>
        <View className="flex-row">
          <ChevronCell dir="up" disabled={hourIndex >= HOURS.length - 1} onPress={() => onChangeHour(hourIndex + 1)} />
          <View style={{ width: 28 }} />
          <View style={{ flex: 1 }} />
          <ChevronCell dir="up" disabled={ampmIndex >= AMPM.length - 1} onPress={() => onChangeAmPm(ampmIndex + 1)} />
        </View>
        <View className="flex-row" style={{ position: "relative" }}>
          <View
            pointerEvents="none"
            className="absolute rounded-full"
            style={{ top: ROW_HEIGHT, left: 6, right: 6, height: ROW_HEIGHT, backgroundColor: colors.surface }}
          />
          <View style={{ flex: 1 }}>
            <WheelColumn items={HOURS} index={hourIndex} onChange={onChangeHour} />
          </View>
          <View style={{ width: 28, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontSize: 20, fontWeight: "800", color: colors.ink }}>:</Text>
          </View>
          <View style={{ flex: 1 }}>
            <StaticMinuteColumn />
          </View>
          <View style={{ flex: 1 }}>
            <WheelColumn items={AMPM} index={ampmIndex} onChange={onChangeAmPm} />
          </View>
        </View>
        <View className="flex-row">
          <ChevronCell dir="down" disabled={hourIndex <= 0} onPress={() => onChangeHour(hourIndex - 1)} />
          <View style={{ width: 28 }} />
          <View style={{ flex: 1 }} />
          <ChevronCell dir="down" disabled={ampmIndex <= 0} onPress={() => onChangeAmPm(ampmIndex - 1)} />
        </View>
      </View>
    </View>
  );
}

export default function SelectTimeRangeModal({
  visible,
  onClose,
  initialStartTime,
  initialEndTime,
  title = "Select Time",
  description = "Set your start time and end time.",
  submitting = false,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  // "HH:MM" or "HH:MM:SS" — only the hour is read (see parseTime12).
  initialStartTime: string;
  initialEndTime: string;
  title?: string;
  description?: string;
  submitting?: boolean;
  // Both "HH:MM", 24-hour — the caller works out dailyHours/endDate from
  // these (see e.g. TournamentHubScreen's handleSaveTime).
  onConfirm: (startTime: string, endTime: string) => void;
}) {
  const [start, setStart] = useState(() => parseTime12(initialStartTime));
  const [end, setEnd] = useState(() => parseTime12(initialEndTime));

  useEffect(() => {
    if (!visible) return;
    setStart(parseTime12(initialStartTime));
    setEnd(parseTime12(initialEndTime));
    // Only reset when the sheet opens, not on every keystroke-equivalent
    // prop change from the parent re-rendering while it's already open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
        <View className="rounded-t-3xl px-5 pt-3 pb-6" style={{ backgroundColor: colors.surface, ...cardShadow, shadowOffset: { width: 0, height: -6 } }}>
          <View className="items-center">
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border }} />
          </View>
          <View className="flex-row items-start mt-4" style={{ gap: 12 }}>
            <View className="items-center justify-center rounded-2xl" style={{ width: 48, height: 48, backgroundColor: colors.primaryLight }}>
              <MaterialCommunityIcons name="calendar-check" size={22} color={colors.primaryDark} />
            </View>
            <View className="flex-1">
              <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 19 }}>{title}</Text>
              <Text className="mt-0.5" style={{ color: colors.muted, fontSize: 13 }}>{description}</Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              className="items-center justify-center rounded-full"
              style={{ width: 32, height: 32, backgroundColor: colors.surfaceOverlay }}
            >
              <Ionicons name="close" size={16} color={colors.ink} />
            </Pressable>
          </View>

          <View className="mt-5" style={{ gap: 18 }}>
            <TimeWheelCard
              label="Start Time"
              hourIndex={start.hourIndex}
              ampmIndex={start.ampmIndex}
              onChangeHour={(i) => setStart((s) => ({ ...s, hourIndex: i }))}
              onChangeAmPm={(i) => setStart((s) => ({ ...s, ampmIndex: i }))}
            />
            <TimeWheelCard
              label="End Time"
              hourIndex={end.hourIndex}
              ampmIndex={end.ampmIndex}
              onChangeHour={(i) => setEnd((s) => ({ ...s, hourIndex: i }))}
              onChangeAmPm={(i) => setEnd((s) => ({ ...s, ampmIndex: i }))}
            />
          </View>

          <View className="flex-row mt-6" style={{ gap: 12 }}>
            <Pressable onPress={onClose} className="flex-1 items-center justify-center rounded-2xl" style={{ borderWidth: 1.5, borderColor: colors.border, paddingVertical: 15 }}>
              <Text className="font-bold text-sm" style={{ color: colors.ink }}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => onConfirm(toTime24(start.hourIndex, start.ampmIndex), toTime24(end.hourIndex, end.ampmIndex))}
              disabled={submitting}
              className="flex-1 items-center justify-center rounded-2xl"
              style={{ backgroundColor: colors.primary, paddingVertical: 15, opacity: submitting ? 0.7 : 1 }}
            >
              <Text className="font-bold text-sm text-jazba-white">{submitting ? "Saving…" : "Save"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
