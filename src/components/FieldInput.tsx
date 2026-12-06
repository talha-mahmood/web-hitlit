import { useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { View, TextInput } from "react-native";
import SafeTextInput from "./SafeTextInput";
import { colors } from "../constants/theme";

// Shared "appealing" text field: rounded, a soft border, and a green
// highlight (border + tint background) while focused — used in place of a
// plain `<TextInput className="border border-border rounded-xl ...">`
// wherever a form on this screen collects free text. `left`/`right` let a
// field carry an icon or a fixed prefix (e.g. "Rs") inside the same rounded
// container without breaking the focus-highlight behavior.
export default function FieldInput({
  containerStyle,
  containerClassName,
  left,
  right,
  multiline,
  // Slightly smaller padding/text — opt-in so every other screen's fields
  // keep their current size; only passed by forms that asked for a more
  // compact look (Create Group, Host Event).
  compact,
  ...props
}: ComponentProps<typeof TextInput> & {
  containerStyle?: object;
  containerClassName?: string;
  left?: ReactNode;
  right?: ReactNode;
  compact?: boolean;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View
      className={
        containerClassName ??
        `flex-row ${compact ? "px-3" : "px-3.5"} ${multiline ? "items-start py-1" : "items-center"}`
      }
      style={[
        {
          // Brandbook input: 46px, 13px corners, hairline border that turns
          // into a 2px Blaze ring while focused.
          minHeight: multiline ? 84 : 46,
          borderRadius: 13,
          borderWidth: focused ? 2 : 1,
          borderColor: focused ? colors.primary : colors.border,
          backgroundColor: colors.surface,
        },
        containerStyle,
      ]}
    >
      {left}
      <SafeTextInput
        {...props}
        multiline={multiline}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        placeholderTextColor={props.placeholderTextColor ?? colors.muted}
        style={[{ paddingVertical: compact ? 9 : 11, fontSize: 13.5 }, props.style]}
        className={`flex-1 text-ink ${props.className ?? ""}`}
      />
      {right}
    </View>
  );
}
