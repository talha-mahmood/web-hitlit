// Career team stats a superadmin imports from an Excel sheet (Super Admin →
// Import Team), stored per (team, Hard Ball / Tape Ball) in
// squad_imported_cricket_stats. Same idea as importedCricketStats.ts for
// players.
//
// The sheet is a "Statistic | Value" list in four groups — Team Results,
// Team Score, Toss, Result Insights — e.g.
//   Matches 92 · Won 64 · Win % 69.6% · Lost 28 · Tie 0 · Draw 0 · NR 0
//   Scored - High 437 · Scored - Low 83 · Conceded - High 313 · Conceded - Low 82
//   Toss Won 41 · Bat First 29 · Bowl First 12
//   Bat First - Matches 54 · Bat First - Won 41 · Bat First - Win % 75.9%
//   Bowl First - Matches 38 · Bowl First - Won 23 · Bowl First - Win % 60.5%
//
// The numbers are merged into the team's own computed numbers on the
// Statistics → TEAM → Overview tab only.
import { supabase } from "./supabase";
import type { Json } from "../types/database.types";
import type { SquadTeamStats } from "./squadCricketStats";

export type ImportedTeamStats = {
  matches: number;
  won: number;
  winPercent: number;
  lost: number;
  tied: number;
  draw: number;
  noResult: number;
  highScore: number;
  lowScore: number;
  highConceded: number;
  lowConceded: number;
  tossWon: number;
  tossBatFirst: number;
  tossBowlFirst: number;
  batFirstMatches: number;
  batFirstWon: number;
  batFirstWinPercent: number;
  bowlFirstMatches: number;
  bowlFirstWon: number;
  bowlFirstWinPercent: number;
};

export type ImportedTeamStatKey = keyof ImportedTeamStats;

// Every field, in the sheet's own order and wording — also drives the
// preview on the import screen.
export const TEAM_STAT_FIELDS: { key: ImportedTeamStatKey; label: string; group: string; percent?: boolean }[] = [
  { key: "matches", label: "Matches", group: "Team Results" },
  { key: "won", label: "Won", group: "Team Results" },
  { key: "winPercent", label: "Win %", group: "Team Results", percent: true },
  { key: "lost", label: "Lost", group: "Team Results" },
  { key: "tied", label: "Tie", group: "Team Results" },
  { key: "draw", label: "Draw", group: "Team Results" },
  { key: "noResult", label: "NR", group: "Team Results" },
  { key: "highScore", label: "Scored - High", group: "Team Score" },
  { key: "lowScore", label: "Scored - Low", group: "Team Score" },
  { key: "highConceded", label: "Conceded - High", group: "Team Score" },
  { key: "lowConceded", label: "Conceded - Low", group: "Team Score" },
  { key: "tossWon", label: "Toss Won", group: "Toss" },
  { key: "tossBatFirst", label: "Bat First", group: "Toss" },
  { key: "tossBowlFirst", label: "Bowl First", group: "Toss" },
  { key: "batFirstMatches", label: "Bat First - Matches", group: "Result Insights" },
  { key: "batFirstWon", label: "Bat First - Won", group: "Result Insights" },
  { key: "batFirstWinPercent", label: "Bat First - Win %", group: "Result Insights", percent: true },
  { key: "bowlFirstMatches", label: "Bowl First - Matches", group: "Result Insights" },
  { key: "bowlFirstWon", label: "Bowl First - Won", group: "Result Insights" },
  { key: "bowlFirstWinPercent", label: "Bowl First - Win %", group: "Result Insights", percent: true },
];

export const TEAM_STAT_GROUPS = ["Team Results", "Team Score", "Toss", "Result Insights"] as const;

export function emptyImportedTeamStats(): ImportedTeamStats {
  return {
    matches: 0, won: 0, winPercent: 0, lost: 0, tied: 0, draw: 0, noResult: 0,
    highScore: 0, lowScore: 0, highConceded: 0, lowConceded: 0,
    tossWon: 0, tossBatFirst: 0, tossBowlFirst: 0,
    batFirstMatches: 0, batFirstWon: 0, batFirstWinPercent: 0,
    bowlFirstMatches: 0, bowlFirstWon: 0, bowlFirstWinPercent: 0,
  };
}

// ---------------------------------------------------------------------------
// Excel parsing
// ---------------------------------------------------------------------------

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).replace(/\s+/g, " ").trim();
}

// "Bat First - Win %" → "bat first win%", "Scored – High:" → "scored high"
function normLabel(v: unknown): string {
  return cellText(v)
    .toLowerCase()
    .replace(/[-–—:_/]/g, " ")
    .replace(/\(\s*%\s*\)/g, "%")
    .replace(/\s*%/g, "%")
    .replace(/[.]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const m = cellText(v).replace(/,/g, "").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

const ALIASES: Record<ImportedTeamStatKey, string[]> = {
  matches: ["matches", "match", "mat", "total matches", "played"],
  won: ["won", "wins", "win"],
  winPercent: ["win%", "win percentage", "win percent", "winning%"],
  lost: ["lost", "loss", "losses"],
  tied: ["tie", "tied", "ties"],
  draw: ["draw", "drawn", "draws"],
  noResult: ["nr", "no result", "no results"],
  highScore: ["scored high", "scored highest", "highest scored", "highest score", "high score"],
  lowScore: ["scored low", "scored lowest", "lowest scored", "lowest score", "low score"],
  highConceded: ["conceded high", "conceded highest", "highest conceded"],
  lowConceded: ["conceded low", "conceded lowest", "lowest conceded"],
  tossWon: ["toss won", "tosses won", "toss wins"],
  tossBatFirst: ["bat first", "batted first", "toss bat first", "elected to bat"],
  tossBowlFirst: ["bowl first", "bowled first", "toss bowl first", "elected to bowl"],
  batFirstMatches: ["bat first matches", "batting first matches", "batted first matches"],
  batFirstWon: ["bat first won", "batting first won", "batted first won", "bat first wins"],
  batFirstWinPercent: ["bat first win%", "batting first win%", "batted first win%"],
  bowlFirstMatches: ["bowl first matches", "bowling first matches", "bowled first matches"],
  bowlFirstWon: ["bowl first won", "bowling first won", "bowled first won", "bowl first wins"],
  bowlFirstWinPercent: ["bowl first win%", "bowling first win%", "bowled first win%"],
};

const LABEL_TO_KEY = new Map<string, ImportedTeamStatKey>();
for (const [key, aliases] of Object.entries(ALIASES) as [ImportedTeamStatKey, string[]][]) {
  for (const a of aliases) LABEL_TO_KEY.set(a, key);
}

export type TeamParseResult = { stats: ImportedTeamStats; found: ImportedTeamStatKey[]; teamName?: string };

// `rows` are every row of every sheet (2-D array of cells). Each stat is a
// label cell followed (in the same row) by its value; header rows
// ("Statistic | Value") and group titles have no value and are skipped.
export function parseTeamStatsRows(rows: unknown[][]): TeamParseResult {
  const stats = emptyImportedTeamStats();
  const found = new Set<ImportedTeamStatKey>();
  let teamName: string | undefined;

  for (const row of rows) {
    const cells = row ?? [];
    for (let i = 0; i < cells.length; i++) {
      const label = normLabel(cells[i]);
      if (!label) continue;
      if (!teamName && (label === "team" || label === "team name")) {
        const v = cells.slice(i + 1).find((c) => cellText(c) !== "");
        if (v !== undefined) teamName = cellText(v);
        continue;
      }
      const key = LABEL_TO_KEY.get(label);
      if (!key || found.has(key)) continue;
      const valueCell = cells.slice(i + 1).find((c) => cellText(c) !== "");
      const value = num(valueCell);
      if (value === null) continue;
      stats[key] = value;
      found.add(key);
      break; // one stat per row
    }
  }

  // Fill in a missing win % from the counts, so the preview never shows 0%
  // for a sheet that only had Matches / Won.
  if (!found.has("winPercent") && stats.matches > 0) stats.winPercent = round1((stats.won / stats.matches) * 100);
  if (!found.has("batFirstWinPercent") && stats.batFirstMatches > 0)
    stats.batFirstWinPercent = round1((stats.batFirstWon / stats.batFirstMatches) * 100);
  if (!found.has("bowlFirstWinPercent") && stats.bowlFirstMatches > 0)
    stats.bowlFirstWinPercent = round1((stats.bowlFirstWon / stats.bowlFirstMatches) * 100);

  return { stats, found: Array.from(found), teamName };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ---------------------------------------------------------------------------
// Merging into the team's own computed numbers
// ---------------------------------------------------------------------------

export type MergedTeamOverview = SquadTeamStats & { draw: number };

export type SideRecord = { matches: number; won: number };

// With no scored matches of its own, the team shows the sheet's numbers
// exactly. Otherwise counts are added together, highs/lows compared, and
// the percentages worked out again from the combined counts.
export function mergeTeamOverview(
  app: SquadTeamStats,
  appBatFirst: SideRecord,
  appBowlFirst: SideRecord,
  imported: ImportedTeamStats | null | undefined
): MergedTeamOverview {
  if (!imported) return { ...app, draw: 0 };
  if (app.matches === 0) {
    return {
      matches: imported.matches,
      won: imported.won,
      lost: imported.lost,
      tied: imported.tied,
      noResult: imported.noResult,
      winPercent: imported.winPercent,
      highScore: imported.highScore,
      lowScore: imported.lowScore,
      highConceded: imported.highConceded,
      lowConceded: imported.lowConceded,
      tossWonCount: imported.tossWon,
      battedFirstCount: imported.tossBatFirst,
      bowledFirstCount: imported.tossBowlFirst,
      batFirstWinPercent: imported.batFirstWinPercent,
      bowlFirstWinPercent: imported.bowlFirstWinPercent,
      draw: imported.draw,
    };
  }
  const matches = app.matches + imported.matches;
  const won = app.won + imported.won;
  const batFirstMatches = appBatFirst.matches + imported.batFirstMatches;
  const batFirstWon = appBatFirst.won + imported.batFirstWon;
  const bowlFirstMatches = appBowlFirst.matches + imported.bowlFirstMatches;
  const bowlFirstWon = appBowlFirst.won + imported.bowlFirstWon;
  const minPositive = (a: number, b: number) => (a > 0 && b > 0 ? Math.min(a, b) : Math.max(a, b));
  return {
    matches,
    won,
    lost: app.lost + imported.lost,
    tied: app.tied + imported.tied,
    noResult: app.noResult + imported.noResult,
    winPercent: matches > 0 ? (won / matches) * 100 : 0,
    highScore: Math.max(app.highScore, imported.highScore),
    lowScore: minPositive(app.lowScore, imported.lowScore),
    highConceded: Math.max(app.highConceded, imported.highConceded),
    lowConceded: minPositive(app.lowConceded, imported.lowConceded),
    tossWonCount: app.tossWonCount + imported.tossWon,
    battedFirstCount: app.battedFirstCount + imported.tossBatFirst,
    bowledFirstCount: app.bowledFirstCount + imported.tossBowlFirst,
    batFirstWinPercent: batFirstMatches > 0 ? (batFirstWon / batFirstMatches) * 100 : 0,
    bowlFirstWinPercent: bowlFirstMatches > 0 ? (bowlFirstWon / bowlFirstMatches) * 100 : 0,
    draw: imported.draw,
  };
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

export type ImportedTeamStatsRow = {
  id: string;
  squad_id: string;
  sport_id: string;
  stats: ImportedTeamStats;
  source_file_name: string | null;
  updated_at: string;
};

export async function fetchImportedTeamStats(squadId: string): Promise<ImportedTeamStatsRow[]> {
  const { data, error } = await supabase
    .from("squad_imported_cricket_stats")
    .select("id, squad_id, sport_id, stats, source_file_name, updated_at")
    .eq("squad_id", squadId);
  if (error) {
    // Table not created yet on this database — behave as "nothing imported".
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    throw new Error(error.message);
  }
  return (data ?? []).map((r) => ({
    ...(r as unknown as ImportedTeamStatsRow),
    // Older/partial rows still read as a full set of numbers.
    stats: { ...emptyImportedTeamStats(), ...((r.stats ?? {}) as Partial<ImportedTeamStats>) },
  }));
}

export async function saveImportedTeamStats(params: {
  squadId: string;
  sportId: string;
  stats: ImportedTeamStats;
  sourceFileName: string | null;
  importedBy: string | null;
}): Promise<void> {
  const { error } = await supabase.from("squad_imported_cricket_stats").upsert(
    {
      squad_id: params.squadId,
      sport_id: params.sportId,
      stats: params.stats as unknown as Json,
      source_file_name: params.sourceFileName,
      imported_by: params.importedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "squad_id,sport_id" }
  );
  if (error) throw new Error(error.message);
}

export type ImportTargetTeam = {
  id: string;
  name: string;
  squad_code: string;
  icon_url: string | null;
  sport_id: string | null;
  sports: { name: string } | null;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Accepts the team's Team ID (as shown on its Home tab) or its full id.
export async function lookupTeamForImport(input: string): Promise<ImportTargetTeam | null> {
  const term = input.trim().replace(/^#\s*/, "");
  if (!term) return null;
  const query = supabase
    .from("squads")
    .select("id, name, squad_code, icon_url, sport_id, sports(name)")
    .eq("group_type", "team")
    .is("deleted_at", null);
  const { data, error } = UUID_RE.test(term)
    ? await query.eq("id", term).maybeSingle()
    : await query.eq("squad_code", term.toUpperCase()).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as unknown as ImportTargetTeam | null) ?? null;
}
