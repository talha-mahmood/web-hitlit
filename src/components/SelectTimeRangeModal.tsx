import { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, Modal, FlatList, type NativeSyntheticEvent, type NativeScrollEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SunsetBackdrop } from "./GradientFill";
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
// Any minute of the hour: 00–59.
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

function parseTime12(time: string): { hourIndex: number; minuteIndex: number; ampmIndex: number } {
  const h = parseInt(time.slice(0, 2), 10);
  const m = parseInt(time.slice(3, 5), 10) || 0;
  const ampmIndex = h >= 12 ? 1 : 0;
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return { hourIndex: hour12 - 1, minuteIndex: Math.min(59, Math.max(0, m)), ampmIndex };
}

function toTime24(hourIndex: number, minuteIndex: number, ampmIndex: number): string {
  const hour12 = hourIndex + 1;
  const isPM = ampmIndex === 1;
  const h24 = isPM ? (hour12 === 12 ? 12 : hour12 + 12) : hour12 === 12 ? 0 : hour12;
  return `${String(h24).padStart(2, "0")}:${MINUTES[minuteIndex]}`;
}

const CHEVRON_ROW_HEIGHT = 28;

// `cyclic` makes the wheel loop — past the last item comes back to the
// first, and before the first comes the last (e.g. after 12 comes 1,
// before 1 comes 12) — by scrolling through a tripled copy of `items` and
// silently recentering into the middle copy once the real (outer) edges
// of that tripled list are close, so there's always room to keep
// scrolling either direction. Chevron taps step by one row directly
// against the current scroll position (not a recomputed absolute offset)
// so wrapping continues in the same visual direction instead of jumping
// backward across the whole wheel.
function WheelColumn({
  items,
  index,
  onChange,
  cyclic = false,
}: {
  items: string[];
  index: number;
  onChange: (i: number) => void;
  cyclic?: boolean;
}) {
  const n = items.length;
  const data = cyclic ? [...items, ...items, ...items] : items;
  const listRef = useRef<FlatList<string>>(null);
  const absRef = useRef(cyclic ? n + index : index);

  // Only reacts to an index change this column didn't already produce
  // itself (a chevron tap elsewhere, or the caller resetting the sheet) —
  // if we're already showing this value, skip the extra animated scroll
  // so dragging/stepping never glitches.
  useEffect(() => {
    const currentLogical = cyclic ? ((absRef.current % n) + n) % n : absRef.current;
    if (currentLogical === index) return;
    const target = cyclic ? n + index : index;
    absRef.current = target;
    listRef.current?.scrollToOffset({ offset: target * ROW_HEIGHT, animated: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const step = (delta: 1 | -1) => {
    const nextAbs = absRef.current + delta;
    if (!cyclic && (nextAbs < 0 || nextAbs > n - 1)) return;
    absRef.current = nextAbs;
    listRef.current?.scrollToOffset({ offset: nextAbs * ROW_HEIGHT, animated: true });
    onChange(cyclic ? ((nextAbs % n) + n) % n : nextAbs);
  };

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const rawAbs = Math.max(0, Math.min(data.length - 1, Math.round(e.nativeEvent.contentOffset.y / ROW_HEIGHT)));
    const logical = cyclic ? ((rawAbs % n) + n) % n : rawAbs;
    if (cyclic && (rawAbs < n || rawAbs >= 2 * n)) {
      const recentered = n + logical;
      absRef.current = recentered;
      listRef.current?.scrollToOffset({ offset: recentered * ROW_HEIGHT, animated: false });
    } else {
      absRef.current = rawAbs;
    }
    if (logical !== index) onChange(logical);
  };

  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Pressable
        onPress={() => step(1)}
        disabled={!cyclic && index >= n - 1}
        hitSlop={6}
        style={{ height: CHEVRON_ROW_HEIGHT, justifyContent: "center", opacity: !cyclic && index >= n - 1 ? 0.3 : 1 }}
      >
        <Ionicons name="chevron-up" size={16} color={colors.primaryDark} />
      </Pressable>
      <FlatList
        ref={listRef}
        data={data}
        keyExtractor={(_, i) => String(i)}
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW_HEIGHT}
        decelerationRate="fast"
        bounces={false}
        getItemLayout={(_, i) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * i, index: i })}
        initialScrollIndex={absRef.current}
        contentContainerStyle={{ paddingVertical: ROW_HEIGHT }}
        onMomentumScrollEnd={handleMomentumEnd}
        style={{ height: ROW_HEIGHT * 3, width: "100%" }}
        renderItem={({ item, index: i }) => {
          const selected = (cyclic ? ((i % n) + n) % n : i) === index;
          return (
            <View style={{ height: ROW_HEIGHT, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: selected ? 20 : 15, fontWeight: selected ? "800" : "600", color: selected ? colors.ink : colors.muted }}>
                {item}
              </Text>
            </View>
          );
        }}
      />
      <Pressable
        onPress={() => step(-1)}
        disabled={!cyclic && index <= 0}
        hitSlop={6}
        style={{ height: CHEVRON_ROW_HEIGHT, justifyContent: "center", opacity: !cyclic && index <= 0 ? 0.3 : 1 }}
      >
        <Ionicons name="chevron-down" size={16} color={colors.primaryDark} />
      </Pressable>
    </View>
  );
}

function ColonSpacer() {
  return (
    <View style={{ width: 20, alignItems: "center" }}>
      <View style={{ height: CHEVRON_ROW_HEIGHT }} />
      <View style={{ height: ROW_HEIGHT * 3, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: 20, fontWeight: "800", color: colors.ink }}>:</Text>
      </View>
      <View style={{ height: CHEVRON_ROW_HEIGHT }} />
    </View>
  );
}

function TimeWheelCard({
  label,
  hourIndex,
  minuteIndex,
  ampmIndex,
  onChangeHour,
  onChangeMinute,
  onChangeAmPm,
}: {
  label: string;
  hourIndex: number;
  minuteIndex: number;
  ampmIndex: number;
  onChangeHour: (i: number) => void;
  onChangeMinute: (i: number) => void;
  onChangeAmPm: (i: number) => void;
}) {
  return (
    <View>
      <View className="flex-row items-center mb-2" style={{ gap: 8 }}>
        <Ionicons name="time-outline" size={16} color={colors.ink} />
        <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 15 }}>{label}</Text>
      </View>
      <View className="rounded-2xl flex-row" style={{ backgroundColor: colors.primaryLight, paddingVertical: 4, position: "relative" }}>
        <View
          pointerEvents="none"
          className="absolute rounded-full"
          style={{ top: CHEVRON_ROW_HEIGHT + ROW_HEIGHT, left: 10, right: 10, height: ROW_HEIGHT, backgroundColor: colors.surface }}
        />
        {/* Hour loops past 12 back to 1 (and before 1 back to 12), and
            minute (00–59) loops past 59 back to 00 — a clock has no "last"
            value. AM/PM has just two values, so it doesn't loop. */}
        <WheelColumn items={HOURS} index={hourIndex} onChange={onChangeHour} cyclic />
        <ColonSpacer />
        <WheelColumn items={MINUTES} index={minuteIndex} onChange={onChangeMinute} cyclic />
        <WheelColumn items={AMPM} index={ampmIndex} onChange={onChangeAmPm} />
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
  startOnly = false,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  // "HH:MM" or "HH:MM:SS" — hour and minute are read (see parseTime12).
  initialStartTime: string;
  initialEndTime: string;
  title?: string;
  description?: string;
  submitting?: boolean;
  // Only the Start Time wheel (e.g. Send Challenge, where the game's length
  // is fixed by the server) — onConfirm's endTime is then just echoed back.
  startOnly?: boolean;
  // Both "HH:MM", 24-hour — the caller works out dailyHours/endDate from
  // these (see e.g. TournamentHubScreen's handleSaveTime).
  onConfirm: (startTime: string, endTime: string) => void;
}) {
  // Keeps Cancel / Save above Android's on-screen navigation buttons.
  const insets = useSafeAreaInsets();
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
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View className="flex-1 justify-end" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
        <View className="rounded-t-3xl px-5 pt-3" style={{ paddingBottom: 24 + insets.bottom, backgroundColor: colors.surface, ...cardShadow, shadowOffset: { width: 0, height: -6 } }}>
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
              minuteIndex={start.minuteIndex}
              ampmIndex={start.ampmIndex}
              onChangeHour={(i) => setStart((s) => ({ ...s, hourIndex: i }))}
              onChangeMinute={(i) => setStart((s) => ({ ...s, minuteIndex: i }))}
              onChangeAmPm={(i) => setStart((s) => ({ ...s, ampmIndex: i }))}
            />
            {!startOnly && (
            <TimeWheelCard
              label="End Time"
              hourIndex={end.hourIndex}
              minuteIndex={end.minuteIndex}
              ampmIndex={end.ampmIndex}
              onChangeHour={(i) => setEnd((s) => ({ ...s, hourIndex: i }))}
              onChangeMinute={(i) => setEnd((s) => ({ ...s, minuteIndex: i }))}
              onChangeAmPm={(i) => setEnd((s) => ({ ...s, ampmIndex: i }))}
            />
            )}
          </View>

          <View className="flex-row mt-6" style={{ gap: 12 }}>
            <Pressable onPress={onClose} className="flex-1 items-center justify-center rounded-2xl" style={{ borderWidth: 1.5, borderColor: colors.border, paddingVertical: 15 }}>
              <Text className="font-bold text-sm" style={{ color: colors.ink }}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => onConfirm(toTime24(start.hourIndex, start.minuteIndex, start.ampmIndex), toTime24(end.hourIndex, end.minuteIndex, end.ampmIndex))}
              disabled={submitting}
              className="flex-1 items-center justify-center rounded-2xl"
              style={{ backgroundColor: colors.primary, paddingVertical: 15, opacity: submitting ? 0.7 : 1 }}
            >
              <SunsetBackdrop radius={16} />
              <Text className="text-[#0B0B14]" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 17, letterSpacing: 0.8, textTransform: "uppercase" }}>{submitting ? "Saving…" : "Save"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
