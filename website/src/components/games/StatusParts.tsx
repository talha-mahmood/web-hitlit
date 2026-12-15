import type { CSSProperties } from "react";
import { colors } from "@app/constants/theme";
import { Ionicon } from "../icons/Icon";

// Small shared pieces of the game, tournament, event and camp pages: ports
// of the app's LifecycleStatusPill, PaymentStar, ScoreThisMatchButton and
// ShareButton.

export type LifecycleStatus = "upcoming" | "live" | "completed" | "cancelled";

const LIFECYCLE: Record<LifecycleStatus, { label: string; bg: string }> = {
  live: { label: "Live", bg: "#E11D48" },
  upcoming: { label: "Upcoming", bg: "#2F5BFF" },
  completed: { label: "Completed", bg: "#15803D" },
  cancelled: { label: "Cancelled", bg: colors.muted },
};

export function LifecycleStatusPill({ status }: { status: LifecycleStatus }) {
  const meta = LIFECYCLE[status];
  return (
    <span className="inline-flex items-center gap-[5px] rounded-full px-2.5 py-1 text-[11px] font-bold text-white" style={{ backgroundColor: meta.bg }}>
      {status === "live" && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
      {meta.label}
    </span>
  );
}

// The status of anything with a start and end date/time in Pakistan time
// (events, training camps).
export function scheduleLifecycle(startDate: string | null | undefined, startTime: string | null | undefined, endDate: string | null | undefined, endTime: string | null | undefined): LifecycleStatus | null {
  if (!startDate || !startTime || !endTime) return null;
  const now = Date.now();
  const start = new Date(`${startDate}T${startTime}+05:00`).getTime();
  const end = new Date(`${endDate ?? startDate}T${endTime}+05:00`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return end < now ? "completed" : start <= now ? "live" : "upcoming";
}

export type PaymentStatus = "pending" | "approved" | "rejected" | null | undefined;

// Star on the corner of an avatar or team icon: green once the host approved
// that payment receipt, red once rejected. The parent must be `relative`.
export function PaymentStar({ status, size = 16, style }: { status: PaymentStatus; size?: number; style?: CSSProperties }) {
  if (status !== "approved" && status !== "rejected") return null;
  const label = status === "approved" ? "Payment approved" : "Payment rejected";
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="absolute z-[3] flex items-center justify-center rounded-full bg-surface"
      style={{ top: -3, right: -3, width: size + 4, height: size + 4, ...style }}
    >
      <Ionicon name="star" size={size} color={status === "approved" ? "#15803D" : "#E11D48"} />
    </span>
  );
}

// The assigned scorer's button on a match card.
export function ScoreThisMatchButton({ onPress, compact }: { onPress: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onPress();
      }}
      className={`press flex w-full items-center justify-between rounded-btn bg-brand px-4 font-display text-[16px] font-extrabold tracking-[0.05em] text-obsidian shadow-cta ${compact ? "py-2.5" : "py-3.5"}`}
    >
      <span className="flex items-center gap-2">
        <Ionicon name="clipboard-outline" size={17} color="#0B0B14" />
        Score this Match
      </span>
      <Ionicon name="chevron-forward" size={16} color="#0B0B14" />
    </button>
  );
}

// The prominent orange Share button of the detail pages.
export function ShareButton({ onPress, label = "Share", iconOnly }: { onPress: () => void; label?: string; iconOnly?: boolean }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={label}
      className={`press flex h-[38px] shrink-0 items-center justify-center gap-1.5 bg-brand font-sans-only text-[13px] font-extrabold text-obsidian ${iconOnly ? "w-[38px] rounded-xl" : "rounded-full px-3.5"}`}
    >
      <Ionicon name="share-social" size={iconOnly ? 18 : 16} color={colors.onPrimary} />
      {!iconOnly && label}
    </button>
  );
}
