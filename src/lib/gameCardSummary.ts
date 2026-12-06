import type { GameListItem } from "./api/games";

// Shared by the Home and Games/Tournaments list cards so both read the same.

function formatClock(t: string): string {
  return new Date(`2000-01-01T${t}`).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
}

// "9:00 am - 11:00 am" (just the start time when there's no end time).
export function formatCardTimeRange(startTime: string, endTime: string | null | undefined): string {
  return endTime ? `${formatClock(startTime)} - ${formatClock(endTime)}` : formatClock(startTime);
}

// A tournament running over several days: "25 Nov - 28 Nov". Null for a
// single-day event, so callers keep their usual day label.
export function formatCardDateRange(gameDate: string, endDate: string | null | undefined): string | null {
  if (!endDate || endDate === gameDate) return null;
  const fmt = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };
  return `${fmt(gameDate)} - ${fmt(endDate)}`;
}

export type TeamFill = { id: string; name: string; joined: number; size: number };

// Each team's joined players out of its team size, in team order (Team A, B…).
export function teamFills(game: GameListItem): TeamFill[] {
  const size = game.players_per_team ?? 0;
  return [...(game.tournament_teams ?? [])]
    .filter((t) => t.status !== "REJECTED")
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((t) => ({
      id: t.id,
      name: t.name,
      joined: (t.tournament_team_members ?? []).filter((m) => m.status === "JOINED" && !m.deleted_at).length,
      size,
    }));
}

// Teams that have secured their place (host-approved), out of the total.
export function tournamentTeamCounts(game: GameListItem): { joined: number; total: number } {
  return {
    joined: (game.tournament_teams ?? []).filter((t) => t.status === "APPROVED").length,
    total: game.number_of_teams ?? 0,
  };
}
