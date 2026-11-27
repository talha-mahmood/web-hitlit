// Side-effect module: replaces React Native's `Text` and `TextInput` exports
// with thin wrappers that render everything in the HitLit 2.0 brand type —
// same mechanism as alertPolyfill.ts / activityIndicatorPolyfill.ts, so none
// of the ~hundreds of existing <Text className="font-bold ..."> call sites
// need to change.
//
// Why a wrapper instead of just a Tailwind fontFamily: on Android (and iOS
// too for non-system fonts) a custom font is a separate *file per weight* —
// `fontWeight: "700"` alone doesn't pick a bold face, it asks the OS to
// fake-bold whatever family it's given. So the weight the app already asks
// for (via `font-bold`/`font-semibold`/... classes or an inline
// `fontWeight`) is translated here into the matching font file, and the raw
// fontWeight is neutralised so nothing gets double-bolded.
//
//   Body — Inter:
//     default / 100–400 / font-normal  → Inter-Regular
//     500 / font-medium                → Inter-Medium
//     600 / font-semibold              → Inter-SemiBold
//     700 / font-bold                  → Inter-Bold
//   Display — Barlow Condensed ExtraBold Italic, upper-cased (brand
//   headline style) for heavy, larger text: 800+ at 13pt and up, 700 at
//   17pt and up, 600 at 18pt and up, and every semibold+ label on a Blaze
//   fill (brand buttons). Everything else stays Inter so small copy stays
//   easy to read.
//
// Also: text and icons that sit on a Blaze (primary) fill are switched from
// white to Obsidian — the brand never puts white on Blaze (it fails
// contrast). GradientFill provides OnPrimaryContext for that.
//
// Must be imported once, before anything renders (top of App.tsx). The font
// files themselves are loaded by useFonts in App.tsx (see BRAND_FONTS).
import { Children, cloneElement, createContext, forwardRef, useContext, type ReactNode } from "react";
import { StyleSheet, View, type TextInputProps, type TextProps } from "react-native";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const RN = require("react-native");

export const BRAND_FONTS = {
  "Inter-Regular": require("@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf"),
  "Inter-Medium": require("@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf"),
  "Inter-SemiBold": require("@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf"),
  "Inter-Bold": require("@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf"),
  "Inter-ExtraBold": require("@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf"),
  "BarlowCondensed-ExtraBoldItalic": require("@expo-google-fonts/barlow-condensed/800ExtraBold_Italic/BarlowCondensed_800ExtraBold_Italic.ttf"),
  "BarlowCondensed-BlackItalic": require("@expo-google-fonts/barlow-condensed/900Black_Italic/BarlowCondensed_900Black_Italic.ttf"),
  "BarlowCondensed-Bold": require("@expo-google-fonts/barlow-condensed/700Bold/BarlowCondensed_700Bold.ttf"),
};
// Kept for any older import site.
export const POPPINS_FONTS = BRAND_FONTS;

type BrandFamily = keyof typeof BRAND_FONTS;

// Numeric weight the call site asked for (from inline style or classes).
const NAMED_WEIGHT: Record<string, number> = {
  thin: 100, extralight: 200, light: 300, normal: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900,
};

function weightFromStyle(weight: unknown): number | undefined {
  if (weight === undefined || weight === null) return undefined;
  if (typeof weight === "number") return weight;
  const w = String(weight);
  if (w === "bold") return 700;
  if (w === "normal") return 400;
  const n = Number(w);
  return Number.isFinite(n) ? n : undefined;
}

// The last font-* / text-<size> token wins (variant prefixes like "dark:"
// are tolerated).
const CLASS_SIZES: Record<string, number> = { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, "2xl": 24, "3xl": 30, "4xl": 36, "5xl": 48, "6xl": 60 };
function fromClassName(className: string | undefined): { weight?: number; size?: number; onLight?: boolean; tone?: "ink" | "muted"; lightAlpha?: number } {
  if (!className) return {};
  let weight: number | undefined;
  let size: number | undefined;
  let onLight: boolean | undefined;
  let tone: "ink" | "muted" | undefined;
  let lightAlpha: number | undefined;
  for (const token of className.split(/\s+/)) {
    const bare = token.replace(/^.*:/, "");
    const w = /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/.exec(bare);
    if (w) weight = NAMED_WEIGHT[w[1]];
    const sz = /^text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl)$/.exec(bare);
    if (sz) size = CLASS_SIZES[sz[1]];
    const arb = /^text-\[(\d+(?:\.\d+)?)px\]$/.exec(bare);
    if (arb) size = Number(arb[1]);
    const lw = /^text-(jazba-white|white)(?:\/(\d+))?$/.exec(bare);
    if (lw) {
      onLight = true;
      lightAlpha = lw[2] ? Number(lw[2]) / 100 : 1;
    }
    if (bare === "text-ink" || /^text-gray-(800|900)$/.test(bare)) tone = "ink";
    if (bare === "text-muted" || /^text-gray-(400|500|600|700)$/.test(bare)) tone = "muted";
  }
  return { weight, size, onLight, tone, lightAlpha };
}

function bodyFamily(weight: number): BrandFamily {
  if (weight >= 800) return "Inter-ExtraBold";
  if (weight >= 700) return "Inter-Bold";
  if (weight >= 600) return "Inter-SemiBold";
  if (weight >= 500) return "Inter-Medium";
  return "Inter-Regular";
}

// Heavy + large enough → the brand's condensed italic display face.
function isDisplay(weight: number, size: number, onPrimary = false) {
  // Brand buttons: any medium-or-heavier label on a Blaze fill.
  if (onPrimary && weight >= 600 && size >= 11) return true;
  // Headings and big numbers.
  return (weight >= 800 && size >= 13) || (weight >= 700 && size >= 17) || (weight >= 600 && size >= 18);
}

// A colour that reads as "white text" (so it should flip to Obsidian on a
// Blaze fill).
function isLightColor(c: unknown): boolean {
  if (typeof c !== "string") return false;
  const v = c.trim().toLowerCase();
  if (v === "white" || v === "#fff" || v === "#ffffff") return true;
  let r: number, g: number, b: number;
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(v);
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(v);
  if (hex) {
    r = parseInt(hex[1].slice(0, 2), 16); g = parseInt(hex[1].slice(2, 4), 16); b = parseInt(hex[1].slice(4, 6), 16);
  } else if (rgb) {
    r = Number(rgb[1]); g = Number(rgb[2]); b = Number(rgb[3]);
  } else return false;
  return r > 225 && g > 225 && b > 225;
}

const ON_PRIMARY_INK = "#0B0B14";

// True inside a Blaze (primary) fill — see GradientFill.
export const OnPrimaryContext = createContext(false);

// True inside a dark header banner — see BrandHeader. Dark "ink" text and
// icons are lifted to Chalk there, and muted text to a light grey, so the
// existing header contents read on the dark banner without per-screen
// colour edits. Wrap any light-surface element inside a banner (e.g. a white
// search field in light mode) in <OnDarkBannerContext.Provider value={false}>.
export const OnDarkBannerContext = createContext(false);

function luminance(c: unknown): number | null {
  if (typeof c !== "string") return null;
  const v = c.trim().toLowerCase();
  if (v === "white") return 1;
  if (v === "black") return 0;
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(v);
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(v);
  let r: number, g: number, b: number;
  if (hex) {
    r = parseInt(hex[1].slice(0, 2), 16); g = parseInt(hex[1].slice(2, 4), 16); b = parseInt(hex[1].slice(4, 6), 16);
  } else if (rgb) {
    r = Number(rgb[1]); g = Number(rgb[2]); b = Number(rgb[3]);
  } else return null;
  const ch = (x: number) => { const y = x / 255; return y <= 0.03928 ? y / 12.92 : Math.pow((y + 0.055) / 1.055, 2.4); };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}
const BANNER_INK = "#F4F3F0";
const BANNER_MUTED = "#B4B4CC";
// Greys that read as "muted" text (both themes' muted/gray tokens).
const MUTED_GREYS = new Set(["#5e5e73", "#9a9ab2", "#6e6e80", "#6e6e86", "#9a98a6", "#8a8aa3", "#a6a6bc", "#34344a", "#d4d4e0"]);

// A Text nested inside another Text inherits the parent's font natively —
// so with no weight of its own it must be left alone (forcing Regular here
// would un-bold e.g. a plain span inside a bold heading).
const NestedTextContext = createContext(false);

type Override = Record<string, unknown> | null;

function resolveStyle(
  style: TextProps["style"],
  className: string | undefined,
  nested: boolean,
  onPrimary: boolean,
  allowDisplay: boolean,
  onBanner = false
): Override {
  const flat = (StyleSheet.flatten(style) ?? {}) as { fontFamily?: string; fontWeight?: unknown; fontSize?: number; lineHeight?: number; color?: unknown };
  const cls = fromClassName(className);
  const out: Record<string, unknown> = {};

  // On a Blaze fill, white text/icons become Obsidian.
  if (onPrimary && (isLightColor(flat.color) || (flat.color === undefined && cls.onLight))) {
    out.color = ON_PRIMARY_INK;
  } else if (onBanner && !onPrimary) {
    // On a dark header banner: lift dark ink and muted greys.
    if (flat.color !== undefined) {
      const hex = typeof flat.color === "string" ? flat.color.trim().toLowerCase() : "";
      const lum = luminance(flat.color);
      if (MUTED_GREYS.has(hex)) out.color = BANNER_MUTED;
      else if (lum !== null && lum < 0.2) out.color = BANNER_INK;
    } else if (cls.tone === "ink") out.color = BANNER_INK;
    else if (cls.tone === "muted") out.color = BANNER_MUTED;
    // "text-jazba-white" resolves to the banner's dark surface token inside
    // a header (that token is remapped for chips/backgrounds) — keep such
    // text light instead.
    else if (cls.onLight) out.color = cls.lightAlpha !== undefined && cls.lightAlpha < 1 ? `rgba(244,243,240,${cls.lightAlpha})` : BANNER_INK;
  }

  // Someone (an icon font, a third-party component, or a deliberate one-off)
  // already chose a specific font — respect it.
  if (!flat.fontFamily) {
    const explicit = weightFromStyle(flat.fontWeight) ?? cls.weight;
    if (explicit !== undefined || !nested) {
      const weight = explicit ?? 400;
      const size = typeof flat.fontSize === "number" ? flat.fontSize : cls.size ?? 14;
      if (allowDisplay && isDisplay(weight, size, onPrimary)) {
        // Barlow Condensed runs smaller than Inter at the same point size —
        // nudge it up so headings keep their visual weight.
        const scaled = Math.round(size * 1.14 * 10) / 10;
        out.fontFamily = weight >= 900 ? "BarlowCondensed-BlackItalic" : "BarlowCondensed-ExtraBoldItalic";
        out.fontWeight = "normal";
        out.fontSize = scaled;
        // No lineHeight on the italic display face. A lineHeight makes Android
        // lay the label out with its full StaticLayout path, and on Android
        // 15+ React Native sizes that by the glyphs' visual bounds — the
        // slanted last letter overhangs the measured box by a pixel, so the
        // whole last word wraps onto a clipped second line ("SIGN IN WITH
        // GOOGLE" → "SIGN IN WITH", "USE THIS LOCATION" → "USE THIS").
        // Without one, a single-line label takes the "boring" one-line path
        // and is drawn exactly as measured. Clears any lineHeight a text-*
        // size class supplied; the font's own line height is about the same.
        out.lineHeight = undefined;
        out.textTransform = "uppercase";
        out.letterSpacing = 0.2;
        out.fontStyle = "normal";
      } else {
        out.fontFamily = bodyFamily(weight);
        out.fontWeight = "normal";
      }
    }
  }
  return Object.keys(out).length ? out : null;
}

const RNText = RN.Text;
const RNTextInput = RN.TextInput;

// Upper-casing is done on the string itself rather than via the
// `textTransform: "uppercase"` style: Android measures a Text's width from
// the *un-transformed* string, so with a wide condensed-italic face the
// upper-cased label comes out wider than measured and its last word gets
// dropped ("SIGN IN WITH GOOGLE" rendered as "SIGN IN WITH"). Pre-upper-
// cased text is measured exactly as drawn. Nested Texts inherit the
// transform through UppercaseContext, as they would via textTransform.
const UppercaseContext = createContext(false);

function upperChildren(children: ReactNode): ReactNode {
  if (typeof children === "string") return children.toUpperCase();
  if (Array.isArray(children)) return children.map((c) => (typeof c === "string" ? c.toUpperCase() : c));
  return children;
}

// ── Orange text → Blaze Sunset gradient ─────────────────────────────────
// Brandbook rule: every orange (Blaze) text is filled with the Blaze Sunset
// gradient — the same gradient as the cards and buttons. React Native can't
// fill text with a gradient, so an orange Text is drawn as usual and a
// gradient, masked to the glyphs of the orange parts only, is laid over it
// (@react-native-masked-view/masked-view). Works for a whole orange Text and
// for orange words nested inside other text.
//
// The masked view is a native module: on a build that doesn't include it yet,
// everything renders exactly as before (solid Blaze) — nothing is wrapped.
// Turned off: orange text shows in solid Blaze orange again (no gradient
// fill). Buttons, cards and backgrounds keep their own gradients — this only
// ever affected text. Set to true to bring the text gradient back.
const ORANGE_TEXT_GRADIENT = false;

const SUNSET = ["#FFC049", "#FF8A2A", "#F2541D", "#D93A16"] as const; // = colors.sunset
const SUNSET_LOCATIONS = [0, 0.42, 0.78, 1] as const;

let maskedViewChecked = false;
let MaskedViewComponent: any = null;
let GradientComponent: any = null;
function gradientParts(): { MaskedView: any; LinearGradient: any } | null {
  if (!maskedViewChecked) {
    maskedViewChecked = true;
    try {
      if (RN.UIManager?.hasViewManagerConfig?.("RNCMaskedView")) {
        MaskedViewComponent = require("@react-native-masked-view/masked-view").default;
        GradientComponent = require("expo-linear-gradient").LinearGradient;
      }
    } catch {
      MaskedViewComponent = null;
    }
  }
  return MaskedViewComponent && GradientComponent ? { MaskedView: MaskedViewComponent, LinearGradient: GradientComponent } : null;
}

// True when this build can draw gradient text (the native masked view is in
// the binary). LitText uses it to pick the same masked gradient as every
// other orange text.
export function hasTextGradient(): boolean {
  return ORANGE_TEXT_GRADIENT && gradientParts() !== null;
}

// Orange = the Blaze family (Blaze, Blaze-hot, Blaze-deep, sunset oranges).
function isOrange(c: unknown): boolean {
  if (typeof c !== "string") return false;
  const v = c.trim().toLowerCase();
  let r: number, g: number, b: number, a = 1;
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(v);
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(v);
  if (hex) {
    r = parseInt(hex[1].slice(0, 2), 16); g = parseInt(hex[1].slice(2, 4), 16); b = parseInt(hex[1].slice(4, 6), 16);
    if (hex[2]) a = parseInt(hex[2], 16) / 255;
  } else if (rgb) {
    r = Number(rgb[1]); g = Number(rgb[2]); b = Number(rgb[3]);
    if (rgb[4] !== undefined) a = Number(rgb[4]);
  } else return false;
  if (a < 0.5) return false;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max < 150 || max !== r || max === min || (max - min) / max < 0.6) return false;
  const hue = (60 * (g - b)) / (max - min);
  return hue >= 8 && hue <= 38;
}

// Text-colour classes (text-<colour>), as opposed to size classes.
const SIZE_CLASS = /^text-(xs|sm|base|lg|xl|[2-9]xl|\[\d+(\.\d+)?px\]|left|center|right|justify)$/;
function colorClass(token: string): string | null {
  const bare = token.replace(/^.*:/, "");
  return bare.startsWith("text-") && !SIZE_CLASS.test(bare) ? bare : null;
}
function classIsOrange(className: string | undefined): boolean | undefined {
  if (!className) return undefined;
  let result: boolean | undefined;
  for (const token of className.split(/\s+/)) {
    const c = colorClass(token);
    if (!c) continue;
    if (c === "text-primary" || c === "text-primary-dark") result = true;
    else {
      const arb = /^text-\[(#[0-9a-fA-F]{6})\]$/.exec(c);
      result = arb ? isOrange(arb[1]) : false;
    }
  }
  return result;
}

type TextLike = { style?: TextProps["style"]; className?: string; children?: ReactNode };
// Own colour of a Text: true = orange, false = another colour, undefined = inherits.
function ownOrange(p: TextLike): boolean | undefined {
  const flat = (StyleSheet.flatten(p.style) ?? {}) as { color?: unknown };
  if (flat.color !== undefined) return isOrange(flat.color);
  return classIsOrange(p.className);
}

function isTextElement(el: any): boolean {
  return !!el && typeof el === "object" && (el.type === BrandText || el.type === RNText);
}

function hasOrangeSpan(children: ReactNode, inheritedOrange: boolean): boolean {
  let found = false;
  Children.forEach(children, (child: any) => {
    if (found || !isTextElement(child)) return;
    const own = ownOrange(child.props);
    const orange = own === undefined ? inheritedOrange : own;
    if (orange || hasOrangeSpan(child.props.children, orange)) found = true;
  });
  return found;
}

// Icon fonts (Ionicons etc. render through Text) are not text — leave them.
function isIconFont(style: TextProps["style"]): boolean {
  const fam = (StyleSheet.flatten(style) as { fontFamily?: string } | undefined)?.fontFamily;
  return !!fam && !fam.startsWith("Inter") && !fam.startsWith("BarlowCondensed");
}

// Style keys that place the box (go on the wrapper) vs. draw the text.
const LAYOUT_KEYS = new Set([
  "margin", "marginTop", "marginBottom", "marginLeft", "marginRight", "marginHorizontal", "marginVertical", "marginStart", "marginEnd",
  "flex", "flexGrow", "flexShrink", "flexBasis", "alignSelf", "position", "top", "bottom", "left", "right", "start", "end",
  "inset", "insetBlock", "insetInline", "zIndex", "width", "height", "minWidth", "maxWidth", "minHeight", "maxHeight",
  "transform", "opacity", "display",
]);
const LAYOUT_CLASS = /^(-?m[trblxyse]?-|flex$|flex-(1|auto|initial|none)$|grow|shrink|basis-|self-|order-|w-|h-|min-w-|min-h-|max-w-|max-h-|size-|absolute$|relative$|-?(top|right|bottom|left|inset|start|end)-|z-|opacity-|hidden$)/;

function splitForWrapper(style: TextProps["style"], className: string | undefined) {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const k of Object.keys(flat)) (LAYOUT_KEYS.has(k) ? outer : inner)[k] = flat[k];
  const outerCls: string[] = [];
  const innerCls: string[] = [];
  for (const token of (className ?? "").split(/\s+/).filter(Boolean)) {
    (LAYOUT_CLASS.test(token.replace(/^.*:/, "")) ? outerCls : innerCls).push(token);
  }
  return { outer, inner, outerClass: outerCls.join(" ") || undefined, innerClass: innerCls.join(" ") || undefined };
}

// The mask: the same text, with only the orange parts opaque (black) and
// everything else (other colours, backgrounds, shadows) transparent.
const MASK_CLEAR = { backgroundColor: "transparent", borderColor: "transparent", textShadowColor: "transparent", shadowOpacity: 0, elevation: 0 };
function stripColorAndBg(className: string | undefined): string | undefined {
  if (!className) return className;
  return className.split(/\s+/).filter((t) => {
    const bare = t.replace(/^.*:/, "");
    return !colorClass(t) && !/^(bg-|border-(?!\d|[trblxy]-|[trblxy]$|$)|shadow)/.test(bare);
  }).join(" ") || undefined;
}
function maskChildren(children: ReactNode): ReactNode {
  return Children.map(children, (child: any) => {
    if (!isTextElement(child)) return child;
    const own = ownOrange(child.props);
    const color = own === undefined ? undefined : own ? "#000" : "transparent";
    return cloneElement(child, {
      className: stripColorAndBg(child.props.className),
      style: [child.props.style, { backgroundColor: "transparent" }, color ? { color } : null],
      children: maskChildren(child.props.children),
    });
  });
}

type BrandTextProps = TextProps & { className?: string; noGradient?: boolean; __plain?: boolean };

const GradientText = forwardRef<unknown, BrandTextProps & { rootOrange: boolean; parts: { MaskedView: any; LinearGradient: any } }>(
  function GradientText({ rootOrange, parts, ...props }, ref) {
    const { MaskedView, LinearGradient } = parts;
    const { outer, inner, outerClass, innerClass } = splitForWrapper(props.style, props.className);
    const { onLayout, ...textProps } = props;
    // Accessibility/test props stay on the real (base) Text only.
    const { onPress, onLongPress, onPressIn, onPressOut, testID, nativeID, accessibilityLabel, accessible, accessibilityRole, onTextLayout, selectable, ...maskBase } = textProps;
    void onPress; void onLongPress; void onPressIn; void onPressOut; void testID; void nativeID; void accessibilityLabel; void accessible; void accessibilityRole; void onTextLayout; void selectable;
    return (
      <View style={outer} className={outerClass} onLayout={onLayout}>
        <BrandText {...textProps} __plain ref={ref} style={inner} className={innerClass} />
        <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <MaskedView
            style={StyleSheet.absoluteFill}
            maskElement={
              <BrandText
                {...maskBase}
                __plain
                style={[inner, MASK_CLEAR, { color: rootOrange ? "#000" : "transparent" }]}
                className={stripColorAndBg(innerClass)}
              >
                {maskChildren(props.children)}
              </BrandText>
            }
          >
            <LinearGradient colors={SUNSET} locations={SUNSET_LOCATIONS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          </MaskedView>
        </View>
      </View>
    );
  }
);

const BrandText = forwardRef<unknown, BrandTextProps>(function BrandText(allProps, ref) {
  const { __plain, noGradient, ...props } = allProps;
  const nested = useContext(NestedTextContext);
  const onPrimary = useContext(OnPrimaryContext);
  const onBanner = useContext(OnDarkBannerContext);
  const inheritedUpper = useContext(UppercaseContext);
  if (ORANGE_TEXT_GRADIENT && !__plain && !noGradient && !nested && !isIconFont(props.style)) {
    const rootOrange = ownOrange(props) === true;
    if (rootOrange || hasOrangeSpan(props.children, false)) {
      const parts = gradientParts();
      if (parts) return <GradientText {...props} ref={ref} rootOrange={rootOrange} parts={parts} />;
    }
  }
  const override = resolveStyle(props.style, props.className, nested, onPrimary, true, onBanner);
  const merged = (StyleSheet.flatten(override ? [props.style, override] : props.style) ?? {}) as { textTransform?: string };
  const upper = merged.textTransform ? merged.textTransform === "uppercase" : inheritedUpper;
  if (upper) {
    return (
      <UppercaseContext.Provider value>
        <NestedTextContext.Provider value>
          <RNText allowFontScaling={false} {...props} ref={ref} style={StyleSheet.flatten([props.style, override, { textTransform: "none" }])}>
            {upperChildren(props.children)}
          </RNText>
        </NestedTextContext.Provider>
      </UppercaseContext.Provider>
    );
  }
  return (
    <NestedTextContext.Provider value>
      {/* Every screen's card/list layouts are built to tight, hand-tuned
          fixed dimensions — left scaling with the device's own
          accessibility font-size setting (RN's default), a few extra
          points on every row of text in a card compounds into real extra
          height, which is why the same screen could show a different
          number of cards depending on the phone/user's font-size setting,
          not just its actual screen size. Pass allowFontScaling explicitly
          on any one Text that should still respect it — {...props} is
          spread after this default specifically so that override wins. */}
      <RNText allowFontScaling={false} {...props} ref={ref} style={override ? [props.style, override] : props.style} />
    </NestedTextContext.Provider>
  );
});

const BrandTextInput = forwardRef<unknown, TextInputProps & { className?: string }>(function BrandTextInput(props, ref) {
  const override = resolveStyle(props.style, props.className, false, false, false);
  return <RNTextInput allowFontScaling={false} {...props} ref={ref} style={override ? [props.style, override] : props.style} />;
});

for (const [name, component] of [
  ["Text", BrandText],
  ["TextInput", BrandTextInput],
] as const) {
  // react-native's index exports these as getter-only properties, so a plain
  // assignment throws — defineProperty swaps in a writable value instead.
  Object.defineProperty(RN, name, { value: component, writable: true, configurable: true, enumerable: true });
}
