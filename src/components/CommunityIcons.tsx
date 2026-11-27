import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

// Brandbook 047 Community illustrations — drawn icons (no photos). `c` is
// the main colour, `k` the accent/cut-out colour, matched to each card.
type P = { size: number; c: string; k: string };

export function ChatIcon({ size, c, k }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Path d="M40 30h40a10 10 0 0 1 10 10v22a10 10 0 0 1-10 10h-4v12L62 72H40a10 10 0 0 1-10-10V40a10 10 0 0 1 10-10z" fill={c} opacity={0.45} />
      <Path d="M14 14h46a10 10 0 0 1 10 10v26a10 10 0 0 1-10 10H34L18 74V60h-4A10 10 0 0 1 4 50V24a10 10 0 0 1 10-10z" fill={c} />
      <Circle cx={23} cy={37} r={5} fill={k} />
      <Circle cx={37} cy={37} r={5} fill={k} />
      <Circle cx={51} cy={37} r={5} fill={k} />
    </Svg>
  );
}

export function FindPlayersIcon({ size, c, k }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Circle cx={60} cy={24} r={11} fill={c} opacity={0.45} />
      <Path d="M42 64c0-13 8-22 18-22s18 9 18 22z" fill={c} opacity={0.45} />
      <Circle cx={34} cy={28} r={13} fill={c} />
      <Path d="M12 74c0-15 10-26 22-26s22 11 22 26z" fill={c} />
      <Circle cx={66} cy={66} r={13} fill="none" stroke={c} strokeWidth={7} />
      <Path d="M75 75l12 12" stroke={c} strokeWidth={8} strokeLinecap="round" />
      <Circle cx={66} cy={66} r={9.5} fill={k} opacity={0.35} />
    </Svg>
  );
}

export function EventsIcon({ size, c, k }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Rect x={10} y={18} width={76} height={68} rx={12} fill={c} />
      <Rect x={10} y={18} width={76} height={18} rx={9} fill={k} opacity={0.22} />
      <Rect x={26} y={8} width={8} height={20} rx={4} fill={c} />
      <Rect x={62} y={8} width={8} height={20} rx={4} fill={c} />
      <Path d="M48 44l5.6 11.4 12.6 1.8-9.1 8.9 2.1 12.5L48 72.7l-11.2 5.9 2.1-12.5-9.1-8.9 12.6-1.8z" fill={k} />
    </Svg>
  );
}

export function WhistleIcon({ size, c, k }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Path d="M14 22c10-12 26-14 34-4" fill="none" stroke={c} strokeWidth={4} strokeLinecap="round" opacity={0.55} />
      <Circle cx={40} cy={58} r={26} fill={c} />
      <Path d="M52 34h34a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H62z" fill={c} />
      <Circle cx={40} cy={58} r={11} fill={k} opacity={0.3} />
      <Rect x={58} y={38} width={8} height={12} rx={2} fill={k} opacity={0.3} />
      <Circle cx={14} cy={26} r={6} fill="none" stroke={c} strokeWidth={4} />
    </Svg>
  );
}

// Banner: a group of three players, the front one in the sunset gradient.
export function CrowdIcon({ width = 76, height = 60 }: { width?: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 140 110">
      <Defs>
        <LinearGradient id="crowdSun" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFC049" />
          <Stop offset="0.42" stopColor="#FF8A2A" />
          <Stop offset="0.78" stopColor="#F2541D" />
          <Stop offset="1" stopColor="#D93A16" />
        </LinearGradient>
      </Defs>
      <Circle cx={30} cy={38} r={14} fill="#FFFFFF" opacity={0.35} />
      <Path d="M6 96c0-20 11-34 24-34s24 14 24 34z" fill="#FFFFFF" opacity={0.35} />
      <Circle cx={110} cy={38} r={14} fill="#FFFFFF" opacity={0.35} />
      <Path d="M86 96c0-20 11-34 24-34s24 14 24 34z" fill="#FFFFFF" opacity={0.35} />
      <Circle cx={70} cy={30} r={18} fill="url(#crowdSun)" />
      <Path d="M38 104c0-26 14-44 32-44s32 18 32 44z" fill="url(#crowdSun)" />
      <Path d="M58 8l4 8M70 4v9M82 8l-4 8" stroke="#FFC049" strokeWidth={4} strokeLinecap="round" />
    </Svg>
  );
}

// ── Home hero banners — same drawn style (main colour `c`, accent `k`) ──

// Build Your Squad: a group of three players with a "+" badge.
export function SquadIcon({ size, c, k }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Circle cx={20} cy={34} r={9} fill={c} opacity={0.45} />
      <Path d="M4 70c0-12 7-20 16-20s16 8 16 20z" fill={c} opacity={0.45} />
      <Circle cx={68} cy={34} r={9} fill={c} opacity={0.45} />
      <Path d="M52 70c0-12 7-20 16-20s16 8 16 20z" fill={c} opacity={0.45} />
      <Circle cx={44} cy={28} r={12} fill={c} />
      <Path d="M22 78c0-16 10-27 22-27s22 11 22 27z" fill={c} />
      <Circle cx={76} cy={74} r={14} fill={c} />
      <Path d="M76 66v16M68 74h16" stroke={k} strokeWidth={5} strokeLinecap="round" />
    </Svg>
  );
}

// Challenge a team: two team shields facing off with a lightning bolt.
export function ChallengeIcon({ size, c, k }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Path d="M8 22l22-8 22 8v20c0 16-10 28-22 34C18 70 8 58 8 42z" fill={c} opacity={0.45} />
      <Path d="M44 30l22-8 22 8v20c0 16-10 28-22 34-12-6-22-18-22-34z" fill={c} />
      <Path d="M70 36L58 56h9l-4 16 14-22h-9l5-14z" fill={k} />
    </Svg>
  );
}

// Enter a Tournament: a trophy cup.
export function TrophyIcon({ size, c, k }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Path d="M24 20h-12v8c0 12 8 20 18 22" fill="none" stroke={c} strokeWidth={6} strokeLinecap="round" opacity={0.55} />
      <Path d="M72 20h12v8c0 12-8 20-18 22" fill="none" stroke={c} strokeWidth={6} strokeLinecap="round" opacity={0.55} />
      <Path d="M24 12h48v22c0 15-11 26-24 26S24 49 24 34z" fill={c} />
      <Rect x={42} y={58} width={12} height={14} fill={c} />
      <Rect x={28} y={72} width={40} height={12} rx={4} fill={c} />
      <Path d="M48 22l3.6 7.4 8.2 1.2-5.9 5.8 1.4 8.1L48 40.6l-7.3 3.9 1.4-8.1-5.9-5.8 8.2-1.2z" fill={k} />
    </Svg>
  );
}

// Book Premium Turfs: a pitch with a location pin.
export function TurfIcon({ size, c, k }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Rect x={6} y={38} width={84} height={50} rx={8} fill={c} opacity={0.45} />
      <Path d="M48 38v50M6 63h84" stroke={k} strokeWidth={3} opacity={0.5} />
      <Circle cx={48} cy={63} r={9} fill="none" stroke={k} strokeWidth={3} opacity={0.5} />
      <Path d="M48 6c-12 0-21 9-21 21 0 15 21 35 21 35s21-20 21-35C69 15 60 6 48 6z" fill={c} />
      <Circle cx={48} cy={27} r={8} fill={k} />
    </Svg>
  );
}
