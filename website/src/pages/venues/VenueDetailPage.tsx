import type { ReactNode } from "react";
import { useParams, useSearchParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useVenueDetail } from "@app/hooks/useVenueDetail";
import { useMarkGameVenueContacted } from "@app/hooks/useGames";
import { getAmenityIcon } from "@app/lib/amenities";
import { ONLINE_BOOKING_ENABLED } from "@/lib/features";
import { BrandCourtArt, BrandGameTile } from "@/components/home/BrandVisuals";
import { Ionicon, MCIcon } from "@/components/icons/Icon";
import ImageGallery from "@/components/ImageGallery";
import { SkeletonDetailHeader } from "@/components/ui/Skeleton";
import { GradientButton } from "@/components/ui/Button";
import { useAppNavigate, useGoBack } from "@/routes/navigation";
import { paths } from "@/routes/paths";

// Venue hours are stored as "HH:MM:SS" (24h) — shown as "6:00 AM".
function formatOpenTime(value: string | null): string {
  if (!value) return "";
  const [hStr, mStr = "00"] = value.split(":");
  const h = parseInt(hStr, 10);
  if (Number.isNaN(h)) return value;
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr.padStart(2, "0")} ${suffix}`;
}

// Local mobile numbers are stored as 03XXXXXXXXX — wa.me needs 92XXXXXXXXXX.
function toWhatsAppUrl(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const international = digits.startsWith("0") ? `92${digits.slice(1)}` : digits;
  return `https://wa.me/${international}`;
}

// The app's contact button: surface, light border, soft shadow, icon + label.
function ContactButton({ icon, label, href, title, onClick }: { icon: string; label: string; href: string; title: string; onClick?: () => void }) {
  return (
    <a
      href={href}
      target={href.startsWith("http") ? "_blank" : undefined}
      rel="noopener noreferrer"
      onClick={onClick}
      title={title}
      className="press flex h-[46px] flex-1 items-center justify-center gap-2 rounded-btn border border-border bg-surface text-[13px] font-bold text-ink shadow-card transition hover:border-primary/50"
    >
      <Ionicon name={icon} size={17} color={colors.primaryDark} />
      {label}
    </a>
  );
}

// Icon chip used by the address / hours rows.
function InfoIcon({ name }: { name: string }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-primary-light">
      <Ionicon name={name} size={17} color={colors.primaryDark} />
    </span>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-[26px]">
      <h2 className="section-title mb-3">{title}</h2>
      {children}
    </section>
  );
}

// Port of VenueDetailScreen: photos, name + rating, maps link, hours,
// "Book Venue Here" (WhatsApp / call), description, facilities, amenities
// (union across courts) and the courts list. Courts are info-only, like the
// app, unless online booking is switched on.
export default function VenueDetailPage() {
  const { venueId = "" } = useParams();
  const [search] = useSearchParams();
  const forGameId = search.get("forGame") ?? undefined;
  const navigate = useAppNavigate();
  const goBack = useGoBack(paths.venues());

  const { data: venue, isLoading } = useVenueDetail(venueId);
  const markVenueContacted = useMarkGameVenueContacted();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 pt-4 lg:px-8 lg:pt-6">
        <SkeletonDetailHeader />
      </div>
    );
  }

  if (!venue) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-6 pt-24 text-center">
        <span className="mb-4 flex h-[72px] w-[72px] items-center justify-center rounded-full bg-gray-100">
          <Ionicon name="location-outline" size={34} color={colors.muted} />
        </span>
        <h1 className="text-xl font-extrabold text-ink">Venue not found</h1>
        <p className="mt-2 text-muted">This venue may have been removed or is no longer active.</p>
        <GradientButton className="mt-6 w-full" onClick={() => navigate(paths.venues(), { state: { tab: "venues" } })}>
          Browse venues
        </GradientButton>
      </div>
    );
  }

  const images = [...venue.venue_images].sort((a, b) => a.display_order - b.display_order).map((i) => ({ id: i.id, url: i.image_url }));
  // Amenities belong to the venue now; older venues still have them per court.
  const amenities = (venue as { amenities?: string[] | null }).amenities ?? Array.from(new Set(venue.court.flatMap((c) => c.amenities ?? [])));
  const locationText = venue.address ? `${venue.address}, ${venue.city}` : venue.city;
  const activeCourts = venue.court.filter((c) => c.isactive);

  // Messaging the venue from a game's "Book Venue" button is what flips that
  // button to "Venue Booked" (no payment integration yet).
  const onWhatsApp = () => {
    if (forGameId) markVenueContacted.mutate(forGameId);
  };

  const contactButtons =
    venue.whatsapp_number || venue.contact_phone ? (
      <div className="flex gap-2.5">
        {venue.whatsapp_number && (
          <ContactButton icon="logo-whatsapp" label="WhatsApp" title={venue.whatsapp_number} href={toWhatsAppUrl(venue.whatsapp_number)} onClick={onWhatsApp} />
        )}
        {venue.contact_phone && <ContactButton icon="call-outline" label="Call" title={venue.contact_phone} href={`tel:${venue.contact_phone.replace(/\D/g, "")}`} />}
      </div>
    ) : null;

  const infoCard = (
    <div className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
      {venue.maps_link ? (
        <a href={venue.maps_link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-surface-raised/60">
          <InfoIcon name="location-outline" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-bold text-ink">{locationText}</span>
            <span className="mt-px block text-[11.5px] text-muted">Open in Maps</span>
          </span>
          <Ionicon name="open-outline" size={16} color={colors.muted} />
        </a>
      ) : (
        <div className="flex items-center gap-3 px-3.5 py-3">
          <InfoIcon name="location-outline" />
          <span className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-ink">{locationText}</span>
        </div>
      )}
      {(venue.start_time || venue.end_time) && (
        <div className="flex items-center gap-3 border-t border-border px-3.5 py-3">
          <InfoIcon name="time-outline" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-bold text-ink">Open hours</span>
            <span className="mt-px block text-[11.5px] text-muted">
              {formatOpenTime(venue.start_time)} – {formatOpenTime(venue.end_time)}
            </span>
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      {/* Brandbook hero: photos (or the court illustration), glass back
          button, rating + city chips and the condensed venue name on top. */}
      <div className="relative h-[270px] overflow-hidden rounded-b-[26px] bg-obsidian sm:h-[340px] lg:h-[420px] lg:rounded-hero">
        {images.length > 0 ? (
          <ImageGallery images={images} className="h-full" />
        ) : (
          <BrandCourtArt sport={venue.court[0]?.sports?.name} />
        )}
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(11,11,20,0.15) 0%, rgba(11,11,20,0) 35%, rgba(11,11,20,0.9) 100%)" }} />
        <button
          type="button"
          onClick={goBack}
          aria-label="Back"
          className="absolute left-4 top-[calc(env(safe-area-inset-top)+16px)] flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-white/[0.12] bg-[rgba(11,11,20,0.55)] backdrop-blur-sm transition hover:bg-[rgba(11,11,20,0.75)] lg:left-6 lg:top-6"
        >
          <Ionicon name="chevron-back" size={19} color="#FFFFFF" />
        </button>
        <div className="pointer-events-none absolute inset-x-4 bottom-5 sm:inset-x-6 lg:inset-x-8 lg:bottom-8">
          <div className="mb-2 flex items-center gap-1.5">
            <span className="flex h-[22px] items-center gap-1 rounded-[7px] bg-[rgba(11,11,20,0.72)] px-[7px] text-xs font-extrabold text-white">
              <Ionicon name="star" size={11} color="#FFC21A" />
              {venue.rating > 0 ? venue.rating.toFixed(1) : "New"}
            </span>
            {!!venue.city && (
              <span className="flex h-[22px] items-center rounded-[7px] bg-brand px-[7px] font-display text-[13.5px] font-extrabold tracking-[0.03em] text-obsidian">{venue.city}</span>
            )}
          </div>
          <h1 className="line-clamp-2 pt-1 font-display text-[34px] font-black leading-[0.95] text-[#F4F3F0] sm:text-[44px] lg:text-[56px]">{venue.name}</h1>
        </div>
      </div>

      <div className="px-3.5 pb-10 pt-5 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10 lg:px-0 lg:pt-8">
        <div className="min-w-0">
          <div className="lg:hidden">{infoCard}</div>
          {contactButtons && <div className="mt-3 lg:hidden">{contactButtons}</div>}

          {venue.description && <p className="mt-3.5 whitespace-pre-line text-[13px] leading-[19px] text-ink lg:mt-0 lg:text-[15px] lg:leading-6">{venue.description}</p>}

          {venue.venue_facilities.length > 0 && (
            <Section title="Facilities">
              <div className="grid grid-cols-4 gap-y-3 sm:grid-cols-6 lg:grid-cols-8">
                {venue.venue_facilities.map((f) => (
                  <div key={f.id} className="flex flex-col items-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-primary-light">
                      <MCIcon name={getAmenityIcon(f.name)} size={21} color={colors.primaryDark} />
                    </span>
                    <span className="mt-1.5 line-clamp-2 px-1 text-center text-[11px] font-semibold text-ink">{f.name}</span>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {amenities.length > 0 && (
            <Section title="Amenities">
              <div className="flex flex-wrap gap-2">
                {amenities.map((label) => (
                  <span key={label} className="flex h-8 items-center rounded-[10px] bg-surface-raised px-3 text-[12.5px] font-semibold text-ink">
                    {label}
                  </span>
                ))}
              </div>
            </Section>
          )}

          <Section title="Courts">
            <div className="grid gap-2.5 sm:grid-cols-2">
              {activeCourts.map((court) => {
                const sportName = court.sports?.name ?? "";
                const courtPhoto = [...(court.court_images ?? [])].sort((a, b) => a.display_order - b.display_order)[0]?.image_url;
                const content = (
                  <>
                    <BrandGameTile id={court.id} sport={sportName} imageUrl={courtPhoto} size={60} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-[16px] font-black text-ink">{court.name}</span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-muted">
                        {sportName}
                        {court.surface_type ? ` · ${court.surface_type}` : ""}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end">
                      <span className="text-[10px] text-muted">Estimated price</span>
                      <span className="font-display text-[18px] font-black text-ink">Rs {court.price_per_hour.toLocaleString()}</span>
                      <span className="text-[10px] text-muted">per hour</span>
                    </span>
                  </>
                );
                return ONLINE_BOOKING_ENABLED ? (
                  <button
                    key={court.id}
                    type="button"
                    onClick={() => navigate(paths.slotPicker(venue.id, court.id, { forGameId }))}
                    className="press lift flex items-center gap-3 rounded-card border border-border bg-surface p-3 text-left shadow-card transition hover:border-primary/40"
                  >
                    {content}
                  </button>
                ) : (
                  <div key={court.id} className="flex items-center gap-3 rounded-card border border-border bg-surface p-3 shadow-card">
                    {content}
                  </div>
                );
              })}
            </div>
          </Section>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-[calc(var(--header-h)+24px)] flex flex-col gap-3">
            {infoCard}
            {contactButtons && (
              <div className="card p-4">
                <h2 className="mb-3 font-display text-lg font-black text-ink">Book Venue Here</h2>
                {contactButtons}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
