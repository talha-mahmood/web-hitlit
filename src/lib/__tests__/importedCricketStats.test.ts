jest.mock("../supabase", () => ({ supabase: {} }));

import * as XLSX from "xlsx";
import {
  parseCricketStatsRows,
  readWorkbookRows,
  importedTotals,
  combineFormats,
  mergeBatting,
  mergeBowling,
  mergeStatisticsByFormat,
} from "../importedCricketStats";
import { statisticsByFormat, aggregateBatting, aggregateBowling } from "../playerCricketStats";

// Same layout as the supplied sample (Waqas Khan): a profile key/value block,
// section titles, and the three tables on one sheet — shifted one column
// right, the way a real export often is.
function sampleSheetRows(): unknown[][] {
  return [
    ["", "Waqas Khan — Extracted Player Data"],
    [],
    ["", "Player Profile"],
    ["", "Player", "Waqas Khan"],
    ["", "Role", "Batter"],
    ["", "Matches", 80],
    ["", "Runs", 2019],
    ["", "Wickets", 14],
    ["", "Username", "# aqas5752"],
    [],
    ["", "Batting Summary"],
    ["", "", "Mat", "Inn", "Run", "Ball", "HS", "Avg", "SR", "100s", "50s", "30s", "6s", "4s"],
    ["", "T10", 7, 5, 68, 39, 28, 17.0, 174.4, 0, 0, 0, 4, 5],
    ["", "T20", 73, 69, 1951, 1083, 123, 31.0, 180.1, 2, 11, 14, 134, 125],
    ["", "Club", 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ["", "OD", 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ["", "Test", 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [],
    ["", "Bowling Summary"],
    ["", "", "Mat", "Inn", "Ball", "Run", "Mai", "Wkt", "Avg", "Eco", "BB", "3w", "5w"],
    ["", "T10", 7, 3, 18, 64, 0, 1, 64.0, 21.3, "1-21", 0, 0],
    ["", "T20", 73, 12, 113, 260, 0, 13, 20.0, 13.8, "5-34", 1, 1],
    ["", "Club", 0, 0, 0, 0, 0, 0, 0, 0, "0", 0, 0],
    ["", "OD", 0, 0, 0, 0, 0, 0, 0, 0, "0", 0, 0],
    ["", "Test", 0, 0, 0, 0, 0, 0, 0, 0, "0", 0, 0],
    [],
    ["", "Fielding Summary"],
    ["", "", "Cat", "Stu", "Ro"],
    ["", "T10", 4, 0, 0],
    ["", "T20", 69, 0, 5],
    ["", "Club", 0, 0, 0],
    ["", "OD", 0, 0, 0],
    ["", "Test", 0, 0, 0],
    [],
    ["", "Scan QR to follow the player"],
    ["", "STUMPS"],
  ];
}

async function roundTrip(rows: unknown[][]) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Sheet1");
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return readWorkbookRows(new Uint8Array(buf));
}

describe("importedCricketStats", () => {
  it("parses the sample sheet from a real .xlsx file", async () => {
    const rows = await roundTrip(sampleSheetRows());
    const { stats, tablesFound } = parseCricketStatsRows(rows);
    expect(tablesFound.sort()).toEqual(["batting", "bowling", "fielding"]);

    expect(stats.profile).toMatchObject({ name: "Waqas Khan", role: "Batter", matches: 80, runs: 2019, wickets: 14 });

    const t20 = stats.formats.T20!;
    expect(t20.batting).toMatchObject({ matches: 73, innings: 69, runs: 1951, balls: 1083, highScore: 123, average: 31, strikeRate: 180.1, hundreds: 2, fifties: 11, thirties: 14, sixes: 134, fours: 125 });
    expect(t20.bowling).toMatchObject({ matches: 73, innings: 12, balls: 113, runs: 260, maidens: 0, wickets: 13, average: 20, economy: 13.8, bestWickets: 5, bestRuns: 34, threeWickets: 1, fiveWickets: 1 });
    expect(t20.fielding).toEqual({ catches: 69, stumpings: 0, runouts: 5 });
    expect(stats.formats.T10!.bowling).toMatchObject({ bestWickets: 1, bestRuns: 21, economy: 21.3 });
    expect(stats.formats.ODI!.batting.runs).toBe(0);

    // Profile block totals match the tables.
    expect(importedTotals(stats)).toEqual({ matches: 80, runs: 2019, wickets: 14 });
  });

  it("shows sheet values exactly in Statistics when the player has no scored matches", async () => {
    const { stats } = parseCricketStatsRows(await roundTrip(sampleSheetRows()));
    const merged = mergeStatisticsByFormat(statisticsByFormat([]), stats);
    expect(merged.matches).toEqual({ T10: 7, T20: 73, Club: 0, ODI: 0 });
    expect(merged.batting.T20).toMatchObject({ innings: 69, runs: 1951, balls: 1083, highScore: 123, average: 31, strikeRate: 180.1 });
    expect(merged.batting.T20.notOuts).toBe(6); // 69 inns − (1951 / 31.0 ≈ 63 outs)
    expect(merged.bowling.T20).toMatchObject({ wickets: 13, average: 20, economy: 13.8, bestWickets: 5, bestRuns: 34 });
    expect(merged.fielding.T20).toEqual({ catches: 69, stumpings: 0, runouts: 5 });
  });

  it("combines formats for the Overview panels", async () => {
    const { stats } = parseCricketStatsRows(await roundTrip(sampleSheetRows()));
    const all = combineFormats(stats)!;
    const bat = mergeBatting(aggregateBatting([]), all.batting);
    const bowl = mergeBowling(aggregateBowling([]), all.bowling);
    expect(bat.runs).toBe(2019);
    expect(bat.highScore).toBe(123);
    expect(bowl.wickets).toBe(14);
    expect(`${bowl.bestWickets}-${bowl.bestRuns}`).toBe("5-34");
    expect(all.fielding.catches).toBe(73);
  });

  it("rejects a sheet without stat tables", () => {
    const { tablesFound } = parseCricketStatsRows([["hello", "world"], [1, 2]]);
    expect(tablesFound).toEqual([]);
  });
});
