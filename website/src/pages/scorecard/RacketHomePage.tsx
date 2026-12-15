import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAppScorecardMatches, type ScorecardTable } from "@app/hooks/useAppScorecardMatches";
import { Navigate, useParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useAuthStore } from "@app/store/authStore";
import { useDeletePadelMatch } from "@app/hooks/usePadel";
import { useDeleteTennisMatch } from "@app/hooks/useTennis";
import { useDeletePickleballMatch } from "@app/hooks/usePickleball";
import { useDeleteBadmintonMatch } from "@app/hooks/useBadminton";
import { useDeleteTableTennisMatch } from "@app/hooks/useTableTennis";
import { findPadelMatchByCode, friendlyPadelError, type PadelMatchDetail } from "@app/lib/api/padel";
import { findTennisMatchByCode, friendlyTennisError, type TennisMatchDetail } from "@app/lib/api/tennis";
import { findPickleballMatchByCode, friendlyPickleballError, type PickleballMatchDetail } from "@app/lib/api/pickleball";
import { findBadmintonMatchByCode, friendlyBadmintonError, type BadmintonMatchDetail } from "@app/lib/api/badminton";
import { findTableTennisMatchByCode, friendlyTableTennisError, type TableTennisMatchDetail } from "@app/lib/api/tableTennis";
import { formatSetScore as padelSetScore } from "@app/lib/padelScoring";
import { formatSetScore as tennisSetScore } from "@app/lib/tennisScoring";
import { computeBadmintonState, computePadelState, computePickleballState, computeTableTennisState, computeTennisState } from "@/lib/matchState";
import { RACKET_SPORTS, isRacketSport, type RacketSportKey } from "@/lib/racketSports";
import { useDeleteFootballMatch } from "@app/hooks/useFootball";
import { findFootballMatchByCode, friendlyFootballError, goalRowToEvent, type FootballMatchDetail } from "@app/lib/api/football";
import { computeScoreSummary, type Phase } from "@app/lib/footballScoring";
import { useDeleteCricketMatch } from "@app/hooks/useCricket";
import { ballRowToEvent, findCricketMatchByCode, friendlyCricketError, type CricketMatchDetail } from "@app/lib/api/cricket";
import { replayInnings, formatOvers } from "@app/lib/cricketScoring";
import { Alert } from "@/lib/alert";
import { Ionicon } from "@/components/icons/Icon";
import { BrandCrest, LiveBadge, ScoreHeader, ViewScoringPanel } from "@/components/scorecard/ScorecardParts";
import { BrandPill } from "@/components/home/BrandVisuals";
import { BrandButton } from "@/components/ui/Button";
import FieldInput from "@/components/ui/FieldInput";
import { SkeletonCardRows } from "@/components/ui/Skeleton";
import { useAppNavigate, useGoBack } from "@/routes/navigation";
import { paths, type MatchSport } from "@/routes/paths";

type TabKey = "all" | "live" | "completed" | "view";
const TABS: { key: TabKey; label: string }[] = [
  { key: "all", label: "All Matches" },
  { key: "live", label: "Live" },
  { key: "completed", label: "Completed" },
  { key: "view", label: "View Scoring" },
];

// What one sport's list card needs, already computed from its match row.
type CardModel = {
  id: string;
  ownerId: string;
  live: boolean;
  // football: full time reached but no result yet — shown instead of LIVE
  awaitingLabel?: string;
  completed: boolean;
  aName: string;
  bName: string;
  tally: string;
  breakdown?: string;
  // right-hand label on the card header (Singles/Doubles, or a football phase)
  tag: string | null;
  tagChevron: boolean;
  // cricket: the match format (T20 / OD / …) under the score
  formatPill?: string;
  resultSummary: string | null;
  createdAt: string;
  venue: string | null;
};

// Brandbook match card: status + meta row, crests either side of the
// condensed score, result line, then date / venue.
function MatchCard({ m, mine, onPress, onDelete }: { m: CardModel; mine: boolean; onPress: () => void; onDelete: () => void }) {
  const dateLabel = new Date(m.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onPress}
      onKeyDown={(e) => e.key === "Enter" && onPress()}
      onContextMenu={(e) => (e.preventDefault(), onDelete())}
      className="press group relative cursor-pointer overflow-hidden rounded-[18px] border border-border bg-surface shadow-card transition-shadow hover:shadow-hero"
    >
      <div className="flex items-center justify-between px-4 pb-2 pt-3">
        {m.awaitingLabel ? <BrandPill label={m.awaitingLabel} kind="line" /> : <LiveBadge live={m.live} />}
        <span className="flex items-center gap-2.5">
          {(m.tag || m.tagChevron) && (
            <span className="flex items-center gap-1 text-sm text-muted">
              {m.tag}
              {m.tagChevron && <Ionicon name="chevron-forward" size={16} color={colors.muted} />}
            </span>
          )}
          {mine && <button
            type="button"
            aria-label={`Delete ${m.aName} vs ${m.bName}`}
            title="Delete match"
            onClick={(e) => (e.stopPropagation(), onDelete())}
            className="rounded-full p-1 transition hover:bg-gray-100"
          >
            <Ionicon name="trash-outline" size={15} color={colors.muted} />
          </button>}
        </span>
      </div>
      <div className="flex items-center justify-between px-6 pb-2">
        <div className="flex w-[76px] flex-col items-center">
          <BrandCrest name={m.aName} size={34} />
          <p className="mt-1 w-full truncate text-center text-sm font-bold text-ink">{m.aName}</p>
        </div>
        <div className="flex flex-1 flex-col items-center">
          <p className="font-display text-[24px] font-black italic leading-tight text-primary-dark">{m.tally}</p>
          {m.breakdown !== undefined && <p className="mt-0.5 text-center text-xs text-muted">{m.breakdown}</p>}
          {m.formatPill && <span className="mt-1 rounded-[10px] bg-primary-light px-2.5 py-0.5 font-display text-[13px] font-extrabold uppercase italic tracking-[0.05em] text-primary-dark">{m.formatPill}</span>}
        </div>
        <div className="flex w-[76px] flex-col items-center">
          <BrandCrest name={m.bName} size={34} />
          <p className="mt-1 w-full truncate text-center text-sm font-bold text-ink">{m.bName}</p>
        </div>
      </div>
      {!m.live && m.resultSummary ? <p className="truncate px-4 pb-1 text-center text-xs font-semibold text-primary">{m.resultSummary}</p> : null}
      <div className="h-px bg-border" />
      <div className="flex items-center gap-2 px-4 py-2.5 text-sm text-muted">
        <Ionicon name="calendar-outline" size={15} color={colors.muted} />
        {dateLabel}
        {m.venue ? (
          <>
            <span className="h-3.5 w-px bg-border" />
            <Ionicon name="location-outline" size={15} color={colors.muted} />
            <span className="flex-1 truncate">{m.venue}</span>
          </>
        ) : null}
      </div>
    </div>
  );
}

type HomeMeta = { title: string };

// One sport's list. All / Live / Completed show the matches of every game
// and tournament the viewer is part of, plus the ones they scored
// themselves, searchable by match ID.
function useSportMatches<T>(table: ScorecardTable, select: string) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabKey>("all");
  const [search, setSearch] = useState("");
  const { data, isLoading } = useAppScorecardMatches<T>(table, select, tab, search);
  const refresh = () => void qc.invalidateQueries({ queryKey: ["appScorecardMatches", table] });
  // A match just created or finished shows straight away.
  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { rows: data ?? [], isLoading, tab, setTab, search, setSearch, refresh };
}
type SportList = Omit<ReturnType<typeof useSportMatches>, "rows">;

// Port of the {Sport}HomeScreen lists (five racket sports + football): All /
// Live / Completed / View Scoring tabs, match cards (tap to open, delete),
// New Match.
function RacketHomeView({
  sport,
  meta: metaOverride,
  matches,
  list,
  onDelete,
  findByCode,
}: {
  sport: MatchSport;
  meta?: HomeMeta;
  matches: CardModel[];
  list: SportList;
  onDelete: (m: CardModel) => void;
  findByCode: (code: string) => Promise<{ id: string } | null>;
}) {
  const meta: HomeMeta = metaOverride ?? RACKET_SPORTS[sport as RacketSportKey];
  const navigate = useAppNavigate();
  const goBack = useGoBack(paths.scorecard);
  const userId = useAuthStore((s) => s.session?.user.id);
  const { tab, setTab, search, setSearch, isLoading } = list;
  const remove = (m: CardModel) => (m.ownerId === userId ? onDelete(m) : Alert.alert("Not allowed", "Only the person who created this scorecard can delete it."));
  const newMatch = () => navigate(paths.newMatch(sport));

  return (
    <div className="mx-auto max-w-7xl pb-10 lg:px-8 lg:pt-6">
      <ScoreHeader
        title={meta.title}
        subtitle="Track and manage matches"
        onBack={goBack}
        right={
          <button type="button" onClick={newMatch} className="press flex h-[34px] shrink-0 items-center gap-1 rounded-full bg-blaze px-3.5 font-display text-[15px] font-extrabold italic tracking-[0.04em] text-obsidian">
            <Ionicon name="add" size={16} color="#0B0B14" />
            New Match
          </button>
        }
      >
        <div role="tablist" className="no-scrollbar -mx-4 mt-4 flex gap-[18px] overflow-x-auto border-t border-white/10 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          {TABS.map((t) => {
            const selected = tab === t.key;
            return (
              <button key={t.key} type="button" role="tab" aria-selected={selected} onClick={() => setTab(t.key)} className="shrink-0 pt-[13px]">
                <span className="flex items-center gap-[5px]">
                  {t.key === "live" && <span className="h-1.5 w-1.5 rounded-full bg-blaze" />}
                  <span className={`font-display text-[15px] font-extrabold uppercase italic tracking-[0.09em] ${selected ? "text-white" : "text-white/50 hover:text-white/80"}`}>{t.label}</span>
                </span>
                <span className={`mt-2.5 block h-[3px] rounded-sm ${selected ? "bg-blaze" : "bg-transparent"}`} />
              </button>
            );
          })}
        </div>
      </ScoreHeader>

      <div className="h-5" />
      {tab !== "view" && (
        <div className="mb-3 px-3.5 lg:mb-5 lg:max-w-md lg:px-0">
          <FieldInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by match ID"
            aria-label="Search by match ID"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={16}
            left={<Ionicon name="search" size={17} color={colors.muted} style={{ marginRight: 8 }} />}
            right={
              search ? (
                <button type="button" onClick={() => setSearch("")} aria-label="Clear search">
                  <Ionicon name="close-circle" size={18} color={colors.muted} />
                </button>
              ) : undefined
            }
          />
        </div>
      )}
      {tab === "view" ? (
        <ViewScoringPanel
          onLookup={async (code) => {
            const result = await findByCode(code);
            if (result) navigate(paths.match(sport, result.id));
            return result?.id ?? null;
          }}
        />
      ) : isLoading ? (
        <div className="px-1">
          <SkeletonCardRows />
        </div>
      ) : (
        <div className="px-3.5 lg:px-0">
          <div className="grid gap-2.5 md:grid-cols-2 md:gap-5 xl:grid-cols-3">
            {matches.map((m) => (
              <MatchCard key={`${m.id}:${m.live}`} m={m} mine={m.ownerId === userId} onPress={() => navigate(paths.match(sport, m.id))} onDelete={() => remove(m)} />
            ))}
          </div>
          {/* The app keeps this prompt under the list even when it has
              matches; on the web it only fills an empty list (New Match is
              always in the header). */}
          {matches.length === 0 && search.trim() ? (
            <p className="py-10 text-center text-sm text-muted">No match found with that ID.</p>
          ) : matches.length === 0 && (
          <div className="mx-auto mt-2 flex max-w-xl flex-col items-center rounded-[18px] border-[1.5px] border-dashed border-border px-[18px] py-[26px] text-center">
            <span className="mb-2.5 flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-primary-light">
              <Ionicon name="trophy-outline" size={24} color={colors.primaryDark} />
            </span>
            <p className="font-display text-[21px] font-black uppercase italic text-ink">No matches yet</p>
            <p className="mt-1.5 text-xs leading-[17px] text-muted">Create a new match to start keeping score and track your games here.</p>
            <BrandButton label="New Match" icon="add" small onClick={newMatch} className="mt-3.5 !w-auto px-[18px]" />
          </div>
          )}
        </div>
      )}
    </div>
  );
}

function confirmDelete(m: CardModel, run: () => void) {
  Alert.alert("Delete Match", `Delete the scorecard for ${m.aName} vs ${m.bName}? This can't be undone.`, [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: run },
  ]);
}

const common = (m: { id: string; user_id: string; status: string; result_summary: string | null; created_at: string; venue: string | null; play_mode: string }) => ({
  id: m.id,
  ownerId: m.user_id,
  live: m.status === "IN_PROGRESS",
  completed: m.status === "COMPLETED",
  resultSummary: m.result_summary,
  createdAt: m.created_at,
  venue: m.venue,
  tag: m.play_mode === "DOUBLES" ? "Doubles" : "Singles",
  tagChevron: true,
});

function PadelHome() {
  const list = useSportMatches<PadelMatchDetail>("padel_matches", "*, padel_points(*)");
  const del = useDeletePadelMatch();
  const matches = list.rows.map((m): CardModel => {
    const s = computePadelState(m);
    return { ...common(m), aName: m.team_a_name, bName: m.team_b_name, tally: `${s.setsWonA} - ${s.setsWonB}`, breakdown: s.sets.map((x) => `${padelSetScore(x, "A")}-${padelSetScore(x, "B")}`).join("  ") };
  });
  return (
    <RacketHomeView
      sport="padel"
      matches={matches}
      list={list}
      findByCode={findPadelMatchByCode}
      onDelete={(m) => confirmDelete(m, () => del.mutate(m.id, { onSuccess: list.refresh, onError: (err) => Alert.alert("Error", friendlyPadelError(err, "Could not delete match.")) }))}
    />
  );
}

function TennisHome() {
  const list = useSportMatches<TennisMatchDetail>("tennis_matches", "*, tennis_points(*)");
  const del = useDeleteTennisMatch();
  const matches = list.rows.map((m): CardModel => {
    const s = computeTennisState(m);
    return { ...common(m), aName: m.player_a_name, bName: m.player_b_name, tally: `${s.setsWonA} - ${s.setsWonB}`, breakdown: s.sets.map((x) => `${tennisSetScore(x, "A")}-${tennisSetScore(x, "B")}`).join("  ") };
  });
  return (
    <RacketHomeView
      sport="tennis"
      matches={matches}
      list={list}
      findByCode={findTennisMatchByCode}
      onDelete={(m) => confirmDelete(m, () => del.mutate(m.id, { onSuccess: list.refresh, onError: (err) => Alert.alert("Error", friendlyTennisError(err, "Could not delete match.")) }))}
    />
  );
}

const gamesTally = (s: { gamesWonA: number; gamesWonB: number; games: { scoreA: number; scoreB: number }[] }) => ({
  tally: `${s.gamesWonA} - ${s.gamesWonB}`,
  breakdown: s.games.map((g) => `${g.scoreA}-${g.scoreB}`).join("  "),
});

function PickleballHome() {
  const list = useSportMatches<PickleballMatchDetail>("pickleball_matches", "*, pickleball_rallies(*)");
  const del = useDeletePickleballMatch();
  const matches = list.rows.map((m): CardModel => ({ ...common(m), aName: m.team_a_name, bName: m.team_b_name, ...gamesTally(computePickleballState(m)) }));
  return (
    <RacketHomeView
      sport="pickleball"
      matches={matches}
      list={list}
      findByCode={findPickleballMatchByCode}
      onDelete={(m) => confirmDelete(m, () => del.mutate(m.id, { onSuccess: list.refresh, onError: (err) => Alert.alert("Error", friendlyPickleballError(err, "Could not delete match.")) }))}
    />
  );
}

function BadmintonHome() {
  const list = useSportMatches<BadmintonMatchDetail>("badminton_matches", "*, badminton_rallies(*)");
  const del = useDeleteBadmintonMatch();
  const matches = list.rows.map((m): CardModel => ({ ...common(m), aName: m.team_a_name, bName: m.team_b_name, ...gamesTally(computeBadmintonState(m)) }));
  return (
    <RacketHomeView
      sport="badminton"
      matches={matches}
      list={list}
      findByCode={findBadmintonMatchByCode}
      onDelete={(m) => confirmDelete(m, () => del.mutate(m.id, { onSuccess: list.refresh, onError: (err) => Alert.alert("Error", friendlyBadmintonError(err, "Could not delete match.")) }))}
    />
  );
}

function TableTennisHome() {
  const list = useSportMatches<TableTennisMatchDetail>("table_tennis_matches", "*, table_tennis_rallies(*)");
  const del = useDeleteTableTennisMatch();
  const matches = list.rows.map((m): CardModel => ({ ...common(m), aName: m.team_a_name, bName: m.team_b_name, ...gamesTally(computeTableTennisState(m)) }));
  return (
    <RacketHomeView
      sport="table_tennis"
      matches={matches}
      list={list}
      findByCode={findTableTennisMatchByCode}
      onDelete={(m) => confirmDelete(m, () => del.mutate(m.id, { onSuccess: list.refresh, onError: (err) => Alert.alert("Error", friendlyTableTennisError(err, "Could not delete match.")) }))}
    />
  );
}

const FOOTBALL_PHASE_SHORT: Partial<Record<Phase, string>> = {
  FIRST_HALF: "1st Half",
  HALF_TIME: "Half-Time",
  SECOND_HALF: "2nd Half",
  FULL_TIME: "Full-Time",
  EXTRA_TIME_FIRST: "Extra Time",
  EXTRA_TIME_BREAK: "Extra Time",
  EXTRA_TIME_SECOND: "Extra Time",
  EXTRA_TIME_FULL_TIME: "Extra Time",
  PENALTIES: "Penalties",
};

// Port of FootballHomeScreen (same list, phase label instead of play mode).
export function FootballHomePage() {
  const list = useSportMatches<FootballMatchDetail>("football_matches", "*, football_goals(*), football_penalty_kicks(*)");
  const del = useDeleteFootballMatch();
  const matches = list.rows.map((m): CardModel => {
    const goals = [...m.football_goals].sort((a, b) => a.seq - b.seq).map(goalRowToEvent);
    const score = computeScoreSummary(goals, m.phase as Phase, !!m.extra_time_first_kickoff_at).current;
    const live = m.status === "IN_PROGRESS";
    // Full time reached but the scorer hasn't ended the match (or started
    // extra time) yet — not really "live", so it isn't labelled that way.
    const awaitingResult = live && (m.phase === "FULL_TIME" || m.phase === "EXTRA_TIME_FULL_TIME");
    return {
      id: m.id,
      ownerId: m.user_id,
      live,
      awaitingLabel: awaitingResult ? "Full-Time" : undefined,
      completed: m.status === "COMPLETED",
      aName: m.team_a_name,
      bName: m.team_b_name,
      tally: `${score.a} - ${score.b}`,
      tag: live ? (awaitingResult ? "Result pending" : FOOTBALL_PHASE_SHORT[m.phase as Phase] ?? "") : null,
      tagChevron: false,
      resultSummary: m.result_summary,
      createdAt: m.created_at,
      venue: m.venue,
    };
  });
  return (
    <RacketHomeView
      sport="football"
      meta={{ title: "Football" }}
      matches={matches}
      list={list}
      findByCode={findFootballMatchByCode}
      onDelete={(m) => confirmDelete(m, () => del.mutate(m.id, { onSuccess: list.refresh, onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not delete match.")) }))}
    />
  );
}

// Port of CricketScorecardHomeScreen: score of the latest innings, overs
// bowled and the format tag.
export function CricketHomePage() {
  const list = useSportMatches<CricketMatchDetail>("cricket_matches", "*, cricket_innings(*, cricket_balls(*))");
  const del = useDeleteCricketMatch();
  const matches = list.rows.map((m): CardModel => {
    let score: { runs: number; wickets: number; oversLabel: string } | null = null;
    if (m.cricket_innings.length > 0) {
      const inn = [...m.cricket_innings].sort((a, b) => a.innings_number - b.innings_number).at(-1)!;
      const balls = [...inn.cricket_balls].sort((a, b) => a.seq - b.seq).map(ballRowToEvent);
      const team = inn.batting_team as "A" | "B";
      const total = (team === "A" ? m.team_a_players.length : m.team_b_players.length) || 11;
      const st = replayInnings(balls, team, m.overs_limit, total, balls[0]?.strikerName ?? "", balls[0]?.nonStrikerName ?? "", 0, m.last_man_stand, m.wickets_limit ?? null);
      score = { runs: st.runs, wickets: st.wickets, oversLabel: formatOvers(st.legalBalls) };
    }
    return {
      id: m.id,
      ownerId: m.user_id,
      live: m.status === "IN_PROGRESS",
      completed: m.status === "COMPLETED",
      aName: m.team_a_name,
      bName: m.team_b_name,
      tally: score ? `${score.runs} - ${score.wickets}` : "0 - 0",
      breakdown: score ? `${score.oversLabel} overs` : "0.0 overs",
      formatPill: m.format === "ODI" ? "OD" : m.format === "Club" ? "Test" : m.format,
      tag: `${m.overs_limit} ${m.overs_limit === 1 ? "over" : "overs"}`,
      tagChevron: true,
      resultSummary: m.result_summary,
      createdAt: m.created_at,
      venue: m.venue,
    };
  });
  return (
    <RacketHomeView
      sport="cricket"
      meta={{ title: "Cricket" }}
      matches={matches}
      list={list}
      findByCode={findCricketMatchByCode}
      onDelete={(m) => confirmDelete(m, () => del.mutate(m.id, { onSuccess: list.refresh, onError: (err) => Alert.alert("Error", friendlyCricketError(err, "Could not delete match.")) }))}
    />
  );
}

const HOMES: Record<RacketSportKey, () => React.JSX.Element> = {
  padel: PadelHome,
  tennis: TennisHome,
  pickleball: PickleballHome,
  badminton: BadmintonHome,
  table_tennis: TableTennisHome,
};

export default function RacketHomePage() {
  const { sport } = useParams();
  if (!isRacketSport(sport)) return <Navigate to={paths.scorecard} replace />;
  const Home = HOMES[sport];
  return <Home key={sport} />;
}
