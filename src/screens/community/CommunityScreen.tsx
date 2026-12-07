import { useCallback, useEffect, useState, type ReactNode } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, Pressable, ScrollView, Dimensions, BackHandler } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useIsFocused, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, cardShadow } from "../../constants/theme";
import Bouncy from "../../components/Bouncy";
import type { CommunityStackParamList } from "../../navigation/CommunityStackNavigator";
import PlayersDashboardContent from "../players/PlayersDashboardContent";
import CommunityChatContent from "./CommunityChatContent";
import { ChatIcon, CrowdIcon, EventsIcon, FindPlayersIcon, WhistleIcon } from "../../components/CommunityIcons";

type Nav = NativeStackNavigationProp<CommunityStackParamList, "CommunityHome">;
type Segment = "community" | "players" | "chat";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
// The cards run almost edge to edge: a slim margin on each side and a slim
// gap between the two columns, so each card is as wide as the screen allows.
// Wide enough to clear cardShadow's own reach (offset 6 + radius 12) on
// every side — any tighter and a card's shadow gets painted over by its
// neighbor (the next sibling's opaque white background fully covers
// whatever shadow bled into that gap) instead of actually being visible.
const GRID_SIDE_PADDING = 16;
const GRID_COL_GAP = 16;
const CARD_WIDTH = Math.floor((SCREEN_WIDTH - GRID_SIDE_PADDING * 2 - GRID_COL_GAP) / 2);
const CARD_TEXT_HEIGHT = 58;

// Every card uses a provided illustration that already has its own title +
// subtitle baked into the image itself — no extra text/icon overlay needed,
// except the Create Squad card, which gets a banner-image-then-title layout
// copied from VenueListCard (VenuesListScreen.tsx): a top image, then a
// padded title/subtitle block underneath.
function ImageCard({
  source,
  visual,
  onPress,
  title,
  description,
  width,
  height,
}: {
  width: number;
  // Height of the picture area (the title strip sits under it).
  height: number;
  source?: number;
  // A drawn visual (see HeroVisual) used instead of a picture.
  visual?: ReactNode;
  onPress: () => void;
  title: string;
  description: string;
}) {
  return (
    <Bouncy
      onPress={onPress}
      scaleTo={0.97}
      style={{
        backgroundColor: colors.surface,
        ...cardShadow,
        width,
        borderRadius: 22,
      }}
    >
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: 22,
          overflow: "hidden",
        }}
      >
        {/* IMAGE — stays the same size */}
        {visual ?? (
          <Image
            source={source}
            style={{
              width,
              height,
            }}
            resizeMode="cover"
          />
        )}

        {/* TEXT AREA — this is what gets bigger */}
        <View
          style={{
            height: CARD_TEXT_HEIGHT,
            paddingHorizontal: 10,
            paddingTop: 0,
            paddingBottom: 0,
            justifyContent: "center",
          }}
        >
          <Text
            className="text-ink font-extrabold"
            style={{
              fontSize: 15,
              lineHeight: 18,
              width: width - 20,
            }}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text
            className="text-muted"
            style={{
              fontSize: 10,
              lineHeight: 13,
              width: width - 20,
              marginTop: 2,
            }}
            numberOfLines={1}
          >
            {description}
          </Text>
        </View>

        {/* Border drawn as its own translucent overlay, painted last so it
            sits on top of the image instead of being covered by it (the
            image is flush with the card's top edge). Opacity applies only
            to the border, not the image/text content underneath it. */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            borderRadius: 22,
            borderWidth: 1.5,
            borderColor: colors.border,
            opacity: 5.6,
          }}
        />
      </View>
    </Bouncy>
  );
}

// Drawn artwork for the two feature cards (Top Players / Community Chat) that
// have no bundled picture: a green gradient tile with soft circles and a big
// icon, sized like the pictures on the other four cards.
function HeroVisual({
  colorsFrom,
  icon,
  accentIcons,
  width,
  height,
}: {
  width: number;
  height: number;
  colorsFrom: [string, string];
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  accentIcons: (keyof typeof MaterialCommunityIcons.glyphMap)[];
}) {
  const size = Math.min(width, height);
  return (
    <LinearGradient
      colors={colorsFrom}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width, height, alignItems: "center", justifyContent: "center" }}
    >
      <View
        pointerEvents="none"
        style={{ position: "absolute", width: size * 0.9, height: size * 0.9, borderRadius: size, backgroundColor: colors.surface, opacity: 0.1, top: -size * 0.3, right: -size * 0.3 }}
      />
      <View
        pointerEvents="none"
        style={{ position: "absolute", width: size * 0.6, height: size * 0.6, borderRadius: size, backgroundColor: colors.surface, opacity: 0.08, bottom: -size * 0.2, left: -size * 0.15 }}
      />
      <View
        className="items-center justify-center"
        style={{ width: size * 0.52, height: size * 0.52, borderRadius: size, backgroundColor: "rgba(255,255,255,0.2)" }}
      >
        <MaterialCommunityIcons name={icon} size={size * 0.3} color="white" />
      </View>
      <MaterialCommunityIcons name={accentIcons[0]} size={24} color="white" style={{ position: "absolute", top: 14, left: 14, opacity: 0.6 }} />
      <MaterialCommunityIcons name={accentIcons[1]} size={22} color="white" style={{ position: "absolute", bottom: 14, right: 14, opacity: 0.6 }} />
    </LinearGradient>
  );
}

const COMMUNITY_CARD_WIDTH = Math.floor((SCREEN_WIDTH - 14 * 2 - 12) / 2);
// Picture and text halves are always exactly the same height (brandbook
// 047). The half-height is computed from the space left above the tab bar
// so the two card rows fill the screen with only a small gap beneath them;
// 116 is the brandbook size and the minimum.
const COMMUNITY_CARD_MIN_HALF = 116;

// Brandbook community card: coloured picture panel (icon chip + tilted
// sport cut-out) over a white caption with condensed title.
function BrandCommunityCard({
  title,
  description,
  icon,
  art,
  background,
  dark,
  onPress,
  half = COMMUNITY_CARD_MIN_HALF,
}: {
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  art: (size: number) => React.ReactNode;
  background: readonly [string, string, ...string[]];
  dark?: boolean;
  onPress: () => void;
  half?: number;
}) {
  return (
    // Exact, identical size for every card (brandbook 047): width from the
    // screen (14px side padding, 12px gap) and a fixed height.
    <Bouncy onPress={onPress} scaleTo={0.97} style={{ width: COMMUNITY_CARD_WIDTH, height: half * 2, ...cardShadow, backgroundColor: colors.surface, borderRadius: 18 }}>
      <View className="bg-surface border border-border" style={{ width: COMMUNITY_CARD_WIDTH, height: half * 2, borderRadius: 18, overflow: "hidden" }}>
        <LinearGradient
          colors={background}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ height: half, alignItems: "center", justifyContent: "center", overflow: "hidden" }}
        >
          {dark ? (
            <LinearGradient
              colors={["rgba(255,90,31,0.6)", "rgba(255,90,31,0)"]}
              start={{ x: 0.75, y: 0.2 }}
              end={{ x: 0.1, y: 1 }}
              style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            />
          ) : null}
          <View style={{ transform: [{ rotate: "-8deg" }], shadowColor: "#000", shadowOpacity: 0.28, shadowRadius: 7, shadowOffset: { width: 0, height: 8 } }}>
            {art(Math.round(half * 0.6))}
          </View>
          <View
            className="items-center justify-center"
            style={{ position: "absolute", left: 10, top: 10, width: 34, height: 34, borderRadius: 11, backgroundColor: "rgba(11,11,20,0.5)" }}
          >
            <Ionicons name={icon} size={18} color="#FFFFFF" />
          </View>
        </LinearGradient>
        {/* Fixed caption height (room for a 2-line title + 2-line text) so
            all four cards are exactly the same size, as in the brandbook. */}
        <View style={{ height: half, paddingHorizontal: 12, justifyContent: "center" }}>
          <Text numberOfLines={2} className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 21, lineHeight: 21, textTransform: "uppercase", paddingTop: 2 }}>
            {/* Every title on two lines (first word, then the rest) so all four
                cards line up with no gap under the text. */}
            {title.replace(" ", "\n")}
          </Text>
          <Text numberOfLines={2} className="text-muted" style={{ fontSize: 11.5, lineHeight: 15.5, marginTop: 5 }}>
            {description}
          </Text>
        </View>
      </View>
    </Bouncy>
  );
}

function MyCommunityContent({
  navigation,
  onOpenPlayers,
  onOpenChat,
}: {
  navigation: Nav;
  onOpenPlayers: () => void;
  onOpenChat: () => void;
}) {
  // Fill the visible area: top padding 20 + banner 128 + 18 + two rows
  // (gap 12) + a small 14px gap above the tab bar.
  const [viewportH, setViewportH] = useState(0);
  const half = Math.max(COMMUNITY_CARD_MIN_HALF, Math.floor((viewportH - 20 - 128 - 18 - 12 - 14) / 4));

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        onLayout={(e) => setViewportH(e.nativeEvent.layout.height)}
        contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 20, paddingBottom: 14 }}
      >
        {/* Brandbook banner: Obsidian with a Blaze glow, faint stripes, the
            tilted racket and "Play together, stay active". */}
        <View style={{ height: 128, borderRadius: 20, overflow: "hidden", backgroundColor: "#0B0B14", padding: 16, justifyContent: "flex-end" }}>
          <LinearGradient
            colors={["rgba(255,90,31,0.7)", "rgba(255,90,31,0.18)", "rgba(255,90,31,0)"]}
            locations={[0, 0.45, 0.8]}
            start={{ x: 0.9, y: 0.3 }}
            end={{ x: 0.2, y: 0.9 }}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          />
          {Array.from({ length: 14 }).map((_, i) => (
            <View
              key={i}
              pointerEvents="none"
              style={{ position: "absolute", left: -200, top: -40 + i * 32, width: 800, height: 2, backgroundColor: "rgba(255,255,255,0.04)", transform: [{ rotate: "18deg" }] }}
            />
          ))}
          <View pointerEvents="none" style={{ position: "absolute", right: 12, top: 10, shadowColor: "#000", shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 12 } }}>
            <CrowdIcon width={76} height={60} />
          </View>
          <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 31, lineHeight: 28, color: "#FFFFFF", textTransform: "uppercase", paddingTop: 4 }}>
            Play Together,{"\n"}
            <Text style={{ color: colors.blaze }}>Stay Active</Text>
          </Text>
          <Text style={{ fontSize: 11.5, color: "rgba(255,255,255,0.7)", marginTop: 6 }}>HitLit Community</Text>
        </View>

        <View className="flex-row" style={{ gap: 12, marginTop: 18, alignItems: "flex-start" }}>
          <BrandCommunityCard
            title="Community Chat"
            description="Chat with the community"
            icon="chatbox-outline"
            art={(sz) => <ChatIcon size={sz} c="#0B0B14" k="#FF8A2A" />}
            background={colors.sunset}
            onPress={onOpenChat}
            half={half}
          />
          <BrandCommunityCard
            title="Find Players"
            description="Discover players near you"
            icon="people"
            art={(sz) => <FindPlayersIcon size={sz} c="#FFFFFF" k="#2F5BFF" />}
            background={["#2F5BFF", "#1A35A8"]}
            onPress={onOpenPlayers}
            half={half}
          />
        </View>
        <View className="flex-row" style={{ gap: 12, marginTop: 12, alignItems: "flex-start" }}>
          <BrandCommunityCard
            title="Explore Events"
            description="Discover upcoming events"
            icon="calendar-outline"
            art={(sz) => <EventsIcon size={sz} c="#0B0B14" k="#FFC21A" />}
            background={["#FFC21A", "#F29A00"]}
            onPress={() => navigation.navigate("ExploreEvents")}
            half={half}
          />
          <BrandCommunityCard
            title="Explore Training Camps"
            description="Find training camps near you"
            icon="trophy-outline"
            art={(sz) => <WhistleIcon size={sz} c="#FF8A2A" k="#14141F" />}
            background={["#14141F", "#14141F"]}
            dark
            onPress={() => navigation.navigate("ExploreTrainingCamps")}
            half={half}
          />
        </View>
      </ScrollView>
    </View>
  );
}

export default function CommunityScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const [segment, setSegment] = useState<Segment>("community");

  // The three segments live inside this one screen, so the tab-level
  // "pop the stack to its root" reset (MainTabNavigator) can't reach them.
  // Listen to the *tab's* blur (the parent navigator) — not this screen's own
  // blur, which would also fire when drilling into a player profile and
  // would reset Top Players out from under the user on the way back.
  useEffect(() => {
    return navigation.getParent()?.addListener("blur", () => setSegment("community"));
  }, [navigation]);

  // Community is a bottom-tab root — the phone's hardware/gesture back
  // button should take the user to the Home tab instead of exiting the app,
  // same as the header's own back arrow (only exits when already on Home).
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        // Inside Top Players / Community Chat, back returns to the cards first.
        if (segment !== "community") {
          setSegment("community");
          return true;
        }
        if (navigation.canGoBack()) return false;
        navigation.getParent()?.navigate("Home");
        return true;
      };
      const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress);
      return () => subscription.remove();
    }, [navigation, segment])
  );

  return (
    <View className="flex-1 bg-app">
      {/* Fixed dark header — stays on screen while only the content below switches. */}
      <BrandHeader
        style={{ paddingTop: insets.top + 10, paddingBottom: 18, paddingHorizontal: 16 }}
      >
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => {
              if (segment !== "community") {
                setSegment("community");
                return;
              }
              // Community is a bottom-tab root, so there's usually nothing to
              // pop to — fall back to the Home tab in that case.
              if (navigation.canGoBack()) navigation.goBack();
              else navigation.getParent()?.navigate("Home");
            }} />
          <BrandHeaderTitle title={segment === "players" ? "Top Players" : segment === "chat" ? "Community Chat" : "Community"} />
        </View>
      </BrandHeader>

      {segment === "community" && (
        <MyCommunityContent
          navigation={navigation}
          onOpenPlayers={() => setSegment("players")}
          onOpenChat={() => setSegment("chat")}
        />
      )}
      {/* Top Players / Community Chat sit under the header where the tab bar used to be. */}
      {segment !== "community" && (
      <View style={{ flex: 1, marginTop: 12 }}>
      {segment === "players" && (
        <PlayersDashboardContent
          onPressPlayer={(userId, sport) =>
            navigation.navigate("PlayerProfile", { userId, sportId: sport?.id, sportName: sport?.name })
          }
        />
      )}
      {segment === "chat" && (
        <CommunityChatContent
          onReply={(rootId) => navigation.navigate("CommentThread", { rootId })}
          onOpenProfile={(userId) => navigation.navigate("PlayerProfile", { userId })}
        />
      )}
      </View>
      )}
    </View>
  );
}
