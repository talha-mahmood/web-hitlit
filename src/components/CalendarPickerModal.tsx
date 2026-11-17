import { useEffect, useState } from "react";
import { Modal, View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, cardShadow } from "../constants/theme";
import GradientFill from "./GradientFill";

const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];
const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function toIso(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function parseIso(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m: m - 1, d };
}

function todayIso(): string {
  const now = new Date();
  return toIso(now.getFullYear(), now.getMonth(), now.getDate());
}

// Pure-JS month-grid date picker — this app has no native DateTimePicker
// module today, and adding one would require a fresh native build. Styled
// with the app's own tokens (not the unstylable native OS picker look) so
// it already matches both light and dark theme automatically.
export default function CalendarPickerModal({
  visible,
  onClose,
  value,
  title,
  minDateIso,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  value: string | null;
  title: string;
  // Days before this ISO date are shown muted and can't be picked — used so
  // an End Date can never precede the chosen Start Date.
  minDateIso?: string | null;
  onConfirm: (iso: string) => void;
}) {
  const [cursor, setCursor] = useState(() => parseIso(value ?? todayIso()));
  const [selected, setSelected] = useState(value ?? todayIso());

  useEffect(() => {
    if (visible) {
      const seed = value ?? todayIso();
      setCursor(parseIso(seed));
      setSelected(seed);
    }
  }, [visible, value]);

  const { y, m } = cursor;
  const firstWeekday = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const minParsed = minDateIso ? parseIso(minDateIso) : null;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center px-6" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
        <View
          className="w-full rounded-3xl p-5"
          style={{ backgroundColor: colors.surface, maxWidth: 380, ...cardShadow }}
        >
          <Text className="font-bold text-sm" style={{ color: colors.muted, letterSpacing: 0.3 }}>
            {title.toUpperCase()}
          </Text>
          <Text className="font-extrabold mt-1 mb-4" style={{ color: colors.ink, fontSize: 22 }}>
            {new Date(y, m, parseIso(selected).d).toLocaleDateString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
            })}
          </Text>

          <View className="flex-row items-center justify-between mb-3">
            <Text className="font-bold text-base" style={{ color: colors.ink }}>
              {MONTH_LABELS[m]} {y}
            </Text>
            <View className="flex-row" style={{ gap: 4 }}>
              <Pressable
                onPress={() => setCursor((c) => (c.m === 0 ? { y: c.y - 1, m: 11, d: 1 } : { ...c, m: c.m - 1 }))}
                hitSlop={8}
                className="items-center justify-center rounded-full"
                style={{ width: 30, height: 30, backgroundColor: colors.surfaceOverlay }}
              >
                <Ionicons name="chevron-back" size={16} color={colors.ink} />
              </Pressable>
              <Pressable
                onPress={() => setCursor((c) => (c.m === 11 ? { y: c.y + 1, m: 0, d: 1 } : { ...c, m: c.m + 1 }))}
                hitSlop={8}
                className="items-center justify-center rounded-full"
                style={{ width: 30, height: 30, backgroundColor: colors.surfaceOverlay }}
              >
                <Ionicons name="chevron-forward" size={16} color={colors.ink} />
              </Pressable>
            </View>
          </View>

          <View className="flex-row mb-1">
            {WEEKDAY_LABELS.map((w, i) => (
              <View key={i} style={{ width: `${100 / 7}%` }} className="items-center py-1">
                <Text className="text-xs font-bold" style={{ color: colors.muted }}>
                  {w}
                </Text>
              </View>
            ))}
          </View>

          <View className="flex-row flex-wrap">
            {cells.map((day, i) => {
              if (day === null) return <View key={i} style={{ width: `${100 / 7}%`, height: 38 }} />;
              const iso = toIso(y, m, day);
              const isSelected = iso === selected;
              const disabled = !!minParsed && iso < toIso(minParsed.y, minParsed.m, minParsed.d);
              return (
                <View key={i} style={{ width: `${100 / 7}%`, height: 38 }} className="items-center justify-center">
                  <Pressable
                    disabled={disabled}
                    onPress={() => setSelected(iso)}
                    className="items-center justify-center rounded-full"
                    style={{ width: 32, height: 32 }}
                  >
                    {isSelected ? (
                      <GradientFill className="items-center justify-center rounded-full" style={{ width: 32, height: 32 }}>
                        <Text className="font-bold text-sm text-jazba-white">{day}</Text>
                      </GradientFill>
                    ) : (
                      <Text
                        className="text-sm"
                        style={{ color: disabled ? colors.border : colors.ink, fontWeight: isSelected ? "700" : "400" }}
                      >
                        {day}
                      </Text>
                    )}
                  </Pressable>
                </View>
              );
            })}
          </View>

          <View className="flex-row justify-end mt-4" style={{ gap: 20 }}>
            <Pressable onPress={onClose} hitSlop={8}>
              <Text className="font-bold text-sm" style={{ color: colors.muted }}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onConfirm(selected);
                onClose();
              }}
              hitSlop={8}
            >
              <Text className="font-bold text-sm" style={{ color: colors.primary }}>
                OK
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
