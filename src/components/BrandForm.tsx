import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View, type StyleProp, type ViewStyle } from "react-native";
import SheetKeyboardAvoidingView from "./SheetKeyboardAvoidingView";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, cardShadow } from "../constants/theme";
import { OnPrimaryContext } from "../lib/fontPolyfill";
import OptimizedImage from "./images/OptimizedImage";
import { SunsetBackdrop } from "./GradientFill";

// Brandbook v2 "in-screen kit": labels, input boxes, segmented choices,
// steppers, buttons, notes and the bottom sheet. Visual only — every piece
// just forwards the handlers it's given.

type IconName = ComponentProps<typeof Ionicons>["name"];
const COND = "BarlowCondensed-ExtraBoldItalic";
const COND_BLACK = "BarlowCondensed-BlackItalic";

export function BrandLabel({ children, required, style }: { children: ReactNode; required?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: "row", marginBottom: 7 }, style]}>
      <Text className="text-muted font-bold" style={{ fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase" }}>
        {children}
        {required ? <Text style={{ color: colors.primaryDark }}> *</Text> : null}
      </Text>
    </View>
  );
}

// 46px rounded input shell: optional leading icon (Blaze), content, trailing.
export function BrandInputBox({
  icon,
  children,
  right,
  active,
  multiline,
  onPress,
  style,
}: {
  icon?: IconName;
  children: ReactNode;
  right?: ReactNode;
  active?: boolean;
  multiline?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const box: ViewStyle = {
    minHeight: multiline ? 84 : 46,
    borderRadius: 13,
    backgroundColor: colors.surface,
    borderWidth: active ? 2 : 1,
    borderColor: active ? colors.primary : colors.border,
    flexDirection: "row",
    alignItems: multiline ? "flex-start" : "center",
    gap: 9,
    paddingHorizontal: 13,
    paddingTop: multiline ? 10 : 0,
  };
  const inner = (
    <>
      {icon ? <Ionicons name={icon} size={17} color={colors.primaryDark} style={multiline ? { marginTop: 2 } : undefined} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
      {right}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} style={[box, style]}>
      {inner}
    </Pressable>
  ) : (
    <View style={[box, style]}>{inner}</View>
  );
}

// Segmented choice chip (38px, Blaze when on).
export function BrandSeg({
  label,
  selected,
  onPress,
  icon,
  style,
  disabled,
}: {
  label: string;
  selected: boolean;
  onPress?: () => void;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  return (
    <OnPrimaryContext.Provider value={selected}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        style={[
          {
            minHeight: 38,
            paddingHorizontal: 12,
            borderRadius: 11,
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "row",
            gap: 6,
            backgroundColor: selected ? colors.primary : colors.surface,
            borderWidth: selected ? 0 : 1,
            borderColor: colors.border,
            opacity: disabled ? 0.5 : 1,
          },
          style,
        ]}
      >
        {selected ? <SunsetBackdrop radius={11} /> : null}
        {icon}
        <Text numberOfLines={1} className="font-bold" style={{ fontSize: 12, color: selected ? colors.onPrimary : colors.inkSecondary }}>
          {label}
        </Text>
      </Pressable>
    </OnPrimaryContext.Provider>
  );
}

export function BrandSegRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: 6 }, style]}>{children}</View>;
}

// Label · [–] value [+] stepper row.
export function BrandStepper({
  label,
  value,
  onMinus,
  onPlus,
  minusDisabled,
  plusDisabled,
  style,
}: {
  label: string;
  value: ReactNode;
  onMinus: () => void;
  onPlus: () => void;
  minusDisabled?: boolean;
  plusDisabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8, paddingLeft: 14, paddingRight: 8 }, style]}>
      <Text className="text-ink font-bold flex-1" style={{ fontSize: 13.5 }}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Pressable
          onPress={onMinus}
          disabled={minusDisabled}
          accessibilityLabel={`Decrease ${label}`}
          style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center", opacity: minusDisabled ? 0.45 : 1 }}
        >
          <Ionicons name="remove" size={18} color={colors.ink} />
        </Pressable>
        <Text className="text-ink" style={{ fontFamily: COND_BLACK, fontSize: 24, minWidth: 26, textAlign: "center" }}>{value}</Text>
        <OnPrimaryContext.Provider value>
          <Pressable
            onPress={onPlus}
            disabled={plusDisabled}
            accessibilityLabel={`Increase ${label}`}
            style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", opacity: plusDisabled ? 0.45 : 1 }}
          >
            <SunsetBackdrop radius={10} />
            <Ionicons name="add" size={18} color={colors.onPrimary} />
          </Pressable>
        </OnPrimaryContext.Provider>
      </View>
    </View>
  );
}

type BtnKind = "pri" | "out" | "soft" | "dan" | "danf" | "mute" | "win";

// 48px condensed-caps button.
export function BrandButton({
  label,
  kind = "pri",
  onPress,
  icon,
  loading,
  disabled,
  small,
  style,
}: {
  label: string;
  kind?: BtnKind;
  onPress?: () => void;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const map: Record<BtnKind, { bg: string; fg: string; border?: string }> = {
    pri: { bg: colors.primary, fg: colors.onPrimary },
    out: { bg: "transparent", fg: colors.ink, border: colors.border },
    soft: { bg: colors.primaryLight, fg: colors.primaryDark },
    dan: { bg: "transparent", fg: "#F43F5E", border: "rgba(225,29,72,0.5)" },
    danf: { bg: "#E11D48", fg: "#FFFFFF" },
    mute: { bg: colors.surfaceRaised, fg: colors.muted },
    win: { bg: "#15803D", fg: "#FFFFFF" },
  };
  const c = map[kind];
  return (
    <OnPrimaryContext.Provider value={kind === "pri"}>
      <Pressable
        onPress={onPress}
        disabled={disabled || loading}
        style={[
          {
            height: small ? 38 : 48,
            borderRadius: small ? 11 : 14,
            paddingHorizontal: 14,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            backgroundColor: c.bg,
            borderWidth: c.border ? 2 : 0,
            borderColor: c.border,
            opacity: disabled ? 0.55 : 1,
          },
          kind === "pri" ? { shadowColor: colors.primary, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 11, elevation: 6 } : null,
          style,
        ]}
      >
        {kind === "pri" && !disabled ? <SunsetBackdrop radius={small ? 11 : 14} /> : null}
        {loading ? (
          <ActivityIndicator color={c.fg} />
        ) : (
          <>
            {icon ? <Ionicons name={icon} size={17} color={c.fg} /> : null}
            <Text numberOfLines={1} style={{ fontFamily: COND, fontSize: small ? 14 : 17, letterSpacing: 1, textTransform: "uppercase", color: c.fg }}>
              {label}
            </Text>
          </>
        )}
      </Pressable>
    </OnPrimaryContext.Provider>
  );
}

// Tinted note strip (Blaze, blue or green).
export function BrandNote({ children, tone = "pri", icon = "information-circle-outline", style }: { children: ReactNode; tone?: "pri" | "blue" | "ok"; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const t = tone === "blue" ? { bg: "rgba(47,91,255,0.14)", fg: "#4F72FF" } : tone === "ok" ? { bg: "rgba(21,128,61,0.15)", fg: "#15803D" } : { bg: colors.primaryLight, fg: colors.primaryDark };
  return (
    <View style={[{ flexDirection: "row", gap: 9, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 13, backgroundColor: t.bg, marginBottom: 12 }, style]}>
      <Ionicons name={icon} size={16} color={t.fg} />
      <Text className="font-semibold flex-1" style={{ fontSize: 11.5, lineHeight: 16, color: t.fg }}>{children}</Text>
    </View>
  );
}

// White rounded card (18px) used for grouped rows.
export function BrandCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View className="bg-surface border border-border" style={[{ borderRadius: 18, overflow: "hidden" }, cardShadow, style]}>
      {children}
    </View>
  );
}

// Bottom sheet: dim backdrop, rounded top, grabber, condensed title and a
// square close button. `onClose` is called from the backdrop, the X and the
// hardware back button — same as a plain Modal's onRequestClose.
export function BrandSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  scroll = true,
  footer,
  maxHeight = "88%",
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
  maxHeight?: ViewStyle["maxHeight"];
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* "padding" on both platforms so a bottom sheet with a text field
          rises above the keyboard instead of hiding the field (and, on
          Android, drops fully back down when it closes). */}
      <SheetKeyboardAvoidingView style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable onPress={onClose} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(5,5,10,0.62)" }} />
        <View className="bg-sheet" style={{ borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10, maxHeight, paddingBottom: Math.max(insets.bottom, 16) + 10 }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: "center", marginBottom: 14 }} />
          {title ? (
            <View style={{ paddingHorizontal: 16, paddingRight: 56, marginBottom: subtitle ? 0 : 14 }}>
              <Text className="text-ink" style={{ fontFamily: COND_BLACK, fontSize: 25, lineHeight: 27, textTransform: "uppercase" }}>{title}</Text>
              {subtitle ? <Text className="text-muted" style={{ fontSize: 12, marginTop: 5, marginBottom: 14 }}>{subtitle}</Text> : null}
            </View>
          ) : null}
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            style={{ position: "absolute", right: 14, top: 16, width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}
          >
            <Ionicons name="close" size={16} color={colors.ink} />
          </Pressable>
          {scroll ? (
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 6 }}>
              {children}
            </ScrollView>
          ) : (
            <View style={{ paddingHorizontal: 16 }}>{children}</View>
          )}
          {footer ? <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>{footer}</View> : null}
        </View>
      </SheetKeyboardAvoidingView>
    </Modal>
  );
}

// Coloured initials avatar (brandbook people rows) — shows the photo when
// there is one.
const AVATAR_PALETTE = ["#2F5BFF", "#C2370A", "#15803D", "#6D28D9", "#B45309", "#0369A1", "#BE185D"];
export function BrandAvatar({ name, uri, size = 38 }: { name?: string | null; uri?: string | null; size?: number }) {
  const n = (name ?? "").trim();
  const initials = n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
  if (uri) {
    return <BrandAvatarImage uri={uri} size={size} />;
  }
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: AVATAR_PALETTE[n.length % AVATAR_PALETTE.length], alignItems: "center", justifyContent: "center" }}>
      <Text className="font-extrabold" style={{ color: "#FFFFFF", fontSize: Math.round(size * 0.32) }}>{initials}</Text>
    </View>
  );
}
function BrandAvatarImage({ uri, size }: { uri: string; size: number }) {
  return <OptimizedImage source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
}

// Rows of a FlatList drawn as one grouped white card: outer border and
// rounded corners only on the first and last row, hairline between rows.
export function brandGroupedRow(index: number, length: number): ViewStyle {
  const first = index === 0;
  const last = index === length - 1;
  return {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopWidth: 1,
    borderBottomWidth: last ? 1 : 0,
    borderTopColor: first ? colors.border : colors.border,
    borderTopLeftRadius: first ? 18 : 0,
    borderTopRightRadius: first ? 18 : 0,
    borderBottomLeftRadius: last ? 18 : 0,
    borderBottomRightRadius: last ? 18 : 0,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  };
}

// Team crest: coloured rounded square with condensed initials.
export function BrandCrest({ name, size = 32 }: { name?: string | null; size?: number }) {
  const n = (name ?? "").trim();
  const initials = n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
  const palette = ["#FF5A1F", "#2F5BFF", "#6D28D9", "#C2370A", "#15803D", "#0369A1", "#B45309"];
  const bg = palette[n.length % palette.length];
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.31), backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      {bg === "#FF5A1F" ? <SunsetBackdrop radius={Math.round(size * 0.31)} /> : null}
      <Text style={{ fontFamily: COND, fontSize: Math.round(size * 0.4), color: bg === "#FF5A1F" ? "#0B0B14" : "#FFFFFF", textTransform: "uppercase" }}>{initials}</Text>
    </View>
  );
}

// "[crest] Home  VS  Away [crest]" matchup row.
export function BrandVsRow({ home, away, style }: { home?: string | null; away?: string | null; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 8 }, style]}>
      <BrandCrest name={home} />
      <Text className="text-ink font-bold flex-1" style={{ fontSize: 13 }} numberOfLines={1}>{home ?? "TBD"}</Text>
      <Text style={{ fontFamily: COND_BLACK, fontSize: 16, color: colors.primaryDark }}>VS</Text>
      {/* Right-aligned via the container, not textAlign: on Android a
          right-aligned Text that gets truncated clips its first letters. */}
      <View style={{ flex: 1, minWidth: 0, alignItems: "flex-end" }}>
        <Text className="text-ink font-bold" style={{ fontSize: 13, maxWidth: "100%" }} numberOfLines={1}>{away ?? "TBD"}</Text>
      </View>
      <BrandCrest name={away} />
    </View>
  );
}
