import { Pressable, Text, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../constants/theme";
import { SunsetBackdrop } from "./GradientFill";

// The prominent "Share" button used on detail screens — a Blaze pill with
// the share icon and label (same look as the Game/Tournament page's Share).
export default function ShareButton({
  onPress,
  style,
  label = "Share",
  iconOnly = false,
}: {
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  label?: string;
  // Square Blaze button with just the icon — for tight header rows.
  iconOnly?: boolean;
}) {
  if (iconOnly) {
    return (
      <Pressable
        onPress={onPress}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={label}
        className="items-center justify-center overflow-hidden"
        style={[{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.blaze }, style]}
      >
        <SunsetBackdrop radius={12} />
        <Ionicons name="share-social" size={18} color={colors.onPrimary} />
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="flex-row items-center justify-center overflow-hidden"
      style={[{ height: 38, paddingHorizontal: 14, gap: 6, borderRadius: 19, backgroundColor: colors.blaze }, style]}
    >
      <SunsetBackdrop radius={19} />
      <Ionicons name="share-social" size={16} color={colors.onPrimary} />
      <Text className="font-extrabold" style={{ fontSize: 13, color: colors.onPrimary }}>{label}</Text>
    </Pressable>
  );
}
