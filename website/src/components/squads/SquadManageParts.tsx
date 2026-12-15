import type { ReactNode } from "react";
import { colors } from "@app/constants/theme";
import { Ionicon } from "@/components/icons/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { PlayerRatingWrap } from "@/components/ui/RatingBadge";
import { PaymentStar, type PaymentStatus } from "@/components/games/StatusParts";
import { usePlayerRatingLabel } from "@app/hooks/usePlayerRating";

// Shared by the Squad and Event MANAGE tabs (ports of the app's
// ManageActionRow, MemberAvatar and SquadPendingRequestRow).

export function ManageActionRow({ icon, title, subtitle, right, onPress, disabled }: { icon: string; title: string; subtitle: string; right: ReactNode; onPress?: () => void; disabled?: boolean }) {
  const Row = onPress ? "button" : "div";
  return (
    <Row
      {...(onPress ? { type: "button" as const, onClick: onPress, disabled } : {})}
      className={`flex w-full items-center gap-3 rounded-card border border-border bg-surface px-4 py-3.5 text-left shadow-card ${onPress ? "hover:border-danger/40" : ""}`}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-danger-light">
        <Ionicon name={icon} size={20} color={colors.danger} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-bold text-ink">{title}</span>
        <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{subtitle}</span>
      </span>
      {right}
    </Row>
  );
}

export function ManageMemberAvatar({ userId, name, avatar, badge, paymentStatus, onOpenMenu, onPressAvatar }: { userId?: string | null; paymentStatus?: PaymentStatus; name: string | null; avatar: string | null; badge?: string | null; onOpenMenu?: () => void; onPressAvatar?: () => void }) {
  return (
    <div className="flex w-16 flex-col items-center">
      <div className="relative">
        <button type="button" onClick={onPressAvatar} disabled={!onPressAvatar} aria-label={name ?? "Member"}>
          <PlayerRatingWrap userId={userId} size={48}>
            <Avatar url={avatar} name={name} size={48} />
          </PlayerRatingWrap>
        </button>
        {/* The menu button takes the right corner when there is one. */}
        <PaymentStar status={paymentStatus} size={13} style={onOpenMenu ? { right: undefined, left: -3 } : undefined} />
        {onOpenMenu && (
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label={`Manage ${name ?? "member"}`}
            className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-surface shadow-[0_2px_3px_rgba(15,23,42,0.12)] hover:bg-surface-raised"
          >
            <Ionicon name="ellipsis-vertical" size={11} color={colors.ink} />
          </button>
        )}
      </div>
      {badge && <span className="mt-1 rounded-full bg-brand px-1.5 py-0.5 text-xs font-medium text-obsidian">{badge}</span>}
      <span className="mt-1 w-full truncate text-center text-xs text-muted">{(name ?? "Member").split(" ")[0]}</span>
    </div>
  );
}

export function PendingRequestRow({ userId, name, avatar, location, onApprove, onReject, onPressAvatar, disabled }: { userId: string; name: string | null; avatar: string | null; location: string | null; onApprove: () => void; onReject: () => void; onPressAvatar?: () => void; disabled: boolean }) {
  const rating = usePlayerRatingLabel(userId);
  return (
    <div className="flex items-center gap-3 border-b border-border py-3">
      <button type="button" onClick={onPressAvatar} disabled={!onPressAvatar} aria-label={name ?? "Player"}>
        <PlayerRatingWrap userId={userId} size={40}>
          <Avatar url={avatar} name={name} size={40} />
        </PlayerRatingWrap>
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{name ?? "Player"}</p>
        <p className="mt-0.5 truncate text-xs text-muted">
          {rating ? `★ ${rating} rating · ` : ""}
          {location ?? "Location not set"}
        </p>
      </div>
      <button type="button" disabled={disabled} onClick={onReject} className="rounded-[10px] border border-border px-3 py-1.5 font-display text-[13px] font-extrabold tracking-[0.05em] text-muted hover:bg-surface-raised disabled:opacity-50">
        REJECT
      </button>
      <button type="button" disabled={disabled} onClick={onApprove} className="rounded-[10px] bg-brand px-3 py-1.5 font-display text-[13px] font-extrabold tracking-[0.05em] text-obsidian disabled:opacity-50">
        APPROVE
      </button>
    </div>
  );
}

// The app's brandbook member row: avatar (or coloured initials), name and
// role, with a Captain / Host pill.
const ROW_COLORS = ["#2F5BFF", "#C2370A", "#15803D", "#6D28D9", "#B45309", "#0369A1", "#BE185D"];
export function MemberListRow({ userId, name, avatar, role, pill, paymentStatus, onPress, first }: { userId?: string | null; name: string; avatar: string | null; role: string; pill?: ReactNode; paymentStatus?: PaymentStatus; onPress?: () => void; first: boolean }) {
  const ini = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
  return (
    <button type="button" onClick={onPress} disabled={!onPress} className={`flex w-full items-center gap-[11px] px-3.5 py-[11px] text-left enabled:hover:bg-surface-raised/60 ${first ? "" : "border-t border-border"}`}>
      <span className="relative inline-flex shrink-0">
      <PlayerRatingWrap userId={userId} size={38}>
      {avatar ? (
        <img src={avatar} alt="" className="h-[38px] w-[38px] rounded-full object-cover" />
      ) : (
        <span className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-xs font-extrabold text-white" style={{ backgroundColor: ROW_COLORS[name.length % ROW_COLORS.length] }}>
          {ini}
        </span>
      )}
      </PlayerRatingWrap>
      <PaymentStar status={paymentStatus} size={11} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-bold text-ink">{name}</span>
        {role && <span className="mt-px block truncate text-[11.5px] text-muted">{role}</span>}
      </span>
      {pill}
    </button>
  );
}

// The brandbook info-card row (icon chip · title · sub line · trailing control).
export function InfoCardRow({ icon, title, sub, subColor, onClick, right, first }: { icon: string; title: string; sub?: string | null; subColor?: string; onClick?: () => void; right?: ReactNode; first?: boolean }) {
  return (
    <div className={`flex items-center gap-3 px-3.5 py-3 ${first ? "" : "border-t border-border"}`}>
      <button type="button" onClick={onClick} disabled={!onClick} className="flex min-w-0 flex-1 items-center gap-3 text-left enabled:hover:opacity-80">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-primary-light">
          <Ionicon name={icon} size={17} color={colors.primaryDark} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-bold text-ink">{title}</span>
          {sub ? (
            <span className="mt-px block truncate text-[11.5px]" style={{ color: subColor ?? colors.muted }}>
              {sub}
            </span>
          ) : null}
        </span>
      </button>
      {right}
    </div>
  );
}
