import { useId } from "react";

// The HitLit "Strike" (the app's BrandMark.tsx, as web SVG): a Blaze Sunset
// ball lit by an Obsidian bolt, with three speed trails. Transparent, so it
// sits on any surface — unlike /logo.png, which is the square app icon.
export default function BrandMark({ size = 28, className = "", title }: { size?: number; className?: string; title?: string }) {
  const id = `hl-sunset-${useId().replace(/:/g, "")}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={`shrink-0 ${className}`}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFC049" />
          <stop offset="0.42" stopColor="#FF8A2A" />
          <stop offset="0.78" stopColor="#F2541D" />
          <stop offset="1" stopColor="#D93A16" />
        </linearGradient>
      </defs>
      <rect x={2} y={44} width={22} height={7} rx={3.5} fill={`url(#${id})`} opacity={0.55} />
      <rect x={8} y={58} width={16} height={7} rx={3.5} fill={`url(#${id})`} opacity={0.8} />
      <rect x={14} y={72} width={10} height={7} rx={3.5} fill={`url(#${id})`} />
      <circle cx={70} cy={60} r={44} fill={`url(#${id})`} />
      <path d="M78 22 52 64h17l-9 34 30-46H72z" fill="#0B0B14" />
    </svg>
  );
}
