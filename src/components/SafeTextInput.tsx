import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { ComponentProps } from "react";
import { Platform, TextInput } from "react-native";

// TextInput whose `autoFocus` is applied a moment after mount instead of at
// the instant the view is attached. On Android (Fabric), a TextInput that
// auto-focuses while its Modal is still being attached asks the keyboard for
// an input connection, which runs a focus search through the half-mounted
// ScrollView (ReactScrollViewHelper.findNextFocusableView) and can hit a
// shadow node that no longer exists — a native SIGSEGV that closes the whole
// app (seen on "Add Player Manually"). Focusing after the modal's open
// animation avoids that path entirely; the user sees the same keyboard pop.
const SafeTextInput = forwardRef<TextInput, ComponentProps<typeof TextInput>>(function SafeTextInput(
  { autoFocus, ...props },
  ref
) {
  const inner = useRef<TextInput>(null);
  useImperativeHandle(ref, () => inner.current as TextInput);

  useEffect(() => {
    if (!autoFocus) return;
    // Long enough for the modal's open animation to finish.
    const timer = setTimeout(() => inner.current?.focus(), Platform.OS === "android" ? 450 : 100);
    return () => clearTimeout(timer);
  }, [autoFocus]);

  return <TextInput ref={inner} {...props} />;
});

export default SafeTextInput;
