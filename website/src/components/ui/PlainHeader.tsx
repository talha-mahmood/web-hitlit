import type { InputHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router";
import { colors } from "@app/constants/theme";
import { Ionicon } from "../icons/Icon";
import { useGoBack } from "@/routes/navigation";
import FieldInput from "./FieldInput";

export type Crumb = { label: string; to: string };

// Breadcrumb trail ending at the current page.
export function Breadcrumbs({ crumbs, current, light }: { crumbs: Crumb[]; current: ReactNode; light?: boolean }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className={`flex flex-wrap items-center gap-1 text-[13px] font-medium ${light ? "text-white/85" : "text-ink-secondary"}`}>
        {crumbs.map((c) => (
          <li key={c.to} className="flex items-center gap-1">
            <Link to={c.to} className={`rounded transition-colors ${light ? "hover:text-white" : "hover:text-primary"}`}>
              {c.label}
            </Link>
            <Ionicon name="chevron-forward" size={13} color={light ? "rgba(255,255,255,0.6)" : colors.muted} />
          </li>
        ))}
        <li aria-current="page" className={`truncate font-semibold ${light ? "text-white" : "text-ink-secondary"}`}>
          {current}
        </li>
      </ol>
    </nav>
  );
}

// "← Back" link that never leaves the site (history back, else a fallback).
export function BackLink({ fallback = "/", light }: { fallback?: string; light?: boolean }) {
  const goBack = useGoBack(fallback);
  return (
    <button
      type="button"
      onClick={goBack}
      aria-label="Back"
      className={`-ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-semibold transition-colors ${
        light ? "text-white/80 hover:bg-white/10 hover:text-white" : "text-ink-secondary hover:bg-black/5 hover:text-ink"
      }`}
    >
      <Ionicon name="arrow-back" size={16} color={light ? "white" : colors.inkSecondary} />
      Back
    </button>
  );
}

// Page title banner (the app's HitLit 2.0 BrandHeader): an Obsidian band
// with a Blaze glow, breadcrumb (top-level pages) or Back link
// (drill-downs), a condensed caps title, optional subtitle, an actions slot,
// and `children` for a search field / filter row inside the banner, like
// the app's list screens. Full-bleed with a rounded bottom on phones; a
// rounded card inside the page column on wider screens.
// `wide` lines up with full-width list pages; otherwise it matches the
// narrower reading column most detail pages use.
export default function PlainHeader({
  title,
  subtitle,
  backFallback = "/",
  right,
  crumbs,
  wide,
  flush,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  backFallback?: string;
  right?: ReactNode;
  /** @deprecated kept for call sites; the website header is always left-aligned. */
  centered?: boolean;
  crumbs?: Crumb[];
  wide?: boolean;
  /** The page wrapper already has side padding. */
  flush?: boolean;
  /** Search / filters rendered inside the banner, below the title. */
  children?: ReactNode;
}) {
  return (
    <div className={`mx-auto w-full ${flush ? "" : wide ? "sm:px-6 lg:px-0" : "max-w-3xl sm:px-4"} sm:pt-5`}>
      <header className={`brand-banner rounded-b-[26px] px-4 pb-4 pt-4 sm:rounded-hero sm:px-6 sm:pb-6 sm:pt-5 lg:px-8 ${children ? "" : "mb-1"}`}>
        <div className="mb-2 min-h-[26px]">{crumbs ? <Breadcrumbs crumbs={crumbs} current={title} light /> : <BackLink fallback={backFallback} light />}</div>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <h1 className="font-display text-[27px] font-black leading-[1.05] text-[#F4F3F0] sm:text-[34px] lg:text-[40px]">{title}</h1>
            {subtitle && <p className="mt-1 text-[13px] font-semibold tracking-[0.02em] text-white/60 sm:text-sm">{subtitle}</p>}
          </div>
          {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
        </div>
        {/* Desktop: search and filter pills share one toolbar row. */}
        {children && <div className="mt-4 lg:mt-5 lg:flex lg:flex-wrap lg:items-center lg:gap-3">{children}</div>}
      </header>
    </div>
  );
}

// Search field inside the banner (the app's brandHeaderSearchStyle): glass
// box, light placeholder.
export function BannerSearch(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldInput
      type="search"
      autoCapitalize="none"
      autoCorrect="off"
      {...props}
      containerClassName="h-[46px] !rounded-btn !border !border-white/15 !bg-white/10 lg:w-[360px] lg:flex-none xl:w-[420px]"
      className="text-[14px] placeholder:!text-white/60"
      left={<span className="mr-2.5"><Ionicon name="search-outline" size={18} color="rgba(255,255,255,0.6)" /></span>}
    />
  );
}

// Row of banner pills (status / filters); scrolls sideways on phones.
export function BannerPillRow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0 lg:!mt-0 ${className}`}>{children}</div>;
}

// The banner's Blaze "Create" pill (the app's active BrandHeaderPill).
export function BannerCreateButton({ onClick, label = "Create" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-sans-only font-bold text-obsidian shadow-cta transition hover:brightness-105"
    >
      <Ionicon name="add" size={16} color="#0B0B14" />
      {label}
    </button>
  );
}
