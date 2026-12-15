import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CricketMatchDetail } from "@app/lib/api/cricket";
import { fetchCricketHeadToHead, type CricketMatchContext } from "@app/lib/api/cricketMatchInfo";
import type { SquadVisual } from "@app/lib/api/tournamentMatches";
import { formatOvers, type InningsState } from "@app/lib/cricketScoring";
import GeneratedEntityVisual from "@/components/GeneratedEntityVisual";
import Spinner from "@/components/ui/Spinner";
import type { ScorecardInningsEntry } from "./CricketTabs";

// Port of MatchCentreInfoTab: Info / Squad / Compare / Head To Head.
type SubTab = "info" | "squad" | "compare" | "h2h";
const SUB_TABS: { key: SubTab; label: string }[] = [
  { key: "info", label: "INFO" },
  { key: "squad", label: "SQUAD" },
  { key: "compare", label: "COMPARE" },
  { key: "h2h", label: "HEAD TO HEAD" },
];
const FORMAT_LABELS: Record<string, string> = { T10: "T10", T20: "T20", ODI: "One Day", Club: "Test" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}  ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function ballType(sportName: string | null): string {
  const s = (sportName ?? "").trim().toLowerCase();
  if (s === "hard ball") return "Leather Ball";
  if (s === "tape ball") return "Tape Ball";
  return sportName?.trim() || "—";
}

function TeamVisual({ name, squad, size }: { name: string; squad: SquadVisual | null | undefined; size: number }) {
  return squad ? (
    <GeneratedEntityVisual id={squad.id} name={squad.name} sport={squad.sport} kind={squad.kind} imageUrl={squad.imageUrl} size={size} />
  ) : (
    <GeneratedEntityVisual id={`cricket-team:${name}`} name={name} kind="team" size={size} />
  );
}

type Ctx = CricketMatchContext | undefined;
const card = "rounded-2xl bg-surface p-4 shadow-card";
const hint = (text: string) => <p className="mt-10 text-center text-sm text-muted">{text}</p>;

function InfoRows({ match, context }: { match: CricketMatchDetail; context: Ctx }) {
  const tm = context?.tournamentMatch ?? null;
  const game = context?.game ?? null;
  const perSide = game?.playersPerTeam ?? Math.max(match.team_a_players.length, match.team_b_players.length);
  const stage = context?.poolName ?? tm?.manual_stage_name ?? (tm ? `Round ${tm.round}` : null);
  const tossTeam = match.toss_winner === "A" ? match.team_a_name : match.toss_winner === "B" ? match.team_b_name : null;
  const rows: [string, string][] = [
    [game && !game.isTournament ? "Game" : "Tournament", game?.title ?? "—"],
    ["Club", context?.clubName ?? "—"],
    ["Match Title", stage ? `${stage.toUpperCase()} Match` : `${match.team_a_name} vs ${match.team_b_name}`],
    ["Format", FORMAT_LABELS[match.format] ?? match.format ?? "—"],
    ["Ball Type", ballType(context?.sportName ?? null)],
    ["Season", game?.season ?? "—"],
    ["Playing", perSide > 0 ? `${perSide} Per Side` : "—"],
    ["Overs", String(match.overs_limit)],
    ["Venue", match.venue?.trim() || tm?.venue_name?.trim() || "—"],
    ["Date & Time", formatDateTime(tm?.scheduled_at ?? match.created_at)],
    ["Toss Won By", tossTeam ?? "—"],
    ["Decided To", match.toss_decision === "BAT" ? "Bat" : match.toss_decision === "BOWL" ? "Bowl" : "—"],
    ["Scorer", context?.scorerName ?? "—"],
    ["Match ID", match.scoring_code ?? "—"],
  ];
  return (
    <dl className="mx-auto max-w-xl pt-2.5">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-3 px-4 py-[9px] text-base font-semibold sm:px-10">
          <dt className="w-[44%] shrink-0 text-ink">{label}</dt>
          <dd className="min-w-0 flex-1 break-words text-muted">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SquadLists({ match, context }: { match: CricketMatchDetail; context: Ctx }) {
  const tm = context?.tournamentMatch;
  const sides = [
    { name: match.team_a_name, squad: tm?.team_a?.squad, players: match.team_a_players },
    { name: match.team_b_name, squad: tm?.team_b?.squad, players: match.team_b_players },
  ];
  return (
    <div className="grid grid-cols-2 items-start gap-3 pt-4">
      {sides.map((s, i) => (
        <section key={i} className="min-w-0 rounded-2xl bg-surface p-3 shadow-card">
          <div className="mb-2.5 flex flex-col items-center">
            <TeamVisual name={s.name} squad={s.squad} size={44} />
            <p className="font-sans-only mt-1.5 line-clamp-2 text-center text-sm font-bold uppercase text-ink">{s.name}</p>
          </div>
          {s.players.length === 0 ? (
            <p className="text-center text-xs text-muted">No players added.</p>
          ) : (
            s.players.map((p, idx) => (
              <p key={`${p}-${idx}`} className={`flex items-center gap-2 py-2 ${idx > 0 ? "border-t border-border" : ""}`}>
                <span className="w-5 shrink-0 text-xs font-bold text-muted">{idx + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{p}</span>
              </p>
            ))
          )}
        </section>
      ))}
    </div>
  );
}

// Both sides' figures from this match, side by side.
function CompareTable({ match, innings }: { match: CricketMatchDetail; innings: ScorecardInningsEntry[] }) {
  const sideStats = (team: "A" | "B") => {
    const batting = innings.filter((si) => si.inn.batting_team === team).map((si) => si.state);
    const bowling = innings.filter((si) => si.inn.batting_team !== team).map((si) => si.state);
    const sum = (f: (s: InningsState) => number) => batting.reduce((t, s) => t + f(s), 0);
    const batters = batting.flatMap((s) => Object.entries(s.battingStats));
    const topBat = [...batters].sort((a, b) => b[1].runs - a[1].runs)[0];
    const topBowl = bowling.flatMap((s) => Object.entries(s.bowlingStats)).sort((a, b) => b[1].wickets - a[1].wickets || a[1].runsConceded - b[1].runsConceded)[0];
    const runs = sum((s) => s.runs);
    const balls = sum((s) => s.legalBalls);
    const played = batting.length > 0;
    return {
      played,
      values: [
        played ? `${runs}-${sum((s) => s.wickets)}` : "—",
        played ? formatOvers(balls) : "—",
        played ? (balls > 0 ? ((runs / balls) * 6).toFixed(2) : "0.00") : "—",
        String(batters.reduce((t, [, b]) => t + b.fours, 0)),
        String(batters.reduce((t, [, b]) => t + b.sixes, 0)),
        String(sum((s) => s.extras.wide + s.extras.noball + s.extras.bye + s.extras.legbye + s.extras.penalty)),
        topBat ? `${topBat[0]} ${topBat[1].runs}(${topBat[1].balls})` : "—",
        topBowl ? `${topBowl[0]} ${topBowl[1].wickets}/${topBowl[1].runsConceded}` : "—",
      ],
    };
  };
  const a = sideStats("A");
  const b = sideStats("B");
  if (!a.played && !b.played) return hint("The comparison shows once the match starts.");
  return (
    <div className={`mt-4 ${card}`}>
      <div className="mb-1.5 flex gap-3 text-[13px] font-bold text-primary-dark">
        <span className="min-w-0 flex-1 truncate">{match.team_a_name}</span>
        <span className="min-w-0 flex-1 truncate text-right">{match.team_b_name}</span>
      </div>
      {["Score", "Overs", "Run Rate", "Fours", "Sixes", "Extras Received", "Top Batter", "Best Bowler"].map((label, i) => (
        <div key={label} className="border-t border-border py-[9px]">
          <p className="mb-[3px] text-center text-xs font-semibold text-muted">{label}</p>
          <div className="flex gap-3 text-sm font-bold text-ink">
            <span className="min-w-0 flex-1 truncate">{a.values[i]}</span>
            <span className="min-w-0 flex-1 truncate text-right">{b.values[i]}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function HeadToHead({ match }: { match: CricketMatchDetail }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["cricketHeadToHead", match.team_a_name, match.team_b_name, match.id],
    queryFn: () => fetchCricketHeadToHead(match.team_a_name, match.team_b_name, match.id),
  });
  if (isLoading)
    return (
      <div className="mt-10 flex justify-center">
        <Spinner />
      </div>
    );
  if (isError) return hint("Could not load head to head.");
  const past = data ?? [];
  const wonBy = (name: string) => past.filter((m) => (m.resultSummary ?? "").startsWith(`${name} won`)).length;
  const aWins = wonBy(match.team_a_name);
  const bWins = wonBy(match.team_b_name);
  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className={card}>
        <p className="text-center text-[13px] font-semibold text-muted">
          {past.length} previous {past.length === 1 ? "match" : "matches"}
        </p>
        <div className="mt-3 flex items-start">
          {[
            [match.team_a_name, aWins],
            ["Tied / NR", past.length - aWins - bWins],
            [match.team_b_name, bWins],
          ].map(([label, value], i) => (
            <div key={i} className="min-w-0 flex-1 text-center">
              <p className="font-sans-only text-[26px] font-extrabold text-primary">{value}</p>
              <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-ink">{label}</p>
            </div>
          ))}
        </div>
      </div>
      {past.length === 0 ? (
        <p className="text-center text-sm text-muted">These teams haven't played each other before.</p>
      ) : (
        past.map((m) => (
          <div key={m.id} className={card}>
            <p className="truncate text-sm font-bold text-ink">
              {m.teamAName} vs {m.teamBName}
            </p>
            <p className="mt-1 text-[13px] font-semibold text-primary-dark">{m.resultSummary ?? "Completed"}</p>
            <p className="mt-1 text-xs text-muted">{formatDateTime(m.completedAt ?? m.createdAt)}</p>
          </div>
        ))
      )}
    </div>
  );
}

export default function MatchCentreInfoTab({ match, context, contextLoading, innings }: { match: CricketMatchDetail; context: Ctx; contextLoading: boolean; innings: ScorecardInningsEntry[] }) {
  const [sub, setSub] = useState<SubTab>("info");
  const tm = context?.tournamentMatch;
  return (
    <div className="lg:mx-auto lg:max-w-3xl">
      <div className="no-scrollbar mb-2 flex overflow-x-auto">
        <div role="tablist" aria-label="Match info" className="mx-auto flex shrink-0 overflow-hidden rounded-[10px] border border-border bg-surface-raised">
          {SUB_TABS.map((t, i) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={sub === t.key}
              onClick={() => setSub(t.key)}
              className={`whitespace-nowrap px-[13px] py-[9px] text-[13px] font-bold tracking-[0.03em] ${i > 0 ? "border-l border-border" : ""} ${sub === t.key ? "bg-ink text-surface" : "text-muted hover:text-ink"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {sub === "info" ? (
        <>
          <div className="flex pb-5 pt-[26px]">
            {[
              { name: match.team_a_name, squad: tm?.team_a?.squad },
              { name: match.team_b_name, squad: tm?.team_b?.squad },
            ].map((t, i) => (
              <div key={i} className="flex min-w-0 flex-1 flex-col items-center px-2">
                <TeamVisual name={t.name} squad={t.squad} size={88} />
                <p className="font-sans-only mt-3 line-clamp-2 text-center text-base font-bold uppercase text-ink">{t.name}</p>
              </div>
            ))}
          </div>
          <div className="h-px bg-border" />
          {contextLoading && !context ? (
            <div className="mt-6 flex justify-center">
              <Spinner />
            </div>
          ) : (
            <InfoRows match={match} context={context} />
          )}
        </>
      ) : sub === "squad" ? (
        <SquadLists match={match} context={context} />
      ) : sub === "compare" ? (
        <CompareTable match={match} innings={innings} />
      ) : (
        <HeadToHead match={match} />
      )}
    </div>
  );
}
