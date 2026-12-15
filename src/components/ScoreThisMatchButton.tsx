import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { cardShadow } from "../constants/theme";
import GradientFill from "./GradientFill";

// The assigned scorer's "Score this Match" button on a match card — same
// look as the match card's other primary action.
export default function ScoreThisMatchButton({ onPress, compact }: { onPress: () => void; compact?: boolean }) {
  return (
    <Pressable onPress={onPress} style={cardShadow} accessibilityRole="button" accessibilityLabel="Score this Match">
      <GradientFill className="flex-row items-center justify-between rounded-2xl px-4" style={{ paddingVertical: compact ? 11 : 14 }}>
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <Ionicons name="clipboard-outline" size={17} color="white" />
          <Text className="text-jazba-white font-bold text-sm">Score this Match</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color="white" />
      </GradientFill>
    </Pressable>
  );
}
