import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { colors } from "@app/constants/theme";
import { linkTeamFixtureScorecard, type TeamFixturePrefill } from "@app/lib/api/teamChallenges";
import { useAuthStore } from "@app/store/authStore";
import { useSports } from "@app/hooks/useSports";
import { useSportFilterStore } from "@app/store/sportFilterStore";
import coinTossUrl from "@assets/sounds/coin-toss.wav";
import { useCreateCricketMatch } from "@app/hooks/useCricket";
import { friendlyCricketError } from "@app/lib/api/cricket";
import { useLinkCricketMatch } from "@app/hooks/useTournamentMatches";
import { namesClash, disambiguateRoster, describeRosterIssue, type NamedEntry } from "@app/lib/matchNameValidation";
import type { ScorecardPrefill } from "@app/lib/api/tournamentMatches";
import { Alert } from "@/lib/alert";
import { Ionicon, MCIcon } from "@/components/icons/Icon";
import FieldInput from "@/components/ui/FieldInput";
import { PillRow } from "@/components/forms/FormControls";
import SportNewMatchHeader from "@/components/scorecard/SportNewMatchHeader";
import MatchRosterField from "@/components/scorecard/MatchRosterField";
import ScorecardVenueField from "@/components/scorecard/ScorecardVenueField";
import { CardSection, LOCKED_FIELD, StartMatchButton } from "@/components/scorecard/NewMatchParts";
import { useAppNavigate, useGoBack } from "@/routes/navigation";
import { paths } from "@/routes/paths";

const OVERS_PRESETS = ["2", "5", "10", "20", "50"];

function TeamCard({ letter, players, name, onNameChange, onPlayersChange, otherTeamName, otherTeamPlayers }: { letter: "A" | "B"; players: NamedEntry[]; name: string; onNameChange: (v: string) => void; onPlayersChange: (p: NamedEntry[]) => void; otherTeamName: string; otherTeamPlayers: NamedEntry[] }) {
  // The team added with "Add Team" (its name becomes this side's name).
  const [addedTeamName, setAddedTeamName] = useState<string | null>(null);

  return (
    <section className="mb-4 overflow-hidden rounded-2xl bg-surface shadow-card">
      <div className="flex items-center gap-2.5 bg-primary-light px-4 py-3">
        <span className="font-sans-only flex h-[30px] w-[30px] items-center justify-center rounded-full bg-brand text-sm font-extrabold text-white">{letter}</span>
        <Ionicon name="shirt-outline" size={18} color={colors.primaryDark} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">Team {letter}</p>
          <p className="text-xs text-muted">Enter team name and players</p>
        </div>
        <span className="flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-bold text-primary-dark">
          <Ionicon name="people" size={12} color={colors.primaryDark} />
          {players.length} player{players.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className="p-4">
        <p className="mb-2 text-sm font-semibold text-ink">
          Team {letter} Name <span className="text-red-500">*</span>
        </p>
        <FieldInput
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder={letter === "A" ? "e.g. Strikers" : "e.g. Warriors"}
          maxLength={40}
          aria-label={`Team ${letter} name`}
          disabled={!!addedTeamName}
          containerClassName={addedTeamName ? LOCKED_FIELD : ""}
          right={
            name.length > 0 && !addedTeamName ? (
              <button type="button" aria-label="Clear name" onClick={() => onNameChange("")}>
                <Ionicon name="close" size={18} color={colors.muted} />
              </button>
            ) : undefined
          }
        />
        {namesClash(name, otherTeamName) && <p className="mt-1.5 text-xs text-danger">Team A and Team B can't have the same name.</p>}

        <p className="mb-2 mt-4 text-sm font-semibold text-ink">
          Team {letter} Players <span className="text-red-500">*</span>
        </p>
        <MatchRosterField
          sport="cricket"
          players={players}
          onPlayersChange={onPlayersChange}
          otherTeamPlayers={otherTeamPlayers}
          addedTeamName={addedTeamName}
          onTeamChange={(team) => {
            setAddedTeamName(team);
            onNameChange(team ?? "");
          }}
        />
      </div>
    </section>
  );
}

// Port of the app's coin: a milled gold rim, a brushed inner disc and an
// embossed emblem — a crown for Heads, a star shield for Tails.
function CoinFace({ side, className = "" }: { side: "HEADS" | "TAILS"; className?: string }) {
  const icon = side === "HEADS" ? "crown" : "shield-star";
  return (
    <span
      className={`flex h-[84px] w-[84px] items-center justify-center rounded-full ${className}`}
      style={{
        backgroundImage:
          "repeating-conic-gradient(rgba(110,78,8,0.45) 0deg 1.2deg, transparent 1.2deg 7.5deg), linear-gradient(135deg, #FFF3B0 0%, #E2B93B 30%, #A47A12 55%, #E9C44F 80%, #FFF0A6 100%)",
      }}
    >
      <span
        className="relative flex h-[70px] w-[70px] flex-col items-center justify-center rounded-full border-[1.5px] border-[rgba(120,86,10,0.55)]"
        style={{ backgroundImage: "linear-gradient(225deg, #B8860B 0%, #F5D468 30%, #FFE98F 50%, #D4A62A 72%, #9C720E 100%)" }}
      >
        <span className="absolute inset-[5px] rounded-full border border-[rgba(255,248,210,0.65)]" />
        <span className="relative">
          <MCIcon name={icon} size={32} color="rgba(255,250,220,0.8)" className="absolute -left-px -top-px" />
          <MCIcon name={icon} size={32} color="#7A5608" className="relative" />
        </span>
        <span className="font-sans-only -mt-0.5 text-[9px] font-black leading-none tracking-[1.2px] text-[#7A5608]">{side}</span>
      </span>
    </span>
  );
}

// Auto toss: the coin hops and flips about its horizontal axis (6 turns +
// the landed face), then lands.
function CoinFlip({ onLand }: { onLand: (side: "HEADS" | "TAILS") => void }) {
  const [landed] = useState(() => (Math.random() < 0.5 ? "HEADS" : "TAILS") as "HEADS" | "TAILS");
  const [spin, setSpin] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setSpin(true));
    const t = setTimeout(() => onLand(landed), 1450);
    return () => (cancelAnimationFrame(raf), clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="flex h-[150px] flex-col items-center justify-center pt-[30px] [perspective:800px]" role="status" aria-label="Flipping the coin">
      <span
        className="relative block h-[84px] w-[84px] shrink-0 [transform-style:preserve-3d]"
        style={{
          transform: `rotateX(${spin ? 6 * 360 + (landed === "HEADS" ? 0 : 180) : 0}deg)`,
          transition: "transform 1400ms cubic-bezier(0.215, 0.61, 0.355, 1)",
          animation: "coinLift 1400ms",
        }}
      >
        <CoinFace side="HEADS" className="absolute inset-0 [backface-visibility:hidden]" />
        <CoinFace side="TAILS" className="absolute inset-0 [backface-visibility:hidden] [transform:rotateX(180deg)]" />
      </span>
      <span aria-hidden className="mt-1.5 h-2 w-[67px] shrink-0 rounded-full bg-black opacity-35" style={{ animation: "coinShadow 1400ms" }} />
      <p className="mt-3 text-xs text-muted">Flipping...</p>
      <style>
        {
          "@keyframes coinLift{0%{translate:0 0;animation-timing-function:ease-out}40%{translate:0 -46px;animation-timing-function:ease-in}100%{translate:0 0}}@keyframes coinShadow{0%{scale:1;opacity:.35}40%{scale:.5 1;opacity:.05}100%{scale:1;opacity:.35}}"
        }
      </style>
    </div>
  );
}

// Port of NewMatchScreen (cricket): teams and players (or the tournament
// fixture when prefilled), venue, overs, Hard/Tape Ball, format, toss and
// Last Man Stand.
export default function CricketNewMatchPage() {
  const navigate = useAppNavigate();
  const goBack = useGoBack(`${paths.scorecard}/cricket`);
  const navState = useLocation().state as { prefill?: ScorecardPrefill; teamFixture?: TeamFixturePrefill } | null;
  const prefill = navState?.prefill;
  const teamFixture = navState?.teamFixture;
  const userId = useAuthStore((s) => s.session?.user.id);
  const createMatch = useCreateCricketMatch();
  const linkCricketMatch = useLinkCricketMatch(prefill?.gameId ?? "");

  const [teamAName, setTeamAName] = useState(prefill?.teamAName ?? teamFixture?.teamAName ?? "");
  const [teamBName, setTeamBName] = useState(prefill?.teamBName ?? teamFixture?.teamBName ?? "");
  const [teamAPlayers, setTeamAPlayers] = useState<NamedEntry[]>((prefill?.teamAPlayers ?? []).map((p) => ({ name: p.name, sourceId: p.userId })));
  const [teamBPlayers, setTeamBPlayers] = useState<NamedEntry[]>((prefill?.teamBPlayers ?? []).map((p) => ({ name: p.name, sourceId: p.userId })));
  const [oversLimit, setOversLimit] = useState<string | null>(
    teamFixture?.matchFormat === "T10" ? "10" : teamFixture?.matchFormat === "T20" ? "20" : teamFixture?.matchFormat === "ODI" ? "50" : null
  );
  const [format, setFormat] = useState<"T10" | "T20" | "ODI" | "Club" | null>(
    teamFixture && ["T10", "T20", "ODI", "Club"].includes(teamFixture.matchFormat) ? (teamFixture.matchFormat as "T10" | "T20" | "ODI" | "Club") : null
  );
  const [tossMode, setTossMode] = useState<"manual" | "auto">("manual");
  const [tossCallSide, setTossCallSide] = useState<"HEADS" | "TAILS" | null>(null);
  const [tossFlipping, setTossFlipping] = useState(false);
  const [tossResultSide, setTossResultSide] = useState<"HEADS" | "TAILS" | null>(null);
  const [tossWinner, setTossWinner] = useState<"A" | "B" | null>(null);
  const [tossDecision, setTossDecision] = useState<"BAT" | "BOWL" | null>(null);
  const [lastManStand, setLastManStand] = useState<"on" | "off">("off");
  const [venue, setVenue] = useState(prefill?.venue ?? teamFixture?.venue ?? "");
  const { data: allSports } = useSports();
  const cricketSportOptions = (allSports ?? []).filter((s) => ["hard ball", "tape ball"].includes(s.name.trim().toLowerCase()));
  const [cricketSportId, setCricketSportId] = useState<string | null>(null);
  // Starts on the site-wide sport pick when that's Hard Ball or Tape Ball.
  const globalSportId = useSportFilterStore((s) => s.sportId);
  useEffect(() => {
    if (!cricketSportId && globalSportId && cricketSportOptions.some((s) => s.id === globalSportId)) setCricketSportId(globalSportId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globalSportId, allSports]);

  // Under 10 overs an innings is only ever a T10: the other formats are
  // locked, and a format already picked switches to T10.
  const oversNumber = oversLimit ? parseInt(oversLimit, 10) : NaN;
  const onlyT10 = oversNumber > 0 && oversNumber < 10;
  useEffect(() => {
    if (onlyT10 && format !== null && format !== "T10") setFormat("T10");
  }, [onlyT10, format]);

  const validationReason =
    describeRosterIssue(teamAName, teamBName, teamAPlayers, teamBPlayers, 2) ??
    (!(prefill?.sportId ?? teamFixture?.sportId) && !cricketSportId ? "Pick Hard Ball or Tape Ball." : null) ??
    (!oversLimit || parseInt(oversLimit, 10) <= 0 ? "Set the overs per innings." : null) ??
    (!format ? "Pick a match format." : null) ??
    (!tossWinner ? "Pick who won the toss." : null) ??
    (!tossDecision ? "Pick what they chose — bat or bowl." : null);
  const isValid = !validationReason;

  const handleCreate = () => {
    if (!isValid || !userId || !oversLimit || !format || !tossWinner || !tossDecision) return;
    const { teamANames, teamBNames } = disambiguateRoster(teamAPlayers, teamBPlayers);
    createMatch.mutate(
      {
        userId,
        teamAName: teamAName.trim(),
        teamBName: teamBName.trim(),
        teamAPlayers: teamANames,
        teamBPlayers: teamBNames,
        oversLimit: parseInt(oversLimit, 10),
        format,
        tossWinner,
        tossDecision,
        venue: venue.trim() || undefined,
        lastManStand: lastManStand === "on",
        sportId: prefill?.sportId ?? teamFixture?.sportId ?? cricketSportId,
      },
      {
        onSuccess: async ({ matchId }) => {
          try {
            if (prefill) await linkCricketMatch.mutateAsync({ matchId: prefill.tournamentMatchId, cricketMatchId: matchId });
            if (teamFixture) await linkTeamFixtureScorecard(teamFixture.fixtureId, matchId, "cricket_matches");
          } catch (e) {
            Alert.alert("Match created", e instanceof Error ? e.message : "The scorecard was created but could not be linked to its fixture.");
          }
          navigate(paths.match("cricket", matchId), { replace: true });
        },
        onError: (err) => Alert.alert("Error", friendlyCricketError(err, "Could not create match.")),
      }
    );
  };

  return (
    <div className="mx-auto max-w-5xl pb-16 lg:px-8">
      <SportNewMatchHeader sport="cricket" title="New Match" subtitle="Set up your match details" onBack={goBack} />
      <div className="px-5 pt-4 lg:px-0">
        {prefill ? (
          <section className="mb-4 rounded-2xl bg-surface p-4 shadow-card">
            <div className="flex items-center">
              <p className="flex-1 truncate text-base font-bold text-ink">{teamAName}</p>
              <span className="mx-2 text-xs font-bold text-muted">VS</span>
              <p className="flex-1 truncate text-right text-base font-bold text-ink">{teamBName}</p>
            </div>
            {venue ? (
              <p className="mt-3 flex items-center gap-1.5 border-t border-border pt-3 text-xs text-muted">
                <Ionicon name="location-outline" size={14} color={colors.muted} />
                <span className="truncate">{venue}</span>
              </p>
            ) : null}
          </section>
        ) : (
          <>
            <div className="md:grid md:grid-cols-2 md:gap-4">
              <TeamCard letter="A" name={teamAName} onNameChange={setTeamAName} players={teamAPlayers} onPlayersChange={setTeamAPlayers} otherTeamName={teamBName} otherTeamPlayers={teamBPlayers} />
              <TeamCard letter="B" name={teamBName} onNameChange={setTeamBName} players={teamBPlayers} onPlayersChange={setTeamBPlayers} otherTeamName={teamAName} otherTeamPlayers={teamAPlayers} />
            </div>
            <CardSection icon="location-outline" title="Venue">
              <ScorecardVenueField value={venue} onChange={setVenue} placeholder="e.g. Karachi Cricket Ground" />
            </CardSection>
          </>
        )}

        <CardSection icon="baseball-outline" title="Overs per Innings">
          <PillRow options={OVERS_PRESETS.map((n) => ({ label: n, value: n }))} value={OVERS_PRESETS.includes(oversLimit ?? "") ? oversLimit : null} onChange={setOversLimit} />
          <p className="mb-2 mt-3 text-xs text-muted">Or enter a custom number</p>
          <FieldInput value={oversLimit ?? ""} onChange={(e) => setOversLimit(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))} placeholder="e.g. 15" inputMode="numeric" maxLength={3} aria-label="Overs per innings" />
        </CardSection>

        {!prefill?.sportId && !teamFixture?.sportId && cricketSportOptions.length > 0 && (
          <CardSection icon="baseball-outline" title="Cricket Format">
            <PillRow options={cricketSportOptions.map((s) => ({ label: s.name, value: s.id }))} value={cricketSportId} onChange={setCricketSportId} />
          </CardSection>
        )}

        <CardSection icon="trophy-outline" title="Match Format">
          <PillRow
            options={[
              { label: "T10", value: "T10" as const },
              { label: "T20", value: "T20" as const, disabled: onlyT10 },
              { label: "One Day", value: "ODI" as const, disabled: onlyT10 },
              { label: "Test", value: "Club" as const, disabled: onlyT10 },
            ]}
            value={format}
            onChange={setFormat}
          />
          {onlyT10 && <p className="mt-2 text-xs text-muted">Less than 10 overs — only T10 can be selected.</p>}
        </CardSection>

        <CardSection icon="shuffle-outline" title="Toss Mode">
          <PillRow
            options={[
              { label: "Manual Toss", value: "manual" as const },
              { label: "Auto Toss", value: "auto" as const },
            ]}
            value={tossMode}
            onChange={(mode) => {
              setTossMode(mode);
              setTossWinner(null);
              setTossCallSide(null);
              setTossFlipping(false);
              setTossResultSide(null);
            }}
          />
        </CardSection>

        {tossMode === "manual" ? (
          <div className="grid grid-cols-2 gap-3">
            <CardSection icon="trophy-outline" title="Toss Winner">
              <PillRow
                options={[
                  { label: teamAName.trim() || "Team A", value: "A" as const },
                  { label: teamBName.trim() || "Team B", value: "B" as const },
                ]}
                value={tossWinner}
                onChange={setTossWinner}
              />
            </CardSection>
            <CardSection icon="albums-outline" title="Toss Decision">
            <PillRow
              options={[
                { label: "Bat", value: "BAT" as const },
                { label: "Bowl", value: "BOWL" as const },
              ]}
              value={tossDecision}
              onChange={setTossDecision}
            />
          </CardSection>
          </div>
        ) : (
          <>
            <CardSection icon="disc-outline" title="Coin Toss">
              {tossResultSide ? (
                <div className="flex flex-col items-center">
                  <CoinFace side={tossResultSide} />
                  <p className="mt-3 text-sm font-bold text-ink">{tossResultSide === "HEADS" ? "Heads!" : "Tails!"}</p>
                  <p className="mt-1 text-xs font-semibold text-primary">{tossWinner === "A" ? teamAName.trim() || "Team A" : teamBName.trim() || "Team B"} won the toss</p>
                  <button
                    type="button"
                    onClick={() => (setTossCallSide(null), setTossResultSide(null), setTossWinner(null))}
                    className="mt-3 flex items-center gap-1.5 rounded-xl border-[1.5px] border-border px-4 py-2.5 text-xs font-semibold text-primary hover:bg-primary-light"
                  >
                    <Ionicon name="shuffle" size={14} color={colors.primary} />
                    Toss Again
                  </button>
                </div>
              ) : tossFlipping ? (
                <CoinFlip
                  onLand={(side) => {
                    setTossResultSide(side);
                    setTossFlipping(false);
                    setTossWinner(tossCallSide === side ? "A" : "B");
                  }}
                />
              ) : (
                <div>
                  <p className="mb-2 text-xs text-muted">{teamAName.trim() || "Team A"} calls heads or tails:</p>
                  <PillRow
                    options={[
                      { label: "Heads", value: "HEADS" as const },
                      { label: "Tails", value: "TAILS" as const },
                    ]}
                    value={tossCallSide}
                    onChange={setTossCallSide}
                  />
                  <p className="mt-2.5 text-xs text-muted">
                    {teamBName.trim() || "Team B"} gets {tossCallSide === "HEADS" ? "Tails" : tossCallSide === "TAILS" ? "Heads" : "the other side"}.
                  </p>
                  <button
                    type="button"
                    disabled={!tossCallSide}
                    onClick={() => {
                      // The sound is a nicety; it never blocks the toss.
                      void new Audio(coinTossUrl).play().catch(() => {});
                      setTossFlipping(true);
                    }}
                    className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-3 text-sm font-bold ${tossCallSide ? "press bg-brand text-white shadow-cta" : "bg-border text-muted"}`}
                  >
                    <Ionicon name="disc-outline" size={16} color={tossCallSide ? "white" : colors.muted} />
                    Flip Coin
                  </button>
                </div>
              )}
            </CardSection>
            <CardSection icon="albums-outline" title="Toss Decision">
            <PillRow
              options={[
                { label: "Bat", value: "BAT" as const },
                { label: "Bowl", value: "BOWL" as const },
              ]}
              value={tossDecision}
              onChange={setTossDecision}
            />
          </CardSection>
          </>
        )}

        <CardSection icon="person-outline" title="Last Man Stand">
          <PillRow
            options={[
              { label: "Last Man Not Play (Standard)", value: "off" as const },
              { label: "Last Man Play", value: "on" as const },
            ]}
            value={lastManStand}
            onChange={setLastManStand}
          />
        </CardSection>

        <StartMatchButton valid={isValid} pending={createMatch.isPending} reason={validationReason} onPress={handleCreate} />
      </div>
    </div>
  );
}
