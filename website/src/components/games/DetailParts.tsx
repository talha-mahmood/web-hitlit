import type { ReactNode } from "react";
import { colors } from "@app/constants/theme";
import { Ionicon } from "../icons/Icon";
import { BrandButton } from "../ui/Button";

// Shared by the Game, Squad and Event detail pages: the InfoRow shell and
// the invite banner.

export function InfoRow({ icon, label, value, action, pillColor, badge, divider = true, valueColor, onPress }: { icon: string; label: string; value: string; action?: ReactNode; pillColor?: string; badge?: { label: string; color: string }; divider?: boolean; valueColor?: string; onPress?: () => void }) {
  const Row = onPress ? "button" : "div";
  return (
    <Row {...(onPress ? { type: "button" as const, onClick: onPress } : {})} className={`flex w-full items-center gap-3 py-3 text-left ${divider ? "border-b border-border" : ""} ${onPress ? "rounded-lg hover:bg-surface-raised/60" : ""}`}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-primary-light">
        <Ionicon name={icon} size={17} color={colors.primaryDark} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted">{label}</span>
          {badge && (
            <span className="rounded-full px-1.5 py-px text-[10px] font-bold text-white" style={{ backgroundColor: badge.color }}>
              {badge.label}
            </span>
          )}
        </div>
        {pillColor ? (
          <span className={`mt-1 inline-block rounded-full px-2 py-[3px] text-xs font-bold text-white ${pillColor === colors.primary ? "bg-brand" : ""}`} style={pillColor === colors.primary ? undefined : { backgroundColor: pillColor }}>
            {value}
          </span>
        ) : (
          <p className="mt-0.5 text-[13.5px] font-bold text-ink" style={valueColor ? { color: valueColor } : undefined}>
            {value}
          </p>
        )}
      </div>
      {action}
      {onPress && !action && <Ionicon name="chevron-forward" size={16} color={colors.muted} />}
    </Row>
  );
}

export function InviteBanner({ text, sub, onDismiss, onDecline, onAccept, busy, accepting }: { text: string; sub: string; onDismiss: () => void; onDecline: () => void; onAccept: () => void; busy: boolean; accepting: boolean }) {
  return (
    <div className="mx-3.5 mt-5 rounded-card border border-[rgba(47,91,255,0.35)] bg-[rgba(47,91,255,0.10)] p-4 lg:mx-0">
      <div className="flex items-start">
        <p className="mb-1 flex-1 pr-2 text-sm font-semibold text-ink">{text}</p>
        <button type="button" aria-label="Dismiss" onClick={onDismiss} className="-mr-1 -mt-1 p-1">
          <Ionicon name="close" size={18} color={colors.muted} />
        </button>
      </div>
      <p className="mb-3 text-xs text-muted">{sub}</p>
      <div className="flex gap-2">
        <BrandButton small kind="dan" label="Decline" onClick={onDecline} disabled={busy} className="flex-1" />
        <BrandButton small kind="pri" label="Accept" onClick={onAccept} disabled={busy} loading={accepting} className="flex-1" />
      </div>
    </div>
  );
}
