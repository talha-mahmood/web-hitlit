import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, Outlet, useLocation, useParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useAdminVenueDetail } from "@app/hooks/useVenuesAdmin";
import { useAuthStore } from "@app/store/authStore";
import { useProfileStore } from "@app/store/profileStore";
import { signOutGoogle } from "@app/lib/googleAuth";
import { signOutWithPushCleanup } from "@app/lib/pushNotifications";
import { Alert } from "@/lib/alert";
import { Ionicon } from "../icons/Icon";
import { GlassIconButton, useAdminPaths } from "./AdminParts";
import FilterPill from "../filters/FilterPill";
import { useUnreadNotificationCount } from "@app/hooks/useNotifications";
import { useAppNavigate } from "@/routes/navigation";
import { PageSuspense } from "../PageSuspense";
import { MAIN_CONTENT_ID, SkipLink, useFocusMainOnNavigate } from "../SkipLink";
import BrandMark from "@/components/site/BrandMark";

const signOut = async () => {
  await signOutGoogle();
  signOutWithPushCleanup();
};

const HELP_MAILTO = "mailto:mahmoodhamza1261@gmail.com?subject=HitLit%20Support";

type MenuItem = { key: string; icon: string; label: string; to?: string; onPress?: () => void };

// The venue dashboard's menu (AdminMenuOverlay's items): Dashboard, Edit
// Venue Details, Bookings, Sports & Courts, Venue Photos, AI Analytics,
// Reviews, Notifications, Boost Venue, Manage Admins (primary owner only),
// Sign Out (confirmed).
export function useVenueMenuItems(venueId: string): MenuItem[] {
  const p = useAdminPaths();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: venue } = useAdminVenueDetail(venueId);
  const isPrimaryOwner = !!venue && venue.venue_owner_id === userId;
  return [
    { key: "dashboard", icon: "grid-outline", label: "Dashboard", to: p.venue(venueId) },
    { key: "editDetails", icon: "create-outline", label: "Edit Venue Details", to: p.editVenue(venueId) },
    { key: "bookings", icon: "calendar-outline", label: "Bookings", to: p.bookings(venueId) },
    { key: "courts", icon: "grid-outline", label: "Sports & Courts", to: p.courts(venueId) },
    { key: "venuePhotos", icon: "images-outline", label: "Venue Photos", to: p.venuePhotos(venueId) },
    { key: "analytics", icon: "stats-chart-outline", label: "AI Analytics", to: p.analytics(venueId) },
    { key: "reviews", icon: "star-outline", label: "Reviews", to: p.reviews(venueId) },
    { key: "notifications", icon: "notifications-outline", label: "Notifications", to: p.notifications },
    { key: "boost", icon: "rocket-outline", label: "Boost Venue", to: p.boost(venueId) },
    ...(isPrimaryOwner ? [{ key: "manageAdmins", icon: "people-outline", label: "Manage Admins", to: p.admins(venueId) }] : []),
    {
      key: "signout",
      icon: "log-out-outline",
      label: "Sign Out",
      onPress: () =>
        Alert.alert("Sign Out", "Are you sure you want to sign out?", [
          { text: "Cancel", style: "cancel" },
          { text: "Sign Out", style: "destructive", onPress: signOut },
        ]),
    },
  ];
}

function activeKeyFor(pathname: string, venueId: string, items: MenuItem[]) {
  // Longest matching path wins (Dashboard is a prefix of every venue page).
  const match = items.filter((i) => i.to && (pathname === i.to || pathname.startsWith(i.to + "/"))).sort((a, b) => b.to!.length - a.to!.length)[0];
  return match?.key ?? (venueId ? "dashboard" : "");
}

// Brandbook side menu rows: soft Blaze icon squares, Sign Out in red.
function MenuList({ items, activeKey, onNavigate }: { items: MenuItem[]; activeKey: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Venue admin" className="flex flex-col">
      {items.map((item, i) => {
        const active = item.key === activeKey;
        const danger = /sign ?out|log ?out/i.test(item.label);
        const cls = `group flex items-center gap-3 px-0.5 py-3 text-[13.5px] font-semibold transition ${i === 0 ? "" : "border-t border-border"} ${danger ? "text-[#F43F5E]" : active ? "text-primary-dark" : "text-ink hover:text-primary-dark"}`;
        const content = (
          <>
            <span className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] ${danger ? "bg-[rgba(225,29,72,0.14)]" : active ? "bg-brand" : "bg-primary-light"}`}>
              <Ionicon name={item.icon} size={17} color={danger ? "#F43F5E" : active ? "#0B0B14" : colors.primaryDark} />
            </span>
            {item.label}
          </>
        );
        return item.to ? (
          <Link key={item.key} to={item.to} onClick={onNavigate} className={cls} aria-current={active ? "page" : undefined}>
            {content}
          </Link>
        ) : (
          <button key={item.key} type="button" onClick={() => (onNavigate?.(), item.onPress?.())} className={`${cls} text-left`}>
            {content}
          </button>
        );
      })}
    </nav>
  );
}

function MenuChrome({ children, onClose }: { children: ReactNode; onClose?: () => void }) {
  return (
    <div className="flex h-full flex-col border-r border-border bg-sheet pb-[calc(env(safe-area-inset-bottom)+20px)] pt-[calc(env(safe-area-inset-top)+14px)]">
      <div className="mb-3.5 flex items-center justify-between px-[18px]">
        <span className="flex items-center gap-[7px]">
          <BrandMark size={24} />
          <span className="font-display text-[21px] font-black leading-none text-ink">
            Hit<span className="text-blaze">Lit</span>
          </span>
        </span>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close menu" className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-surface-raised hover:brightness-95">
            <Ionicon name="close" size={16} color={colors.ink} />
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5">
        {children}
        <a href={HELP_MAILTO} className="mt-3.5 block px-0.5 text-[12.5px] font-bold text-primary-dark hover:underline">
          Need Help? Visit Help Center
        </a>
      </div>
    </div>
  );
}

// Slide-in menu drawer on phones/tablets (the dashboard's hamburger / avatar).
export function VenueMenuOverlay({ venueId, open, onClose }: { venueId: string; open: boolean; onClose: () => void }) {
  const items = useVenueMenuItems(venueId);
  const { pathname } = useLocation();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[95]">
      <div className="absolute inset-0 animate-fadeUp bg-[rgba(5,5,10,0.62)]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 left-0 w-[min(340px,80vw)] animate-fadeUp shadow-hero">
        <MenuChrome onClose={onClose}>
          <MenuList items={items} activeKey={activeKeyFor(pathname, venueId, items)} onNavigate={onClose} />
        </MenuChrome>
      </div>
    </div>,
    document.body
  );
}

// /…/venues/:venueId/* — desktop gets the venue menu as a permanent sidebar.
export function VenueAdminLayout() {
  const { venueId = "" } = useParams();
  const items = useVenueMenuItems(venueId);
  const { pathname } = useLocation();
  const { data: venue } = useAdminVenueDetail(venueId);
  useFocusMainOnNavigate();
  return (
    <div className="min-h-dvh bg-app lg:flex">
      <SkipLink />
      <aside className="sticky top-0 hidden h-dvh w-[260px] shrink-0 lg:block">
        <MenuChrome>
          {venue && <p className="mb-1 truncate px-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{venue.name}</p>}
          <MenuList items={items} activeKey={activeKeyFor(pathname, venueId, items)} />
        </MenuChrome>
      </aside>
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="min-w-0 flex-1 outline-none">
        <PageSuspense>
          <Outlet />
        </PageSuspense>
      </main>
    </div>
  );
}

// ───── Superadmin ─────
const SECTIONS = [
  { key: "venues", label: "Venues", icon: "business-outline" },
  { key: "ownerRequests", label: "Requested Venue Owners", icon: "person-add-outline" },
  { key: "games", label: "Games", icon: "trophy-outline" },
  { key: "groups", label: "Groups", icon: "people-outline" },
  { key: "teams", label: "Teams", icon: "shield-outline" },
  { key: "clubs", label: "Clubs", icon: "people-circle-outline" },
  { key: "trainingCamps", label: "Training Camps", icon: "flame-outline" },
  { key: "events", label: "Events", icon: "calendar-outline" },
  { key: "moderation", label: "Reports", icon: "flag-outline" },
  { key: "users", label: "Users", icon: "person-outline" },
  { key: "import", label: "Import Profile", icon: "cloud-upload-outline" },
  { key: "importTeam", label: "Import Team", icon: "people-circle-outline" },
] as const;
export type SuperSection = (typeof SECTIONS)[number]["key"];

function useSectionPath() {
  const p = useAdminPaths();
  return (key: SuperSection) => ({ venues: p.home, ownerRequests: p.ownerRequests, games: p.games, groups: p.groups, teams: p.teams, clubs: p.clubs, trainingCamps: p.trainingCamps, events: p.events, moderation: p.reports, users: p.users, import: p.importProfile, importTeam: p.importTeam })[key];
}

function SectionList({ active }: { active: SuperSection | null }) {
  const pathFor = useSectionPath();
  return (
    <>
      <p className="mb-1 px-0.5 text-[10px] font-bold tracking-[0.12em] text-muted">SUPERADMIN</p>
      <nav aria-label="Superadmin" className="flex flex-col">
        {SECTIONS.map((s, i) => {
          const isActive = s.key === active;
          return (
            <Link
              key={s.key}
              to={pathFor(s.key)}
              aria-current={isActive ? "page" : undefined}
              className={`flex items-center gap-3 px-0.5 py-3 text-[13.5px] font-semibold transition ${i === 0 ? "" : "border-t border-border"} ${isActive ? "text-primary-dark" : "text-ink hover:text-primary-dark"}`}
            >
              <span className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] ${isActive ? "bg-brand" : "bg-primary-light"}`}>
                <Ionicon name={s.icon} size={17} color={isActive ? "#0B0B14" : colors.primaryDark} />
              </span>
              {s.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

// The app's SuperAdminSectionPills: the scrollable section pill row in the
// banner (phones/tablets; desktop has the permanent sidebar).
export function SuperAdminSectionPills({ active }: { active: SuperSection }) {
  const pathFor = useSectionPath();
  const navigate = useAppNavigate();
  return (
    <div className="no-scrollbar -mx-4 mt-3.5 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:hidden">
      {SECTIONS.map((s) => (
        <FilterPill key={s.key} label={s.label} active={s.key === active} onPress={() => s.key !== active && navigate(pathFor(s.key))} />
      ))}
    </div>
  );
}

// The app's SuperAdminSignOutPill (glass pill on the banner).
export function SuperAdminSignOutPill() {
  return <FilterPill label="Sign Out" active={false} onPress={signOut} />;
}

// Brandbook superadmin header: Blaze "SUPERADMIN" caption + condensed title,
// bell, Sign Out, the section pills, then `children` (actions / search).
export function SuperAdminHeader({ active, title, actions, children }: { active: SuperSection; title: string; actions?: ReactNode; children?: ReactNode }) {
  const p = useAdminPaths();
  const navigate = useAppNavigate();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: unreadCount } = useUnreadNotificationCount(userId);
  return (
    <div className="mx-auto w-full max-w-7xl sm:px-4 sm:pt-5 lg:px-8">
      <header className="brand-banner rounded-b-[26px] px-4 pb-4 pt-[calc(env(safe-area-inset-top)+12px)] sm:rounded-hero sm:px-6 sm:pb-5 sm:pt-5">
        <div className="flex min-h-[40px] items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-bold tracking-[0.15em] text-blaze">SUPERADMIN</p>
            <h1 className="truncate font-display text-[24px] font-black uppercase italic leading-[1.05] text-white sm:text-[30px]">{title}</h1>
          </div>
          {actions}
          <GlassIconButton icon="notifications-outline" label="Notifications" badge={unreadCount || null} onPress={() => navigate(p.notifications)} />
          <SuperAdminSignOutPill />
        </div>
        <SuperAdminSectionPills active={active} />
        {children && <div className="mt-3">{children}</div>}
      </header>
    </div>
  );
}

// /superadmin section pages: permanent section sidebar on desktop.
export function SuperAdminLayout() {
  const { pathname } = useLocation();
  const p = useAdminPaths();
  const profile = useProfileStore((s) => s.profile);
  const active: SuperSection | null = pathname.startsWith(p.ownerRequests)
    ? "ownerRequests"
    : pathname.startsWith(p.games)
    ? "games"
    : pathname.startsWith(p.groups)
      ? "groups"
      : pathname.startsWith(p.teams)
      ? "teams"
      : pathname.startsWith(p.clubs)
      ? "clubs"
      : pathname.startsWith(p.trainingCamps)
      ? "trainingCamps"
      : pathname.startsWith(p.importTeam)
      ? "importTeam"
      : pathname.startsWith(p.events)
        ? "events"
        : pathname.startsWith(p.reports)
          ? "moderation"
          : pathname.startsWith(p.users)
            ? "users"
            : pathname.startsWith(p.importProfile)
              ? "import"
              : pathname === p.home || pathname.startsWith(p.createVenue)
              ? "venues"
              : null;
  useFocusMainOnNavigate();
  return (
    <div className="min-h-dvh bg-app lg:flex">
      <SkipLink />
      <aside className="sticky top-0 hidden h-dvh w-[260px] shrink-0 flex-col overflow-y-auto border-r border-border bg-sheet px-3.5 pb-6 pt-5 lg:flex">
        <Link to={p.home} className="mb-5 flex items-center gap-[7px] px-0.5">
          <BrandMark size={24} />
          <span className="font-display text-[21px] font-black leading-none text-ink">
            Hit<span className="text-blaze">Lit</span>
          </span>
        </Link>
        <SectionList active={active} />
        <div className="flex-1" />
        {profile && <p className="mb-2 truncate px-0.5 text-xs text-muted">Signed in as {profile.full_name ?? profile.email}</p>}
        <button type="button" onClick={signOut} className="flex items-center gap-3 border-t border-border px-0.5 py-3 text-[13.5px] font-semibold text-[#F43F5E]">
          <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-[rgba(225,29,72,0.14)]">
            <Ionicon name="log-out-outline" size={17} color="#F43F5E" />
          </span>
          Sign Out
        </button>
      </aside>
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="min-w-0 flex-1 outline-none">
        <PageSuspense>
          <Outlet />
        </PageSuspense>
      </main>
    </div>
  );
}
