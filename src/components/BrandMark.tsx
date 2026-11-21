import Svg, { Circle, Path, Rect } from "react-native-svg";

// The HitLit "Strike": a Blaze ball lit by an Obsidian bolt, with three
// speed trails. Brand mark used in headers.
export default function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Rect x={2} y={44} width={22} height={7} rx={3.5} fill="#FF5A1F" opacity={0.55} />
      <Rect x={8} y={58} width={16} height={7} rx={3.5} fill="#FF5A1F" opacity={0.8} />
      <Rect x={14} y={72} width={10} height={7} rx={3.5} fill="#FF5A1F" />
      <Circle cx={70} cy={60} r={44} fill="#FF5A1F" />
      <Path d="M78 22 52 64h17l-9 34 30-46H72z" fill="#0B0B14" />
    </Svg>
  );
}
