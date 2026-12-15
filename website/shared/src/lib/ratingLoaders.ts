import { supabase } from "./supabase";
import { fetchPlayerGenericFigures, classifySportKind } from "./genericSportStats";

export type RatingRecord = { played: number; won: number };

// ── Players ─────────────────────────────────────────────────────────────────
// Every avatar on screen asks for its rating; requests made in the same
// moment are merged into one get_player_ratings call instead of one request
// per avatar. If the call fails (e.g. offline, or the function isn't on the
// server yet) every waiting avatar just gets null and shows no badge.
let pending = new Map<string, ((r: RatingRecord | null) => void)[]>();
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  const batch = pending;
  pending = new Map();
  timer = null;
  const ids = [...batch.keys()];
  for (let i = 0; i < ids.length; i += 400) {
    const chunk = ids.slice(i, i + 400);
    let rows: { user_id: string; matches_played: number; matches_won: number }[] | null = null;
    try {
      const { data, error } = await supabase.rpc("get_player_ratings", { p_user_ids: chunk });
      if (!error) rows = data ?? [];
    } catch {
      rows = null;
    }
    const byId = new Map((rows ?? []).map((r) => [r.user_id, r]));
    for (const id of chunk) {
      const row = byId.get(id);
      const value = rows === null ? null : { played: row?.matches_played ?? 0, won: row?.matches_won ?? 0 };
      for (const resolve of batch.get(id) ?? []) resolve(value);
    }
  }
}

export function loadPlayerRatingRecord(userId: string): Promise<RatingRecord | null> {
  return new Promise((resolve) => {
    const list = pending.get(userId) ?? [];
    list.push(resolve);
    pending.set(userId, list);
    if (!timer) timer = setTimeout(flush, 20);
  });
}

// ── Teams ───────────────────────────────────────────────────────────────────
// A team's record from its scored matches, matched by team name — the same
// matches its Overview tab counts. Cricket reads only names + result text
// (a match is won when its result starts with "<team> won", same rule as
// computeSquadMatchFigures); other scored sports reuse the Overview's own
// generic figures. Sports with no scorecards have no record (0 / 0).
export async function fetchTeamRatingRecord(teamName: string, sportName: string | null): Promise<RatingRecord> {
  const kind = classifySportKind(sportName);
  if (kind === "cricket") {
    const select = "id, team_a_name, team_b_name, result_summary";
    const [a, b] = await Promise.all([
      supabase.from("cricket_matches").select(select).ilike("team_a_name", teamName).not("result_summary", "is", null),
      supabase.from("cricket_matches").select(select).ilike("team_b_name", teamName).not("result_summary", "is", null),
    ]);
    if (a.error) throw new Error(a.error.message);
    if (b.error) throw new Error(b.error.message);
    const norm = (s: string) => s.trim().toLowerCase();
    const matches = new Map<string, { team_a_name: string; team_b_name: string; result_summary: string | null }>();
    for (const m of [...(a.data ?? []), ...(b.data ?? [])]) matches.set(m.id, m);
    let played = 0;
    let won = 0;
    for (const m of matches.values()) {
      const onA = norm(m.team_a_name) === norm(teamName);
      const onB = norm(m.team_b_name) === norm(teamName);
      if (!onA && !onB) continue;
      played += 1;
      const mine = onA ? m.team_a_name : m.team_b_name;
      if (m.result_summary?.startsWith(`${mine} won`)) won += 1;
    }
    return { played, won };
  }
  if (kind) {
    const figures = await fetchPlayerGenericFigures(kind, teamName);
    return { played: figures.length, won: figures.filter((f) => f.result === "WIN").length };
  }
  return { played: 0, won: 0 };
}
