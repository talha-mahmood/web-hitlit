import { Platform, Text, View } from "react-native";
import { colors } from "../constants/theme";

// The "LIT" half of the HitLit wordmark, in solid Blaze orange.
//
// Use it next to the "Hit" Text inside a row with alignItems "baseline".
//   size:     the font size the "Hit" Text asks for — scaled the same way the
//             brand font polyfill scales heavy display text (×1.14, +0.2 tracking).
//   fontSize: an exact font size instead (for a Text that sets its own
//             fontFamily, which the polyfill leaves untouched).
const FAMILY = "BarlowCondensed-BlackItalic";

type Props = {
  size?: number;
  fontSize?: number;
  letterSpacing?: number;
  text?: string;
};

export default function LitText({ size = 22, fontSize, letterSpacing, text = "LIT" }: Props) {
  const fs = fontSize ?? Math.round(size * 1.14 * 10) / 10;
  const ls = letterSpacing ?? (fontSize === undefined ? 0.2 : 0);
  // Android pads an italic Text's measured width, which leaves a wider gap
  // after "Hit" than between its letters — pull "LIT" back by that amount.
  const nudge = Platform.OS === "android" ? -Math.round(fs * 0.05) : 0;
  return (
    <View style={{ marginLeft: nudge }}>
      <Text style={{ fontFamily: FAMILY, fontSize: fs, letterSpacing: ls, color: colors.blaze }}>{text}</Text>
    </View>
  );
}
