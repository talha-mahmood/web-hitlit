import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from "react-native-svg";

// The HitLit mark ("Inferno"): a red cricket ball sitting at the bottom of a
// tall three-layer fire — Blaze outer flame, sunset middle, white-hot core.
// Used in headers, login and splash.
const FLAME =
  "M60 116 C42 116 28 104 26 88 C24 72 24 58 28 44 C32 50 34 54 38 58 C36 46 36 34 40 22 C44 30 48 36 50 40 C50 26 52 14 58 2 C62 14 72 22 78 34 C82 42 82 50 82 58 C86 52 88 46 92 40 C96 50 98 62 97 76 C96 100 80 116 60 116 Z";
const layer = (k: number) => `translate(60 84) scale(${k}) translate(-60 -84)`;

export default function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Defs>
        <LinearGradient id="hlOuter" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FF8A2A" />
          <Stop offset="0.6" stopColor="#F2541D" />
          <Stop offset="1" stopColor="#D93A16" />
        </LinearGradient>
        <LinearGradient id="hlMid" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFC049" />
          <Stop offset="1" stopColor="#FFA53A" />
        </LinearGradient>
        <LinearGradient id="hlCore" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFF3CF" />
          <Stop offset="1" stopColor="#FFE08A" />
        </LinearGradient>
        <LinearGradient id="hlBall" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#D92D2D" />
          <Stop offset="1" stopColor="#7A0E14" />
        </LinearGradient>
      </Defs>
      <G transform="translate(60 84) scale(0.92 1) translate(-60 -84)">
        <Path d={FLAME} fill="url(#hlOuter)" />
        <Path d={FLAME} fill="url(#hlMid)" transform={layer(0.84)} />
        <Path d={FLAME} fill="url(#hlCore)" transform={layer(0.64)} />
      </G>
      <G transform="translate(-12 14)">
        <Circle cx={72} cy={70} r={26} fill="url(#hlBall)" />
        <Path
          d="M58 52 C68 60 70 78 62 90 M86 50 C78 60 78 78 88 88"
          fill="none"
          stroke="#FFE9A8"
          strokeOpacity={0.75}
          strokeWidth={3}
          strokeLinecap="round"
        />
      </G>
    </Svg>
  );
}
