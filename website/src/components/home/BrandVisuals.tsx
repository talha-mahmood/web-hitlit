import type { CSSProperties } from "react";
import { getSportCardThumb, getSportImage } from "@app/lib/sportImages";
import { getSportIcon } from "@app/lib/sportIcons";
import { imageUrl as toUrl } from "@/lib/cn";
import { Ionicon, MCIcon } from "../icons/Icon";

// Web ports of the app's brandbook v2 card visuals (BrandSportVisual.tsx and
// BrandPill in HomeWideCards.tsx): solid-colour sport tiles for teams/clubs,
// calendar tiles for events, dark gradient tiles for games, the court
// illustration for a venue without a photo, and the condensed status pill.
// Purely visual — same colour picks (seeded by id) as the app.

const SUNSET = "linear-gradient(135deg,#FFC049 0%,#FF8A2A 42%,#F2541D 78%,#D93A16 100%)";
const TILE_COLORS = ["#FF5A1F", "#2F5BFF", "#6D28D9", "#0369A1", "#C2370A", "#15803D"];
const GAME_GRADIENTS: [string, string][] = [
  ["#3A1609", "#14141F"],
  ["#1A35A8", "#14141F"],
  ["#4A2A06", "#14141F"],
];

function pick<T>(list: T[], seed: string): T {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return list[Math.abs(h) % list.length];
}

function Photo({ url, size, radius, style }: { url: string; size: number; radius: number; style?: CSSProperties }) {
  return (
    <span className="block shrink-0 overflow-hidden" style={{ width: size, height: size, borderRadius: radius, ...style }}>
      <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
    </span>
  );
}

function SportArt({ sport, size, thumb }: { sport?: string | null; size: number; thumb?: boolean }) {
  const name = sport ?? "";
  const img = name ? toUrl(thumb ? getSportCardThumb(name) : getSportImage(name)) : null;
  if (img) return <img src={img} alt="" loading="lazy" style={{ width: size, height: size }} className="object-contain" />;
  return <MCIcon name={getSportIcon(name).icon} size={Math.round(size * 0.72)} color="#FFFFFF" />;
}

// Team / club tile — colour block with the sport cut-out.
export function BrandSquadTile({ id, sport, imageUrl, size = 38 }: { id: string; sport?: string | null; imageUrl?: string | null; size?: number }) {
  const radius = Math.round(size * 0.29);
  if (imageUrl) return <Photo url={imageUrl} size={size} radius={radius} />;
  const color = pick(TILE_COLORS, id);
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden"
      style={{ width: size, height: size, borderRadius: radius, background: color === "#FF5A1F" ? SUNSET : color }}
    >
      <SportArt sport={sport} size={Math.round(size * 0.84)} />
    </span>
  );
}

// Event tile — Blaze or Court-blue block with a calendar glyph.
export function BrandEventTile({ id, imageUrl, size = 38 }: { id: string; imageUrl?: string | null; size?: number }) {
  const radius = Math.round(size * 0.29);
  if (imageUrl) return <Photo url={imageUrl} size={size} radius={radius} />;
  const blaze = pick([true, false], id);
  return (
    <span
      className="flex shrink-0 items-center justify-center"
      style={{ width: size, height: size, borderRadius: radius, background: blaze ? SUNSET : "#2F5BFF" }}
    >
      <Ionicon name="calendar-outline" size={Math.round(size * 0.52)} color={blaze ? "#0B0B14" : "#FFFFFF"} />
    </span>
  );
}

// Game / tournament tile — dark gradient with the sport cut-out.
export function BrandGameTile({ id, sport, imageUrl, size = 62 }: { id: string; sport?: string | null; imageUrl?: string | null; size?: number }) {
  if (imageUrl) return <Photo url={imageUrl} size={size} radius={16} />;
  const [from, to] = pick(GAME_GRADIENTS, id);
  return (
    <span
      className="flex shrink-0 items-center justify-center"
      style={{ width: size, height: size, borderRadius: 16, background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      <SportArt sport={sport} size={Math.round(size * 0.77)} thumb />
    </span>
  );
}

const TURF_SPORTS = new Set(["cricket", "hard ball", "tape ball", "football", "futsal"]);

// Court illustration for a venue with no photo: striped turf (cricket /
// football) or a blue hard court, white court lines, the sport cut-out.
export function BrandCourtArt({ sport }: { sport?: string | null }) {
  const key = (sport ?? "").trim().toLowerCase();
  const turf = TURF_SPORTS.has(key) || !key;
  const img = key ? toUrl(getSportImage(key)) : null;
  return (
    <span aria-hidden className="absolute inset-0 overflow-hidden">
      <span
        className="absolute inset-0"
        style={{
          background: turf
            ? "repeating-linear-gradient(90deg, #1F7A3A 0 22px, #1A6B33 22px 44px)"
            : "linear-gradient(180deg, #2F5BFF, #2448D6)",
        }}
      />
      <svg viewBox="0 0 172 118" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <rect x={14} y={14} width={144} height={90} fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
        <line x1={86} y1={14} x2={86} y2={104} stroke="rgba(255,255,255,0.7)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
      </svg>
      {/* Centre circle drawn in CSS so it stays round however wide the art is. */}
      <span className="absolute left-1/2 top-1/2 aspect-square h-[24%] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.4px] border-white/60" />
      <span className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(11,11,20,0) 40%, rgba(11,11,20,0.45) 100%)" }} />
      {img && <img src={img} alt="" className="absolute right-[5%] top-[15%] aspect-square h-[54%] max-h-40 -rotate-12 object-contain" />}
    </span>
  );
}

// Brandbook status pill: 30px tall, 10px corners, condensed caps label.
export type PillKind = "pri" | "soft" | "mute" | "line" | "outline";
const PILL_CLASSES: Record<PillKind, string> = {
  pri: "bg-brand text-obsidian",
  soft: "bg-primary-light text-primary-dark",
  line: "border border-border bg-surface-raised text-muted",
  mute: "bg-surface-overlay text-muted",
  outline: "border-[1.5px] border-primary text-primary-dark",
};
export function BrandPill({ label, kind, small, className = "" }: { label: string; kind: PillKind; small?: boolean; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap font-display font-extrabold ${small ? "h-[25px] rounded-lg px-2 text-[12.5px] tracking-[0.03em]" : "h-[30px] rounded-[10px] px-[11px] text-[14.5px] tracking-[0.05em]"} ${PILL_CLASSES[kind]} ${className}`}
    >
      {label}
    </span>
  );
}

// Desktop square-card banner: the same visual as the team/club, event or
// game tile above, stretched to fill its box (photo covers it; otherwise the
// tile's colour/gradient with a large sport cut-out or calendar glyph).
export function BrandTileBanner({
  kind,
  id,
  sport,
  imageUrl,
  className = "",
}: {
  kind: "squad" | "event" | "game";
  id: string;
  sport?: string | null;
  imageUrl?: string | null;
  className?: string;
}) {
  if (imageUrl)
    return (
      <span className={`block overflow-hidden ${className}`}>
        <img src={imageUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
      </span>
    );
  let background: string;
  if (kind === "squad") {
    const color = pick(TILE_COLORS, id);
    background = color === "#FF5A1F" ? SUNSET : color;
  } else if (kind === "event") {
    background = pick([true, false], id) ? SUNSET : "#2F5BFF";
  } else {
    const [from, to] = pick(GAME_GRADIENTS, id);
    background = `linear-gradient(135deg, ${from}, ${to})`;
  }
  const blazeEvent = kind === "event" && background === SUNSET;
  const name = sport ?? "";
  const img = kind !== "event" && name ? toUrl(kind === "game" ? getSportCardThumb(name) : getSportImage(name)) : null;
  return (
    <span className={`flex items-center justify-center overflow-hidden ${className}`} style={{ background }}>
      {kind === "event" ? (
        <Ionicon name="calendar-outline" size={64} color={blazeEvent ? "#0B0B14" : "#FFFFFF"} />
      ) : img ? (
        <img src={img} alt="" loading="lazy" className="h-[72%] w-auto object-contain transition-transform duration-300 group-hover:scale-105" />
      ) : (
        <MCIcon name={getSportIcon(name).icon} size={64} color="#FFFFFF" />
      )}
    </span>
  );
}
