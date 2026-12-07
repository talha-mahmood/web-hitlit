import { useCallback, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, ScrollView, Pressable, BackHandler } from "react-native";
import Image from "../../components/images/OptimizedImage";
import Svg, { Circle, Path, Rect, Text as SvgText } from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useIsFocused, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import Bouncy from "../../components/Bouncy";
import GradientFill from "../../components/GradientFill";
import { getSportImage } from "../../lib/sportImages";
import { getSportIcon } from "../../lib/sportIcons";
import type { ScorecardStackParamList } from "../../navigation/ScorecardStackNavigator";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import { useSportFilterStore } from "../../store/sportFilterStore";
import { useSports } from "../../hooks/useSports";
import { classifySportKind } from "../../lib/genericSportStats";

type Nav = NativeStackNavigationProp<ScorecardStackParamList, "ScorecardHome">;

// Pastel disc behind each sport's photo (matches the design mock-up).
const SPORT_DISC: Record<string, string> = {
  cricket: "#DCF5E4",
  padel: "#FEF3D6",
  football: "#E0ECFB",
  badminton: "#DDF4E6",
  pickleball: "#EAE6F8",
  tennis: "#FCE8EA",
  "table tennis": "#DCE9FA",
};

// Same sport photos/icons used for the "Filter by Sport" tiles on the home
// screen (see getSportImage/getSportIcon + HomeSportTile), shown in a round
// pastel disc. The photos have a white backdrop, so they're multiplied onto the
// disc colour — the white turns into the pastel and the equipment keeps its
// colours.
function SportCard({
  sportName,
  title,
  subtitle,
  onPress,
  picked = false,
}: {
  sportName: string;
  title: string;
  subtitle: string;
  onPress: () => void;
  // The app-wide sport pick (sportFilterStore) — outlined and listed first.
  picked?: boolean;
}) {
  const photo = getSportImage(sportName);
  const { icon, bg, fg } = getSportIcon(sportName);
    // A card only turns green while it's being pressed.
  const [active, setActive] = useState(false);

  const body = (
    <View className="flex-row items-center" style={{ padding: 9, gap: 10 }}>
      <LinearGradient
        colors={["#3A1609", "#14141F"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        className="items-center justify-center overflow-hidden"
        style={{ width: 60, height: 60, borderRadius: 16, padding: 7 }}
      >
        {photo ? (
          <Image source={photo} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
        ) : (
          <MaterialCommunityIcons name={icon} size={28} color={fg} />
        )}
      </LinearGradient>
      <View className="flex-1">
        <Text className="text-ink font-black" style={{ fontSize: 18 }}>
          {title}
        </Text>
        <Text className="text-muted mt-0.5" style={{ fontSize: 11.5, lineHeight: 15 }}>
          {subtitle}
        </Text>
      </View>
      {active ? (
        <GradientFill className="items-center justify-center" style={{ width: 32, height: 32, borderRadius: 10, ...primaryButtonShadow }}>
          <Ionicons name="chevron-forward" size={15} color="white" />
        </GradientFill>
      ) : (
        <View
          className="items-center justify-center"
          style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.primaryLight }}
        >
          <Ionicons name="chevron-forward" size={15} color={colors.primaryDark} />
        </View>
      )}
    </View>
  );

  return (
    // Shadow + border live on a plain View (exactly PlayerStatCards.tsx's
    // own card container: backgroundColor white + ...cardShadow +
    // borderRadius), not on the Bouncy/AnimatedPressable itself — Bouncy
    // nests inside, carrying only the press-scale animation, so the card's
    // visible edge is guaranteed to render the same reliable way the
    // Profile section's cards do.
    <View
      style={{
        backgroundColor: colors.surface,
        ...cardShadow,
        borderRadius: 24,
        borderWidth: 1.5,
        borderColor: active || picked ? colors.primary : colors.border,
      }}
    >
      <Bouncy
        onPress={onPress}
        onPressIn={() => setActive(true)}
        onPressOut={() => setActive(false)}
        scaleTo={0.97}
      >
        {active ? (
          <LinearGradient
            colors={["#FFE8DE", colors.primaryLight]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ borderRadius: 22.5 }}
          >
            {body}
          </LinearGradient>
        ) : (
          <View className="rounded-3xl bg-surface">{body}</View>
        )}
      </Bouncy>
    </View>
  );
}

// Soft scoreboard-and-trophy mascot with the "Keep Score Keep Playing" tagline,
// sitting in the top-right of the header.
function HeaderArt() {
  return (
    <View pointerEvents="none" className="flex-row items-center" style={{ gap: 4 }}>
      <Svg width={52} height={72} viewBox="0 0 52 72">
        {/* Scoreboard */}
        <Rect x={6} y={2} width={40} height={28} rx={6} fill="#FF7A45" />
        <Rect x={10} y={6} width={32} height={20} rx={4} fill="#FFE8DE" stroke="#FF5A1F" strokeWidth={1} />
        <SvgText x={26} y={21} fontSize={12} fontWeight="bold" fill={colors.primaryDark} textAnchor="middle">
          0-0
        </SvgText>
        <Rect x={13} y={30} width={4} height={10} rx={2} fill="#FF7A45" />
        <Rect x={35} y={30} width={4} height={10} rx={2} fill="#FF7A45" />
        {/* Trophy */}
        <Path d="M14 42h24v6c0 8-5 12-12 12s-12-4-12-12z" fill="#FFCDB6" stroke="#FF5A1F" strokeWidth={1} />
        <Path d="M14 44c-6 0-8 3-6 7 1 2 4 3 7 3M38 44c6 0 8 3 6 7-1 2-4 3-7 3" fill="none" stroke="#FF5A1F" strokeWidth={1.5} />
        <Rect x={23} y={60} width={6} height={5} fill="#FF7A45" />
        <Rect x={16} y={65} width={20} height={5} rx={2} fill="#FF7A45" />
        <Circle cx={8} cy={66} r={4.5} fill="#FFE8DE" stroke="#FF5A1F" strokeWidth={1} />
      </Svg>
      <View>
        <Text
          style={{ fontSize: 11, lineHeight: 14, fontStyle: "italic", fontWeight: "700", color: colors.muted }}
        >
          {"Keep\nScore\nKeep Playing"}
        </Text>
        <Svg width={70} height={8} viewBox="0 0 70 8">
          <Path d="M2 5c14-4 34-4 60-1" fill="none" stroke="#FFCDB6" strokeWidth={2} strokeLinecap="round" />
        </Svg>
      </View>
    </View>
  );
}

const SCORECARD_CARDS: { sportName: string; title: string; subtitle: string; route: "CricketHome" | "PadelHome" | "FootballHome" | "BadmintonHome" | "PickleballHome" | "TennisHome" | "TableTennisHome" }[] = [
  { sportName: "cricket", title: "Cricket", subtitle: "Ball-by-ball scoring with full innings & wickets", route: "CricketHome" },
  { sportName: "padel", title: "Padel", subtitle: "Points, games & sets — FIP scoring rules", route: "PadelHome" },
  { sportName: "football", title: "Football", subtitle: "Live match clock, halves, extra time & penalties", route: "FootballHome" },
  { sportName: "badminton", title: "Badminton", subtitle: "Rally scoring to 21, with the 29-29 golden point rule", route: "BadmintonHome" },
  { sportName: "pickleball", title: "Pickleball", subtitle: "Side-out or rally scoring, singles & doubles", route: "PickleballHome" },
  { sportName: "tennis", title: "Tennis", subtitle: "Points, games & sets with game/break/set/match point", route: "TennisHome" },
  { sportName: "table tennis", title: "Table Tennis", subtitle: "11-point games, best of 5 or 7", route: "TableTennisHome" },
];

export default function ScorecardHomeScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  // The app-wide sport pick decides which sport card is highlighted/first.
  const globalSportId = useSportFilterStore((st) => st.sportId);
  const { data: allSports } = useSports();
  const pickedName = (allSports ?? []).find((sp) => sp.id === globalSportId)?.name;
  const pickedKind = classifySportKind(pickedName);
  const pickedCard = pickedKind === "cricket" ? "cricket" : pickedName ? SCORECARD_CARDS.find((c) => c.sportName === pickedName.trim().toLowerCase() || c.sportName === pickedKind)?.sportName ?? null : null;
  const orderedCards = pickedCard ? [...SCORECARD_CARDS.filter((c) => c.sportName === pickedCard), ...SCORECARD_CARDS.filter((c) => c.sportName !== pickedCard)] : SCORECARD_CARDS;

  // Scorecard is a bottom-tab root — the phone's hardware/gesture back
  // button should take the user to the Home tab instead of exiting the app.
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        if (navigation.canGoBack()) return false;
        navigation.getParent<BottomTabNavigationProp<MainTabParamList>>()?.navigate("Home");
        return true;
      };
      const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress);
      return () => subscription.remove();
    }, [navigation])
  );

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook 061 header: back button, title and subtitle only. */}
      <BrandHeader style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 11 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.getParent<BottomTabNavigationProp<MainTabParamList>>()?.navigate("Home")} />
          <BrandHeaderTitle title="Scorecard" subtitle="Live score your game" />
        </View>
      </BrandHeader>

      {/* gap stays just above cardShadow's own reach (offset 6 + radius 12
          ≈ 18px) — any tighter and a card's shadow gets painted over by the
          next card's opaque white background instead of actually being
          visible. */}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24, paddingTop: 20, gap: 10 }} style={{ marginTop: 0 }}>
        {orderedCards.map((card) => (
          <SportCard
            key={card.sportName}
            sportName={card.sportName}
            title={card.title}
            subtitle={card.subtitle}
            picked={card.sportName === pickedCard}
            onPress={() => navigation.navigate(card.route)}
          />
        ))}
      </ScrollView>
    </View>
  );
}
