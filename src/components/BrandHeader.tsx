import { useContext, useEffect, useState, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { vars } from "nativewind";
import { StatusBar } from "expo-status-bar";
import { NavigationContext } from "@react-navigation/native";
import { colors } from "../constants/theme";
import { OnDarkBannerContext } from "../lib/fontPolyfill";
import CoverImageBackdrop from "./CoverImageBackdrop";

// HitLit 2.0 header banner — the dark, rounded-bottom band every screen
// opens with. Obsidian in light mode; a lighter raised slate with a Blaze
// bottom edge in dark mode so it never blends into the near-black page.
//
// Drop-in for a screen's existing header <View>: pass the same style /
// className / children. Its own colours override the old background, and
// dark text/icons inside are lifted to light automatically (see
// OnDarkBannerContext in lib/fontPolyfill). Purely visual — no behaviour.
export default function BrandHeader({
  style,
  className,
  children,
  rounded = true,
  flat = false,
  stripes = false,
  coverImageUrl,
}: {
  style?: StyleProp<ViewStyle>;
  className?: string;
  children?: ReactNode;
  rounded?: boolean;
  // No drop shadow / bottom edge — for a bar that continues into another
  // dark band below it (Home: top bar + carousel band).
  flat?: boolean;
  // Faint diagonal jersey stripes over the banner (Home hero).
  stripes?: boolean;
  // A detail page's uploaded cover photo, shown behind the banner content.
  coverImageUrl?: string | null;
}) {
  // Optional navigation: some screens (onboarding, suspended) render outside
  // a navigator, so read the context directly instead of useIsFocused().
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => (navigation ? navigation.isFocused() : true));
  useEffect(() => {
    if (!navigation) return;
    const offFocus = navigation.addListener("focus", () => setFocused(true));
    const offBlur = navigation.addListener("blur", () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);
  const radius = rounded ? 26 : 0;
  const light = colors.headerEdge === "transparent";
  // Everything inside the banner uses the dark palette, so chips, search
  // fields and pills drawn with the shared className tokens (bg-surface,
  // text-ink, border-border …) stay readable on the dark band in both themes.
  const scope = vars({
    "--jazba-app": colors.header,
    "--jazba-surface": light ? "#1E1E2C" : "#2E2E48",
    "--jazba-white": light ? "#1E1E2C" : "#2E2E48",
    "--jazba-surface-raised": light ? "#2A2A3B" : "#38385A",
    "--jazba-border": light ? "#3A3A52" : "#4A4A6A",
    "--jazba-ink": "#F4F3F0",
    "--jazba-muted": "#B4B4CC",
    "--jazba-primary-light": "#3A1609",
    "--jazba-primary-dark": "#FF7A45",
    "--jazba-gray-50": "#1A1A27",
    "--jazba-gray-100": "#2A2A3B",
    "--jazba-gray-200": "#3A3A52",
    "--jazba-gray-300": "#4A4A60",
    "--jazba-gray-400": "#8A8AA3",
    "--jazba-gray-500": "#B4B4CC",
    "--jazba-gray-600": "#C4C4D6",
    "--jazba-gray-700": "#D4D4E0",
    "--jazba-gray-800": "#E8E8EF",
    "--jazba-gray-900": "#F4F3F0",
  });
  return (
    <View
      className={className}
      style={[
        scope,
        style,
        {
          backgroundColor: colors.header,
          borderBottomLeftRadius: radius,
          borderBottomRightRadius: radius,
          borderBottomWidth: flat || colors.headerEdge === "transparent" ? 0 : 2,
          borderColor: colors.headerEdge,
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: flat ? 0 : 0.3,
          shadowRadius: 18,
          elevation: flat ? 0 : 8,
          zIndex: 5,
        },
      ]}
    >
      {coverImageUrl ? (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden", borderBottomLeftRadius: radius, borderBottomRightRadius: radius }}>
          <CoverImageBackdrop uri={coverImageUrl} />
          <LinearGradient
            colors={["rgba(11,11,20,0.35)", "rgba(11,11,20,0.55)", "rgba(11,11,20,0.94)"]}
            locations={[0, 0.45, 1]}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          />
        </View>
      ) : null}
      {/* Blaze floodlight glow in the top-right corner. */}
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(255,90,31,0.42)", "rgba(255,90,31,0.10)", "rgba(255,90,31,0)"]}
        locations={[0, 0.35, 0.75]}
        start={{ x: 1, y: 0 }}
        end={{ x: 0.25, y: 1 }}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderBottomLeftRadius: radius, borderBottomRightRadius: radius }}
      />
      {stripes ? (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden", borderBottomLeftRadius: radius, borderBottomRightRadius: radius }}>
          {Array.from({ length: 22 }).map((_, i) => (
            <View
              key={i}
              style={{ position: "absolute", left: -250, top: -60 + i * 36, width: 900, height: 2, backgroundColor: "rgba(255,255,255,0.035)", transform: [{ rotate: "18deg" }] }}
            />
          ))}
        </View>
      ) : null}
      {focused ? <StatusBar style="light" /> : null}
      <OnDarkBannerContext.Provider value>{children}</OnDarkBannerContext.Provider>
    </View>
  );
}
