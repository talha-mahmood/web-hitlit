import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { colors } from "@app/constants/theme";
import { useEvents, useJoinEvent, useLeaveEvent } from "@app/hooks/useEvents";
import { useIncrementalList } from "@app/hooks/useIncrementalList";
import { useDeviceLocation } from "@app/hooks/useDeviceLocation";
import { hasEventEnded, isEventLive, type EventListItem } from "@app/lib/api/events";
import { matchesLocationQuery } from "@app/lib/locationFilter";
import { distanceKm } from "@app/lib/distance";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { useAuthStore } from "@app/store/authStore";
import { useProfileStore } from "@app/store/profileStore";
import { Alert } from "@/lib/alert";
import { useUrlTextParam } from "@/lib/useUrlTextParam";
import { Ionicon } from "@/components/icons/Icon";
import PlainHeader, { BannerCreateButton, BannerPillRow, BannerSearch } from "@/components/ui/PlainHeader";
import { BrandButton } from "@/components/ui/Button";
import { BrandGameTile, BrandPill } from "@/components/home/BrandVisuals";
import { SkeletonCardRows } from "@/components/ui/Skeleton";
import FilterPill from "@/components/filters/FilterPill";
import { SelectDistanceSheet, SelectLocationSheet } from "@/components/filters/FilterSheets";
import ListLoadingFooter from "@/components/ui/ListLoadingFooter";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

const DISTANCE_OPTIONS_KM = [5, 10, 20, 30] as const;
type ListFilter = "all" | "upcoming" | "live" | "completed" | "mine";
const formatDateOnly = (iso: string) => new Date(iso).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });

// Port of ExploreEventsScreen's EventCard (brandbook list card): tile ·
// condensed name · type / place / members line · status pill (Join /
// Join sends the request; Requested has a Cancel beside it; Joined / Ended /
// Closed / gender-only are inert).
export function EventCard({
  event,
  onPress,
  onJoinPress,
  onCancelRequestPress,
  currentUserId,
  myGender,
  index = 0,
}: {
  event: EventListItem;
  onPress: () => void;
  onJoinPress: () => void;
  // Withdraws the user's own pending join request.
  onCancelRequestPress: () => void;
  currentUserId?: string;
  myGender?: string | null;
  index?: number;
}) {
  const active = event.event_members.filter((m) => m.status === "ACTIVE");
  const isClosed = event.join_requests_blocked;
  const isMine = event.event_owner_id === currentUserId;
  const hasJoined = event.event_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE");
  const hasRequested = event.event_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  const isGenderRestricted = event.gender !== "mixed" && (!myGender || myGender !== event.gender) && !hasJoined && !hasRequested;
  const stop = (fn: () => void) => (e: MouseEvent) => (e.stopPropagation(), fn());
  const status = hasEventEnded(event.event_date, event.end_date, event.end_time) ? (
    <BrandPill label="Ended" kind="mute" />
  ) : isClosed && !hasJoined ? (
    <BrandPill label="Closed" kind="mute" />
  ) : !isMine && isGenderRestricted ? (
    <BrandPill label={event.gender === "male" ? "Male Only" : "Female Only"} kind="mute" />
  ) : hasJoined || isMine ? (
    <BrandPill label="Joined" kind="soft" />
  ) : hasRequested ? (
    <span className="flex gap-1.5">
      <BrandPill label="Requested" kind="mute" />
      <button type="button" aria-label={`Cancel request to join ${event.name}`} onClick={stop(onCancelRequestPress)} className="transition active:scale-95">
        <BrandPill label="Cancel" kind="line" />
      </button>
    </span>
  ) : (
    <button type="button" aria-label={`Join ${event.name}`} onClick={stop(onJoinPress)} className="transition active:scale-95">
      <BrandPill label="Join" kind="pri" />
    </button>
  );
  const dateLabel = event.event_date ? formatDateOnly(event.event_date) : "";

  // Phones: the app's compact row. Tablets and up: a full web card with the
  // date and place on their own lines and a footer for members + status.
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onPress}
      onKeyDown={(e) => e.key === "Enter" && onPress()}
      className="lift flex h-full animate-fadeUp cursor-pointer flex-col rounded-[18px] border border-border bg-surface p-3 shadow-card md:rounded-[22px] md:p-5"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      <div className="flex items-center gap-3 md:items-start md:gap-4">
        <span className="md:hidden"><BrandGameTile id={event.id} sport={event.event_type} imageUrl={event.icon_url} size={60} /></span>
        <span className="hidden md:block"><BrandGameTile id={event.id} sport={event.event_type} imageUrl={event.icon_url} size={76} /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-black text-ink md:text-[21px]">{event.name}</p>
          <p className="mt-0.5 truncate text-[11.5px] text-muted md:hidden">
            {event.event_type}
            {event.location ? ` · ${event.location}` : ""} · {active.length} member{active.length !== 1 ? "s" : ""}
          </p>
          <div className="mt-1 hidden space-y-1 text-[13px] text-muted md:block">
            <p className="truncate font-semibold capitalize text-ink-secondary">{event.event_type}</p>
            {dateLabel && (
              <p className="flex items-center gap-1.5">
                <Ionicon name="calendar-outline" size={14} color="currentColor" />
                <span className="truncate">{dateLabel}</span>
              </p>
            )}
            {event.location && (
              <p className="flex items-center gap-1.5">
                <Ionicon name="location-outline" size={14} color="currentColor" />
                <span className="truncate">{event.location}</span>
              </p>
            )}
          </div>
          <div className="mt-2 flex md:hidden">{status}</div>
        </div>
      </div>
      <div className="mt-auto hidden pt-4 md:block">
        <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-secondary">
            <Ionicon name="people-outline" size={16} color="currentColor" />
            {active.length} member{active.length !== 1 ? "s" : ""}
          </span>
          <div className="shrink-0">{status}</div>
        </div>
      </div>
    </div>
  );
}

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
  const joinEvent = useJoinEvent();
  const leaveEvent = useLeaveEvent();
  // "Join" sends the request straight away — no extra sheet.
  const handleJoin = (target: EventListItem) => {
    if (!userId || joinEvent.isPending) return;
    joinEvent.mutate({ eventId: target.id, userId, location: "" }, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request.")) });
  };
  const handleCancelRequest = (event: EventListItem) => {
    if (!userId) return;
    Alert.alert("Cancel Request", `Withdraw your request to join "${event.name}"?`, [
      { text: "Keep Request", style: "cancel" },
      {
        text: "Withdraw",
        style: "destructive",
        onPress: () =>
          leaveEvent.mutate({ eventId: event.id, userId }, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not withdraw. Try again.")) }),
      },
    ]);
  };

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
    return list;
  }, [eventsData, locationTags, listFilter, userId, distanceKmFilter, myCoords]);
  // Cards appear 10 at a time as the list is scrolled.
  const listPage = useIncrementalList(events);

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
          <div className="grid gap-2 pb-6 pt-1 md:grid-cols-2 md:gap-5 xl:grid-cols-3">
            {listPage.visible.map((e, i) => (
              <EventCard
                key={e.id}
                event={e}
                index={i}
                currentUserId={userId}
                myGender={myGender}
                onPress={() => navigate(paths.event(e.id))}
                onJoinPress={() => handleJoin(e)}
                onCancelRequestPress={() => handleCancelRequest(e)}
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
