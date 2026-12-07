import { useState } from "react";
import { Keyboard, Pressable, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../constants/theme";
import FieldInput from "./FieldInput";
import LocationChoiceModal from "./LocationChoiceModal";

// The "Venue" field of every sport's Create New Match screen. Same choice as
// the Create Game form's Location field — pick one of the app's venues, or
// enter a location manually (map pin) — and the chosen place's name fills the
// match's venue text, exactly as typing it used to.
export default function ScorecardVenueField({
  value,
  onChange,
  placeholder,
  locked,
  lockedStyle,
  maxLength = 60,
}: {
  value: string;
  onChange: (venue: string) => void;
  placeholder: string;
  // Prefilled from a tournament fixture — read-only, as before.
  locked?: boolean;
  lockedStyle?: object;
  maxLength?: number;
}) {
  const [modalVisible, setModalVisible] = useState(false);

  if (locked) {
    return <FieldInput value={value} onChangeText={onChange} placeholder={placeholder} maxLength={maxLength} editable={false} containerStyle={lockedStyle} />;
  }

  const open = () => {
    Keyboard.dismiss();
    setModalVisible(true);
  };

  return (
    <>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        className="flex-row items-center px-3.5"
        style={{ minHeight: 46, borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 8 }}
      >
        <Ionicons name="location-outline" size={17} color={value ? colors.primary : colors.muted} />
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 13.5, color: value ? colors.ink : colors.muted }}>
          {value || "Tap to set venue"}
        </Text>
        {value ? (
          <Pressable onPress={() => onChange("")} hitSlop={8} accessibilityLabel="Clear venue">
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        ) : (
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        )}
      </Pressable>
      <LocationChoiceModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        sportId={null}
        onConfirm={(result) => onChange((result.kind === "venue" ? result.label : result.name).slice(0, maxLength))}
      />
    </>
  );
}
