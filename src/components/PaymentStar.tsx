import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../constants/theme";

// Small star badge pinned to the corner of a member avatar / team icon:
// green once the host approved that payment receipt, red once rejected.
// Nothing for a pending receipt or no receipt at all.
export default function PaymentStar({
  status,
  size = 16,
  style,
}: {
  status: "pending" | "approved" | "rejected" | null | undefined;
  size?: number;
  style?: object;
}) {
  if (status !== "approved" && status !== "rejected") return null;
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel={status === "approved" ? "Payment approved" : "Payment rejected"}
      style={[
        {
          position: "absolute",
          top: -3,
          right: -3,
          width: size + 4,
          height: size + 4,
          borderRadius: (size + 4) / 2,
          backgroundColor: colors.surface,
          alignItems: "center",
          justifyContent: "center",
          zIndex: 3,
        },
        style,
      ]}
    >
      <Ionicons name="star" size={size} color={status === "approved" ? "#15803D" : "#E11D48"} />
    </View>
  );
}
