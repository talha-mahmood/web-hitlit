import { View, Text } from "react-native";
import { SunsetBackdrop } from "./GradientFill";
import Animated from "react-native-reanimated";
import { Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../constants/theme";
import { useSelectPulse } from "../lib/useSelectPulse";
import { OnPrimaryContext } from "../lib/fontPolyfill";

export function SectionLabel({
  title,
  required,
  variant,
  icon,
  compact,
}: {
  title: string;
  required?: boolean;
  // "onGreen" is used on screens with a colored (not white) background —
  // default stays exactly as before everywhere else.
  variant?: "onGreen";
  icon?: keyof typeof Ionicons.glyphMap;
  // Tighter top margin for screens with many stacked sections (e.g. Create
  // Tournament) — opt-in so every other existing screen's spacing is
  // untouched.
  compact?: boolean;
}) {
  // Brandbook label: small uppercase tracked caps (icon kept only on the
  // coloured "onGreen" variant).
  const onGreen = variant === "onGreen";
  return (
    <View className={`flex-row items-center ${compact ? "mt-3.5" : "mt-5"}`} style={{ marginBottom: 7 }}>
      {icon && onGreen && <Ionicons name={icon} size={13} color="white" style={{ marginRight: 6 }} />}
      <Text
        className={`font-bold ${onGreen ? "text-jazba-white" : "text-muted"}`}
        style={{ fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase" }}
      >
        {title}
      </Text>
      {required && <Text style={{ color: onGreen ? "#FECACA" : colors.primaryDark, marginLeft: 3, fontSize: 11 }}>*</Text>}
    </View>
  );
}

function Pill<T extends string>({
  option,
  selected,
  onChange,
  variant,
}: {
  // A disabled option is dimmed and can't be picked.
  option: { label: string; value: T; disabled?: boolean };
  selected: boolean;
  onChange: (v: T) => void;
  variant?: "onGreen";
}) {
  const pulseStyle = useSelectPulse(selected);
  const onGreen = variant === "onGreen";

  // Brandbook segmented chip: 38px, 11px corners, Blaze fill when on.
  if (!onGreen) {
    return (
      <Animated.View style={[pulseStyle, { flexGrow: 1 }]}>
        <OnPrimaryContext.Provider value={selected}>
          <Pressable
            onPress={() => onChange(option.value)}
            disabled={option.disabled}
            accessibilityState={{ disabled: !!option.disabled, selected }}
            style={{
              opacity: option.disabled ? 0.4 : 1,
              minHeight: 38,
              paddingHorizontal: 12,
              borderRadius: 11,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: selected ? colors.primary : colors.surface,
              borderWidth: selected ? 0 : 1,
              borderColor: colors.border,
            }}
          >
            {selected ? <SunsetBackdrop radius={11} /> : null}
            <Text className="font-bold" style={{ fontSize: 12, color: selected ? colors.onPrimary : colors.inkSecondary }} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        </OnPrimaryContext.Provider>
      </Animated.View>
    );
  }

  const pillStyle = {
    borderWidth: 1.5,
    borderRadius: 11,
    borderColor: selected ? "white" : "rgba(255,255,255,0.45)",
  };

  return (
    <Animated.View style={pulseStyle}>
      <Pressable onPress={() => onChange(option.value)} disabled={option.disabled} style={[pillStyle, { opacity: option.disabled ? 0.4 : 1 }]}>
        <View
          className="px-4 py-2.5"
          style={{ borderRadius: 10, backgroundColor: selected ? colors.surface : "rgba(255,255,255,0.14)" }}
        >
          <Text className={`text-sm font-medium ${selected ? "text-primary" : "text-jazba-white"}`}>{option.label}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function PillRow<T extends string>({
  options,
  value,
  onChange,
  variant,
}: {
  options: { label: string; value: T; disabled?: boolean }[];
  value: T | null;
  onChange: (v: T) => void;
  // "onGreen" is used on screens with a colored (not white) background —
  // default stays exactly as before everywhere else.
  variant?: "onGreen";
}) {
  return (
    <View className="flex-row flex-wrap" style={{ gap: 6 }}>
      {options.map((o) => (
        <Pill key={o.value} option={o} selected={value === o.value} onChange={onChange} variant={variant} />
      ))}
    </View>
  );
}
