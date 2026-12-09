import { useMemo, useState } from "react";
import { useParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useAdminVenueDetail, useVenueBookings, useMyVenues, useAllMyVenuesBookings } from "@app/hooks/useVenuesAdmin";
import { useAuthStore } from "@app/store/authStore";
import { useProfileStore } from "@app/store/profileStore";
import { computeDashboardStats, computeRevenueByScale, computeUpcomingBookings, computeRecentActivity, computeTopVenues, type RevenueScale } from "@app/lib/adminDashboard";
import { STATUS_BADGE } from "@app/lib/bookingStatus";
import { getSportImage } from "@app/lib/sportImages";
import { getSportIcon } from "@app/lib/sportIcons";
import { toLocalDateStr, generateFullDaySlots, slotBoundaryDateTime } from "@app/lib/slots";
import { signOutGoogle } from "@app/lib/googleAuth";
import { signOutWithPushCleanup } from "@app/lib/pushNotifications";
import { imageUrl } from "@/lib/cn";
import { Ionicon, MCIcon } from "@/components/icons/Icon";
import Modal from "@/components/ui/Modal";
import { SkeletonCardRows } from "@/components/ui/Skeleton";
import { DeltaLabel, EmptyBox, GlassIconButton, Loading, RevenueBarChart, ScaleToggle, SectionCard, SportIconBadge, StatCard, StatusBadge, useAdminPaths } from "@/components/admin/AdminParts";
import FilterPill from "@/components/filters/FilterPill";
import { BrandButton } from "@/components/ui/Button";
import { VenueMenuOverlay } from "@/components/admin/AdminMenus";
import { useAppNavigate } from "@/routes/navigation";
import BrandMark from "@/components/site/BrandMark";

function formatTimeRange(startIso: string, endIso: string): string {
  const fmt = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  return `${fmt(startIso)} - ${fmt(endIso)}`;
}

// Port of AdminVenueListScreen: the venue admin's own venues, then Sign out.
export function AdminVenueListPage() {
  const navigate = useAppNavigate();
  const p = useAdminPaths();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: venues, isLoading } = useMyVenues(userId);

  const signOut = async () => {
    await signOutGoogle();
    signOutWithPushCleanup();
  };

  // Brandbook: title + "Sign out" pill in the header, venues as one grouped
  // card of rows.
  return (
    <div className="min-h-dvh bg-app pb-16">
      <div className="mx-auto w-full max-w-5xl sm:px-4 sm:pt-5 lg:px-8">
        <header className="brand-banner rounded-b-[26px] px-4 pb-[18px] pt-[calc(env(safe-area-inset-top)+12px)] sm:rounded-hero sm:px-6 sm:pt-5">
          <div className="flex min-h-[40px] items-center gap-2.5">
            <BrandMark size={30} />
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-[24px] font-black uppercase italic leading-[1.05] text-white sm:text-[28px]">Your Venues</h1>
              <p className="truncate text-[12px] font-semibold text-white/60">Venue admin</p>
            </div>
            <FilterPill label="Sign out" active={false} onPress={signOut} />
          </div>
        </header>
      </div>

      <main className="mx-auto w-full max-w-5xl px-3.5 pt-5 sm:px-4 lg:px-8">
        {isLoading ? (
          <SkeletonCardRows />
        ) : (venues ?? []).length === 0 ? (
          <EmptyBox icon="business-outline" text="No venues assigned to you yet. Contact the app admin." />
        ) : (
          <div className="overflow-hidden rounded-[18px] border border-border">
            {(venues ?? []).map((v, i) => (
              <button
                key={v.id}
                type="button"
                onClick={() => navigate(p.venue(v.id))}
                className={`flex w-full items-center gap-3 bg-surface px-3.5 py-[11px] text-left transition hover:bg-surface-raised ${i > 0 ? "border-t border-border" : ""}`}
              >
                {v.venue_images[0] ? (
                  <img src={v.venue_images[0].image_url} alt="" className="h-9 w-9 shrink-0 rounded-[11px] object-cover" />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-primary-light">
                    <Ionicon name="business-outline" size={17} color={colors.primaryDark} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-bold text-ink">{v.name}</span>
                  <span className="mt-px block truncate text-[11.5px] text-muted">{v.city ?? "City not set"}</span>
                </span>
                <Ionicon name="chevron-forward" size={15} color={colors.muted} />
              </button>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

// Port of AdminDashboardScreen: greeting header with the venue switcher,
// today's revenue + Bookings, Boost and Venue Photos shortcuts, the venue's
// sports, four stat cards, today's schedule (+ hour-by-hour sheet), revenue
// overview by days/weeks/months/year, upcoming bookings, top venues and
// recent notifications.
export default function AdminDashboardPage() {
  const { venueId = "" } = useParams();
  const navigate = useAppNavigate();
  const p = useAdminPaths();
  const userId = useAuthStore((s) => s.session?.user.id);
  const profile = useProfileStore((s) => s.profile);
  const { data: venue, isLoading } = useAdminVenueDetail(venueId);
  const { data: bookings } = useVenueBookings(venueId);
  const { data: myVenues } = useMyVenues(userId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [hourlyOpen, setHourlyOpen] = useState(false);
  const [hourlyCourtId, setHourlyCourtId] = useState<string | null>(null);
  const [revenueScale, setRevenueScale] = useState<RevenueScale>("days");

  const venueIds = useMemo(() => (myVenues ?? []).map((v) => v.id), [myVenues]);
  const { data: allBookings } = useAllMyVenuesBookings(venueIds);
  const venueSports = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of venue?.court ?? []) if (c.sports?.name) seen.set(c.sports_id, c.sports.name);
    return Array.from(seen.values());
  }, [venue]);
  const stats = useMemo(() => (venue && bookings ? computeDashboardStats(bookings, venue, venue.court.length) : null), [venue, bookings]);
  const revenue = useMemo(() => (bookings ? computeRevenueByScale(bookings, revenueScale) : null), [bookings, revenueScale]);
  const upcoming = useMemo(() => (bookings ? computeUpcomingBookings(bookings) : []), [bookings]);
  const recent = useMemo(() => (bookings ? computeRecentActivity(bookings) : []), [bookings]);
  const topVenues = useMemo(() => ((myVenues?.length ?? 0) > 1 ? computeTopVenues(myVenues!, allBookings) : []), [myVenues, allBookings]);

  if (isLoading || !venue || !stats || !revenue) return <Loading />;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = profile?.full_name?.split(" ")[0] ?? "there";
  const today = toLocalDateStr(new Date());

  return (
    <div className="pb-10">
      {/* Brandbook header: menu, greeting + venue, account button. */}
      <div className="mx-auto w-full max-w-7xl sm:px-4 sm:pt-5 lg:px-8">
        <header className="brand-banner rounded-b-[26px] px-4 pb-[18px] pt-[calc(env(safe-area-inset-top)+10px)] sm:rounded-hero sm:px-6 sm:pt-5">
          <div className="flex min-h-[40px] items-center gap-2.5">
            <span className="lg:hidden">
              <GlassIconButton icon="menu" label="Open menu" onPress={() => setMenuOpen(true)} />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-[24px] font-black uppercase italic leading-[1.05] text-white sm:text-[30px]">{greeting}</h1>
              <p className="truncate text-[12px] font-semibold text-white/60">
                {firstName} · {venue.name}
              </p>
            </div>
            <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu" className="lg:pointer-events-none">
              {profile?.avatar ? (
                <img src={profile.avatar} alt="" className="h-[38px] w-[38px] rounded-xl object-cover" />
              ) : (
                <span className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-white/[0.12] bg-white/10 font-display text-[18px] font-black italic text-white">{firstName.charAt(0).toUpperCase()}</span>
              )}
            </button>
          </div>
          {(myVenues?.length ?? 0) > 1 && (
            <div className="mt-3.5 flex">
              <FilterPill icon="business-outline" label={venue.name} trailingIcon="chevron-down" active={false} onPress={() => setSwitcherOpen(true)} />
            </div>
          )}
        </header>
      </div>

      <div className="mx-auto mt-5 max-w-7xl px-3.5 sm:px-4 lg:px-8">
        <div className="mb-3 flex items-center justify-between gap-3 rounded-[18px] border border-border bg-surface p-3.5 shadow-card">
          <div className="min-w-0">
            <p className="text-[10px] font-bold tracking-[0.12em] text-muted">TODAY'S REVENUE</p>
            <p className="mt-1 truncate font-display text-[28px] font-black uppercase italic leading-none text-ink">Rs {stats.todaysRevenue.toLocaleString()}</p>
            {/* Revenue's day-over-day change lives here — the grid below no
                longer repeats "Today's Revenue" as a second tile. */}
            <DeltaLabel value={stats.revenueDelta} suffix="%" />
          </div>
          <BrandButton label="Bookings" icon="calendar-outline" small className="!w-auto shrink-0 px-4" onClick={() => navigate(p.bookings(venueId))} />
        </div>

        <div className="mb-6 grid gap-3 md:grid-cols-2">
          <button type="button" onClick={() => navigate(p.boost(venueId))} className="flex items-center justify-between gap-2.5 rounded-[18px] border border-border bg-primary-light p-3.5 text-left text-[12.5px] font-bold text-ink hover:brightness-[0.98]">
            <Ionicon name="rocket-outline" size={18} color={colors.primaryDark} />
            <span className="flex-1">Boost Your Venue — get more bookings in your area</span>
            <Ionicon name="arrow-forward" size={16} color={colors.ink} />
          </button>
          <button type="button" onClick={() => navigate(p.venuePhotos(venueId))} className="flex items-center justify-between gap-2.5 rounded-[18px] border border-border bg-surface p-3.5 text-left text-[12.5px] font-bold text-ink shadow-card hover:border-primary/40">
            <Ionicon name="image-outline" size={18} color={colors.ink} />
            <span className="flex-1">Venue Photos — the first one shows on your listing card</span>
            <Ionicon name="chevron-forward" size={16} color={colors.muted} />
          </button>
        </div>

        {venueSports.length > 0 && (
          <div className="mb-6">
            <p className="mb-3 text-[10px] font-bold tracking-[0.12em] text-muted">SPORTS &amp; COURTS</p>
            <div className="no-scrollbar flex gap-[18px] overflow-x-auto">
              {venueSports.map((sport) => {
                const photo = imageUrl(getSportImage(sport));
                const { icon, bg, fg } = getSportIcon(sport);
                return (
                  <button key={sport} type="button" onClick={() => navigate(p.courts(venueId))} className="flex w-16 shrink-0 flex-col items-center">
                    {photo ? (
                      <img src={photo} alt="" className="h-14 w-14 rounded-[18px] object-cover" />
                    ) : (
                      <span className="flex h-14 w-14 items-center justify-center rounded-[18px]" style={{ backgroundColor: bg }}>
                        <MCIcon name={icon} size={28} color={fg} />
                      </span>
                    )}
                    <span className="mt-1.5 w-full truncate text-center text-xs font-medium text-ink">{sport}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <StatCard icon="calendar" iconBg={colors.primaryLight} iconColor={colors.primaryDark} label="Today's Bookings" value={String(stats.todaysBookingsCount)} delta={stats.bookingsDelta} />
          <StatCard icon="pie-chart" iconBg="#E5EBFF" iconColor="#2F5BFF" label="Occupancy Rate" value={`${stats.occupancyRate}%`} delta={stats.occupancyDelta} />
          <StatCard icon="time" iconBg="rgb(var(--jz-orange-100))" iconColor="#EA580C" label="Pending Bookings" value={String(stats.pendingCount)} className="col-span-2 lg:col-span-1" />
        </div>

        <div className="mt-6 lg:grid lg:grid-cols-2 lg:gap-5">
          <div>
            <SectionCard
              title="Today's Schedule"
              action="View by Hour"
              onAction={() => {
                setHourlyCourtId(venue.court[0]?.id ?? null);
                setHourlyOpen(true);
              }}
            >
              {stats.todaysSchedule.length === 0 ? (
                <p className="py-2 text-sm text-muted">No bookings scheduled for today yet.</p>
              ) : (
                stats.todaysSchedule.slice(0, 5).map((b) => (
                  <div key={b.id} className="flex items-center justify-between gap-2 border-b border-border py-2">
                    <span className="flex min-w-0 flex-1 items-center gap-2.5">
                      <SportIconBadge sportName={b.court?.sports?.name} />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-ink">{formatTimeRange(b.start_time, b.end_time)}</span>
                        <span className="mt-0.5 block truncate text-xs text-muted">{b.court?.name ?? "Court"}</span>
                      </span>
                    </span>
                    <StatusBadge badge={STATUS_BADGE[b.status]} />
                  </div>
                ))
              )}
            </SectionCard>
            <SectionCard title="Upcoming Bookings">
              {upcoming.length === 0 ? (
                <p className="py-2 text-sm text-muted">No upcoming bookings yet.</p>
              ) : (
                upcoming.map((b) => (
                  <div key={b.id} className="flex items-center justify-between gap-2 border-b border-border py-2">
                    <span className="flex min-w-0 flex-1 items-center gap-2.5">
                      <SportIconBadge sportName={b.court?.sports?.name} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">
                          {b.court?.name ?? "Court"} · {b.profiles?.full_name ?? "Customer"}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">{formatTimeRange(b.start_time, b.end_time)}</span>
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <StatusBadge badge={STATUS_BADGE[b.status]} />
                      <span className="text-xs font-semibold text-ink">Rs {b.total_amount.toLocaleString()}</span>
                    </span>
                  </div>
                ))
              )}
            </SectionCard>
          </div>
          <div>
            <SectionCard title="Revenue Overview">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="text-xs text-muted">Total Revenue ({revenue.periodLabel})</p>
                  <p className="mt-1 font-display text-[28px] font-black uppercase italic leading-none text-ink">Rs {revenue.total.toLocaleString()}</p>
                </div>
                {revenue.deltaPct === 0 ? (
                  <span className="text-[11px] text-muted">No change vs previous {revenue.periodLabel.replace("last ", "")}</span>
                ) : revenue.deltaPct !== null && (
                  <span className="flex items-center gap-0.5 text-[11px]" style={{ color: revenue.deltaPct >= 0 ? colors.primary : colors.danger }}>
                    <Ionicon name={revenue.deltaPct >= 0 ? "arrow-up" : "arrow-down"} size={11} color={revenue.deltaPct >= 0 ? colors.primary : colors.danger} />
                    {Math.abs(revenue.deltaPct)}% vs previous {revenue.periodLabel.replace("last ", "")}
                  </span>
                )}
              </div>
              <ScaleToggle options={["days", "weeks", "months", "year"] as RevenueScale[]} value={revenueScale} onChange={setRevenueScale} />
              <RevenueBarChart labels={revenue.labels} values={revenue.values} />
            </SectionCard>
            {topVenues.length > 0 && (
              <SectionCard title="Top Venues">
                {topVenues.map((v) => (
                  <div key={v.venueId} className="flex items-center justify-between gap-3 border-b border-border py-2">
                    <span className="flex-1 truncate text-sm font-medium text-ink">{v.name}</span>
                    <span className="text-xs text-muted">{v.bookingsCount} bookings</span>
                    <span className="text-xs font-semibold text-ink">Rs {v.revenue.toLocaleString()}</span>
                  </div>
                ))}
              </SectionCard>
            )}
            <SectionCard title="Recent Notifications">
              {recent.length === 0 ? (
                <p className="py-2 text-sm text-muted">No recent activity yet.</p>
              ) : (
                recent.map((b) => (
                  <div key={b.id} className="flex items-start gap-2.5 border-b border-border py-2">
                    <SportIconBadge sportName={b.court?.sports?.name} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">
                        {b.court?.name ?? "A court"} booked for {formatTimeRange(b.start_time, b.end_time)}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted">{b.profiles?.full_name ?? "Customer"}</span>
                    </span>
                  </div>
                ))
              )}
            </SectionCard>
          </div>
        </div>
      </div>

      <VenueMenuOverlay venueId={venueId} open={menuOpen} onClose={() => setMenuOpen(false)} />

      <Modal open={switcherOpen} onClose={() => setSwitcherOpen(false)} title="Switch Venue">
        {(myVenues ?? []).map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => {
              setSwitcherOpen(false);
              navigate(p.venue(v.id), { replace: true });
            }}
            className="flex w-full items-center justify-between border-b border-border py-3 text-left text-sm font-medium text-ink hover:text-primary"
          >
            {v.name}
            {v.id === venueId && <Ionicon name="checkmark-circle" size={20} color={colors.primary} />}
          </button>
        ))}
      </Modal>

      <Modal open={hourlyOpen} onClose={() => setHourlyOpen(false)} title="Today, Hour by Hour">
        {venue.court.length > 1 && (
          <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto pb-1">
            {venue.court.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={c.id === hourlyCourtId}
                onClick={() => setHourlyCourtId(c.id)}
                className={`shrink-0 rounded-full px-3 py-2 text-sm font-medium ${c.id === hourlyCourtId ? "bg-brand font-sans-only font-bold text-obsidian" : "border border-border bg-surface text-ink"}`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
        {generateFullDaySlots().map((slot) => {
          const s = slotBoundaryDateTime(today, slot.start, false).getTime();
          const e = slotBoundaryDateTime(today, slot.end, true).getTime();
          const match = (bookings ?? []).find((b) => b.court?.id === hourlyCourtId && s < new Date(b.end_time).getTime() && e > new Date(b.start_time).getTime());
          const isBlocked = match?.status === "BLOCKED";
          const isBooked = !!match && !isBlocked;
          const badge = isBlocked ? { bg: "bg-red-50", text: "text-red-600", label: "Blocked" } : isBooked ? { bg: "bg-blue-50", text: "text-blue-600", label: "Booked" } : { bg: "bg-green-50", text: "text-green-700", label: "Available" };
          return (
            <div key={slot.start} className="flex items-center justify-between gap-2 border-b border-border py-2">
              <span className="text-sm text-ink">{slot.label}</span>
              <StatusBadge badge={{ ...badge, label: `${badge.label}${isBooked && match?.profiles?.full_name ? ` · ${match.profiles.full_name}` : ""}` }} />
            </div>
          );
        })}
      </Modal>
    </div>
  );
}
