import { isCricketFamily } from "@app/lib/api/sports";
import type { SquadListItem } from "@app/lib/api/squads";

// The scorecard sports, matched against a team's own sport (as in the app).
export type MatchSport = "cricket" | "football" | "badminton" | "padel" | "tennis" | "pickleball" | "table tennis";

const PLAIN_SPORTS = ["football", "badminton", "padel", "tennis", "pickleball", "table tennis"] as const;

export function matchSportOf(sportName: string | null | undefined): MatchSport | undefined {
  if (isCricketFamily(sportName ?? null)) return "cricket";
  return PLAIN_SPORTS.find((s) => s === (sportName ?? "").trim().toLowerCase());
}

export function squadMatchesSport(squad: SquadListItem, sport: MatchSport | undefined): boolean {
  if (!sport) return true;
  const name = squad.sports?.name ?? null;
  if (!name) return false;
  return sport === "cricket" ? isCricketFamily(name) : name.trim().toLowerCase() === sport;
}
