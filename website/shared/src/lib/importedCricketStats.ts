// Career cricket stats a superadmin imports from an Excel sheet (Super Admin
// → Import Profile), stored per (player, Hard Ball / Tape Ball) in
// player_imported_cricket_stats.
//
// The app's own numbers (playerCricketStats.ts) are computed from real
// scored matches. Imported numbers have no matches behind them, so they are
// merged in at the TOTALS level only: Player Profile (games played, sports
// played), Player Overview (bat/bowl/field panels) and Statistics (the
// per-format BAT/BOWL/FIELD tables). Matches, Tournaments, Insights,
// Recent Form, etc. are left untouched.
import * as XLSX from "xlsx";
import { supabase } from "./supabase";
import type { Json } from "../types/database.types";
import type { BattingTotals, BowlingTotals, FieldingTotals, CricketFormat, statisticsByFormat } from "./playerCricketStats";

export type ImportedBatting = {
  matches: number;
  innings: number;
  runs: number;
  balls: number;
  highScore: number;
  average: number;
  strikeRate: number;
  hundreds: number;
  fifties: number;
  thirties: number;
  sixes: number;
  fours: number;
};

export type ImportedBowling = {
  matches: number;
  innings: number;
  balls: number;
  runs: number;
  maidens: number;
  wickets: number;
  average: number;
  economy: number;
  bestWickets: number;
  bestRuns: number;
  hasBest: boolean;
  threeWickets: number;
  fiveWickets: number;
};

export type ImportedFielding = { catches: number; stumpings: number; runouts: number };

export type ImportedFormatStats = {
  batting: ImportedBatting;
  bowling: ImportedBowling;
  fielding: ImportedFielding;
};

export type ImportedProfileInfo = {
  name?: string;
  role?: string;
  matches?: number;
  runs?: number;
  wickets?: number;
};

export type ImportedCricketStats = {
  formats: Partial<Record<CricketFormat, ImportedFormatStats>>;
  profile: ImportedProfileInfo;
};

export const IMPORT_FORMATS: CricketFormat[] = ["T10", "T20", "Club", "ODI"];

const emptyBatting = (): ImportedBatting => ({
  matches: 0, innings: 0, runs: 0, balls: 0, highScore: 0, average: 0, strikeRate: 0,
  hundreds: 0, fifties: 0, thirties: 0, sixes: 0, fours: 0,
});
const emptyBowling = (): ImportedBowling => ({
  matches: 0, innings: 0, balls: 0, runs: 0, maidens: 0, wickets: 0, average: 0, economy: 0,
  bestWickets: 0, bestRuns: 0, hasBest: false, threeWickets: 0, fiveWickets: 0,
});
const emptyFielding = (): ImportedFielding => ({ catches: 0, stumpings: 0, runouts: 0 });
const emptyFormat = (): ImportedFormatStats => ({ batting: emptyBatting(), bowling: emptyBowling(), fielding: emptyFielding() });

// ---------------------------------------------------------------------------
// Excel parsing
// ---------------------------------------------------------------------------

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).replace(/\s+/g, " ").trim();
}

function norm(v: unknown): string {
  return cellText(v).toLowerCase().replace(/[.:]/g, "").trim();
}

function num(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const m = cellText(v).replace(/,/g, "").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : 0;
}

// "5-34", "5/34" → { wickets: 5, runs: 34 }
function parseBest(v: unknown): { wickets: number; runs: number } | null {
  const m = cellText(v).match(/(\d+)\s*[-/]\s*(\d+)/);
  return m ? { wickets: Number(m[1]), runs: Number(m[2]) } : null;
}

function formatFromLabel(v: unknown): CricketFormat | "Test" | null {
  const s = norm(v).replace(/\s+/g, "");
  if (s === "t10") return "T10";
  if (s === "t20" || s === "t20i") return "T20";
  if (s === "club" || s === "clubcricket") return "Club";
  if (s === "od" || s === "odi" || s === "oneday") return "ODI";
  if (s === "test" || s === "tests") return "Test";
  return null;
}

type TableKind = "batting" | "bowling" | "fielding";

const ALIASES: Record<TableKind, Record<string, string[]>> = {
  batting: {
    matches: ["mat", "mats", "match", "matches", "m"],
    innings: ["inn", "inns", "innings", "i"],
    runs: ["run", "runs", "r"],
    balls: ["ball", "balls", "bf", "b"],
    highScore: ["hs", "highest", "high score", "best"],
    average: ["avg", "ave", "average"],
    strikeRate: ["sr", "strike rate", "s/r"],
    hundreds: ["100s", "100", "hundreds"],
    fifties: ["50s", "50", "fifties"],
    thirties: ["30s", "30", "thirties"],
    sixes: ["6s", "6", "sixes"],
    fours: ["4s", "4", "fours"],
  },
  bowling: {
    matches: ["mat", "mats", "match", "matches", "m"],
    innings: ["inn", "inns", "innings", "i"],
    balls: ["ball", "balls", "b"],
    runs: ["run", "runs", "r"],
    maidens: ["mai", "maiden", "maidens", "md", "mdns"],
    wickets: ["wkt", "wkts", "wicket", "wickets", "w"],
    average: ["avg", "ave", "average"],
    economy: ["eco", "econ", "economy", "er"],
    best: ["bb", "best", "bbi", "best bowling"],
    threeWickets: ["3w", "3wkts", "3 wickets"],
    fiveWickets: ["5w", "5wkts", "5 wickets"],
  },
  fielding: {
    catches: ["cat", "catch", "catches", "ct", "c"],
    stumpings: ["stu", "st", "stump", "stumping", "stumpings"],
    runouts: ["ro", "run out", "run outs", "runout", "runouts"],
  },
};

// Decides whether a row is the header row of one of the three tables, by
// the column names it carries (not by position — the sheet may place tables
// anywhere, side by side or one under another).
function detectHeader(row: unknown[]): { kind: TableKind; cols: Record<string, number> } | null {
  const cells = row.map(norm);
  const has = (...names: string[]) => names.some((n) => cells.includes(n));
  let kind: TableKind | null = null;
  if (has("cat", "catches", "ct") && has("stu", "st", "stumpings", "ro", "runouts", "run outs")) kind = "fielding";
  else if (has("wkt", "wkts", "wickets") && has("eco", "econ", "economy", "bb", "mai", "maidens")) kind = "bowling";
  else if (has("hs", "highest", "100s", "50s") && has("run", "runs") && has("sr", "strike rate", "avg", "average")) kind = "batting";
  if (!kind) return null;
  const cols: Record<string, number> = {};
  for (const [field, aliases] of Object.entries(ALIASES[kind])) {
    const idx = cells.findIndex((c) => aliases.includes(c));
    if (idx >= 0) cols[field] = idx;
  }
  return { kind, cols };
}

function findFormatInRow(row: unknown[], beforeCol: number): CricketFormat | "Test" | null {
  // The format label sits in the first column of the table (left of every
  // stat column); scan only that region so a stray "T20" elsewhere isn't
  // mistaken for it.
  for (let i = 0; i < Math.max(1, beforeCol); i++) {
    const f = formatFromLabel(row[i]);
    if (f) return f;
  }
  return null;
}

const PROFILE_LABELS: Record<string, keyof ImportedProfileInfo> = {
  player: "name",
  name: "name",
  "player name": "name",
  role: "role",
  matches: "matches",
  runs: "runs",
  wickets: "wickets",
};

export type ParseResult = { stats: ImportedCricketStats; tablesFound: TableKind[] };

// `rows` are every row of every sheet in the workbook (2-D array of cells).
export function parseCricketStatsRows(rows: unknown[][]): ParseResult {
  const formats: Partial<Record<CricketFormat, ImportedFormatStats>> = {};
  const profile: ImportedProfileInfo = {};
  const tablesFound = new Set<TableKind>();
  const tableRowIdx = new Set<number>();

  for (let r = 0; r < rows.length; r++) {
    const header = detectHeader(rows[r] ?? []);
    if (!header) continue;
    tablesFound.add(header.kind);
    tableRowIdx.add(r);
    const firstStatCol = Math.min(...Object.values(header.cols));

    for (let d = r + 1; d < rows.length; d++) {
      const row = rows[d] ?? [];
      if (row.every((c) => cellText(c) === "")) break; // blank row ends the table
      if (detectHeader(row)) break; // next table starts
      const fmt = findFormatInRow(row, firstStatCol);
      if (!fmt) break;
      tableRowIdx.add(d);
      if (fmt === "Test") continue; // the app has no Test format
      const target = (formats[fmt] ??= emptyFormat());
      const c = header.cols;
      const at = (field: string) => (c[field] !== undefined ? row[c[field]] : undefined);

      if (header.kind === "batting") {
        target.batting = {
          matches: num(at("matches")),
          innings: num(at("innings")),
          runs: num(at("runs")),
          balls: num(at("balls")),
          highScore: num(at("highScore")),
          average: num(at("average")),
          strikeRate: num(at("strikeRate")),
          hundreds: num(at("hundreds")),
          fifties: num(at("fifties")),
          thirties: num(at("thirties")),
          sixes: num(at("sixes")),
          fours: num(at("fours")),
        };
      } else if (header.kind === "bowling") {
        const best = parseBest(at("best"));
        target.bowling = {
          matches: num(at("matches")),
          innings: num(at("innings")),
          balls: num(at("balls")),
          runs: num(at("runs")),
          maidens: num(at("maidens")),
          wickets: num(at("wickets")),
          average: num(at("average")),
          economy: num(at("economy")),
          bestWickets: best?.wickets ?? 0,
          bestRuns: best?.runs ?? 0,
          hasBest: !!best,
          threeWickets: num(at("threeWickets")),
          fiveWickets: num(at("fiveWickets")),
        };
      } else {
        target.fielding = {
          catches: num(at("catches")),
          stumpings: num(at("stumpings")),
          runouts: num(at("runouts")),
        };
      }
    }
  }

  // "Player Profile" key/value block (Player, Role, Matches, Runs, Wickets).
  for (let r = 0; r < rows.length; r++) {
    if (tableRowIdx.has(r)) continue;
    const row = rows[r] ?? [];
    for (let i = 0; i < row.length; i++) {
      const key = PROFILE_LABELS[norm(row[i])];
      if (!key || profile[key] !== undefined) continue;
      const value = row.slice(i + 1).find((v) => cellText(v) !== "");
      if (value === undefined) continue;
      if (key === "name" || key === "role") profile[key] = cellText(value);
      else profile[key] = num(value);
    }
  }

  return { stats: { formats, profile }, tablesFound: Array.from(tablesFound) };
}

// Reads an .xlsx/.xls/.csv file's bytes into rows from every sheet.
export async function readWorkbookRows(bytes: Uint8Array): Promise<unknown[][]> {
  const wb = XLSX.read(bytes, { type: "array" });
  const rows: unknown[][] = [];
  for (const name of wb.SheetNames) {
    const sheet = wb.Sheets[name];
    const sheetRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: "", blankrows: true });
    rows.push(...sheetRows, []); // blank row between sheets ends any open table
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Totals helpers
// ---------------------------------------------------------------------------

export function formatMatches(f: ImportedFormatStats | undefined): number {
  if (!f) return 0;
  return Math.max(f.batting.matches, f.bowling.matches);
}

export function importedTotals(stats: ImportedCricketStats | null | undefined) {
  let matches = 0;
  let runs = 0;
  let wickets = 0;
  for (const fmt of IMPORT_FORMATS) {
    const f = stats?.formats[fmt];
    if (!f) continue;
    matches += formatMatches(f);
    runs += f.batting.runs;
    wickets += f.bowling.wickets;
  }
  return { matches, runs, wickets };
}

// Batting outs aren't in the sheet, but they're implied by Runs / Avg.
function battingOuts(b: ImportedBatting): number {
  return b.average > 0 ? Math.round(b.runs / b.average) : 0;
}

// Collapses every format into one combined set of numbers (Overview panels).
export function combineFormats(stats: ImportedCricketStats | null | undefined): ImportedFormatStats | null {
  return combineFormatList(IMPORT_FORMATS.map((f) => stats?.formats[f]).filter((f): f is ImportedFormatStats => !!f));
}

export function combineFormatList(list: ImportedFormatStats[]): ImportedFormatStats | null {
  if (list.length === 0) return null;
  if (list.length === 1) return list[0];
  const out = emptyFormat();
  let outs = 0;
  for (const f of list) {
    const b = f.batting;
    out.batting.matches += b.matches;
    out.batting.innings += b.innings;
    out.batting.runs += b.runs;
    out.batting.balls += b.balls;
    out.batting.highScore = Math.max(out.batting.highScore, b.highScore);
    out.batting.hundreds += b.hundreds;
    out.batting.fifties += b.fifties;
    out.batting.thirties += b.thirties;
    out.batting.sixes += b.sixes;
    out.batting.fours += b.fours;
    outs += battingOuts(b);

    const w = f.bowling;
    out.bowling.matches += w.matches;
    out.bowling.innings += w.innings;
    out.bowling.balls += w.balls;
    out.bowling.runs += w.runs;
    out.bowling.maidens += w.maidens;
    out.bowling.wickets += w.wickets;
    out.bowling.threeWickets += w.threeWickets;
    out.bowling.fiveWickets += w.fiveWickets;
    if (w.hasBest && (!out.bowling.hasBest || isBetterBest(w.bestWickets, w.bestRuns, out.bowling.bestWickets, out.bowling.bestRuns))) {
      out.bowling.bestWickets = w.bestWickets;
      out.bowling.bestRuns = w.bestRuns;
      out.bowling.hasBest = true;
    }

    out.fielding.catches += f.fielding.catches;
    out.fielding.stumpings += f.fielding.stumpings;
    out.fielding.runouts += f.fielding.runouts;
  }
  out.batting.average = outs > 0 ? out.batting.runs / outs : out.batting.runs;
  out.batting.strikeRate = out.batting.balls > 0 ? (out.batting.runs / out.batting.balls) * 100 : 0;
  out.bowling.average = out.bowling.wickets > 0 ? out.bowling.runs / out.bowling.wickets : 0;
  out.bowling.economy = out.bowling.balls > 0 ? (out.bowling.runs / out.bowling.balls) * 6 : 0;
  return out;
}

function isBetterBest(w1: number, r1: number, w2: number, r2: number): boolean {
  return w1 > w2 || (w1 === w2 && r1 < r2);
}

// ---------------------------------------------------------------------------
// Merging imported numbers into the app's own computed totals
// ---------------------------------------------------------------------------

// When the app has no innings of its own for a bucket, the imported values
// are shown exactly as they were in the sheet; otherwise counts are summed
// and averages/rates recomputed from the combined counts.
export function mergeBatting(app: BattingTotals, imp: ImportedBatting | undefined): BattingTotals {
  if (!imp || (imp.innings === 0 && imp.runs === 0 && imp.matches === 0)) return app;
  const impOuts = battingOuts(imp);
  const impNotOuts = Math.max(0, imp.innings - impOuts);
  if (app.innings === 0) {
    return {
      innings: imp.innings,
      runs: imp.runs,
      notOuts: impNotOuts,
      average: imp.average,
      highScore: imp.highScore,
      highScoreNotOut: false,
      balls: imp.balls,
      strikeRate: imp.strikeRate,
      fours: imp.fours,
      sixes: imp.sixes,
      hundreds: imp.hundreds,
      fifties: imp.fifties,
      thirties: imp.thirties,
      ducks: app.ducks,
    };
  }
  const runs = app.runs + imp.runs;
  const balls = app.balls + imp.balls;
  const outs = app.innings - app.notOuts + impOuts;
  const importedHigher = imp.highScore > app.highScore;
  return {
    innings: app.innings + imp.innings,
    runs,
    notOuts: app.notOuts + impNotOuts,
    average: outs > 0 ? runs / outs : runs,
    highScore: importedHigher ? imp.highScore : app.highScore,
    highScoreNotOut: importedHigher ? false : app.highScoreNotOut,
    balls,
    strikeRate: balls > 0 ? (runs / balls) * 100 : 0,
    fours: app.fours + imp.fours,
    sixes: app.sixes + imp.sixes,
    hundreds: app.hundreds + imp.hundreds,
    fifties: app.fifties + imp.fifties,
    thirties: app.thirties + imp.thirties,
    ducks: app.ducks,
  };
}

export function mergeBowling(app: BowlingTotals, imp: ImportedBowling | undefined): BowlingTotals {
  if (!imp || (imp.innings === 0 && imp.balls === 0 && imp.matches === 0)) return app;
  if (app.innings === 0) {
    return {
      innings: imp.innings,
      balls: imp.balls,
      runs: imp.runs,
      wickets: imp.wickets,
      maidens: imp.maidens,
      dots: app.dots,
      average: imp.average,
      economy: imp.economy,
      strikeRate: imp.wickets > 0 ? imp.balls / imp.wickets : 0,
      bestWickets: imp.bestWickets,
      bestRuns: imp.bestRuns,
      threeWickets: imp.threeWickets,
      fiveWickets: imp.fiveWickets,
    };
  }
  const balls = app.balls + imp.balls;
  const runs = app.runs + imp.runs;
  const wickets = app.wickets + imp.wickets;
  const importedBest = imp.hasBest && isBetterBest(imp.bestWickets, imp.bestRuns, app.bestWickets, app.bestRuns);
  return {
    innings: app.innings + imp.innings,
    balls,
    runs,
    wickets,
    maidens: app.maidens + imp.maidens,
    dots: app.dots,
    average: wickets > 0 ? runs / wickets : 0,
    economy: balls > 0 ? (runs / balls) * 6 : 0,
    strikeRate: wickets > 0 ? balls / wickets : 0,
    bestWickets: importedBest ? imp.bestWickets : app.bestWickets,
    bestRuns: importedBest ? imp.bestRuns : app.bestRuns,
    threeWickets: app.threeWickets + imp.threeWickets,
    fiveWickets: app.fiveWickets + imp.fiveWickets,
  };
}

export function mergeFielding(app: FieldingTotals, imp: ImportedFielding | undefined): FieldingTotals {
  if (!imp) return app;
  return {
    catches: app.catches + imp.catches,
    stumpings: app.stumpings + imp.stumpings,
    runouts: app.runouts + imp.runouts,
  };
}

type FormatStatistics = ReturnType<typeof statisticsByFormat>;

// Statistics tab: the app's per-format tables plus the imported numbers.
export function mergeStatisticsByFormat(app: FormatStatistics, imported: ImportedCricketStats | null | undefined): FormatStatistics {
  if (!imported) return app;
  const out: FormatStatistics = {
    formats: app.formats,
    matches: { ...app.matches },
    batting: { ...app.batting },
    bowling: { ...app.bowling },
    fielding: { ...app.fielding },
  };
  for (const fmt of IMPORT_FORMATS) {
    const imp = imported.formats[fmt];
    if (!imp) continue;
    out.matches[fmt] = app.matches[fmt] + formatMatches(imp);
    out.batting[fmt] = mergeBatting(app.batting[fmt], imp.batting);
    out.bowling[fmt] = mergeBowling(app.bowling[fmt], imp.bowling);
    out.fielding[fmt] = mergeFielding(app.fielding[fmt], imp.fielding);
  }
  return out;
}

export function hasImportedData(imported: ImportedCricketStats | null | undefined): boolean {
  return !!imported && IMPORT_FORMATS.some((f) => !!imported.formats[f]);
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

export type ImportedCricketStatsRow = {
  id: string;
  user_id: string;
  sport_id: string;
  stats: ImportedCricketStats;
  source_file_name: string | null;
  updated_at: string;
};

export async function fetchImportedCricketStats(userId: string): Promise<ImportedCricketStatsRow[]> {
  const { data, error } = await supabase
    .from("player_imported_cricket_stats")
    .select("id, user_id, sport_id, stats, source_file_name, updated_at")
    .eq("user_id", userId);
  if (error) {
    // Table not created yet on this database — behave as "nothing imported"
    // instead of breaking the profile screen.
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    throw new Error(error.message);
  }
  return (data ?? []) as unknown as ImportedCricketStatsRow[];
}

export async function saveImportedCricketStats(params: {
  userId: string;
  sportId: string;
  stats: ImportedCricketStats;
  sourceFileName: string | null;
  importedBy: string | null;
}): Promise<void> {
  const { error } = await supabase.from("player_imported_cricket_stats").upsert(
    {
      user_id: params.userId,
      sport_id: params.sportId,
      stats: params.stats as unknown as Json,
      source_file_name: params.sourceFileName,
      imported_by: params.importedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,sport_id" }
  );
  if (error) throw new Error(error.message);
}

export type ImportTargetPlayer = { id: string; full_name: string | null; user_code: string; avatar: string | null };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Accepts either the player's user code (as shown in the app / All Users
// list, e.g. "AB3K9Z") or their full account id.
export async function lookupPlayerForImport(input: string): Promise<ImportTargetPlayer | null> {
  const term = input.trim().replace(/^#\s*/, "");
  if (!term) return null;
  const query = supabase.from("profiles").select("id, full_name, user_code, avatar").is("deleted_at", null);
  const { data, error } = UUID_RE.test(term)
    ? await query.eq("id", term).maybeSingle()
    : await query.eq("user_code", term.toUpperCase()).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as ImportTargetPlayer | null) ?? null;
}
