import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, Modal, PanResponder, View, Text, Pressable, ScrollView, useWindowDimensions, type ImageSourcePropType } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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

const ITEMS: { key: CreateOption; title: string; sub: string; photo?: string; icon: Icon }[] = [
  { key: "game", title: "Game", sub: "Invite players to your game", icon: { lib: "ion", name: "football" } },
  { key: "tournament", title: "Tournament", sub: "Bring players together and compete", icon: { lib: "ion", name: "trophy" } },
  { key: "event", title: "Event", sub: "Host an event or meetup", icon: { lib: "ion", name: "calendar" } },
  { key: "team", title: "Team", sub: "Build your squad", icon: { lib: "ion", name: "people" } },
  { key: "club", title: "Club", sub: "Start a sports club", icon: { lib: "ion", name: "shield" } },
  { key: "training_camp", title: "Training Camp", sub: "Coach & train players", icon: { lib: "ion", name: "flame" } },
];

// Same sports, order and photos as the Scorecard tab's sport list.
const SPORTS: { sport: string; title: string; sub: string; route: MatchRoute }[] = [
  { sport: "cricket", title: "Cricket", sub: "Ball-by-ball scoring", route: "NewMatch" },
  { sport: "padel", title: "Padel", sub: "FIP scoring rules", route: "PadelNewMatch" },
  { sport: "football", title: "Football", sub: "Live match clock", route: "FootballNewMatch" },
  { sport: "badminton", title: "Badminton", sub: "Rally scoring to 21", route: "BadmintonNewMatch" },
  { sport: "pickleball", title: "Pickleball", sub: "Singles & doubles", route: "PickleballNewMatch" },
  { sport: "tennis", title: "Tennis", sub: "Games, sets & points", route: "TennisNewMatch" },
  { sport: "table tennis", title: "Table Tennis", sub: "11-point games", route: "TableTennisNewMatch" },
];

// One card — the brandbook's "Create — choose type" card: a 56px photo (or
// Sunset icon tile), a big condensed title and a one-line description,
// centred; an orange outline while pressed.
function TypeCard({
  title,
  sub,
  photo,
  icon,
  wide,
  onPress,
}: {
  title: string;
  sub: string;
  photo?: ImageSourcePropType | null;
  icon?: Icon;
  wide?: boolean;
  onPress: () => void;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={{
        width: wide ? "100%" : "48.5%",
        backgroundColor: colors.surface,
        borderRadius: 16,
        paddingVertical: wide ? 10 : 11,
        paddingHorizontal: 10,
        alignItems: "center",
        flexDirection: wide ? "row" : "column",
        justifyContent: "center",
        gap: wide ? 10 : 0,
        borderWidth: 2,
        borderColor: pressed ? colors.primary : "transparent",
        ...cardShadow,
      }}
    >
      {photo ? (
        <Image source={photo} style={{ width: 38, height: 38 }} resizeMode="contain" />
      ) : icon ? (
        <GradientFill style={{ width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" }}>
          {icon.lib === "ion" ? (
            <Ionicons name={icon.name} size={20} color={colors.onPrimary} />
          ) : (
            <MaterialCommunityIcons name={icon.name} size={21} color={colors.onPrimary} />
          )}
        </GradientFill>
      ) : null}
      <View style={{ alignItems: wide ? "flex-start" : "center", flexShrink: 1 }}>
        <Text className="text-ink" numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 16, lineHeight: 19, textTransform: "uppercase", marginTop: wide ? 0 : 4 }}>
          {title}
        </Text>
        <Text className="text-muted" numberOfLines={1} style={{ fontSize: 10.5, lineHeight: 14, textAlign: wide ? "left" : "center" }}>
          {sub}
        </Text>
      </View>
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
  onDismissed,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (choice: CreateChoice) => void;
  // iOS only: called once the sheet has fully slid away (another popup can
  // only be presented after that on iOS).
  onDismissed?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // Cards scroll inside the sheet on short screens.
  const maxListHeight = Math.max(260, height * 0.86 - 120 - insets.top - insets.bottom);
  const [step, setStep] = useState<"menu" | "sport">("menu");

  // Always open on the main menu.
  useEffect(() => {
    if (visible) setStep("menu");
  }, [visible]);

  const onBack = () => (step === "sport" ? setStep("menu") : onClose());

  // Swipe down to close: dragging the sheet down (from anywhere on it, while
  // its list is scrolled to the top) follows the finger; let go far or fast
  // enough and it closes, otherwise it springs back.
  const dragY = useRef(new Animated.Value(0)).current;
  const scrollTop = useRef(0);
  // A new step shows a fresh list, scrolled to the top.
  useEffect(() => {
    scrollTop.current = 0;
  }, [step, visible]);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Every open starts with the sheet in place (also after a swipe-close).
  useLayoutEffect(() => {
    if (visible) {
      dragY.stopAnimation();
      dragY.setValue(0);
    }
  }, [visible, dragY]);
  // JS-driven (not native) so the sheet's touch areas always match where it
  // is drawn — a native-driven drag left the X untappable after a swipe-close.
  const dragHandlers = useMemo(
    () => ({
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_: unknown, g: { dy: number }) => dragY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_: unknown, g: { dy: number; vy: number }) => {
        if (g.dy > 110 || g.vy > 1.1) {
          Animated.timing(dragY, { toValue: height, duration: 180, useNativeDriver: false }).start(() => onCloseRef.current());
        } else {
          Animated.spring(dragY, { toValue: 0, useNativeDriver: false, bounciness: 4 }).start();
        }
      },
      onPanResponderTerminate: () => Animated.spring(dragY, { toValue: 0, useNativeDriver: false }).start(),
    }),
    [dragY, height]
  );
  // Anywhere on the sheet: a clear downward drag while the list is at the top.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5 && scrollTop.current <= 0,
        ...dragHandlers,
      }),
    [dragHandlers]
  );
  // The grab handle (the line above "Create"): takes the drag right away.
  const handlePan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
        ...dragHandlers,
      }),
    [dragHandlers]
  );

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onBack} onDismiss={onDismissed} statusBarTranslucent>
      {/* The shade fades out as the sheet is dragged down, so nothing is
          left behind once it is swiped closed. */}
      <Animated.View
        style={{
          flex: 1,
          opacity: dragY.interpolate({ inputRange: [0, Math.max(1, height * 0.6)], outputRange: [1, 0], extrapolate: "clamp" }),
        }}
      >
        <Pressable className="flex-1 bg-black/40" onPress={onClose} accessibilityLabel="Close create menu" />
      </Animated.View>
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateY: dragY }] }}>
      <View
        className="bg-sheet rounded-t-[26px]"
        style={{ paddingBottom: 20 + insets.bottom, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
      >
        <View {...handlePan.panHandlers} className="items-center pt-2.5 pb-1">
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
          <View className="flex-1" {...handlePan.panHandlers}>
            <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase" }}>
              {step === "sport" ? "Create a Match" : "Create"}
            </Text>
            <Text className="text-muted" style={{ fontSize: 13.5, marginTop: 2 }}>
              {step === "sport" ? "Pick the sport to score" : "What do you want to create?"}
            </Text>
          </View>
          <Pressable
            // Closes on touch, so the tap can never be lost to the swipe.
            onPressIn={onClose}
            // Screen readers activate with onPress.
            onPress={onClose}
            className="items-center justify-center"
            style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised }}
            hitSlop={6}
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={18} color={colors.ink} />
          </Pressable>
        </View>

        <ScrollView
          key={step}
          onScroll={(e) => {
            scrollTop.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          style={{ maxHeight: maxListHeight }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 4 }} showsVerticalScrollIndicator={false}>
          {step === "menu" ? (
            <View className="flex-row flex-wrap justify-between" style={{ rowGap: 8 }}>
              {ITEMS.map((item) => (
                <TypeCard
                  key={item.key}
                  title={item.title}
                  sub={item.sub}
                  photo={item.photo ? getSportImage(item.photo) : null}
                  icon={item.icon}
                  onPress={() => onSelect({ kind: "create", option: item.key })}
                />
              ))}
              {/* Scorecard — one card for every sport; the sport is picked next. */}
              <TypeCard
                wide
                title="Scorecard"
                sub="Pick a sport, then score it live"
                icon={{ lib: "mci", name: "scoreboard-outline" }}
                onPress={() => setStep("sport")}
              />
            </View>
          ) : (
            <View className="flex-row flex-wrap justify-between" style={{ rowGap: 8 }}>
              {SPORTS.map((sp) => (
                <TypeCard
                  key={sp.route}
                  title={sp.title}
                  sub={sp.sub}
                  photo={getSportImage(sp.sport)}
                  icon={{ lib: "mci", name: getSportIcon(sp.sport).icon }}
                  onPress={() => onSelect({ kind: "match", route: sp.route })}
                />
              ))}
            </View>
          )}
        </ScrollView>
      </View>
      </Animated.View>
    </Modal>
  );
}
