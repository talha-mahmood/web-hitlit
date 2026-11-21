import { colors } from "../constants/theme";
import type { ComponentProps } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { cssInterop } from "nativewind";
import { OnPrimaryContext } from "../lib/fontPolyfill";

// NativeWind only auto-resolves `className` on its own pre-registered core
// components — a third-party component like expo's LinearGradient needs to
// opt in explicitly, otherwise `className` would silently do nothing here.
cssInterop(LinearGradient, { className: "style" });

// The one brand green gradient used everywhere a solid green fill used to
// be. Read stops at render time so the same shared component follows the
// selected theme while preserving the original dark palette.

type Props = Omit<ComponentProps<typeof LinearGradient>, "colors"> & { className?: string };

// Drop-in replacement for a `<View className="bg-primary ...">` (or any
// other flat brand-green fill) — pass the same layout/rounding/padding
// classes via `className`, minus the `bg-primary*` class, and this paints
// the brand gradient as the background instead of a flat color.
//
// HitLit 2.0: the Blaze gradient (Blaze-deep → Blaze). Anything white drawn
// inside it — labels, icons — is switched to Obsidian by the Text polyfill,
// because the brand never puts white on Blaze.
export default function GradientFill({ start = { x: 0, y: 0 }, end = { x: 1, y: 1 }, children, ...rest }: Props) {
  return (
    <LinearGradient colors={colors.sunset} locations={colors.sunsetLocations} start={start} end={end} {...rest}>
      <OnPrimaryContext.Provider value>{children}</OnPrimaryContext.Provider>
    </LinearGradient>
  );
}

// Absolute-fill sunset gradient to drop in as the FIRST child of any view
// that used a flat Blaze background — the parent keeps its layout/radius,
// this paints the brandbook sunset gradient behind its content.
export function SunsetBackdrop({ radius = 0 }: { radius?: number }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={colors.sunset}
      locations={colors.sunsetLocations}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius }}
    />
  );
}
