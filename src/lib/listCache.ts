import type { QueryClient } from "@tanstack/react-query";
import type { GameListItem } from "./api/games";
import type { SquadListItem } from "./api/squads";
import type { VenueListItem } from "./api/venues";

// Instant lists from what's already loaded.
//
// Home loads the full (all-sports) games / squads / venues lists once. Every
// filtered version of those lists — Home's own sport filter, and the
// "See all" pages (Games, Tournaments, Teams, Clubs, Training camps, Venues
// for one sport) — is just a subset of them, so it can be shown straight away
// from that cache while the real, server-filtered list loads behind it.
// The server result always replaces this once it arrives.

export function filterGamesLocally(
  games: GameListItem[],
  filters: { sportId?: string; gameType?: string }
): GameListItem[] {
  return games.filter(
    (g) => (!filters.sportId || g.sport_id === filters.sportId) && (!filters.gameType || g.game_type === filters.gameType)
  );
}

export function filterSquadsLocally(
  squads: SquadListItem[],
  filters: { sportId?: string; groupType?: string }
): SquadListItem[] {
  return squads.filter(
    (s) => (!filters.sportId || s.sport_id === filters.sportId) && (!filters.groupType || s.group_type === filters.groupType)
  );
}

// Same result as the server's sport filter: only venues with a court for
// that sport, each showing only that sport's courts.
export function filterVenuesLocally(venues: VenueListItem[], sportId?: string): VenueListItem[] {
  if (!sportId) return venues;
  const out: VenueListItem[] = [];
  for (const v of venues) {
    const courts = v.court.filter((c) => c.sports_id === sportId);
    if (courts.length > 0) out.push({ ...v, court: courts });
  }
  return out;
}

// The all-sports list Home keeps in the cache (query key [base, {}]).
function cachedFullList<T>(qc: QueryClient, base: string): T[] | undefined {
  return qc.getQueryData<T[]>([base, {}]);
}

export function gamesPlaceholder(
  qc: QueryClient,
  filters: { sportId?: string; search?: string; gameType?: string }
): GameListItem[] | undefined {
  if (filters.search) return undefined;
  const all = cachedFullList<GameListItem>(qc, "games");
  return all ? filterGamesLocally(all, filters) : undefined;
}

export function squadsPlaceholder(
  qc: QueryClient,
  filters: { sportId?: string; search?: string; groupType?: string }
): SquadListItem[] | undefined {
  if (filters.search) return undefined;
  const all = cachedFullList<SquadListItem>(qc, "squads");
  return all ? filterSquadsLocally(all, filters) : undefined;
}

export function venuesPlaceholder(
  qc: QueryClient,
  filters: { sportId?: string; search?: string; locations?: string[] }
): VenueListItem[] | undefined {
  if (filters.search || (filters.locations && filters.locations.length > 0)) return undefined;
  const all = cachedFullList<VenueListItem>(qc, "venues");
  return all ? filterVenuesLocally(all, filters.sportId) : undefined;
}
