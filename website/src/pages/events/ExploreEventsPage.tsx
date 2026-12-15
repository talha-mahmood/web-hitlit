import { useEffect, useMemo, useState } from "react";
import { colors } from "@app/constants/theme";
import { useEntryFees } from "@app/hooks/useEntryFees";
import { useEvents } from "@app/hooks/useEvents";
import { useIncrementalList } from "@app/hooks/useIncrementalList";
import { useDeviceLocation } from "@app/hooks/useDeviceLocation";
import { hasEventEnded, isEventLive } from "@app/lib/api/events";
import { matchesLocationQuery } from "@app/lib/locationFilter";
import { distanceKm, sortNearestFirst } from "@app/lib/distance";
import { useAuthStore } from "@app/store/authStore";
import { useProfileStore } from "@app/store/profileStore";
import { useUrlTextParam } from "@/lib/useUrlTextParam";
import { Ionicon } from "@/components/icons/Icon";
import PlainHeader, { BannerCreateButton, BannerPillRow, BannerSearch } from "@/components/ui/PlainHeader";
import { BrandButton } from "@/components/ui/Button";
import { EventListingCard, useEventCardActions } from "@/components/cards/ListingCards";
import { SkeletonCardRows } from "@/components/ui/Skeleton";
import FilterPill from "@/components/filters/FilterPill";
import { SelectDistanceSheet, SelectLocationSheet } from "@/components/filters/FilterSheets";
import ListLoadingFooter from "@/components/ui/ListLoadingFooter";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

const DISTANCE_OPTIONS_KM = [5, 10, 20, 30] as const;
type ListFilter = "all" | "upcoming" | "live" | "completed" | "mine";

// Port of ExploreEventsScreen: search, All / Upcoming / Live / Completed /
// My Events, Location and Distance filters ("near me" is measured from the
// host's registered location — events carry no coordinates), Host button.
export default function ExploreEventsPage() {
  const navigate = useAppNavigate();
  const userId = useAuthStore((s) => s.session?.user.id);
  const myGender = useProfileStore((s) => s.profile?.gender);
  const [searchInput, setSearchInput] = useUrlTextParam("q");
  const [debouncedSearch, setDebouncedSearch] = useState(searchInput.trim());
  const [listFilter, setListFilter] = useState<ListFilter>("all");
  const [locationTags, setLocationTags] = useState<string[]>([]);
  const [distanceKmFilter, setDistanceKmFilter] = useState<number | null>(null);
  const [sheet, setSheet] = useState<null | "location" | "distance">(null);
  const { coords: myCoords, status: locationStatus, requestLocation } = useDeviceLocation();
  const eventActions = useEventCardActions();

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data: eventsData, isLoading } = useEvents({ search: debouncedSearch || undefined });
  const events = useMemo(() => {
    let list = eventsData ?? [];
    if (locationTags.length > 0) list = list.filter((e) => matchesLocationQuery([e.location], locationTags));
    if (listFilter === "mine") list = list.filter((e) => e.event_owner_id === userId || e.event_members.some((m) => m.user_id === userId && m.status === "ACTIVE"));
    else if (listFilter === "upcoming") list = list.filter((e) => !hasEventEnded(e.event_date, e.end_date, e.end_time) && !isEventLive(e.event_date, e.start_time, e.end_date, e.end_time));
    else if (listFilter === "live") list = list.filter((e) => isEventLive(e.event_date, e.start_time, e.end_date, e.end_time));
    else if (listFilter === "completed") list = list.filter((e) => hasEventEnded(e.event_date, e.end_date, e.end_time));
    if (distanceKmFilter != null && myCoords) {
      list = list.filter((e) => {
        const lat = e.profiles?.latitude;
        const lng = e.profiles?.longitude;
        return lat != null && lng != null && distanceKm(myCoords.latitude, myCoords.longitude, lat, lng) <= distanceKmFilter;
      });
    }
    // Nearest first, measured from the host's registered location.
    return sortNearestFirst(list, myCoords, (e) => ({ lat: e.profiles?.latitude, lng: e.profiles?.longitude }));
  }, [eventsData, locationTags, listFilter, userId, distanceKmFilter, myCoords]);
  // Cards appear 10 at a time as the list is scrolled.
  const listPage = useIncrementalList(events);
  const { data: entryFees } = useEntryFees(events.map((e) => e.id));

  const hasFilters = !!debouncedSearch || locationTags.length > 0 || listFilter !== "all" || distanceKmFilter != null;
  const emptyMessage =
    debouncedSearch && locationTags.length > 0
      ? `No events match "${debouncedSearch}" near "${locationTags.join(", ")}".`
      : locationTags.length > 0
        ? `No events found near "${locationTags.join(", ")}".`
        : debouncedSearch
          ? `No events match "${debouncedSearch}". Try a different name or event type.`
          : listFilter === "mine"
            ? "You haven't hosted any events yet."
            : listFilter === "upcoming"
              ? "No upcoming events right now."
              : listFilter === "live"
                ? "No events are live right now."
                : listFilter === "completed"
                  ? "No completed events yet."
                  : `No events found within ${distanceKmFilter} km.`;

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <PlainHeader
        wide
        crumbs={[{ label: "Home", to: "/" }]}
        title="Events"
        subtitle="Find and join events nearby"
        backFallback={paths.community}
        right={<BannerCreateButton label="Host" onClick={() => navigate(paths.hostEvent)} />}
      >
        <BannerSearch value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search events..." aria-label="Search events" />
        <BannerPillRow className="mt-3.5">
          {(
            [
              ["all", "All"],
              ["upcoming", "Upcoming"],
              ["live", "Live"],
              ["completed", "Completed"],
              ["mine", "My Events"],
            ] as const
          ).map(([key, label]) => {
            const active = listFilter === key;
            return <FilterPill key={key} label={label} active={active} onPress={() => setListFilter(active && key !== "all" ? "all" : key)} />;
          })}
        </BannerPillRow>
        <BannerPillRow className="mt-2.5">
          <FilterPill icon="location-outline" label={locationTags.length === 0 ? "Location" : locationTags.length === 1 ? locationTags[0] : `${locationTags.length} locations`} active={locationTags.length > 0} onPress={() => setSheet("location")} />
          <FilterPill
            label={distanceKmFilter != null ? `${distanceKmFilter} km` : "Distance"}
            trailingIcon="chevron-down"
            active={distanceKmFilter != null}
            onPress={() => {
              if (locationStatus !== "granted") requestLocation();
              setSheet("distance");
            }}
          />
        </BannerPillRow>
      </PlainHeader>
      <div className="px-3.5 pt-4 sm:px-6 lg:px-0">
        {isLoading ? (
          <SkeletonCardRows />
        ) : events.length === 0 ? (
          hasFilters ? (
            <div className="mt-16 flex flex-col items-center gap-3 text-center">
              <Ionicon name="search-outline" size={48} color={colors.border} />
              <p className="font-display text-[22px] font-black text-ink">No events found</p>
              <p className="px-8 text-sm text-muted">{emptyMessage}</p>
            </div>
          ) : (
            <div className="mt-16 flex flex-col items-center gap-3 text-center">
              <Ionicon name="calendar-outline" size={48} color={colors.border} />
              <p className="font-display text-[22px] font-black text-ink">No events yet</p>
              <p className="px-8 text-sm text-muted">Host an event to bring players together near you!</p>
              <BrandButton label="Host an Event" onClick={() => navigate(paths.hostEvent)} className="mt-2 !w-auto px-6" />
            </div>
          )
        ) : (
          <div className="grid gap-2 pb-6 pt-1 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
            {listPage.visible.map((e, i) => (
              <EventListingCard
                key={e.id}
                event={e}
                index={i}
                fee={entryFees?.get(e.id)}
                currentUserId={userId}
                myGender={myGender}
                onPress={() => navigate(paths.event(e.id))}
                onJoin={() => eventActions.join(e)}
                onCancelRequest={() => eventActions.cancelRequest(e)}
              />
            ))}
          </div>
        )}
        <ListLoadingFooter hasMore={!isLoading && listPage.hasMore} onLoadMore={listPage.loadMore} count={listPage.visible.length} />
      </div>

      <SelectLocationSheet open={sheet === "location"} onClose={() => setSheet(null)} value={locationTags} onApply={(l) => (setLocationTags(l), setSheet(null))} />
      <SelectDistanceSheet
        open={sheet === "distance"}
        onClose={() => setSheet(null)}
        options={DISTANCE_OPTIONS_KM}
        selectedKm={distanceKmFilter}
        locationDenied={locationStatus === "denied"}
        onApply={(km) => (setDistanceKmFilter(km), setSheet(null))}
      />
    </div>
  );
}
