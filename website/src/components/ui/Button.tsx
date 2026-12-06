import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Ionicon } from "../icons/Icon";
import Spinner from "./Spinner";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  icon?: ReactNode;
  children: ReactNode;
};

// The app's primary CTA (HitLit 2.0): Blaze sunset fill, 14px corners,
// condensed caps Obsidian label, Blaze glow; dims while disabled.
export function GradientButton({ loading, icon, children, className, disabled, ...rest }: Props) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={cn(
        "press inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-btn bg-brand px-5 py-3 font-display text-[17px] font-extrabold tracking-[0.05em] text-obsidian shadow-cta transition hover:brightness-105",
        "disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
        loading && "!opacity-70",
        className
      )}
    >
      {loading ? <Spinner color="#0B0B14" /> : (
        <>
          {icon}
          {children}
        </>
      )}
    </button>
  );
}

// The app's outline button: surface, 2px border, condensed caps ink label.
export function OutlineButton({ loading, icon, children, className, disabled, ...rest }: Props) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={cn(
        "press inline-flex min-h-[48px] items-center justify-center gap-2 rounded-btn border-2 border-border bg-surface px-5 py-2.5 font-display text-[17px] font-extrabold tracking-[0.05em] text-ink transition-colors hover:border-primary/50",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
    >
      {loading ? <Spinner /> : (
        <>
          {icon}
          {children}
        </>
      )}
    </button>
  );
}

type BtnKind = "pri" | "out" | "soft" | "dan" | "danf" | "mute" | "win";

const KIND: Record<BtnKind, { cls: string; fg: string }> = {
  pri: { cls: "bg-brand text-obsidian shadow-cta hover:brightness-105", fg: "#0B0B14" },
  out: { cls: "border-2 border-border bg-transparent text-ink hover:border-primary/50", fg: "currentColor" },
  soft: { cls: "bg-primary-light text-primary-dark hover:brightness-[0.97]", fg: "currentColor" },
  dan: { cls: "border-2 border-[rgba(225,29,72,0.5)] bg-transparent text-[#F43F5E] hover:bg-[rgba(225,29,72,0.08)]", fg: "#F43F5E" },
  danf: { cls: "bg-[#E11D48] text-white hover:brightness-110", fg: "#FFFFFF" },
  mute: { cls: "bg-surface-raised text-muted", fg: "currentColor" },
  win: { cls: "bg-[#15803D] text-white hover:brightness-110", fg: "#FFFFFF" },
};

// The app's BrandButton (BrandForm.tsx): 48px (38px small) condensed-caps
// button in the brandbook's kinds — primary, outline, soft, danger
// (outline / filled), muted and win.
export function BrandButton({
  label,
  kind = "pri",
  icon,
  loading,
  small,
  className,
  disabled,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { label: ReactNode; kind?: BtnKind; icon?: string; loading?: boolean; small?: boolean }) {
  const k = KIND[kind];
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={cn(
        "press inline-flex w-full items-center justify-center gap-2 px-3.5 font-display font-extrabold tracking-[0.06em] transition disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100",
        small ? "h-[38px] rounded-[11px] text-[14px]" : "h-12 rounded-btn text-[17px]",
        k.cls,
        className
      )}
    >
      {loading ? (
        <Spinner color={k.fg === "currentColor" ? undefined : k.fg} />
      ) : (
        <>
          {icon && <Ionicon name={icon} size={17} color={k.fg} />}
          <span className="truncate">{label}</span>
        </>
      )}
    </button>
  );
}

// The app's BrandNote: a tinted note strip (Blaze, blue or green).
export function BrandNote({ children, tone = "pri", icon = "information-circle-outline", className }: { children: ReactNode; tone?: "pri" | "blue" | "ok"; icon?: string; className?: string }) {
  const t =
    tone === "blue"
      ? { cls: "bg-[rgba(47,91,255,0.14)] text-[#4F72FF]", fg: "#4F72FF" }
      : tone === "ok"
        ? { cls: "bg-[rgba(21,128,61,0.15)] text-[#15803D]", fg: "#15803D" }
        : { cls: "bg-primary-light text-primary-dark", fg: "currentColor" };
  return (
    <div className={cn("mb-3 flex gap-[9px] rounded-[13px] px-3 py-[11px]", t.cls, className)}>
      <Ionicon name={icon} size={16} color={t.fg} className="mt-px shrink-0" />
      <p className="flex-1 text-[11.5px] font-semibold leading-4">{children}</p>
    </div>
  );
}
