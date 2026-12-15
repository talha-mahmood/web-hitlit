import { useRef, useState } from "react";
import { Platform, Pressable } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { colors } from "../constants/theme";
import CreateMenuSheet, { type CreateChoice } from "./CreateMenuSheet";
import CreateGameModal from "../screens/games/CreateGameModal";
import CreateTournamentModal from "../screens/games/CreateTournamentModal";

// Floating Create (+) button — bottom-right of the Home screen, just above
// the tab bar. Opens the Create menu; each option opens the create flow it
// already has elsewhere in the app (no new create logic). Game/Tournament
// open their popup right over Home; Event/Team/Club/Camp push their create
// page on Home's stack, so Back returns to Home.
export default function CreateFab() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const [open, setOpen] = useState(false);
  // Game / Tournament popups open right here over Home the moment their card
  // is tapped — no trip through the Games list first. Kept mounted (hidden)
  // so the sports they show are already loaded.
  const [gameOpen, setGameOpen] = useState(false);
  const [tournamentOpen, setTournamentOpen] = useState(false);
  // iOS can't present a popup while the Create menu is still sliding away, so
  // there it opens from the menu's onDismiss; Android opens it immediately.
  const pendingPopup = useRef<"game" | "tournament" | null>(null);
  const openPopup = (which: "game" | "tournament") => {
    if (Platform.OS === "ios") {
      pendingPopup.current = which;
      return;
    }
    if (which === "game") setGameOpen(true);
    else setTournamentOpen(true);
  };
  const onMenuDismissed = () => {
    const which = pendingPopup.current;
    pendingPopup.current = null;
    if (which === "game") setGameOpen(true);
    else if (which === "tournament") setTournamentOpen(true);
  };

  const onCreate = (choice: CreateChoice) => {
    setOpen(false);
    const go = (tab: "Scorecard", screen: string, params?: object) =>
      navigation.navigate(tab, { screen, params, initial: false });
    // Match → the chosen sport's own new-match screen (Scorecard tab).
    if (choice.kind === "match") return go("Scorecard", choice.route);
    switch (choice.option) {
      case "game":
        return openPopup("game");
      case "tournament":
        return openPopup("tournament");
      // The (+) button lives on Home, so these open straight in Home's own
      // stack (no hop through the tab navigator).
      case "event":
        return navigation.navigate("HostEvent");
      case "team":
        return navigation.navigate("CreateSquad", { presetType: "team", lockType: true });
      case "club":
        return navigation.navigate("CreateSquad", { presetType: "club", lockType: true });
      case "training_camp":
        return navigation.navigate("CreateSquad", { presetType: "training_camp", lockType: true });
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
          width: 48,
          height: 48,
          borderRadius: 24,
          shadowColor: colors.blaze,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.4,
          shadowRadius: 10,
          elevation: 8,
        }}
      >
        <LinearGradient
          colors={colors.sunset}
          locations={colors.sunsetLocations}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ flex: 1, borderRadius: 24, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name="add" size={26} color={colors.onPrimary} />
        </LinearGradient>
      </Pressable>
      <CreateMenuSheet visible={open} onClose={() => setOpen(false)} onSelect={onCreate} onDismissed={onMenuDismissed} />
      <CreateGameModal visible={gameOpen} onClose={() => setGameOpen(false)} openedOver="home" />
      <CreateTournamentModal visible={tournamentOpen} onClose={() => setTournamentOpen(false)} openedOver="home" />
    </>
  );
}
