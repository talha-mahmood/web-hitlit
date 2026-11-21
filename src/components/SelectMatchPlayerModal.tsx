import { Modal, View, Text, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow } from "../constants/theme";

// Bottom sheet for picking which of a team's (free-text) players scored a
// point — same single-tap-to-pick shell as SelectScorerModal, just over a
// plain list of names instead of tournament members.
export default function SelectMatchPlayerModal({
  visible,
  onClose,
  teamName,
  players,
  onSelect,
  title = "Select a Player",
  subtitle,
  skipLabel,
  onSkip,
}: {
  visible: boolean;
  onClose: () => void;
  teamName: string;
  players: string[];
  onSelect: (playerName: string) => void;
  // Lets this same sheet double as the "who assisted?" step (see
  // FootballLiveScoringScreen's handleSelectGoalScorer/handleSelectAssist)
  // without a second near-identical component.
  title?: string;
  subtitle?: string;
  skipLabel?: string;
  onSkip?: () => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="bg-sheet rounded-t-[26px]"
          style={{ paddingBottom: 20 + insets.bottom, maxHeight: "75%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="items-center pt-2.5 pb-1">
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border }} />
          </View>

          <View className="flex-row items-start justify-between px-5 pt-3 pb-4">
            <View className="flex-1">
              <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase" }}>
                {title}
              </Text>
              <Text className="text-muted" style={{ fontSize: 13.5, marginTop: 2 }}>
                {subtitle ?? `Who scored for ${teamName}?`}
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
            {onSkip && (
              <Pressable
                onPress={onSkip}
                className="flex-row items-center justify-center rounded-2xl px-4 py-3 mb-2"
                style={{ gap: 8, borderWidth: 1.5, borderColor: colors.border, borderStyle: "dashed" }}
              >
                <Text className="font-semibold" style={{ fontSize: 14, color: colors.muted }}>
                  {skipLabel ?? "Skip"}
                </Text>
              </Pressable>
            )}
            {players.length === 0 ? (
              <Text className="text-muted text-sm text-center py-6">No players added for this team.</Text>
            ) : (
              players.map((name, i) => (
                <Pressable
                  key={`${name}-${i}`}
                  onPress={() => onSelect(name)}
                  className="flex-row items-center rounded-2xl px-4 py-3 mb-2"
                  style={{ gap: 10, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface }}
                >
                  <View
                    className="items-center justify-center rounded-full"
                    style={{ width: 36, height: 36, backgroundColor: colors.surfaceOverlay }}
                  >
                    <Text className="font-bold text-sm" style={{ color: colors.muted }}>
                      {name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <Text className="font-semibold flex-1" style={{ fontSize: 14, color: colors.ink }} numberOfLines={1}>
                    {name}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
