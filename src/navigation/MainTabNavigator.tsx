import { useState } from "react";
import { View, Pressable, Text } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SunsetBackdrop } from "../components/GradientFill";
import { createBottomTabNavigator, type BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { StackActions, type NavigatorScreenParams } from "@react-navigation/native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import HomeStackNavigator, { type HomeStackParamList } from "./HomeStackNavigator";
import VenuesStackNavigator, { type VenuesStackParamList } from "./VenuesStackNavigator";
import ProfileStackNavigator, { type ProfileStackParamList } from "./ProfileStackNavigator";
import CommunityStackNavigator, { type CommunityStackParamList } from "./CommunityStackNavigator";
import ScorecardStackNavigator, { type ScorecardStackParamList } from "./ScorecardStackNavigator";
import { colors } from "../constants/theme";
import { useThemeStore, getResolvedTheme } from "../store/themeStore";
import ScorecardTabIcon from "../components/ScorecardTabIcon";
import ProfileTabIcon from "../components/ProfileTabIcon";
import CreateMenuSheet, { type CreateChoice } from "../components/CreateMenuSheet";

export type MainTabParamList = {
  Home: NavigatorScreenParams<HomeStackParamList> | undefined;
  Community: NavigatorScreenParams<CommunityStackParamList> | undefined;
  Scorecard: NavigatorScreenParams<ScorecardStackParamList> | undefined;
  Venues: NavigatorScreenParams<VenuesStackParamList> | undefined;
  Profile: NavigatorScreenParams<ProfileStackParamList> | undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

// Each tab is its own stack navigator that, by default, keeps whatever
// screen you drilled into even after you switch away and back — the user
// wants every tab to instead reset to its own root screen once you've left
// it, no matter how deep you'd navigated. `blur` fires when a tab loses
// focus (i.e. the moment you switch to a different tab); popping that
// tab's own nested stack back to its top there means it's already reset by
// the time you return to it. The action carries an explicit `target` (the
// nested stack's own state key) so it's routed straight to that stack
// instead of bubbling to a navigator that doesn't understand it.
function resetTabOnBlur({ navigation, route }: { navigation: any; route: { key: string } }) {
  return {
    blur: () => {
      const tabRoute = navigation.getState().routes.find((r: { key: string }) => r.key === route.key);
      if (tabRoute?.state && tabRoute.state.index > 0) {
        navigation.dispatch({ ...StackActions.popToTop(), target: tabRoute.state.key });
      }
    },
  };
}

// Solid (filled) glyphs, not the "-outline" variants — those have a hollow
// center that reads as an empty icon instead of a solid grey/green shape.
const ICONS: Partial<Record<keyof MainTabParamList, keyof typeof Ionicons.glyphMap>> = {
  Home: "home",
  Venues: "location",
};
// Ionicons only has a two-person "people" glyph — MaterialCommunityIcons'
// "account-group" is the same idea with a third figure, which is what
// Community's icon should look like. (Scorecard uses its own SVG icon —
// see ScorecardTabIcon.)
const COMMUNITY_ICON = "account-group" as const;

function TabIcon({ name, color, size }: { name: keyof MainTabParamList; color: string; size: number }) {
  if (name === "Community") return <MaterialCommunityIcons name={COMMUNITY_ICON} color={color} size={size} />;
  if (name === "Scorecard") return <ScorecardTabIcon color={color} size={size} />;
  if (name === "Profile") return <ProfileTabIcon color={color} size={size} />;
  return <Ionicons name={ICONS[name]!} color={color} size={size} />;
}

// HitLit 2.0 tab bar: a raised dark bar where the active tab is a Blaze pill
// with its label and the others are icon-only. Visual only — presses use
// React Navigation's standard tabPress/tabLongPress events, so every
// listener (e.g. resetTabOnBlur) behaves exactly as with the stock bar.
function BrandTabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const preference = useThemeStore((s) => s.preference);
  const systemTheme = useThemeStore((s) => s.systemTheme);
  const isLight = getResolvedTheme({ ...useThemeStore.getState(), preference, systemTheme }) === "light";
  const barColor = isLight ? "#14141F" : "#28283C";
  const idleColor = isLight ? "#8A8AA3" : "#B4B4CC";
  const [createOpen, setCreateOpen] = useState(false);

  // Create (+) menu → open the same create flow each option already has
  // elsewhere in the app (no new create logic). initial:false keeps the
  // tab's own root screen underneath, so Back returns to it.
  const onCreate = (choice: CreateChoice) => {
    setCreateOpen(false);
    const go = (tab: keyof MainTabParamList, screen: string, params?: object) =>
      navigation.navigate(tab, { screen, params, initial: false } as never);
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

  // Raised Sunset tile with an Obsidian plus, ringed in the bar colour so it
  // looks cut into the bar (brandbook: bottom tab bar · Create button).
  const createButton = (
    <Pressable
      key="create"
      onPress={() => setCreateOpen(true)}
      accessibilityRole="button"
      accessibilityLabel="Create"
      hitSlop={6}
      style={{ width: 62, height: 48, alignItems: "center", justifyContent: "center" }}
    >
      <View
        style={{
          width: 62,
          height: 62,
          borderRadius: 21,
          backgroundColor: barColor,
          padding: 5,
          transform: [{ translateY: -17 }],
          shadowColor: colors.blaze,
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: 0.5,
          shadowRadius: 12,
          elevation: 10,
        }}
      >
        <LinearGradient
          colors={colors.sunset}
          locations={colors.sunsetLocations}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ flex: 1, borderRadius: 16, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name="add" size={32} color={colors.onPrimary} />
        </LinearGradient>
      </View>
    </Pressable>
  );

  return (
    // Outer strip on the page colour + inset rounded bar = the brandbook's
    // floating tab bar, while still taking its own layout space so no
    // screen content is ever covered.
    <View style={{ backgroundColor: colors.background, paddingHorizontal: 12, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 12) }}>
    <View
      style={{
        backgroundColor: barColor,
        height: 66,
        paddingHorizontal: 8,
        borderRadius: 24,
        borderWidth: isLight ? 0 : 1,
        borderColor: "rgba(255,255,255,0.14)",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-around",
        shadowColor: "#000000",
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: isLight ? 0.35 : 0.7,
        shadowRadius: 20,
        elevation: 16,
      }}
    >
      {state.routes.flatMap((route, index) => {
        // Profile has no button in the bar (it's opened from the avatar on
        // Home); its screen stays registered so every navigate("Profile")
        // keeps working.
        if (route.name === "Profile") return [];
        const focused = state.index === index;
        const { options } = descriptors[route.key];
        const label = route.name;
        const onPress = () => {
          const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        const onLongPress = () => navigation.emit({ type: "tabLongPress", target: route.key });
        const tab = (
          <Pressable
            key={route.key}
            onPress={onPress}
            onLongPress={onLongPress}
            accessibilityRole="button"
            accessibilityState={focused ? { selected: true } : {}}
            accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
            testID={options.tabBarButtonTestID}
            hitSlop={6}
            style={{ flexGrow: focused ? 0 : 1, alignItems: "center", justifyContent: "center", height: 48 }}
          >
            {focused ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  height: 44,
                  paddingHorizontal: 14,
                  borderRadius: 15,
                  backgroundColor: colors.blaze,
                  shadowColor: colors.blaze,
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.35,
                  shadowRadius: 10,
                  elevation: 4,
                }}
              >
                <SunsetBackdrop radius={15} />
                <TabIcon name={route.name as keyof MainTabParamList} color={colors.onPrimary} size={20} />
                <Text numberOfLines={1} style={{ color: colors.onPrimary, fontSize: 14, fontWeight: "800" }}>
                  {label}
                </Text>
              </View>
            ) : (
              <TabIcon name={route.name as keyof MainTabParamList} color={idleColor} size={23} />
            )}
          </Pressable>
        );
        // The Create button sits in the middle, after the second tab.
        return index === 1 ? [tab, createButton] : [tab];
      })}
    </View>
    <CreateMenuSheet visible={createOpen} onClose={() => setCreateOpen(false)} onSelect={onCreate} />
    </View>
  );
}

export default function MainTabNavigator() {
  return (
    <Tab.Navigator
      // Default is "history": once you've switched tabs at least once,
      // canGoBack() starts returning true even on a tab's own root screen
      // (nothing left to pop in *that* tab's stack, but there's tab-switch
      // history to unwind) — that's what was making the back arrow appear
      // on screens like the Squads list and, when pressed, jump to whatever
      // tab was open before instead of doing nothing. "none" makes
      // canGoBack() only reflect the current tab's own stack, so a tab's
      // root screen never shows a back arrow that jumps to a different tab.
      backBehavior="none"
      tabBar={(props) => <BrandTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeStackNavigator} listeners={resetTabOnBlur} />
      <Tab.Screen name="Community" component={CommunityStackNavigator} listeners={resetTabOnBlur} />
      <Tab.Screen name="Scorecard" component={ScorecardStackNavigator} listeners={resetTabOnBlur} />
      <Tab.Screen name="Venues" component={VenuesStackNavigator} listeners={resetTabOnBlur} />
      <Tab.Screen name="Profile" component={ProfileStackNavigator} listeners={resetTabOnBlur} />
    </Tab.Navigator>
  );
}
