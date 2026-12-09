import { useEffect, useMemo, useState } from "react";
import { colors } from "@app/constants/theme";
import { useJoinSquad, useLeaveSquad, useSquads } from "@app/hooks/useSquads";
import { useIncrementalList } from "@app/hooks/useIncrementalList";
import { useSports } from "@app/hooks/useSports";
import { useDeviceLocation } from "@app/hooks/useDeviceLocation";
import type { SquadGroupType, SquadListItem } from "@app/lib/api/squads";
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
import { SkeletonCardRows } from "@/components/ui/Skeleton";
import FilterPill from "@/components/filters/FilterPill";
import { OTHER_SPORT_FILTER, SelectDistanceSheet, SelectLocationSheet, SelectSportSheet } from "@/components/filters/FilterSheets";
import ListLoadingFooter from "@/components/ui/ListLoadingFooter";
import SquadCard, { GROUP_TYPE_LABELS, SelectGroupTypeSheet } from "@/components/squads/SquadCard";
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
  const [selectedSportId, setSelectedSportId] = useState<string | undefined>(undefined);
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
    return list;
  }, [squadsData, selectedSportId, locationTags, myOnly, userId, groupTypeFilters, lockedGroupType, distanceKmFilter, myCoords]);

  const joinSquad = useJoinSquad();
  const leaveSquad = useLeaveSquad();
  // "Join" sends the request straight away — no extra sheet.
  const handleJoin = (target: SquadListItem) => {
    if (!userId || joinSquad.isPending) return;
    joinSquad.mutate(
      { squadId: target.id, userId, skillLevel: null, location: "" },
      { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request.")) }
    );
  };
  const handleCancelRequest = (squad: SquadListItem) => {
    if (!userId) return;
    Alert.alert("Cancel Request", `Withdraw your request to join "${squad.name}"?`, [
      { text: "Keep Request", style: "cancel" },
      {
        text: "Withdraw",
        style: "destructive",
        onPress: () =>
          leaveSquad.mutate(
            { squadId: squad.id, userId },
            { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not withdraw. Try again.")) }
          ),
      },
    ]);
  };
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
          <div className="grid gap-2 pb-5 pt-1 md:grid-cols-2 md:gap-5 xl:grid-cols-3">
            {listPage.visible.map((s, i) => (
              <SquadCard
                key={s.id}
                squad={s}
                index={i}
                currentUserId={userId}
                myGender={myGender}
                onPress={() => navigate(paths.squad(s.id))}
                onJoinPress={() => handleJoin(s)}
                onCancelRequestPress={() => handleCancelRequest(s)}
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

    </div>
  );
}
