import { useEffect, useRef, useState, type ReactNode } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, View, type LayoutRectangle, type StyleProp, type ViewStyle } from "react-native";

// Keyboard avoidance for full-screen bottom-sheet modals ("padding" mode).
//
// iOS: React Native's own KeyboardAvoidingView, unchanged.
//
// Android: same lift-above-the-keyboard math as RN's "padding" mode, but it
// drops back to 0 when the keyboard closes. RN's version doesn't: its
// keyboardDidHide payload reports the screen height *minus the status bar*,
// while a modal sheet spans the full screen, so after the keyboard closed
// the sheet stayed lifted by exactly the status-bar height (~52dp) with the
// tab bar showing underneath it.
export default function SheetKeyboardAvoidingView({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  if (Platform.OS !== "android") {
    return (
      <KeyboardAvoidingView behavior="padding" style={style}>
        {children}
      </KeyboardAvoidingView>
    );
  }
  return <AndroidSheetKeyboardAvoider style={style}>{children}</AndroidSheetKeyboardAvoider>;
}

function AndroidSheetKeyboardAvoider({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const frame = useRef<LayoutRectangle | null>(null);
  const [bottom, setBottom] = useState(0);

  const overlap = (keyboardScreenY: number) => {
    const f = frame.current;
    return f ? Math.max(f.y + f.height - keyboardScreenY, 0) : 0;
  };

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => setBottom(overlap(e.endCoordinates.screenY)));
    const hide = Keyboard.addListener("keyboardDidHide", () => setBottom(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return (
    <View
      style={[style, { paddingBottom: bottom }]}
      onLayout={(e) => {
        const first = frame.current == null;
        frame.current = e.nativeEvent.layout;
        // Sheet opened while a keyboard was already up (e.g. from a field
        // in the sheet underneath) — lift it straight away, as RN's does.
        if (first) {
          const metrics = Keyboard.isVisible() ? Keyboard.metrics() : undefined;
          if (metrics) setBottom(overlap(metrics.screenY));
        }
      }}
    >
      {children}
    </View>
  );
}
