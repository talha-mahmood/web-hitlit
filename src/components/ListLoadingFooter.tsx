import { View, ActivityIndicator } from "react-native";
import { colors } from "../constants/theme";

// Small spinner at the bottom of a listing page while more cards are on
// their way (see useIncrementalList).
export default function ListLoadingFooter({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <View style={{ paddingVertical: 16, alignItems: "center" }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}
