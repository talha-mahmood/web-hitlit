import { useRef, useState } from "react";
import { Platform, Text, View, type TextLayoutEventData, type NativeSyntheticEvent } from "react-native";
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from "react-native-svg";
import { colors } from "../constants/theme";
import { hasTextGradient } from "../lib/fontPolyfill";

// The "LIT" half of the HitLit wordmark, filled with the brand's Blaze Sunset
// gradient (colors.sunset — the same gradient as the cards/buttons).
//
// React Native's Text can't take a gradient fill, so the word is drawn as SVG
// text (react-native-svg, already a dependency — no new native module). A
// transparent copy of the same Text does the layout, so the word takes exactly
// the space and baseline it did as plain text; its measured line gives the SVG
// the baseline position. Until that first layout arrives the word shows in
// solid Blaze, so it never flashes empty.
//
// Use it next to the "Hit" Text inside a row with alignItems "baseline".
//   size:     the font size the "Hit" Text asks for — scaled the same way the
//             brand font polyfill scales heavy display text (×1.14, +0.2 tracking).
//   fontSize: an exact font size instead (for a Text that sets its own
//             fontFamily, which the polyfill leaves untouched).
const FAMILY = "BarlowCondensed-BlackItalic";
let gradientSeq = 0;

type Props = {
  size?: number;
  fontSize?: number;
  letterSpacing?: number;
  text?: string;
};

export default function LitText({ size = 22, fontSize, letterSpacing, text = "LIT" }: Props) {
  const fs = fontSize ?? Math.round(size * 1.14 * 10) / 10;
  const ls = letterSpacing ?? (fontSize === undefined ? 0.2 : 0);
  const idRef = useRef<string | null>(null);
  if (idRef.current === null) idRef.current = `litGrad${++gradientSeq}`;
  const [line, setLine] = useState<{ x: number; y: number; width: number; height: number; ascender: number } | null>(null);

  const onTextLayout = (e: NativeSyntheticEvent<TextLayoutEventData>) => {
    const l = e.nativeEvent.lines[0];
    if (!l) return;
    if (line && line.width === l.width && line.height === l.height && line.ascender === l.ascender && line.x === l.x && line.y === l.y) return;
    setLine({ x: l.x, y: l.y, width: l.width, height: l.height, ascender: l.ascender });
  };

  // Builds with the native masked view: plain orange Text — the font
  // polyfill fills it with the Blaze Sunset gradient through a mask of the real
  // glyphs, exactly like every other orange text (pixel-exact, no SVG font
  // differences). The SVG drawing below is only the fallback for older builds.
  const masked = hasTextGradient();
  // Room for the italic's forward lean past the measured advance.
  const pad = Math.ceil(fs * 0.2);
  // Android pads an italic Text's measured width, which leaves a wider gap
  // after "Hit" than between its letters — pull "LIT" back by that amount.
  const nudge = Platform.OS === "android" ? -Math.round(fs * 0.05) : 0;
  if (masked) {
    return (
      <View style={{ marginLeft: nudge }}>
        <Text style={{ fontFamily: FAMILY, fontSize: fs, letterSpacing: ls, color: colors.blaze }}>{text}</Text>
      </View>
    );
  }
  return (
    <View style={{ marginLeft: nudge }}>
      <Text
        // Draws its own SVG gradient — keep the font polyfill's orange-text
        // gradient (fontPolyfill.tsx) off this measuring copy.
        {...({ noGradient: true } as object)}
        onTextLayout={onTextLayout}
        style={{ fontFamily: FAMILY, fontSize: fs, letterSpacing: ls, color: line ? "transparent" : colors.blaze }}
      >
        {text}
      </Text>
      {line ? (
        <Svg
          pointerEvents="none"
          width={line.x + line.width + pad}
          height={line.y + line.height}
          style={{ position: "absolute", left: 0, top: 0 }}
        >
          <Defs>
            <LinearGradient id={idRef.current} gradientUnits="userSpaceOnUse" x1={line.x} y1={line.y} x2={line.x + line.width} y2={line.y + line.height}>
              {colors.sunset.map((c, i) => (
                <Stop key={c} offset={colors.sunsetLocations[i]} stopColor={c} />
              ))}
            </LinearGradient>
          </Defs>
          <SvgText
            x={line.x}
            y={line.y + line.ascender}
            fontFamily={FAMILY}
            fontSize={fs}
            letterSpacing={ls}
            fill={`url(#${idRef.current})`}
          >
            {text}
          </SvgText>
        </Svg>
      ) : null}
    </View>
  );
}
