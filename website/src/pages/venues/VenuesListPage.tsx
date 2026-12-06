import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useSports } from "@app/hooks/useSports";
import { useVenues } from "@app/hooks/useVenues";
import { useDeviceLocation } from "@app/hooks/useDeviceLocation";
import { distanceKm, formatDistanceKm } from "@app/lib/distance";
import type { VenueListItem } from "@app/lib/api/venues";
import { useUrlTextParam } from "@/lib/useUrlTextParam";
import { Ionicon } from "@/components/icons/Icon";
import FieldInput from "@/components/ui/FieldInput";
import PlainHeader from "@/components/ui/PlainHeader";
import { SkeletonCardRows } from "@/components/ui/Skeleton";
import FilterPill from "@/components/filters/FilterPill";
import { BrandCourtArt } from "@/components/home/BrandVisuals";
import {
  SelectDistanceSheet,
  SelectLocationSheet,
  SelectPriceSheet,
  SelectSportSheet,
  type PriceRange,
} from "@/components/filters/FilterSheets";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

const DISTANCE_OPTIONS_KM = [5, 10, 20, 30] as const;
const PRICE_RANGES: readonly PriceRange[] = [
  { label: "Rs 1,000 - 2,000/hr", min: 1000, max: 2000 },
  { label: "Rs 2,000 - 3,000/hr", min: 2000, max: 3000 },
  { label: "Rs 3,000 - 4,000/hr", min: 3000, max: 4000 },
  { label: "Rs 4,000 - 5,000/hr", min: 4000, max: 5000 },
  { label: "Rs 5,000 - 6,000/hr", min: 5000, max: 6000 },
  { label: "Above Rs 6,000/hr", min: 6000, max: null },
];
const MAX_SPORT_CHIPS = 2;

// The Venues list's own card (the app's brandbook VenueListCard): banner
// photo — or the court illustration when there's no uploaded photo — with
// the rating and a sunset distance chip pinned on it, name + "from" price,
// address · city, up to two sport tags (+N), and a "View" pill.
function VenueListCard({ venue, onPress, distanceLabel, index }: { venue: VenueListItem; onPress: () => void; distanceLabel?: string; index: number }) {
  const coverImage = [...venue.venue_images].sort((a, b) => a.display_order - b.display_order).at(0)?.image_url;
  const sportNames = Array.from(new Set(venue.court.map((c) => c.sports?.name).filter(Boolean))) as string[];
  const prices = venue.court.map((c) => c.price_per_hour).filter((n): n is number => typeof n === "number" && n > 0);
  const minPrice = prices.length ? Math.min(...prices) : null;

  return (
    <button
      type="button"
      onClick={onPress}
      className="press lift block w-full animate-fadeUp overflow-hidden rounded-card border border-border bg-surface text-left shadow-card"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      <div className="relative aspect-[2/1] w-full overflow-hidden bg-[#1A6B33] sm:aspect-[5/2]">
        {coverImage ? <img src={coverImage} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : <BrandCourtArt sport={sportNames[0]} />}
        <span className="absolute left-2 top-2 flex h-6 items-center gap-1 rounded-lg bg-[rgba(11,11,20,0.72)] px-2 text-xs font-bold text-white">
          <Ionicon name="star" size={11} color="#FFC21A" />
          {venue.rating > 0 ? venue.rating.toFixed(1) : "New"}
        </span>
        {distanceLabel ? (
          <span className="absolute bottom-2 right-2 flex h-6 items-center rounded-lg bg-brand px-2 font-display text-[14px] font-extrabold tracking-[0.03em] text-obsidian">{distanceLabel}</span>
        ) : null}
      </div>
      <div className="px-3.5 py-3">
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-[15px] font-bold text-ink">{venue.name}</p>
          {minPrice != null && (
            <p className="shrink-0 text-ink">
              <span className="font-display text-[18px] font-black">Rs {minPrice.toLocaleString()}</span>
              <span className="text-[10px] text-muted"> /hr</span>
            </p>
          )}
        </div>
        <p className="mt-[3px] flex items-center gap-1 text-[11.5px] text-muted sm:text-[12.5px]">
          <Ionicon name="location-outline" size={12} color={colors.muted} />
          <span className="truncate">{[venue.address, venue.city].filter(Boolean).join(" · ") || "Location not set"}</span>
        </p>
        <div className="mt-[9px] flex flex-wrap items-center gap-1.5">
          {sportNames.slice(0, MAX_SPORT_CHIPS).map((name) => (
            <span key={name} className="flex h-[22px] items-center truncate rounded-tag bg-surface-raised px-2 text-[10.5px] font-bold text-ink">
              {name}
            </span>
          ))}
          {sportNames.length > MAX_SPORT_CHIPS && (
            <span className="flex h-[22px] items-center rounded-tag bg-surface-raised px-2 text-[10.5px] font-bold text-ink">+{sportNames.length - MAX_SPORT_CHIPS}</span>
          )}
        </div>
        <div className="mt-2 flex justify-end">
          <span className="flex h-[30px] items-center gap-[5px] rounded-[10px] bg-primary-light px-[11px] font-display text-[14.5px] font-extrabold tracking-[0.05em] text-primary-dark">
            View
            <Ionicon name="arrow-forward" size={13} color={colors.primaryDark} />
          </span>
        </div>
      </div>
    </button>
  );
}

// Port of VenuesListScreen: search + Location / Sports / Distance / Price
// filters (each a bottom sheet). Filters live in the URL so refresh, back
// and shared links keep them.
export default function VenuesListPage() {
  const navigate = useAppNavigate();
  const [params, setParams] = useSearchParams();

  const [search, setSearch] = useUrlTextParam("q");
  const selectedSportId = params.get("sport") ?? undefined;
  const locationTags = useMemo(() => (params.get("loc") ? params.get("loc")!.split("|").filter(Boolean) : []), [params]);
  const kmParam = Number(params.get("km"));
  const distanceKmFilter = (DISTANCE_OPTIONS_KM as readonly number[]).includes(kmParam) ? kmParam : null;
  const priceParam = params.get("price");
  const priceRangeFilter = priceParam != null ? (PRICE_RANGES[Number(priceParam)] ?? null) : null;

  const setParam = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true, preventScrollReset: true, state: { tab: "venues" } }
    );

  const [sportOpen, setSportOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [distanceOpen, setDistanceOpen] = useState(false);
  const [priceOpen, setPriceOpen] = useState(false);
  const { coords: myCoords, status: locationStatus, requestLocation } = useDeviceLocation();

  const { data: sports } = useSports();
  const { data: venuesData, isLoading } = useVenues({
    search: search || undefined,
    sportId: selectedSportId,
    locations: locationTags.length > 0 ? locationTags : undefined,
  });

  const byDistance =
    distanceKmFilter != null && myCoords
      ? (venuesData ?? []).filter((v) => {
          if (v.latitude == null || v.longitude == null) return false;
          return distanceKm(myCoords.latitude, myCoords.longitude, v.latitude, v.longitude) <= distanceKmFilter;
        })
      : venuesData;
  const venues =
    priceRangeFilter != null
      ? (byDistance ?? []).filter((v) => {
          const prices = v.court.map((c) => c.price_per_hour).filter((p): p is number => p != null);
          if (prices.length === 0) return false;
          // Qualifies when its cheapest court ("starting from" price) is in the bracket.
          const startingPrice = Math.min(...prices);
          return startingPrice >= priceRangeFilter.min && (priceRangeFilter.max == null || startingPrice < priceRangeFilter.max);
        })
      : byDistance;

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <PlainHeader wide crumbs={[{ label: "Home", to: "/" }]} title="Venues" subtitle="Find and book venues nearby" backFallback="/">
        <FieldInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search venues..."
          autoCapitalize="none"
          autoCorrect="off"
          type="search"
          aria-label="Search venues"
          containerClassName="h-[46px] !rounded-btn !border !border-white/15 !bg-white/10 lg:max-w-xl"
          className="text-[14px] placeholder:!text-white/60"
          left={<span className="mr-2.5"><Ionicon name="search-outline" size={18} color="rgba(255,255,255,0.6)" /></span>}
        />

        <div className="no-scrollbar -mx-4 mt-3.5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <FilterPill
            icon="location-outline"
            label={locationTags.length === 0 ? "Location" : locationTags.length === 1 ? locationTags[0] : `${locationTags.length} locations`}
            active={locationTags.length > 0}
            onPress={() => setLocationOpen(true)}
          />
          <FilterPill label="Sports" trailingIcon="chevron-down" active={!!selectedSportId} onPress={() => setSportOpen(true)} />
          <FilterPill
            label={distanceKmFilter != null ? `${distanceKmFilter} km` : "Distance"}
            trailingIcon="chevron-down"
            active={distanceKmFilter != null}
            onPress={() => {
              if (locationStatus !== "granted") requestLocation();
              setDistanceOpen(true);
            }}
          />
          <FilterPill label="Price" trailingIcon="chevron-down" active={priceRangeFilter != null} onPress={() => setPriceOpen(true)} />
        </div>
      </PlainHeader>

      <div className="px-3.5 pt-4 sm:px-6 lg:px-0">
        {isLoading ? (
          <div className="pt-1">
            <SkeletonCardRows />
          </div>
        ) : (venues ?? []).length === 0 ? (
          <p className="mt-10 text-center text-muted">
            {distanceKmFilter != null
              ? `No venues found within ${distanceKmFilter} km.`
              : priceRangeFilter != null
                ? `No venues found in ${priceRangeFilter.label.toLowerCase()}.`
                : "No venues found. Try a different search, location, or sport."}
          </p>
        ) : (
          <div className="grid gap-3 pb-5 pt-1 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
            {(venues ?? []).map((v, i) => (
              <VenueListCard
                key={v.id}
                venue={v}
                index={i}
                distanceLabel={
                  myCoords && v.latitude != null && v.longitude != null
                    ? formatDistanceKm(distanceKm(myCoords.latitude, myCoords.longitude, v.latitude, v.longitude))
                    : undefined
                }
                onPress={() => navigate(paths.venue(v.id))}
              />
            ))}
          </div>
        )}
      </div>

      <SelectDistanceSheet
        open={distanceOpen}
        onClose={() => setDistanceOpen(false)}
        options={DISTANCE_OPTIONS_KM}
        selectedKm={distanceKmFilter}
        locationDenied={locationStatus === "denied"}
        onApply={(km) => {
          setParam("km", km != null ? String(km) : null);
          setDistanceOpen(false);
        }}
      />
      <SelectLocationSheet
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
        value={locationTags}
        onApply={(locs) => {
          setParam("loc", locs.length ? locs.join("|") : null);
          setLocationOpen(false);
        }}
      />
      <SelectSportSheet
        open={sportOpen}
        onClose={() => setSportOpen(false)}
        sports={sports ?? []}
        selectedSportId={selectedSportId}
        onApply={(id) => {
          setParam("sport", id ?? null);
          setSportOpen(false);
        }}
      />
      <SelectPriceSheet
        open={priceOpen}
        onClose={() => setPriceOpen(false)}
        options={PRICE_RANGES}
        selected={priceRangeFilter}
        onApply={(range) => {
          setParam("price", range ? String(PRICE_RANGES.indexOf(range)) : null);
          setPriceOpen(false);
        }}
      />
    </div>
  );
}
