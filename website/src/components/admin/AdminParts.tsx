import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { colors } from "@app/constants/theme";
import { formatCompactNumber } from "@app/lib/adminDashboard";
import { getSportImage } from "@app/lib/sportImages";
import { getSportIcon } from "@app/lib/sportIcons";
import { imageUrl } from "@/lib/cn";
import { Ionicon, MCIcon } from "../icons/Icon";
import Spinner from "../ui/Spinner";
import FieldInput from "../ui/FieldInput";
import Switch from "../ui/Switch";
import { useGoBack } from "@/routes/navigation";

// ───── Where admin pages live ─────
// Venue admins ("owner") are under /admin, superadmins under /superadmin;
// the venue-editing pages are shared by both, exactly like the app's
// VenueEditingParamList screens registered in both navigators.
export type AdminRole = "owner" | "superadmin";
const AdminRoleContext = createContext<AdminRole>("owner");
export const AdminRoleProvider = AdminRoleContext.Provider;
export function useAdminRole() {
  return useContext(AdminRoleContext);
}

export function adminPaths(role: AdminRole) {
  const base = role === "superadmin" ? "/superadmin" : "/admin";
  const venue = (id: string) => `${base}/venues/${id}`;
  return {
    home: base,
    notifications: `${base}/notifications`,
    venue,
    editVenue: (id: string) => `${venue(id)}/edit`,
    venuePhotos: (id: string) => `${venue(id)}/photos`,
    courts: (id: string) => `${venue(id)}/courts`,
    newCourt: (id: string) => `${venue(id)}/courts/new`,
    court: (id: string, courtId: string) => `${venue(id)}/courts/${courtId}`,
    courtPhotos: (id: string, courtId: string) => `${venue(id)}/courts/${courtId}/photos`,
    courtSlots: (id: string, courtId: string) => `${venue(id)}/courts/${courtId}/slots`,
    bookings: (id: string) => `${venue(id)}/bookings`,
    reviews: (id: string) => `${venue(id)}/reviews`,
    analytics: (id: string) => `${venue(id)}/analytics`,
    boost: (id: string) => `${venue(id)}/boost`,
    admins: (id: string) => `${venue(id)}/admins`,
    // superadmin-only sections
    createVenue: `${base}/venues/new`,
    ownerRequests: `${base}/venue-requests`,
    ownerRequest: (id: string) => `${base}/venue-requests/${id}`,
    games: `${base}/games`,
    groups: `${base}/groups`,
    teams: `${base}/teams`,
    clubs: `${base}/clubs`,
    trainingCamps: `${base}/training-camps`,
    events: `${base}/events`,
    reports: `${base}/reports`,
    users: `${base}/users`,
    importProfile: `${base}/import`,
    importTeam: `${base}/import-team`,
  };
}

export function useAdminPaths() {
  return adminPaths(useAdminRole());
}

// ───── Page chrome ─────
// The app's HitLit 2.0 BrandHeader for admin screens: Obsidian banner with a
// glass back button, a black title, an actions slot and optional `children`
// (search / pills) inside the banner. Rounded bottom on phones, a rounded
// card inside the page column on wider screens.
export function GlassIconButton({ icon, label, onPress, badge }: { icon: string; label: string; onPress: () => void; badge?: number | null }) {
  return (
    <button type="button" onClick={onPress} aria-label={label} title={label} className="relative flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-white/10 transition hover:bg-white/15 active:scale-90">
      <Ionicon name={icon} size={18} color="#FFFFFF" />
      {!!badge && (
        <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-blaze px-1 font-sans-only text-[10px] font-bold text-obsidian">{badge > 99 ? "99+" : badge}</span>
      )}
    </button>
  );
}

export function AdminPageHeader({ title, subtitle, backTo, right, back = true, narrow, children }: { title: ReactNode; subtitle?: ReactNode; backTo: string; right?: ReactNode; back?: boolean; narrow?: boolean; children?: ReactNode }) {
  const goBack = useGoBack(backTo);
  return (
    <div className={`mx-auto w-full sm:px-4 sm:pt-5 lg:px-8 ${narrow ? "max-w-2xl" : "max-w-7xl"}`}>
      <header className="brand-banner rounded-b-[26px] px-4 pb-4 pt-[calc(env(safe-area-inset-top)+12px)] sm:rounded-hero sm:px-6 sm:pb-5 sm:pt-5">
        <div className="flex min-h-[40px] items-center gap-2.5">
          {back && <GlassIconButton icon="chevron-back" label="Back" onPress={goBack} />}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[21px] font-black leading-tight text-[#F4F3F0] sm:text-[23px]">{title}</h1>
            {subtitle && <p className="truncate text-[12px] font-semibold text-white/60">{subtitle}</p>}
          </div>
          {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
        </div>
        {children && <div className="mt-3.5">{children}</div>}
      </header>
    </div>
  );
}

// The banner's action pill (the app's BrandHeaderPill): Blaze sunset with an
// Obsidian label; `small` keeps the old in-card size for row actions.
export function GradientAction({ onPress, disabled, pending, icon, label, small }: { onPress: () => void; disabled?: boolean; pending?: boolean; icon?: string; label: string; small?: boolean }) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled || pending}
      className={`press flex shrink-0 items-center gap-1 bg-brand font-sans-only font-bold text-obsidian shadow-cta transition hover:brightness-105 disabled:opacity-70 ${small ? "h-[30px] rounded-full px-3 text-[12px]" : "h-9 rounded-full px-4 text-[13px]"}`}
    >
      {pending ? (
        <Spinner size={16} color="#0B0B14" />
      ) : (
        <>
          {icon && <Ionicon name={icon} size={small ? 14 : 16} color="#0B0B14" />}
          {label}
        </>
      )}
    </button>
  );
}

export function PageBody({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return <div className={`mx-auto w-full px-4 pb-16 pt-5 lg:px-8 ${narrow ? "max-w-2xl" : "max-w-7xl"}`}>{children}</div>;
}

export function EmptyBox({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="flex flex-col items-center rounded-[18px] border-[1.5px] border-dashed border-border px-[18px] py-[26px] text-center">
      <span className="mb-2.5 flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-primary-light">
        <Ionicon name={icon} size={24} color={colors.primaryDark} />
      </span>
      <p className="text-[12px] text-muted">{text}</p>
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Spinner />
    </div>
  );
}

export function FieldLabel({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <>
      <p className="mb-1.5 text-xs font-semibold text-muted">{children}</p>
      {hint && <p className="mb-2 text-[11px] text-muted">{hint}</p>}
    </>
  );
}

export function TextArea({ value, onChange, placeholder, maxLength, rows = 3, label }: { value: string; onChange: (v: string) => void; placeholder: string; maxLength: number; rows?: number; label?: string }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      maxLength={maxLength}
      rows={rows}
      aria-label={label}
      className="mb-4 w-full resize-y rounded-2xl border-[1.5px] border-border bg-surface px-4 py-3 text-ink outline-none placeholder:text-muted focus:border-primary focus:bg-primary-light"
    />
  );
}

// The app's Switch row ("Open for bookings", "Active").
export function SwitchRow({ title, subtitle, value, onChange }: { title: string; subtitle: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[18px] border border-border bg-surface px-3.5 py-3">
      <span className="flex-1">
        <span className="block text-[13.5px] font-bold text-ink">{title}</span>
        <span className="mt-0.5 block text-[11.5px] text-muted">{subtitle}</span>
      </span>
      <Switch checked={value} onChange={() => onChange(!value)} label={title} />
    </div>
  );
}

// ───── Cards ─────
export function DeltaLabel({ value, suffix = "", zeroLabel = "No change vs yesterday" }: { value: number | null; suffix?: string; zeroLabel?: string }) {
  if (value === null) return null;
  // No movement — a green up-arrow here read as growth.
  if (value === 0) return <span className="mt-1 block text-[11px] text-muted">{zeroLabel}</span>;
  const up = value > 0;
  return (
    <span className="mt-1 flex items-center gap-0.5 text-[11px]" style={{ color: up ? colors.primary : colors.danger }}>
      <Ionicon name={up ? "arrow-up" : "arrow-down"} size={11} color={up ? colors.primary : colors.danger} />
      {Math.abs(value)}
      {suffix} vs yesterday
    </span>
  );
}

// Brandbook stat tile: caps label + big condensed value (the app keeps the
// icon props but no longer draws the icon).
export function StatCard({ label, value, delta, className = "" }: { icon?: string; iconBg?: string; iconColor?: string; label: string; value: string; delta?: number | null; iconSize?: number; className?: string }) {
  return (
    <div className={`rounded-[18px] border border-border bg-surface p-3 shadow-card ${className}`}>
      <p className="truncate text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className="mt-1.5 truncate font-display text-[28px] font-black uppercase italic leading-none text-ink">{value}</p>
      {delta !== undefined && <DeltaLabel value={delta} suffix="%" />}
    </div>
  );
}

// Brandbook section: black title (+ action link) above a bordered card.
export function SectionCard({ title, action, onAction, children, subtitle }: { title: string; action?: string; onAction?: () => void; children: ReactNode; subtitle?: string }) {
  return (
    <section className="mb-6">
      <div className={`flex items-center justify-between ${subtitle ? "mb-1" : "mb-3"}`}>
        <h2 className="text-[18.5px] font-black text-ink">{title}</h2>
        {action && (
          <button type="button" onClick={onAction} className="flex items-center gap-0.5 text-[12.5px] font-bold text-primary-dark hover:underline">
            {action}
            <Ionicon name="chevron-forward" size={14} color={colors.primaryDark} />
          </button>
        )}
      </div>
      {subtitle && <p className="mb-3 text-xs text-muted">{subtitle}</p>}
      <div className="rounded-[18px] border border-border bg-surface p-3.5 shadow-card">{children}</div>
    </section>
  );
}

export function StatusBadge({ badge }: { badge: { bg: string; text: string; label: string } | undefined }) {
  if (!badge) return null;
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${badge.bg} ${badge.text}`}>{badge.label}</span>;
}

export function SportIconBadge({ sportName, size = 34 }: { sportName: string | undefined; size?: number }) {
  const photo = imageUrl(getSportImage(sportName ?? ""));
  const { icon, bg, fg } = getSportIcon(sportName ?? "");
  if (photo) return <img src={photo} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, backgroundColor: bg }}>
      <MCIcon name={icon} size={size * 0.55} color={fg} />
    </span>
  );
}

// Days / Weeks / Months / Year segmented control for the revenue charts.
export function ScaleToggle<T extends string>({ options, value, onChange }: { options: T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="mb-4 flex gap-1 rounded-xl border border-border bg-surface-raised p-1">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="tab"
          aria-selected={value === o}
          onClick={() => onChange(o)}
          className={`flex-1 rounded-lg py-1.5 text-xs font-bold capitalize ${value === o ? "bg-brand font-sans-only text-obsidian shadow-sm" : "text-muted hover:text-ink"}`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

// Port of RevenueBarChart.
export function RevenueBarChart({ labels, values }: { labels: string[]; values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex h-[150px] items-end justify-between gap-1.5">
      {values.map((v, i) => (
        <div key={i} className="flex h-full flex-1 flex-col items-center justify-end">
          <span className="mb-1 truncate text-[9px] font-semibold text-ink">{v > 0 ? formatCompactNumber(v) : ""}</span>
          <span className="w-full rounded-t-md transition-all" style={{ height: Math.max(4, Math.round((v / max) * 90)), backgroundColor: v > 0 ? colors.primary : colors.border }} title={`${labels[i]}: Rs ${v.toLocaleString()}`} />
          <span className="mt-1.5 text-[10px] text-muted">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

// Port of RevenueLineChart (scales to the card's width instead of the screen's).
export function RevenueLineChart({ labels, values }: { labels: string[]; values: number[] }) {
  const W = 600;
  const H = 120;
  const PAD = 14;
  const TOP = 18;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? W / (values.length - 1) : 0;
  const pts = values.map((v, i) => ({ x: values.length > 1 ? i * step : W / 2, y: TOP + PAD + (H - PAD * 2) - (v / max) * (H - PAD * 2), v }));
  const line = pts.map((p) => `${p.x},${p.y}`).join(" ");
  return (
    <div>
      <svg viewBox={`-8 0 ${W + 16} ${H + TOP}`} className="h-auto w-full" preserveAspectRatio="none" aria-label="Revenue trend">
        <polygon points={`0,${H + TOP} ${line} ${W},${H + TOP}`} fill={colors.primary} fillOpacity={0.12} />
        <polyline points={line} fill="none" stroke={colors.primary} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={4} fill={colors.primary}>
              <title>{`${labels[i]}: Rs ${p.v.toLocaleString()}`}</title>
            </circle>
            {p.v > 0 && (
              <text x={p.x} y={Math.max(9, p.y - 8)} textAnchor="middle" fontSize={10} fontWeight={600} fill={colors.ink}>
                {formatCompactNumber(p.v)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="mt-1 flex justify-between">
        {labels.map((l, i) => (
          <span key={i} className="w-8 text-center text-[10px] text-muted">
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}

// Port of SearchField: search input whose placeholder cycles "Search by …"
// through its variants once a second.
export function CyclingSearchField({ value, onChange, prefix, variants, banner }: { value: string; onChange: (v: string) => void; prefix: string; variants: string[]; banner?: boolean }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (variants.length < 2) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % variants.length), 1000);
    return () => clearInterval(id);
  }, [variants]);
  return (
    <div className="relative">
      <FieldInput
        value={value}
        onChange={(e) => onChange(e.target.value)}
        type="search"
        aria-label={`${prefix}${variants.join(", ")}`}
        containerClassName={banner ? "h-[46px] !rounded-btn !border !border-white/15 !bg-white/10 lg:max-w-xl" : "h-[52px] !rounded-[28px] !bg-surface"}
        className={banner ? "text-[14px]" : undefined}
        left={<span className="mr-2"><Ionicon name="search-outline" size={banner ? 18 : 20} color={banner ? "rgba(255,255,255,0.6)" : colors.muted} /></span>}
      />
      {!value && (
        <span className={`pointer-events-none absolute left-[44px] top-1/2 -translate-y-1/2 ${banner ? "text-[14px] text-white/60" : "text-muted"}`}>
          {prefix}
          <span key={index} className="inline-block animate-fadeUp">
            {variants[index]}
          </span>
        </span>
      )}
    </div>
  );
}

// Venue / court photo grid with reorder, download and delete (ManageVenueImages
// and ManageCourtImages share this exact layout).
export function PhotoGrid({
  images,
  onMove,
  onDownload,
  onDelete,
  downloadingId,
}: {
  images: { id: string; image_url: string }[];
  onMove: (index: number, direction: -1 | 1) => void;
  onDownload: (id: string, url: string) => void;
  onDelete: (id: string) => void;
  downloadingId: string | null;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {images.map((img, index) => (
        <div key={img.id}>
          <div className="relative">
            <img src={img.image_url} alt={`Photo ${index + 1}`} className="h-[120px] w-full rounded-xl bg-app object-cover sm:h-36" />
            {index === 0 && <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white">COVER</span>}
          </div>
          <div className="mt-1.5 flex items-center justify-between">
            <span className="flex gap-1.5">
              <button type="button" aria-label="Move earlier" onClick={() => onMove(index, -1)} disabled={index === 0}>
                <Ionicon name="chevron-back-circle-outline" size={20} color={index === 0 ? colors.border : colors.muted} />
              </button>
              <button type="button" aria-label="Move later" onClick={() => onMove(index, 1)} disabled={index === images.length - 1}>
                <Ionicon name="chevron-forward-circle-outline" size={20} color={index === images.length - 1 ? colors.border : colors.muted} />
              </button>
            </span>
            <span className="flex items-center gap-2.5">
              <button type="button" aria-label="Download photo" onClick={() => onDownload(img.id, img.image_url)} disabled={downloadingId === img.id}>
                {downloadingId === img.id ? <Spinner size={16} color={colors.muted} /> : <Ionicon name="download-outline" size={18} color={colors.muted} />}
              </button>
              <button type="button" aria-label="Delete photo" onClick={() => onDelete(img.id)}>
                <Ionicon name="trash-outline" size={18} color={colors.danger} />
              </button>
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
