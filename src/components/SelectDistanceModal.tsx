import { useState, useEffect } from "react";
import { Modal, View, Text, Pressable, ScrollView } from "react-native";
import { BrandButton, BrandNote, BrandSeg } from "./BrandForm";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import GradientFill from "./GradientFill";

// Bottom sheet for a list screen's Distance filter — same shape/interaction
// as SelectSportModal (drag handle, title/subtitle, X, a list of options,
// "Apply Filter" button, picked value staying local until Apply is
// pressed), used in place of the old small popover dropdown so Distance
// behaves like the Sports filter.
export default function SelectDistanceModal({
  visible,
  onClose,
  options,
  selectedKm,
  onApply,
  locationDenied,
}: {
  visible: boolean;
  onClose: () => void;
  options: readonly number[];
  selectedKm: number | null;
  onApply: (km: number | null) => void;
  locationDenied?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<number | null>(selectedKm);

  useEffect(() => {
    if (visible) setDraft(selectedKm);
  }, [visible, selectedKm]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="bg-sheet rounded-t-[26px]"
          style={{ paddingBottom: 20 + insets.bottom, maxHeight: "70%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="items-center pt-2.5 pb-1">
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border }} />
          </View>

          <View className="flex-row items-start justify-between px-5 pt-3 pb-4">
            <View className="flex-1">
              <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase" }}>
                Select Distance
              </Text>
              <Text className="text-muted" style={{ fontSize: 13.5, marginTop: 2 }}>
                Only show results within this range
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

          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 4 }} bounces={false}>
            {/* Brandbook: distance as a row of segmented chips. */}
            <View className="flex-row flex-wrap" style={{ gap: 6 }}>
              {options.map((km) => (
                <BrandSeg key={km} label={`${km} km`} selected={draft === km} onPress={() => setDraft(draft === km ? null : km)} style={{ flexGrow: 1 }} />
              ))}
            </View>
            {locationDenied && (
              <BrandNote tone="blue" icon="location-outline" style={{ marginTop: 12, marginBottom: 0 }}>
                Enable location to filter by distance.
              </BrandNote>
            )}
          </ScrollView>

          <View className="px-5 pt-3 flex-row" style={{ gap: 10 }}>
            <BrandButton label="Clear" kind="out" onPress={() => onApply(null)} style={{ flex: 1 }} />
            <BrandButton label="Apply Filter" onPress={() => onApply(draft)} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
