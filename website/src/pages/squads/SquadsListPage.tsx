import { useEffect, useMemo, useState } from "react";
import { colors } from "@app/constants/theme";
import { useSquads } from "@app/hooks/useSquads";
import { useIncrementalList } from "@app/hooks/useIncrementalList";
import { useSports } from "@app/hooks/useSports";
import { useDeviceLocation } from "@app/hooks/useDeviceLocation";
import type { SquadGroupType } from "@app/lib/api/squads";
import { matchesLocationQuery } from "@app/lib/locationFilter";
import { distanceKm, sortNearestFirst } from "@app/lib/distance";
import { useAuthStore } from "@app/store/authStore";
import { useProfileStore } from "@app/store/profileStore";
import { useSportFilter } from "@/lib/useSportFilter";
import { useUrlTextParam } from "@/lib/useUrlTextParam";
import { Ionicon } from "@/components/icons/Icon";
import PlainHeader, { BannerCreateButton, BannerPillRow, BannerSearch } from "@/components/ui/PlainHeader";
import { BrandButton } from "@/components/ui/Button";
import { SkeletonCardRows } from "@/components/ui/Skeleton";
import FilterPill from "@/components/filters/FilterPill";
import { OTHER_SPORT_FILTER, SelectDistanceSheet, SelectLocationSheet, SelectSportSheet } from "@/components/filters/FilterSheets";
import ListLoadingFooter from "@/components/ui/ListLoadingFooter";
import { SquadTileCard, useSquadCardActions } from "@/components/cards/ListingCards";
import { useChallengeFlow } from "@/components/challenges/useChallengeFlow";
import { GROUP_TYPE_LABELS, SelectGroupTypeSheet } from "@/components/squads/GroupTypeSheet";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

const DISTANCE_OPTIONS_KM = [5, 10, 20, 30] as const;

// Port of SquadsListScreen: search (server-side, name or squad ID), All /
// My Squads, Squad Type / Location / Sports / Distance filters, and the
// shared Request-to-Join sheet straight from the card.
export default function SquadsListPage({ lockedGroupType }: { lockedGroupType?: SquadGroupType } = {}) {
  // lockedGroupType: the same screen scoped to one type (Explore Training Camps).
  const kindLabel = lockedGroupType ? GROUP_TYPE_LABELS[lockedGroupType] : "Squad";
  const kindPlural = `${kindLabel}s`;
  const kindPluralLower = kindPlural.toLowerCase();
  const navigate = useAppNavigate();
  const userId = useAuthStore((s) => s.session?.user.id);
  const myGender = useProfileStore((s) => s.profile?.gender);
  const [searchInput, setSearchInput] = useUrlTextParam("q");
  const [debouncedSearch, setDebouncedSearch] = useState(searchInput.trim());
  const [listFilter, setListFilter] = useState<"all" | "mine">("all");
  const myOnly = listFilter === "mine";
  const [locationTags, setLocationTags] = useState<string[]>([]);
  // The site-wide sport filter; "Other" (typed-in sports) is only for this list.
  const [globalSportId, setGlobalSportId] = useSportFilter();
  const [otherSport, setOtherSport] = useState(false);
  const selectedSportId = otherSport ? OTHER_SPORT_FILTER : globalSportId;
  const setSelectedSportId = (id: string | undefined) => {
    setOtherSport(id === OTHER_SPORT_FILTER);
    if (id !== OTHER_SPORT_FILTER) setGlobalSportId(id);
  };
  const [groupTypeFilters, setGroupTypeFilters] = useState<SquadGroupType[]>([]);
  const [distanceKmFilter, setDistanceKmFilter] = useState<number | null>(null);
  const [sheet, setSheet] = useState<null | "sport" | "location" | "groupType" | "distance">(null);
  const { coords: myCoords, status: locationStatus, requestLocation } = useDeviceLocation();

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data: sports } = useSports();
  const { data: squadsData, isLoading } = useSquads({ search: debouncedSearch || undefined, sportId: selectedSportId === OTHER_SPORT_FILTER ? undefined : selectedSportId });

  const squads = useMemo(() => {
    let list = squadsData ?? [];
    // "Other" = clubs whose sport was typed in by hand (no sport_id).
    if (selectedSportId === OTHER_SPORT_FILTER) list = list.filter((s) => !s.sport_id && !!s.custom_sport_name);
    if (locationTags.length > 0) list = list.filter((s) => matchesLocationQuery([s.location], locationTags));
    if (myOnly) list = list.filter((s) => s.squad_owner_id === userId || s.squad_members.some((m) => m.user_id === userId && m.status === "ACTIVE"));
    const typeFilters = lockedGroupType ? [lockedGroupType] : groupTypeFilters;
    if (typeFilters.length > 0) list = list.filter((s) => typeFilters.includes(s.group_type as SquadGroupType));
    if (distanceKmFilter != null && myCoords) {
      list = list.filter((s) => {
        const lat = s.profiles?.latitude;
        const lng = s.profiles?.longitude;
        return lat != null && lng != null && distanceKm(myCoords.latitude, myCoords.longitude, lat, lng) <= distanceKmFilter;
      });
    }
    // Nearest first, measured from the owner's registered location.
    return sortNearestFirst(list, myCoords, (s) => ({ lat: s.profiles?.latitude, lng: s.profiles?.longitude }));
  }, [squadsData, selectedSportId, locationTags, myOnly, userId, groupTypeFilters, lockedGroupType, distanceKmFilter, myCoords]);

  const squadActions = useSquadCardActions();
  // Teams list: Challenge sits beside Join on every team you could challenge.
  const isTeamsList = lockedGroupType === "team";
  const challenge = useChallengeFlow(userId, isTeamsList);
  // Cards appear 10 at a time as the list is scrolled.
  const listPage = useIncrementalList(squads);

  const hasFilters = !!debouncedSearch || locationTags.length > 0 || !!selectedSportId || myOnly || distanceKmFilter != null || groupTypeFilters.length > 0;
  const createLink = () => navigate(lockedGroupType ? paths.createSquadWith({ presetType: lockedGroupType, lockType: true }) : paths.createSquad);

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <PlainHeader
        wide
        crumbs={[{ label: "Home", to: "/" }]}
        title={kindPlural}
        subtitle={`Find and join ${kindPluralLower} nearby`}
        backFallback={paths.community}
        right={<BannerCreateButton onClick={createLink} />}
      >
        <BannerSearch value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder={`Search ${kindPluralLower}...`} aria-label={`Search ${kindPluralLower}`} />
        <BannerPillRow className="mt-3.5">
          {(
            [
              ["all", "All"],
              ["mine", `My ${kindPlural}`],
            ] as const
          ).map(([key, label]) => {
            const active = listFilter === key;
            return <FilterPill key={key} label={label} active={active} onPress={() => setListFilter(active && key !== "all" ? "all" : key)} />;
          })}
          {!lockedGroupType && (
            <FilterPill
              trailingIcon="chevron-down"
              label={groupTypeFilters.length === 0 ? "Group Type" : groupTypeFilters.length === 1 ? GROUP_TYPE_LABELS[groupTypeFilters[0]] : `${groupTypeFilters.length} types`}
              active={groupTypeFilters.length > 0}
              onPress={() => setSheet("groupType")}
            />
          )}
          <FilterPill
            icon="location-outline"
            label={locationTags.length === 0 ? "Location" : locationTags.length === 1 ? locationTags[0] : `${locationTags.length} locations`}
            active={locationTags.length > 0}
            onPress={() => setSheet("location")}
          />
          {lockedGroupType !== "training_camp" && <FilterPill label="Sports" trailingIcon="chevron-down" active={!!selectedSportId} onPress={() => setSheet("sport")} />}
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
        {isTeamsList && (
          <button type="button" onClick={() => navigate(paths.teamChallenges())} className="press mb-4 flex h-[46px] w-full items-center gap-2.5 rounded-btn bg-brand px-3.5 text-left text-obsidian shadow-cta lg:w-[360px]">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-obsidian/15">
              <Ionicon name="flash" size={16} color="#0B0B14" />
            </span>
            <span className="flex-1 font-display text-[17px] font-extrabold tracking-[0.03em]">My Challenges</span>
            {challenge.incomingCount > 0 && <span className="font-sans-only flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-obsidian px-1.5 text-[11.5px] font-extrabold text-chalk">{challenge.incomingCount}</span>}
            <Ionicon name="chevron-forward" size={18} color="#0B0B14" />
          </button>
        )}
        {isLoading ? (
          <div className="pt-1">
            <SkeletonCardRows />
          </div>
        ) : squads.length === 0 ? (
          hasFilters ? (
            <div className="mt-16 flex flex-col items-center gap-3 text-center">
              <Ionicon name="search-outline" size={48} color={colors.border} />
              <p className="font-display text-[22px] font-black text-ink">No {kindPluralLower} found</p>
              <p className="px-8 text-sm text-muted">
                {debouncedSearch && locationTags.length > 0
                  ? `No ${kindPluralLower} match "${debouncedSearch}" near "${locationTags.join(", ")}".`
                  : locationTags.length > 0
                    ? `No ${kindPluralLower} found near "${locationTags.join(", ")}".`
                    : debouncedSearch
                      ? `No ${kindPluralLower} match "${debouncedSearch}". Try a different name or squad ID.`
                      : myOnly
                        ? `You haven't created any ${kindPluralLower} yet.`
                        : distanceKmFilter != null
                          ? `No ${kindPluralLower} found within ${distanceKmFilter} km.`
                          : "No squads match this sport filter yet."}
              </p>
            </div>
          ) : (
            <div className="mt-16 flex flex-col items-center gap-3 text-center">
              <Ionicon name="people-outline" size={48} color={colors.border} />
              <p className="font-display text-[22px] font-black text-ink">No {kindPluralLower} yet</p>
              <p className="px-8 text-sm text-muted">Create a {kindLabel.toLowerCase()} to find regular playmates near you!</p>
              <BrandButton label={`Create a ${kindLabel}`} onClick={createLink} className="mt-2 !w-auto px-6" />
            </div>
          )
        ) : (
          <div className="grid grid-cols-2 gap-2.5 pb-5 pt-1 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
            {listPage.visible.map((s, i) => (
              <SquadTileCard
                key={s.id}
                squad={s}
                index={i}
                currentUserId={userId}
                myGender={myGender}
                onPress={() => navigate(paths.squad(s.id))}
                onJoin={() => squadActions.join(s)}
                onCancelRequest={() => squadActions.cancelRequest(s)}
                {...challenge.cardProps(s)}
              />
            ))}
          </div>
        )}
        <ListLoadingFooter hasMore={!isLoading && listPage.hasMore} onLoadMore={listPage.loadMore} count={listPage.visible.length} />
      </div>

      <SelectDistanceSheet
        open={sheet === "distance"}
        onClose={() => setSheet(null)}
        options={DISTANCE_OPTIONS_KM}
        selectedKm={distanceKmFilter}
        locationDenied={locationStatus === "denied"}
        onApply={(km) => (setDistanceKmFilter(km), setSheet(null))}
      />
      <SelectLocationSheet open={sheet === "location"} onClose={() => setSheet(null)} value={locationTags} onApply={(l) => (setLocationTags(l), setSheet(null))} />
      <SelectGroupTypeSheet open={sheet === "groupType"} onClose={() => setSheet(null)} value={groupTypeFilters} onApply={(t) => (setGroupTypeFilters(t), setSheet(null))} />
      <SelectSportSheet open={sheet === "sport"} onClose={() => setSheet(null)} sports={sports ?? []} selectedSportId={selectedSportId} showOther={lockedGroupType === "club" || !lockedGroupType} onApply={(id) => (setSelectedSportId(id), setSheet(null))} />
      {challenge.modals}
    </div>
  );
}
