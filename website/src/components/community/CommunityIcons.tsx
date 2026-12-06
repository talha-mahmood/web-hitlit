// Web port of the app's CommunityIcons (brandbook 047 drawn illustrations).
// `c` is the main colour, `k` the accent / cut-out colour.
type P = { size: number; c: string; k: string };

export function ChatIllustration({ size, c, k }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden>
      <path d="M40 30h40a10 10 0 0 1 10 10v22a10 10 0 0 1-10 10h-4v12L62 72H40a10 10 0 0 1-10-10V40a10 10 0 0 1 10-10z" fill={c} opacity={0.45} />
      <path d="M14 14h46a10 10 0 0 1 10 10v26a10 10 0 0 1-10 10H34L18 74V60h-4A10 10 0 0 1 4 50V24a10 10 0 0 1 10-10z" fill={c} />
      <circle cx={23} cy={37} r={5} fill={k} />
      <circle cx={37} cy={37} r={5} fill={k} />
      <circle cx={51} cy={37} r={5} fill={k} />
    </svg>
  );
}

export function FindPlayersIllustration({ size, c, k }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden>
      <circle cx={60} cy={24} r={11} fill={c} opacity={0.45} />
      <path d="M42 64c0-13 8-22 18-22s18 9 18 22z" fill={c} opacity={0.45} />
      <circle cx={34} cy={28} r={13} fill={c} />
      <path d="M12 74c0-15 10-26 22-26s22 11 22 26z" fill={c} />
      <circle cx={66} cy={66} r={13} fill="none" stroke={c} strokeWidth={7} />
      <path d="M75 75l12 12" stroke={c} strokeWidth={8} strokeLinecap="round" />
      <circle cx={66} cy={66} r={9.5} fill={k} opacity={0.35} />
    </svg>
  );
}

export function EventsIllustration({ size, c, k }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden>
      <rect x={10} y={18} width={76} height={68} rx={12} fill={c} />
      <rect x={10} y={18} width={76} height={18} rx={9} fill={k} opacity={0.22} />
      <rect x={26} y={8} width={8} height={20} rx={4} fill={c} />
      <rect x={62} y={8} width={8} height={20} rx={4} fill={c} />
      <path d="M48 44l5.6 11.4 12.6 1.8-9.1 8.9 2.1 12.5L48 72.7l-11.2 5.9 2.1-12.5-9.1-8.9 12.6-1.8z" fill={k} />
    </svg>
  );
}

export function WhistleIllustration({ size, c, k }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden>
      <path d="M14 22c10-12 26-14 34-4" fill="none" stroke={c} strokeWidth={4} strokeLinecap="round" opacity={0.55} />
      <circle cx={40} cy={58} r={26} fill={c} />
      <path d="M52 34h34a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H62z" fill={c} />
      <circle cx={40} cy={58} r={11} fill={k} opacity={0.3} />
      <rect x={58} y={38} width={8} height={12} rx={2} fill={k} opacity={0.3} />
      <circle cx={14} cy={26} r={6} fill="none" stroke={c} strokeWidth={4} />
    </svg>
  );
}

// Banner: three players, the front one in the sunset gradient.
export function CrowdIllustration({ width = 76, height = 60 }: { width?: number; height?: number }) {
  return (
    <svg width={width} height={height} viewBox="0 0 140 110" aria-hidden>
      <defs>
        <linearGradient id="crowdSun" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFC049" />
          <stop offset="0.42" stopColor="#FF8A2A" />
          <stop offset="0.78" stopColor="#F2541D" />
          <stop offset="1" stopColor="#D93A16" />
        </linearGradient>
      </defs>
      <circle cx={30} cy={38} r={14} fill="#FFFFFF" opacity={0.35} />
      <path d="M6 96c0-20 11-34 24-34s24 14 24 34z" fill="#FFFFFF" opacity={0.35} />
      <circle cx={110} cy={38} r={14} fill="#FFFFFF" opacity={0.35} />
      <path d="M86 96c0-20 11-34 24-34s24 14 24 34z" fill="#FFFFFF" opacity={0.35} />
      <circle cx={70} cy={30} r={18} fill="url(#crowdSun)" />
      <path d="M38 104c0-26 14-44 32-44s32 18 32 44z" fill="url(#crowdSun)" />
      <path d="M58 8l4 8M70 4v9M82 8l-4 8" stroke="#FFC049" strokeWidth={4} strokeLinecap="round" />
    </svg>
  );
}
