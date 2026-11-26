import { useEffect, useState } from "react";
import { Modal, View, Text, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, heroShadow, cardShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import Image from "./images/OptimizedImage";
import { getSportImage } from "../lib/sportImages";
import { getSportIcon } from "../lib/sportIcons";

export type CreateOption = "game" | "tournament" | "event" | "team" | "club" | "training_camp";

// The new-match screen of each sport's scorecard (Scorecard tab).
export type MatchRoute =
  | "NewMatch"
  | "PadelNewMatch"
  | "FootballNewMatch"
  | "BadmintonNewMatch"
  | "PickleballNewMatch"
  | "TennisNewMatch"
  | "TableTennisNewMatch";

export type CreateChoice = { kind: "create"; option: CreateOption } | { kind: "match"; route: MatchRoute };

type Icon = { lib: "ion"; name: keyof typeof Ionicons.glyphMap } | { lib: "mci"; name: keyof typeof MaterialCommunityIcons.glyphMap };

const ITEMS: { key: CreateOption; title: string; sub: string; icon: Icon }[] = [
  { key: "game", title: "Game", sub: "Pick-up game, invite players", icon: { lib: "ion", name: "football" } },
  { key: "tournament", title: "Tournament", sub: "Teams, fixtures & standings", icon: { lib: "ion", name: "trophy" } },
  { key: "event", title: "Event", sub: "Host an event or meetup", icon: { lib: "ion", name: "calendar" } },
  { key: "team", title: "Team", sub: "Build your squad", icon: { lib: "ion", name: "people" } },
  { key: "club", title: "Club", sub: "Start a sports club", icon: { lib: "ion", name: "shield" } },
  { key: "training_camp", title: "Training Camp", sub: "Coach & train players", icon: { lib: "ion", name: "flame" } },
];

// Same sports, order and photos as the Scorecard tab's sport list.
const SPORTS: { sport: string; title: string; route: MatchRoute }[] = [
  { sport: "cricket", title: "Cricket", route: "NewMatch" },
  { sport: "padel", title: "Padel", route: "PadelNewMatch" },
  { sport: "football", title: "Football", route: "FootballNewMatch" },
  { sport: "badminton", title: "Badminton", route: "BadmintonNewMatch" },
  { sport: "pickleball", title: "Pickleball", route: "PickleballNewMatch" },
  { sport: "tennis", title: "Tennis", route: "TennisNewMatch" },
  { sport: "table tennis", title: "Table Tennis", route: "TableTennisNewMatch" },
];

const TITLE = { fontFamily: "BarlowCondensed-BlackItalic", fontSize: 17, textTransform: "uppercase" } as const;

function IconTile({ icon }: { icon: Icon }) {
  return (
    <GradientFill style={{ width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" }}>
      {icon.lib === "ion" ? (
        <Ionicons name={icon.name} size={20} color={colors.onPrimary} />
      ) : (
        <MaterialCommunityIcons name={icon.name} size={21} color={colors.onPrimary} />
      )}
    </GradientFill>
  );
}

function SportTile({ sport, title, onPress }: { sport: string; title: string; onPress: () => void }) {
  const photo = getSportImage(sport);
  const { icon, fg } = getSportIcon(sport);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Create a ${title} match`}
      className="bg-surface rounded-2xl flex-row items-center"
      style={{ width: "48.5%", padding: 9, gap: 10, ...cardShadow }}
    >
      <LinearGradient
        colors={["#3A1609", "#14141F"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        className="items-center justify-center overflow-hidden"
        style={{ width: 46, height: 46, borderRadius: 13, padding: 5 }}
      >
        {photo ? (
          <Image source={photo} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
        ) : (
          <MaterialCommunityIcons name={icon} size={24} color={fg} />
        )}
      </LinearGradient>
      <Text className="text-ink flex-1" numberOfLines={1} style={TITLE}>
        {title}
      </Text>
    </Pressable>
  );
}

// Bottom sheet opened by the tab bar's Create (+) button — "What do you want
// to create?" Same sheet shape as the app's other pickers (drag handle,
// title/subtitle, X), options as rounded-2xl cards with a Sunset icon tile.
// "Match" opens a second step in the same sheet to pick the sport; the tab
// bar then opens that sport's new-match screen.
export default function CreateMenuSheet({
  visible,
  onClose,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (choice: CreateChoice) => void;
}) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<"menu" | "sport">("menu");

  // Always open on the main menu.
  useEffect(() => {
    if (visible) setStep("menu");
  }, [visible]);

  const onBack = () => (step === "sport" ? setStep("menu") : onClose());

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onBack} statusBarTranslucent>
      <Pressable className="flex-1 bg-black/40" onPress={onClose} accessibilityLabel="Close create menu" />
      <View
        className="bg-sheet rounded-t-[26px]"
        style={{ paddingBottom: 20 + insets.bottom, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
      >
        <View className="items-center pt-2.5 pb-1">
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border }} />
        </View>

        <View className="flex-row items-start justify-between px-5 pt-3 pb-4" style={{ gap: 10 }}>
          {step === "sport" ? (
            <Pressable
              onPress={() => setStep("menu")}
              className="items-center justify-center"
              style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised }}
              hitSlop={6}
              accessibilityLabel="Back"
            >
              <Ionicons name="chevron-back" size={18} color={colors.ink} />
            </Pressable>
          ) : null}
          <View className="flex-1">
            <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase" }}>
              {step === "sport" ? "Create a Match" : "Create"}
            </Text>
            <Text className="text-muted" style={{ fontSize: 13.5, marginTop: 2 }}>
              {step === "sport" ? "Pick the sport to score" : "What do you want to create?"}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            className="items-center justify-center"
            style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised }}
            hitSlop={6}
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={18} color={colors.ink} />
          </Pressable>
        </View>

        {step === "menu" ? (
          <View className="flex-row flex-wrap justify-between px-5" style={{ rowGap: 10 }}>
            {ITEMS.map((item) => (
              <Pressable
                key={item.key}
                onPress={() => onSelect({ kind: "create", option: item.key })}
                accessibilityRole="button"
                accessibilityLabel={`Create ${item.title}`}
                className="bg-surface rounded-2xl"
                style={{ width: "48.5%", padding: 12, ...cardShadow }}
              >
                <View style={{ marginBottom: 9 }}>
                  <IconTile icon={item.icon} />
                </View>
                <Text className="text-ink" numberOfLines={1} style={TITLE}>
                  {item.title}
                </Text>
                <Text className="text-muted" numberOfLines={2} style={{ fontSize: 11.5, lineHeight: 15, marginTop: 3 }}>
                  {item.sub}
                </Text>
              </Pressable>
            ))}
            {/* Match — one card for every sport; the sport is picked next. */}
            <Pressable
              onPress={() => setStep("sport")}
              accessibilityRole="button"
              accessibilityLabel="Create a Match"
              className="bg-surface rounded-2xl flex-row items-center"
              style={{ width: "100%", padding: 12, gap: 12, ...cardShadow }}
            >
              <IconTile icon={{ lib: "mci", name: "scoreboard-outline" }} />
              <View className="flex-1">
                <Text className="text-ink" numberOfLines={1} style={TITLE}>
                  Match
                </Text>
                <Text className="text-muted" numberOfLines={2} style={{ fontSize: 11.5, lineHeight: 15, marginTop: 3 }}>
                  Pick a sport, then score it live: cricket, football, padel & more
                </Text>
              </View>
              <View
                className="items-center justify-center"
                style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.primaryLight }}
              >
                <Ionicons name="chevron-forward" size={15} color={colors.primaryDark} />
              </View>
            </Pressable>
          </View>
        ) : (
          <View className="flex-row flex-wrap justify-between px-5" style={{ rowGap: 10 }}>
            {SPORTS.map((s) => (
              <SportTile key={s.route} sport={s.sport} title={s.title} onPress={() => onSelect({ kind: "match", route: s.route })} />
            ))}
          </View>
        )}
      </View>
    </Modal>
  );
}
