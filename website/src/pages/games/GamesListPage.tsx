import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useEntryFees } from "@app/hooks/useEntryFees";
import { useGames } from "@app/hooks/useGames";
import { useSports } from "@app/hooks/useSports";
import { useDeviceLocation } from "@app/hooks/useDeviceLocation";
import { gameLifecycle, isGameCompleted } from "@app/lib/api/games";
import { matchesLocationQuery } from "@app/lib/locationFilter";
import { distanceKm, sortNearestFirst } from "@app/lib/distance";
import { useAuthStore } from "@app/store/authStore";
import { useSportFilter } from "@/lib/useSportFilter";
import { useUrlTextParam } from "@/lib/useUrlTextParam";
import { Ionicon } from "@/components/icons/Icon";
import PlainHeader, { BannerCreateButton, BannerPillRow, BannerSearch } from "@/components/ui/PlainHeader";
import { SkeletonCardRows } from "@/components/ui/Skeleton";
import FilterPill from "@/components/filters/FilterPill";
import { SelectDistanceSheet, SelectLocationSheet, SelectSportSheet } from "@/components/filters/FilterSheets";
import DateRangeSheet, { type DateSelection } from "@/components/filters/DateRangeSheet";
import { GameListingCard, useGameCardActions } from "@/components/cards/ListingCards";
import { useIncrementalList } from "@app/hooks/useIncrementalList";
import ListLoadingFooter from "@/components/ui/ListLoadingFooter";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

type ListFilter = "all" | "upcoming" | "live" | "completed" | "mine";
const DISTANCE_OPTIONS_KM = [5, 10, 20, 30] as const;

function formatShortDate(dateStr: string) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// Port of GamesListScreen: search (name, game ID, sport, venue, area),
// All / Upcoming / Live / Completed / My Games, the Tournaments toggle,
// Location / Sports / Date / Distance filters, newest first; Join (request
// with skill + location) or join a team, straight from the card.
export default function GamesListPage() {
  const navigate = useAppNavigate();
  const [params] = useSearchParams();
  const userId = useAuthStore((s) => s.session?.user.id);
  const gameType = params.get("type") === "TOURNAMENT" ? "TOURNAMENT" : undefined;
  const [selectedSportId, setSport] = useSportFilter();
  const [searchInput, setSearchInput] = useUrlTextParam("q");
  const [debouncedSearch, setDebouncedSearch] = useState(searchInput.trim());
  const [showTournaments, setShowTournaments] = useState(gameType === "TOURNAMENT");
  const [listFilter, setListFilter] = useState<ListFilter>("all");
  const [locationTags, setLocationTags] = useState<string[]>([]);
  const [timeRange, setTimeRange] = useState<DateSelection | null>(null);
  const [distanceKmFilter, setDistanceKmFilter] = useState<number | null>(null);
  const [sheet, setSheet] = useState<null | "sport" | "location" | "date" | "distance">(null);
  const { coords: myCoords, status: locationStatus, requestLocation } = useDeviceLocation();

  useEffect(() => setShowTournaments(gameType === "TOURNAMENT"), [gameType]);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data: sports } = useSports();
  const { data: gamesData, isLoading } = useGames({ sportId: selectedSportId, gameType: showTournaments ? "TOURNAMENT" : "REGULAR" });

  const games = useMemo(() => {
    const q = debouncedSearch.toLowerCase();
    let list = gamesData ?? [];
    if (q) {
      list = list.filter((g) =>
        [g.title, g.game_code, g.sports?.name, g.venues?.name, g.venues?.city, g.venues?.address, g.custom_venue_name].some((v) => !!v && v.toLowerCase().includes(q))
      );
    }
    if (locationTags.length > 0) list = list.filter((g) => matchesLocationQuery([g.venues?.name, g.venues?.city, g.venues?.address, g.custom_venue_name], locationTags));
    if (listFilter === "mine") {
      list = list.filter(
        (g) =>
          g.creator_id === userId ||
          (!!userId && (g.co_host_ids ?? []).includes(userId)) ||
          g.game_players.some((p) => p.user_id === userId && p.status === "JOINED") ||
          g.tournament_teams.some((t) => t.tournament_team_members.some((m) => m.user_id === userId && m.status === "JOINED"))
      );
    } else if (listFilter === "upcoming") {
      list = list.filter((g) => gameLifecycle(g) === "upcoming");
    } else if (listFilter === "live") {
      list = list.filter((g) => gameLifecycle(g) === "live");
    } else if (listFilter === "completed") {
      list = list.filter((g) => isGameCompleted(g));
    }
    if (timeRange) list = list.filter((g) => (g.end_date ?? g.game_date) >= timeRange.start && g.game_date <= timeRange.end);
    list = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
    if (distanceKmFilter != null && myCoords) {
      list = list.filter((g) => {
        const lat = g.venues?.latitude;
        const lng = g.venues?.longitude;
        return lat != null && lng != null && distanceKm(myCoords.latitude, myCoords.longitude, lat, lng) <= distanceKmFilter;
      });
    }
    // Nearest first (same rule as Home); newest first where distance is unknown.
    return sortNearestFirst(list, myCoords, (g) => ({ lat: g.venues?.latitude ?? g.custom_venue_lat, lng: g.venues?.longitude ?? g.custom_venue_lng }));
  }, [gamesData, debouncedSearch, locationTags, listFilter, userId, timeRange, distanceKmFilter, myCoords]);
  // Cards appear 10 at a time as the list is scrolled.
  const listPage = useIncrementalList(games);
  const { data: entryFees } = useEntryFees(games.map((g) => g.id));
  const gameActions = useGameCardActions();

  const isTournamentList = showTournaments;
  const noun = isTournamentList ? "tournaments" : "games";
  const hasFilters = !!debouncedSearch || locationTags.length > 0 || listFilter !== "all" || !!timeRange;
  const createLink = () => navigate(paths.createGame(gameType ? { gameType } : undefined));

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <PlainHeader
        wide
        crumbs={[{ label: "Home", to: "/" }]}
        title={gameType === "TOURNAMENT" ? "Tournaments" : "Games"}
        subtitle={isTournamentList ? "Find and join tournaments nearby" : "Find and join games nearby"}
        backFallback={paths.home}
        right={<BannerCreateButton onClick={createLink} />}
      >
        <BannerSearch
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder={isTournamentList ? "Search tournaments..." : "Search games, tournaments..."}
          aria-label="Search games"
        />

        {/* Status row: All / Upcoming / Live / Completed / My Games. */}
        <BannerPillRow className="mt-3.5">
          {(
            [
              ["all", "All"],
              ["upcoming", "Upcoming"],
              ["live", "Live"],
              ["completed", "Completed"],
              ["mine", isTournamentList ? "My Tournaments" : "My Games"],
            ] as const
          ).map(([key, label]) => {
            const active = listFilter === key;
            return <FilterPill key={key} label={label} active={active} onPress={() => setListFilter(active && key !== "all" ? "all" : key)} />;
          })}
        </BannerPillRow>

        {/* Filter row: Location / Sports / Distance / Date. */}
        <BannerPillRow className="mt-2.5">
          <FilterPill
            icon="location-outline"
            label={locationTags.length === 0 ? "Location" : locationTags.length === 1 ? locationTags[0] : `${locationTags.length} locations`}
            active={locationTags.length > 0}
            onPress={() => setSheet("location")}
          />
          <FilterPill label="Sports" trailingIcon="chevron-down" active={!!selectedSportId} onPress={() => setSheet("sport")} />
          <FilterPill
            label={distanceKmFilter != null ? `${distanceKmFilter} km` : "Distance"}
            trailingIcon="chevron-down"
            active={distanceKmFilter != null}
            onPress={() => {
              if (locationStatus !== "granted") requestLocation();
              setSheet("distance");
            }}
          />
          <FilterPill
            icon="calendar-outline"
            label={timeRange ? (timeRange.start === timeRange.end ? formatShortDate(timeRange.start) : `${formatShortDate(timeRange.start)} - ${formatShortDate(timeRange.end)}`) : "Date"}
            active={!!timeRange}
            onPress={() => setSheet("date")}
          />
          {timeRange && (
            <button type="button" aria-label="Clear date filter" onClick={() => setTimeRange(null)} className="-ml-1 shrink-0">
              <Ionicon name="close-circle" size={18} color="#FF7A45" />
            </button>
          )}
        </BannerPillRow>
      </PlainHeader>

      <div className="px-3.5 pt-4 sm:px-6 lg:px-0">
        {isLoading ? (
          <div className="pt-1">
            <SkeletonCardRows />
          </div>
        ) : games.length === 0 ? (
          hasFilters ? (
            <div className="mt-16 flex flex-col items-center gap-3 text-center">
              <Ionicon name="search-outline" size={48} color={colors.border} />
              <p className="text-base font-semibold text-ink">No {noun} found</p>
              <p className="px-8 text-sm text-muted">
                {debouncedSearch && locationTags.length > 0
                  ? `No ${noun} match "${debouncedSearch}" near "${locationTags.join(", ")}".`
                  : locationTags.length > 0
                    ? `No ${noun} found near "${locationTags.join(", ")}".`
                    : debouncedSearch
                      ? `No ${noun} match "${debouncedSearch}". Try a different name or ${isTournamentList ? "tournament" : "game"} ID.`
                      : `You haven't created any ${noun} yet.`}
              </p>
            </div>
          ) : (
            <div className="mt-16 flex flex-col items-center gap-3 text-center">
              <Ionicon name="tennisball-outline" size={48} color={colors.border} />
              <p className="text-base font-semibold text-ink">No {noun} yet</p>
              <p className="px-8 text-sm text-muted">Be the first to create a {isTournamentList ? "tournament" : "game"} and invite players to join!</p>
              <button type="button" onClick={createLink} className="press mt-2 rounded-btn bg-brand px-6 py-3 text-[17px] font-extrabold text-obsidian shadow-cta">
                Create a {isTournamentList ? "Tournament" : "Game"}
              </button>
            </div>
          )
        ) : (
          <div className="grid gap-2.5 pb-5 pt-1 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
            {listPage.visible.map((g, i) => (
              <GameListingCard
                key={g.id}
                game={g}
                index={i}
                fee={entryFees?.get(g.id)}
                currentUserId={userId}
                onPress={() => navigate(g.number_of_teams != null ? paths.tournamentMatches(g.id) : paths.game(g.id))}
                onPlusPress={() => navigate(g.number_of_teams != null ? `${paths.tournamentMatches(g.id)}?tab=join` : paths.game(g.id))}
                onJoinPress={() => gameActions.join(g)}
                onTeamJoinPress={() => gameActions.teamJoin(g)}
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
      <SelectSportSheet open={sheet === "sport"} onClose={() => setSheet(null)} sports={sports ?? []} selectedSportId={selectedSportId} onApply={(id) => (setSport(id), setSheet(null))} />
      <DateRangeSheet
        open={sheet === "date"}
        initialSelection={timeRange}
        onClose={() => setSheet(null)}
        onSave={(sel) => (setTimeRange(sel), setSheet(null))}
        onClear={() => (setTimeRange(null), setSheet(null))}
      />

      {gameActions.modal}
    </div>
  );
}
