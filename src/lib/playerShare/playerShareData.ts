import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "../supabase";
import type { PlayerPublicProfile, PlayerSportBreakdownEntry } from "../api/players";
import { fetchPlayerTeamSquads } from "../api/squads";
import {
  classifySportKind,
  fetchPlayerGenericFigures,
  aggregateGeneric,
  genericYearlyOverview,
  type GenericSport,
} from "../genericSportStats";
import {
  fetchPlayerCricketMatches,
  computePlayerFigures,
  statisticsByFormat,
  FORMAT_LABEL,
} from "../playerCricketStats";
import { fetchImportedCricketStats, mergeStatisticsByFormat } from "../importedCricketStats";
import { selectImportedStats } from "../../hooks/useImportedCricketStats";
import { buildPlayerShareUrl } from "./playerLinks";

// Everything the shareable player card shows. Built ONLY from the player's
// real data — the same queries (and the same React Query cache entries) the
// Player Profile tabs use — so the card can never show numbers the profile
// doesn't. A section with nothing to show is left out rather than filled
// with zeros, and a sport only ever shows its own kind of stats (cricket
// batting/bowling/fielding, football goals/assists, racquet sports
// wins/win %), never another sport's.

export type ShareStatTile = { label: string; value: string };
export type ShareStatTable = { title: string; columns: string[]; rows: { label: string; values: string[] }[] };

export type PlayerShareCardData = {
  userId: string;
  name: string;
  userCode: string;
  avatar: string | null;
  sportName: string | null;
  teamName: string | null;
  jerseyNumber: number | null;
  role: string | null;
  city: string | null;
  highlights: ShareStatTile[];
  tables: ShareStatTable[];
  url: string;
};

const SPORT_LABEL: Record<GenericSport, string> = {
  football: "Football",
  padel: "Padel",
  badminton: "Badminton",
  pickleball: "Pickleball",
  table_tennis: "Table Tennis",
  tennis: "Tennis",
};

const fmt1 = (n: number) => (Number.isFinite(n) && n > 0 ? n.toFixed(1).replace(/\.0$/, "") : "0");
const fmt2 = (n: number) => (Number.isFinite(n) && n > 0 ? n.toFixed(2) : "-");
const int = (n: number) => String(Math.round(n || 0));

// The player's main sport: the one the profile is filtered to, otherwise
// the sport they've played the most.
export function primarySportOf(
  filterSportId: string | null | undefined,
  filterSportName: string | null | undefined,
  breakdown: PlayerSportBreakdownEntry[] | undefined
): { sportId: string | null; sportName: string | null } {
  if (filterSportId && filterSportName) return { sportId: filterSportId, sportName: filterSportName };
  const top = [...(breakdown ?? [])].filter((b) => b.count > 0).sort((a, b) => b.count - a.count)[0];
  return top ? { sportId: top.sportId, sportName: top.sportName } : { sportId: null, sportName: null };
}

export async function fetchProfileVisibility(userId: string): Promise<"public" | "private"> {
  const { data, error } = await supabase.from("profiles").select("visibility").eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as { visibility?: string | null } | null)?.visibility === "private" ? "private" : "public";
}

async function buildCricket(qc: QueryClient, userId: string, fullName: string, sportId: string | null) {
  const [matches, importedRows] = await Promise.all([
    qc.fetchQuery({
      queryKey: ["playerCricketMatches", fullName, sportId ?? null],
      queryFn: () => fetchPlayerCricketMatches(fullName, sportId),
      staleTime: 60_000,
    }),
    qc.fetchQuery({ queryKey: ["importedCricketStats", userId], queryFn: () => fetchImportedCricketStats(userId), staleTime: 60_000 }),
  ]);
  const imported = selectImportedStats(importedRows, sportId);
  const stats = mergeStatisticsByFormat(statisticsByFormat(computePlayerFigures(matches, fullName)), imported);

  let totalMatches = 0;
  let totalRuns = 0;
  let totalWickets = 0;
  const batting: ShareStatTable = { title: "Batting Summary", columns: ["M", "Inn", "Runs", "Avg", "SR", "HS"], rows: [] };
  const bowling: ShareStatTable = { title: "Bowling Summary", columns: ["Inn", "Wkts", "Econ", "Avg", "Best"], rows: [] };
  const fielding: ShareStatTable = { title: "Fielding Summary", columns: ["Catches", "Stumpings", "Run Outs"], rows: [] };
  for (const f of stats.formats) {
    const label = FORMAT_LABEL[f];
    const m = stats.matches[f];
    const bat = stats.batting[f];
    const bowl = stats.bowling[f];
    const fld = stats.fielding[f];
    totalMatches += m;
    totalRuns += bat.runs;
    totalWickets += bowl.wickets;
    if (bat.innings > 0) {
      batting.rows.push({
        label,
        values: [int(m), int(bat.innings), int(bat.runs), fmt2(bat.average), fmt2(bat.strikeRate), `${bat.highScore}${bat.highScoreNotOut ? "*" : ""}`],
      });
    }
    if (bowl.innings > 0) {
      bowling.rows.push({
        label,
        values: [int(bowl.innings), int(bowl.wickets), fmt2(bowl.economy), fmt2(bowl.average), bowl.wickets > 0 ? `${bowl.bestWickets}/${bowl.bestRuns}` : "-"],
      });
    }
    if (fld.catches + fld.stumpings + fld.runouts > 0) {
      fielding.rows.push({ label, values: [int(fld.catches), int(fld.stumpings), int(fld.runouts)] });
    }
  }
  return {
    highlights: [
      { label: "Matches", value: int(totalMatches) },
      { label: "Runs", value: int(totalRuns) },
      { label: "Wickets", value: int(totalWickets) },
    ],
    tables: [batting, bowling, fielding].filter((t) => t.rows.length > 0),
    role: imported?.profile?.role?.trim() || null,
  };
}

async function buildGeneric(qc: QueryClient, sport: GenericSport, fullName: string) {
  const figures = await qc.fetchQuery({
    queryKey: ["playerGenericFigures", sport, fullName],
    queryFn: () => fetchPlayerGenericFigures(sport, fullName),
    staleTime: 60_000,
  });
  const t = aggregateGeneric(figures);
  const isFootball = sport === "football";
  const highlights: ShareStatTile[] = isFootball
    ? [
        { label: "Matches", value: int(t.matches) },
        { label: "Goals", value: int(t.goals) },
        { label: "Assists", value: int(t.assists) },
      ]
    : [
        { label: "Matches", value: int(t.matches) },
        { label: "Wins", value: int(t.wins) },
        { label: "Win %", value: `${fmt1(t.winPercent)}%` },
      ];
  const tables: ShareStatTable[] = [];
  if (t.matches > 0) {
    const { thisYear, lastYear } = genericYearlyOverview(figures);
    const columns = isFootball ? ["M", "W", "D", "L", "Goals", "Ast"] : ["M", "W", "L", "Win %"];
    const row = (label: string, r: typeof t) =>
      isFootball
        ? { label, values: [int(r.matches), int(r.wins), int(r.draws), int(r.losses), int(r.goals), int(r.assists)] }
        : { label, values: [int(r.matches), int(r.wins), int(r.losses), `${fmt1(r.winPercent)}%`] };
    const rows = [row("Career", t)];
    if (thisYear.matches > 0) rows.push(row(String(new Date().getFullYear()), thisYear));
    if (lastYear.matches > 0) rows.push(row(String(new Date().getFullYear() - 1), lastYear));
    tables.push({ title: "Match Record", columns, rows });
  }
  return { highlights, tables };
}

// A sport without its own scorecard module (or no sport played yet): the
// player's general activity — the numbers the Player Profile tab shows.
function buildGeneral(player: PlayerPublicProfile, breakdown: PlayerSportBreakdownEntry[] | undefined) {
  const highlights: ShareStatTile[] = [
    { label: "Games", value: int(player.gamesPlayedTotal) },
    { label: "Matches Won", value: int(player.matchesWonTotal) },
    { label: "Hours", value: int(player.hoursPlayedTotal) },
  ];
  const sports = [...(breakdown ?? [])].filter((b) => b.count > 0).sort((a, b) => b.count - a.count).slice(0, 5);
  const tables: ShareStatTable[] = sports.length
    ? [{ title: "Sports Played", columns: ["Games"], rows: sports.map((s) => ({ label: s.sportName, values: [int(s.count)] })) }]
    : [];
  return { highlights, tables };
}

export async function buildPlayerShareCardData(params: {
  queryClient: QueryClient;
  userId: string;
  player: PlayerPublicProfile;
  sportId: string | null;
  sportName: string | null;
  breakdown: PlayerSportBreakdownEntry[] | undefined;
}): Promise<PlayerShareCardData> {
  const { queryClient: qc, userId, player, sportId, sportName, breakdown } = params;
  if (!player.userCode) throw new Error("This player has no player ID yet.");
  const fullName = player.fullName?.trim() || "HitLit Player";
  const kind = sportName ? classifySportKind(sportName) : null;

  const teamsPromise = qc
    .fetchQuery({
      queryKey: ["playerTeamSquads", userId, sportId ?? null],
      queryFn: () => fetchPlayerTeamSquads(userId, sportId),
      staleTime: 30_000,
    })
    .catch(() => []);

  let section: { highlights: ShareStatTile[]; tables: ShareStatTable[]; role?: string | null };
  if (kind && player.fullName) {
    section = kind === "cricket" ? await buildCricket(qc, userId, player.fullName, sportId) : await buildGeneric(qc, kind, player.fullName);
  } else section = buildGeneral(player, breakdown);

  const teams = await teamsPromise;
  return {
    userId,
    name: fullName,
    userCode: player.userCode,
    avatar: player.avatar,
    sportName: sportName ?? (kind && kind !== "cricket" ? SPORT_LABEL[kind] : null),
    teamName: teams[0]?.name ?? null,
    jerseyNumber: player.jerseyNumber,
    role: section.role ?? null,
    city: player.city,
    highlights: section.highlights,
    tables: section.tables,
    url: buildPlayerShareUrl(player.fullName, player.userCode),
  };
}
