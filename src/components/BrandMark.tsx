import { Image } from "react-native";

// HitLit brand mark — the flaming "H" ball from the app icon, cut out of its
// black background (assets/brand-mark.png, transparent PNG) so it sits on any
// surface. Same props as before: a square `size`.
const MARK = require("../../assets/brand-mark.png");

export default function BrandMark({ size = 28 }: { size?: number }) {
  return <Image source={MARK} style={{ width: size, height: size }} resizeMode="contain" />;
}
