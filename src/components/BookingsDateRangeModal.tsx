import { useMemo, useState } from "react";
import BrandHeader from "./BrandHeader";
import { View, Text, Pressable, Modal, StatusBar } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Calendar, type DateData } from "react-native-calendars";
import { colors } from "../constants/theme";
import { BrandButton, BrandSheet } from "./BrandForm";
import { toLocalDateStr } from "../lib/slots";

export type DateSelection = { start: string; end: string };

type MarkedDate = {
  startingDay?: boolean;
  endingDay?: boolean;
  color: string;
  textColor: string;
};

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalDateStr(d);
}

function buildMarkedDates(start: string | null, end: string | null): Record<string, MarkedDate> {
  if (!start) return {};
  const marks: Record<string, MarkedDate> = {};
  const e = end ?? start;
  const [s, realEnd] = start <= e ? [start, e] : [e, start];

  if (s === realEnd) {
    marks[s] = { startingDay: true, endingDay: true, color: colors.primary, textColor: colors.onPrimary };
    return marks;
  }

  let cursor = s;
  while (cursor <= realEnd) {
    const isStart = cursor === s;
    const isEnd = cursor === realEnd;
    marks[cursor] = {
      startingDay: isStart,
      endingDay: isEnd,
      color: isStart || isEnd ? colors.primary : colors.primaryLight,
      textColor: isStart || isEnd ? colors.onPrimary : colors.primaryDark,
    };
    cursor = addDays(cursor, 1);
  }
  return marks;
}

function formatShort(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function BookingsDateRangeModal({
  visible,
  initialSelection,
  onClose,
  onSave,
  onClear,
}: {
  visible: boolean;
  initialSelection: DateSelection | null;
  onClose: () => void;
  onSave: (selection: DateSelection) => void;
  // Optional — this same sheet is also used for a required, always-set date
  // (the admin Bookings tab), where "no date" isn't a meaningful state. Only
  // passed where a date range is an actual optional filter (the Games
  // list's own Date filter); the Clear link only renders when it's given.
  onClear?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [start, setStart] = useState<string | null>(initialSelection?.start ?? null);
  const [end, setEnd] = useState<string | null>(initialSelection?.end ?? null);
  // Tracks whether the next tap should start a fresh selection or extend
  // the current one into a range — same two-tap pattern as Android's
  // Material date-range picker (tap once = a day, tap a second, different
  // day = a range; tap again after that = start over).
  const [awaitingEnd, setAwaitingEnd] = useState(false);

  const markedDates = useMemo(() => buildMarkedDates(start, end), [start, end]);

  const handleDayPress = (day: DateData) => {
    const dateStr = day.dateString;
    if (!awaitingEnd) {
      setStart(dateStr);
      setEnd(dateStr);
      setAwaitingEnd(true);
      return;
    }
    if (dateStr === start) {
      setAwaitingEnd(false);
      return;
    }
    if (start && dateStr < start) {
      setEnd(start);
      setStart(dateStr);
    } else {
      setEnd(dateStr);
    }
    setAwaitingEnd(false);
  };

  const handleSave = () => {
    if (!start) {
      onClose();
      return;
    }
    onSave({ start, end: end ?? start });
  };

  const rangeLabel = !start ? "No date selected" : start === (end ?? start) ? formatShort(start) : `${formatShort(start)} – ${formatShort(end ?? start)}`;

  return (
    <BrandSheet
      visible={visible}
      onClose={onClose}
      title="Select Dates"
      subtitle={`${start && start !== (end ?? start) ? "Range" : "Day"} · ${rangeLabel}`}
      footer={
        <View className="flex-row" style={{ gap: 8 }}>
          {onClear ? <BrandButton label="Clear" kind="out" onPress={onClear} disabled={!start} style={{ flex: 1 }} /> : null}
          <BrandButton label="Save" onPress={handleSave} style={{ flex: 1 }} />
        </View>
      }
    >
      <Calendar
        current={start ?? toLocalDateStr(new Date())}
        markingType="period"
        markedDates={markedDates}
        onDayPress={handleDayPress}
        theme={{
          calendarBackground: "transparent",
          todayTextColor: colors.primaryDark,
          arrowColor: colors.ink,
          monthTextColor: colors.ink,
          textMonthFontFamily: "BarlowCondensed-BlackItalic",
          textMonthFontSize: 20,
          textDayFontFamily: "Inter-Bold",
          textDayFontSize: 12.5,
          textDayHeaderFontFamily: "Inter-Bold",
          textDayHeaderFontSize: 10,
          textSectionTitleColor: colors.muted,
          dayTextColor: colors.ink,
          textDisabledColor: colors.border,
        }}
        style={{ paddingBottom: 8 }}
      />
    </BrandSheet>
  );
}
