import { useState, useEffect } from "react";
import { Modal, View, Text, Pressable } from "react-native";
import { BrandButton } from "./BrandForm";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import type { SquadGroupType } from "../lib/api/squads";

const GROUP_TYPE_OPTIONS: { label: string; value: SquadGroupType }[] = [
  { label: "Team", value: "team" },
  { label: "Club", value: "club" },
];

// Bottom sheet for the groups list's "Group Type" filter — same shape as
// SelectLocationModal (drag handle, title/subtitle, X, "Apply Filter"
// button, picked values staying local until Apply is pressed), just a
// fixed 4-option multi-select instead of free-text + suggestions.
export default function SelectGroupTypeModal({
  visible,
  onClose,
  value,
  onApply,
}: {
  visible: boolean;
  onClose: () => void;
  value: SquadGroupType[];
  onApply: (types: SquadGroupType[]) => void;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<SquadGroupType[]>(value);

  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);

  const toggle = (type: SquadGroupType) => {
    setDraft((prev) => (prev.includes(type) ? prev.filter((v) => v !== type) : [...prev, type]));
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="bg-sheet rounded-t-[26px]"
          style={{ paddingBottom: 20 + insets.bottom, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="items-center pt-2.5 pb-1">
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border }} />
          </View>

          <View className="flex-row items-start justify-between px-5 pt-3 pb-4">
            <View className="flex-1">
              <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase" }}>
                Filter by Squad Type
              </Text>
              <Text className="text-muted" style={{ fontSize: 13.5, marginTop: 2 }}>
                Pick any number of squad types
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              className="items-center justify-center"
              style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised }}
              hitSlop={6}
            >
              <Ionicons name="close" size={18} color={colors.ink} />
            </Pressable>
          </View>

          <View className="flex-row flex-wrap px-5" style={{ gap: 8, marginBottom: 20 }}>
            {GROUP_TYPE_OPTIONS.map((opt) => {
              const selected = draft.includes(opt.value);
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => toggle(opt.value)}
                  style={{ borderRadius: 999, borderWidth: 1.5, borderColor: selected ? colors.primary : colors.border }}
                >
                  {selected ? (
                    <GradientFill className="flex-row items-center rounded-full" style={{ paddingHorizontal: 14, paddingVertical: 9, gap: 6 }}>
                      <Ionicons name="checkmark" size={13} color="white" />
                      <Text className="font-bold" style={{ fontSize: 13.5, color: "white" }}>
                        {opt.label}
                      </Text>
                    </GradientFill>
                  ) : (
                    <View className="flex-row items-center rounded-full" style={{ paddingHorizontal: 14, paddingVertical: 9, gap: 6, backgroundColor: colors.surface }}>
                      <Text className="font-medium" style={{ fontSize: 13.5, color: colors.ink }}>
                        {opt.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>

          <View className="px-5 pt-1 flex-row" style={{ gap: 10 }}>
            <BrandButton label="Clear" kind="out" onPress={() => onApply([])} style={{ flex: 1 }} />
            <BrandButton label="Apply Filter" onPress={() => onApply(draft)} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
