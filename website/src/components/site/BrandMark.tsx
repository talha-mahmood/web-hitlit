import fireball from "@/assets/web/brand-mark.webp";

// The HitLit fireball logo (the app's splash mark: a red "H" ball wrapped in
// fire). Transparent, so it sits on any surface — unlike /logo.png's
// app-icon variants, which add an Obsidian square.
export default function BrandMark({ size = 28, className = "", title }: { size?: number; className?: string; title?: string }) {
  return (
    <img
      src={fireball}
      width={size}
      height={size}
      alt={title ?? ""}
      aria-hidden={title ? undefined : true}
      draggable={false}
      decoding="async"
      className={`shrink-0 select-none object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
