import type { ReactNode } from "react";

// Desktop body of the square list/home cards (teams, clubs, events, games,
// challenges): a large artwork banner filling the top, then the name, up to
// a few detail lines and a footer row (left: people / counts, right: the
// status or action). The card itself supplies the square box
// (`aspect-square`); this only lays out what goes inside it.
export default function SquareCardBody({
  banner,
  chip,
  topRight,
  title,
  lines,
  footerLeft,
  footerRight,
  compact = false,
}: {
  banner: ReactNode;
  // Small label pinned top-left on the banner (e.g. "TEAM · CRICKET").
  chip?: ReactNode;
  // Pinned bottom-right on the banner (e.g. a distance or date badge).
  topRight?: ReactNode;
  title: string;
  lines?: ReactNode[];
  footerLeft?: ReactNode;
  footerRight?: ReactNode;
  // Smaller type for the denser Home grid.
  compact?: boolean;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {banner}
        {chip && <span className="absolute left-3 top-3 flex h-6 items-center rounded-lg bg-[rgba(11,11,20,0.72)] px-2 text-[11px] font-extrabold uppercase tracking-[0.06em] text-white">{chip}</span>}
        {topRight && <span className="absolute bottom-3 right-3">{topRight}</span>}
      </div>
      <div className={compact ? "px-3.5 pb-3 pt-2.5" : "px-5 pb-4 pt-3.5"}>
        <p className={`truncate font-black text-ink ${compact ? "text-[15px]" : "text-[19px]"}`}>{title}</p>
        {(lines ?? []).filter(Boolean).map((line, i) => (
          <div key={i} className={`flex min-w-0 items-center gap-1 truncate text-muted ${compact ? "mt-0.5 text-[11.5px]" : "mt-1 text-[13px]"}`}>
            {line}
          </div>
        ))}
        {(footerLeft || footerRight) && (
          <div className={`flex items-center justify-between gap-3 border-t border-border ${compact ? "mt-2.5 pt-2.5" : "mt-3 pt-3"}`}>
            <div className="min-w-0">{footerLeft}</div>
            <div className="shrink-0">{footerRight}</div>
          </div>
        )}
      </div>
    </div>
  );
}
