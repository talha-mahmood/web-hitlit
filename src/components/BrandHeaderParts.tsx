import type { ComponentProps, ReactNode } from "react";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { SunsetBackdrop } from "./GradientFill";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../constants/theme";
import { OnPrimaryContext } from "../lib/fontPolyfill";

// Brandbook v2 header building blocks — used inside <BrandHeader>. Purely
// visual: every piece just forwards the onPress it is given.

type IconName = ComponentProps<typeof Ionicons>["name"];

const GLASS_BG = "rgba(255,255,255,0.10)";
const GLASS_LINE = "rgba(255,255,255,0.14)";

// 38px rounded-square glass button (back, bell, settings, more …).
export function BrandIconButton({
  icon = "chevron-back",
  onPress,
  accessibilityLabel = "Go back",
  badge,
  size = 38,
  iconSize = 19,
  style,
}: {
  icon?: IconName;
  onPress?: () => void;
  accessibilityLabel?: string;
  badge?: number | string | null;
  size?: number;
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        { width: size, height: size, borderRadius: 12, backgroundColor: GLASS_BG, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
        style,
      ]}
    >
      <Ionicons name={icon} size={iconSize} color="#FFFFFF" />
      {badge ? (
        <OnPrimaryContext.Provider value>
          <View style={{ position: "absolute", top: -5, right: -5, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.blaze, alignItems: "center", justifyContent: "center" }}>
            <SunsetBackdrop radius={9} />
            <Text style={{ color: "#0B0B14", fontSize: 10 }} className="font-extrabold">{badge}</Text>
          </View>
        </OnPrimaryContext.Provider>
      ) : null}
    </Pressable>
  );
}

// Condensed caps screen title with an optional small subtitle.
export function BrandHeaderTitle({ title, subtitle, size = 26 }: { title: string; subtitle?: string | null; size?: number }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      {/* Shrinks a little (down to 75%) rather than cutting a long title
          off next to header pills — e.g. "Challenge a Team", "Match Centre". */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: size, lineHeight: size + 2, color: "#FFFFFF", textTransform: "uppercase" }}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text numberOfLines={1} style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", letterSpacing: 0.4, marginTop: 1 }} className="font-semibold">
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

// Pill used in header filter rows (and the Blaze "Create" pill).
export function BrandHeaderPill({
  label,
  icon,
  trailingIcon,
  active = false,
  onPress,
  children,
  style,
  tone = "glass",
}: {
  label?: string;
  icon?: IconName;
  trailingIcon?: IconName;
  active?: boolean;
  onPress?: () => void;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  // "glass": inside the dark header. "light": on the page background (the
  // search/filter rows under a list screen's header).
  tone?: "glass" | "light";
}) {
  const light = tone === "light";
  const fg = active ? "#0B0B14" : light ? colors.ink : "#FFFFFF";
  const iconColor = active ? "#0B0B14" : light ? colors.primary : "#FF7A45";
  return (
    <OnPrimaryContext.Provider value={active}>
      <Pressable
        onPress={onPress}
        style={[
          {
            height: 33,
            paddingHorizontal: 13,
            borderRadius: 999,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            backgroundColor: active ? colors.blaze : light ? colors.surface : GLASS_BG,
            borderWidth: active ? 0 : 1,
            borderColor: light ? colors.border : GLASS_LINE,
          },
          style,
        ]}
      >
        {active ? <SunsetBackdrop radius={999} /> : null}
        {icon ? <Ionicons name={icon} size={14} color={iconColor} /> : null}
        {label != null ? (
          <Text numberOfLines={1} style={{ fontSize: 12.5, color: fg }} className="font-bold">
            {label}
          </Text>
        ) : null}
        {children}
        {trailingIcon ? <Ionicons name={trailingIcon} size={14} color={iconColor} /> : null}
      </Pressable>
    </OnPrimaryContext.Provider>
  );
}

// Container style for a search field sitting inside the dark header.
export const brandHeaderSearchStyle: ViewStyle = {
  height: 40,
  borderRadius: 14,
  backgroundColor: GLASS_BG,
  borderColor: GLASS_LINE,
  borderWidth: 1,
};

// Search field on the page background, right under a list screen's header.
// Colours are getters (read when the style is used, not once at import), so
// the field follows the current light/dark theme instead of staying white.
export const listSearchStyle: ViewStyle = {
  height: 46,
  borderRadius: 14,
  get backgroundColor() {
    return colors.surface;
  },
  get borderColor() {
    return colors.border;
  },
  borderWidth: 1,
};
