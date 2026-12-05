import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

// The HitLit "Strike": a Blaze ball lit by an Obsidian bolt, with three
// speed trails. Brand mark used in headers.
export default function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      {/* Brandbook "Blaze Sunset" gradient for the ball and trails. */}
      <Defs>
        <LinearGradient id="hlSunset" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFC049" />
          <Stop offset="0.42" stopColor="#FF8A2A" />
          <Stop offset="0.78" stopColor="#F2541D" />
          <Stop offset="1" stopColor="#D93A16" />
        </LinearGradient>
      </Defs>
      <Rect x={2} y={44} width={22} height={7} rx={3.5} fill="url(#hlSunset)" opacity={0.55} />
      <Rect x={8} y={58} width={16} height={7} rx={3.5} fill="url(#hlSunset)" opacity={0.8} />
      <Rect x={14} y={72} width={10} height={7} rx={3.5} fill="url(#hlSunset)" />
      <Circle cx={70} cy={60} r={44} fill="url(#hlSunset)" />
      <Path d="M78 22 52 64h17l-9 34 30-46H72z" fill="#0B0B14" />
    </Svg>
  );
}
