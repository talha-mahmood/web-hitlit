import { useState, useEffect } from "react";
import { Modal, View, Text, Pressable, ScrollView } from "react-native";
import Image from "./images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import { BrandButton, BrandSheet } from "./BrandForm";
import { getSportIcon } from "../lib/sportIcons";
import { getSportImage } from "../lib/sportImages";

type Sport = { id: string; name: string };

// Filter value for "a sport typed in by hand" (clubs only — e.g. MMA), i.e.
// rows with no sport_id but a custom_sport_name.
export const OTHER_SPORT_FILTER = "__other__";

// Bottom sheet for the Games list's sport filter — a 2-column grid of sport
// tiles (icon circle + name), with the picked sport staying local until
// "Apply Filter" is pressed (so backing out with the X or the backdrop
// leaves the active filter untouched).
export default function SelectSportModal({
  visible,
  onClose,
  sports,
  selectedSportId,
  onApply,
  showOther = false,
}: {
  visible: boolean;
  onClose: () => void;
  sports: Sport[];
  selectedSportId: string | undefined;
  onApply: (sportId: string | undefined) => void;
  showOther?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<string | undefined>(selectedSportId);

  // Re-sync the draft to whatever's actually active each time the sheet opens.
  useEffect(() => {
    if (visible) setDraft(selectedSportId);
  }, [visible, selectedSportId]);

  // Brandbook option sheet: sport rows with a radio on the right, then
  // Clear / Apply Filter.
  return (
    <BrandSheet
      visible={visible}
      onClose={onClose}
      title="Select Sport"
      subtitle="Choose a sport to filter games"
      maxHeight="82%"
      footer={
        <View className="flex-row" style={{ gap: 8 }}>
          <BrandButton label="Clear" kind="out" onPress={() => onApply(undefined)} style={{ flex: 1 }} />
          <BrandButton label="Apply Filter" onPress={() => onApply(draft)} style={{ flex: 1 }} />
        </View>
      }
    >
      {sports.map((sport, i) => {
        const selected = draft === sport.id;
        const { icon, fg } = getSportIcon(sport.name);
        const photo = getSportImage(sport.name);
        return (
          <Pressable
            key={sport.id}
            onPress={() => setDraft(selected ? undefined : sport.id)}
            className="flex-row items-center"
            style={{ gap: 10, paddingVertical: 12, paddingHorizontal: 2, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
          >
            <View className="items-center justify-center" style={{ width: 30, height: 30 }}>
              {photo ? (
                <Image source={photo} style={{ width: 30, height: 30 }} resizeMode="contain" />
              ) : (
                <MaterialCommunityIcons name={icon} size={20} color={fg} />
              )}
            </View>
            <Text className="text-ink font-semibold flex-1" style={{ fontSize: 13.5 }} numberOfLines={1}>
              {sport.name}
            </Text>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: selected ? 6 : 2, borderColor: selected ? colors.primary : colors.border }} />
          </Pressable>
        );
      })}
      {showOther && sports.length > 0 && (() => {
        const selected = draft === OTHER_SPORT_FILTER;
        return (
          <Pressable
            onPress={() => setDraft(selected ? undefined : OTHER_SPORT_FILTER)}
            className="flex-row items-center"
            style={{ gap: 10, paddingVertical: 12, paddingHorizontal: 2, borderTopWidth: 1, borderTopColor: colors.border }}
          >
            <View className="items-center justify-center" style={{ width: 30, height: 30 }}>
              <MaterialCommunityIcons name="plus-circle-outline" size={20} color={colors.muted} />
            </View>
            <Text className="text-ink font-semibold flex-1" style={{ fontSize: 13.5 }} numberOfLines={1}>
              Other
            </Text>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: selected ? 6 : 2, borderColor: selected ? colors.primary : colors.border }} />
          </Pressable>
        );
      })()}
      {sports.length === 0 && <Text className="text-muted text-sm text-center py-6">No sports found.</Text>}
    </BrandSheet>
  );
}
