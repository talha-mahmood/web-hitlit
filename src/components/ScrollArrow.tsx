import { Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, cardShadow } from "../constants/theme";

// Round left/right scroll button laid over the edge of a horizontal row
// (payment receipts, Home's Games / Tournaments near you); dims once there's
// nothing more to scroll that way.
export default function ScrollArrow({
  side,
  enabled,
  onPress,
  top,
}: {
  side: "left" | "right";
  enabled: boolean;
  onPress: () => void;
  top: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={side === "left" ? "Scroll left" : "Scroll right"}
      hitSlop={6}
      className="bg-surface border border-border items-center justify-center"
      style={{
        position: "absolute",
        top,
        [side]: -6,
        width: 34,
        height: 34,
        borderRadius: 17,
        opacity: enabled ? 1 : 0.4,
        zIndex: 2,
        ...cardShadow,
      }}
    >
      <Ionicons name={side === "left" ? "chevron-back" : "chevron-forward"} size={18} color={enabled ? colors.primaryDark : colors.muted} />
    </Pressable>
  );
}
