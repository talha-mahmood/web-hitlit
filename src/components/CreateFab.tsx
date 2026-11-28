import { useState } from "react";
import { Pressable } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { colors } from "../constants/theme";
import CreateMenuSheet, { type CreateChoice } from "./CreateMenuSheet";

// Floating Create (+) button — bottom-right of the Home screen, just above
// the tab bar. Opens the Create menu; each option opens the create flow it
// already has elsewhere in the app (no new create logic). initial:false keeps
// the tab's own root screen underneath, so Back returns to it.
export default function CreateFab() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const [open, setOpen] = useState(false);

  const onCreate = (choice: CreateChoice) => {
    setOpen(false);
    const go = (tab: "Home" | "Scorecard", screen: string, params?: object) =>
      navigation.navigate(tab, { screen, params, initial: false });
    // Match → the chosen sport's own new-match screen (Scorecard tab).
    if (choice.kind === "match") return go("Scorecard", choice.route);
    switch (choice.option) {
      case "game":
        return go("Home", "GamesList", { gameType: "REGULAR", openCreate: Date.now() });
      case "tournament":
        return go("Home", "GamesList", { gameType: "TOURNAMENT", openCreate: Date.now() });
      case "event":
        return go("Home", "HostEvent");
      case "team":
        return go("Home", "CreateSquad", { presetType: "team", lockType: true });
      case "club":
        return go("Home", "CreateSquad", { presetType: "club", lockType: true });
      case "training_camp":
        return go("Home", "CreateSquad", { presetType: "training_camp", lockType: true });
    }
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Create"
        hitSlop={6}
        style={{
          position: "absolute",
          right: 16,
          bottom: 14,
          width: 58,
          height: 58,
          borderRadius: 19,
          shadowColor: colors.blaze,
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: 0.45,
          shadowRadius: 12,
          elevation: 10,
        }}
      >
        <LinearGradient
          colors={colors.sunset}
          locations={colors.sunsetLocations}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ flex: 1, borderRadius: 19, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name="add" size={32} color={colors.onPrimary} />
        </LinearGradient>
      </Pressable>
      <CreateMenuSheet visible={open} onClose={() => setOpen(false)} onSelect={onCreate} />
    </>
  );
}
