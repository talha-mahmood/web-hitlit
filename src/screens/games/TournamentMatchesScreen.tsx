import PullToRefresh from "../../components/PullToRefresh";
import { useState } from "react";
import { useProfileNames } from "../../hooks/useProfileNames";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, Pressable, Alert, ActivityIndicator, ScrollView, Modal, TextInput, KeyboardAvoidingView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useGameDetail, useCancelGame } from "../../hooks/useGames";
import { useTournamentTeams } from "../../hooks/useTournamentTeams";
import {
  useTournamentMatches,
  useTournamentNRR,
  useLiveCricketMatches,
  useGenerateMatches,
  useGenerateNextRound,
  useGeneratePoolMatches,
  useAddManualMatch,
  useUpdateManualMatchTeams,
  useDeleteManualMatch,
  useSetMatchScorer,
  useUpdateMatchSchedule,
} from "../../hooks/useTournamentMatches";
import { useTournamentPools, useAssignTeamToPool, useRemoveTeamFromPool, useCreatePool } from "../../hooks/useTournamentPools";
import { useSetTeamManualStatus } from "../../hooks/useTournamentTeams";
import { canHostDeleteGame } from "../../lib/gameDeletion";
import type { ManualTeamStatus } from "../../lib/api/tournamentTeams";
import FieldInput from "../../components/FieldInput";
import { SectionLabel } from "../../components/GameFormControls";
import { useCricketMatch } from "../../hooks/useCricket";
import { ballRowToEvent } from "../../lib/api/cricket";
import { computeRunRate } from "../../lib/cricketScoring";
import { useAuthStore } from "../../store/authStore";
import { colors, cardShadow, heroShadow, primaryButtonShadow } from "../../constants/theme";
import { manualSportForName } from "../../lib/manualScore";
import { isCricketFamily } from "../../lib/api/sports";
import { LinkedMatchScoreDetails } from "../../components/MatchScoreDetails";
import SelectScorerModal, { type ScorerCandidate } from "../../components/SelectScorerModal";
import SetMatchTimeModal from "../../components/SetMatchTimeModal";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";
import type { Database } from "../../types/database.types";
import type { TournamentTeam } from "../../lib/api/tournamentTeams";
import { soloAwareTeamName, type TournamentMatch, type SquadVisual, type ScorecardPrefill, type ScorecardPrefillPlayer } from "../../lib/api/tournamentMatches";
import { disambiguateRoster } from "../../lib/matchNameValidation";
import type { TournamentPool } from "../../lib/api/tournamentPools";
import GradientFill from "../../components/GradientFill";
import { TeamRatingWrap } from "../../components/RatingBadge";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { SHORT_NAME_MAX_LENGTH } from "../../lib/nameValidation";
import {
  computeFixtures,
  computeStandings,
  applyHeadToHeadTiebreak,
  knockoutRoundLabel,
  getRoundWinners,
  TOURNAMENT_FORMAT_LABEL,
} from "../../lib/tournamentFixtures";

type Route = RouteProp<GamesStackParamList, "TournamentMatches">;
type Nav = NativeStackNavigationProp<GamesStackParamList, "TournamentMatches">;

// ── panels — moved here wholesale from TournamentTeamsSection so the
// Tournament Details page just links to this screen instead of rendering
// all of this inline. ─────────────────────────────────────────────────────

// Shared card header — icon-in-a-circle + title/subtitle, with an optional
// pill badge on the right. Used at the top of every card on this screen so
// they all read as the same family (Fixtures, Matches, Groups, Standings…).
function CardHeader({
  icon,
  title,
  subtitle,
  badge,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  title: string;
  subtitle?: string;
  badge?: string;
}) {
  return (
    <View className="flex-row items-center mb-3" style={{ gap: 12 }}>
      <View
        className="items-center justify-center rounded-full"
        style={{ width: 40, height: 40, backgroundColor: colors.primaryLight }}
      >
        <Ionicons name={icon} size={19} color={colors.primaryDark} />
      </View>
      <View className="flex-1">
        <Text className="text-ink font-bold text-base">{title}</Text>
        {subtitle && <Text className="text-muted text-xs mt-0.5">{subtitle}</Text>}
      </View>
      {badge && (
        <View className="bg-indigo-50 px-2.5 py-1 rounded-full">
          <Text className="text-indigo-700 text-xs font-semibold">{badge}</Text>
        </View>
      )}
    </View>
  );
}

// Flat, Home-tab-style section heading — a top divider, an uppercase muted
// label, and an optional subtitle/badge — used in place of CardHeader's
// icon-circle+card-header look wherever this tab's panels no longer wrap
// themselves in their own outer card (see the Dashboard tab's restyle: it
// now matches the Tournament Hub's Home tab, which never puts a card around
// a whole section, only around individual items like a match row).
function FlatSectionHeader({
  label,
  subtitle,
  badge,
}: {
  label: string;
  subtitle?: string;
  badge?: string;
}) {
  return (
    <>
      <View className="h-px mt-4" style={{ backgroundColor: colors.border }} />
      <View className="flex-row items-center justify-between pt-4 mb-3">
        <View className="flex-1 pr-3">
          <Text style={{ fontSize: 12, fontWeight: "700", color: colors.muted, letterSpacing: 0.3 }}>
            {label.toUpperCase()}
          </Text>
          {subtitle && <Text className="mt-1" style={{ color: colors.muted, fontSize: 12 }}>{subtitle}</Text>}
        </View>
        {badge && (
          <View style={{ backgroundColor: colors.primaryLight, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
            <Text className="font-bold" style={{ color: colors.primaryDark, fontSize: 11 }}>{badge}</Text>
          </View>
        )}
      </View>
    </>
  );
}

// Collapsible card chrome for the Dashboard (Manage) tab's own sections —
// icon-in-a-circle, bold title, muted description, and a chevron that
// toggles the content below. Same shape ManualGroupsPanel's own "Choose
// Qualified Teams" card already used, now reused for the Setup/Groups/
// Qualified Teams/Matches cards per the Manage-tab screenshot. Duplicated
// into TournamentHubScreen.tsx too, same as this file's other small
// presentational pieces.
function ManageSection({
  icon,
  title,
  description,
  defaultExpanded = true,
  badge,
  children,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  title: string;
  description?: string;
  defaultExpanded?: boolean;
  badge?: string;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  return (
    <View className="rounded-2xl bg-surface px-4" style={cardShadow}>
      <Pressable onPress={() => setExpanded((v) => !v)} className="flex-row items-center py-4" style={{ gap: 12 }}>
        <View className="items-center justify-center rounded-full" style={{ width: 40, height: 40, backgroundColor: colors.primaryLight }}>
          <Ionicons name={icon} size={19} color={colors.primaryDark} />
        </View>
        <View className="flex-1">
          <Text className="text-ink font-bold text-base">{title}</Text>
          {description && <Text className="text-muted text-xs mt-0.5">{description}</Text>}
        </View>
        {badge && (
          <View className="rounded-[10px] px-2.5 py-1 mr-2" style={{ backgroundColor: colors.primaryLight }}>
            <Text className="" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase", color: colors.primaryDark }}>{badge}</Text>
          </View>
        )}
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={20} color={colors.muted} />
      </Pressable>
      {expanded && (
        <View className="pb-4" style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 }}>
          {children}
        </View>
      )}
    </View>
  );
}

// A team's real approval status, shown as a small colored icon — blue
// person for an approved team, orange hourglass for one still pending.
function TeamStatusIcon({ status }: { status: Database["public"]["Enums"]["tournament_team_status_type"] | undefined }) {
  const pending = status !== "APPROVED";
  return (
    <View
      className="items-center justify-center rounded-lg"
      style={{ width: 28, height: 28, backgroundColor: pending ? "#FFEDD5" : "#E5EBFF" }}
    >
      <Ionicons name={pending ? "hourglass" : "person"} size={14} color={pending ? "#C2410C" : "#2F5BFF"} />
    </View>
  );
}

// Same auto-generated visual shown on game/tournament/event listing cards —
// tappable straight through to the real squad's detail page when this team
// was claimed by one (team.squad, set by "Add Team"/squad_fill_tournament_
// team), since that team genuinely *is* that squad; shows that squad's own
// name/sport/icon exactly as its own listing card does, not a reconstructed
// lookalike. Otherwise it's just a decorative per-team icon with nothing to open.
export function TeamIdentityIcon({
  team,
  size = 28,
  showRating = true,
}: {
  team: { id: string; name: string; squad: SquadVisual | null } | null;
  size?: number;
  // Off where the caller draws the rating itself (e.g. outside a clipped frame).
  showRating?: boolean;
}) {
  const navigation = useNavigation<Nav>();
  if (!team) return <View style={{ width: size, height: size }} />;
  const squad = team.squad;
  const image = squad ? (
    <GeneratedEntityVisual id={squad.id} name={squad.name} sport={squad.sport} kind={squad.kind} imageUrl={squad.imageUrl} size={size} />
  ) : (
    <GeneratedEntityVisual id={team.id} name={team.name} kind="team" size={size} />
  );
  // Rating badge for a real team (one added from the Teams section).
  const visual =
    squad && squad.kind === "team" && showRating ? (
      <TeamRatingWrap teamName={squad.name} sportName={squad.sport} size={size}>
        {image}
      </TeamRatingWrap>
    ) : (
      image
    );
  if (!squad) return visual;
  return (
    <Pressable onPress={() => navigation.navigate("SquadDetail", { squadId: squad.id })} hitSlop={6}>
      {visual}
    </Pressable>
  );
}

function FixturesPanel({
  format,
  teams,
}: {
  format: Database["public"]["Enums"]["tournament_format_type"];
  teams: { name: string; status: Database["public"]["Enums"]["tournament_team_status_type"] }[];
}) {
  const fixtures = computeFixtures(format, teams.map((t) => t.name));
  if (fixtures.length === 0) return null;
  const statusByName = new Map(teams.map((t) => [t.name, t.status]));

  return (
    <View className="px-4">
      <FlatSectionHeader label="Fixtures" subtitle="Tournament matchups" badge={TOURNAMENT_FORMAT_LABEL[format]} />
      <View style={{ gap: 8 }}>
        {fixtures.map((f, i) => (
          <View
            key={i}
            className="flex-row items-center bg-gray-50 rounded-xl px-3 py-2.5"
            style={{ gap: 10 }}
          >
            <TeamStatusIcon status={statusByName.get(f.teamA)} />
            <Text className="text-ink text-sm font-medium flex-1" numberOfLines={1}>{f.teamA}</Text>
            <View
              className="items-center justify-center rounded-full bg-gray-200"
              style={{ width: 32, height: 32 }}
            >
              <Text className="text-muted text-xs font-bold">VS</Text>
            </View>
            <Text className="text-ink text-sm font-medium flex-1 text-right" numberOfLines={1}>
              {f.teamB ?? "Bye"}
            </Text>
            {f.teamB ? <TeamStatusIcon status={statusByName.get(f.teamB)} /> : <View style={{ width: 28 }} />}
          </View>
        ))}
      </View>
    </View>
  );
}

// Only rendered once a match actually has a linked scorecard — reads the
// same ball-by-ball log Live Scoring does and sums it directly (just total
// runs/legal balls, not the full batting/bowling breakdown) since that's
// all a run rate needs.
export function MatchRunRates({ cricketMatchId }: { cricketMatchId: string }) {
  const { data: cricketMatch } = useCricketMatch(cricketMatchId);
  if (!cricketMatch) return null;

  const rates = cricketMatch.cricket_innings.map((inn) => {
    const balls = inn.cricket_balls.map(ballRowToEvent);
    const runs = balls.reduce((sum, b) => sum + b.runsBatted + b.extraRuns, 0);
    const legalBalls = balls.filter((b) => b.extraType !== "WIDE" && b.extraType !== "NOBALL" && b.extraType !== "PENALTY").length;
    return {
      battingTeam: inn.batting_team as "A" | "B",
      runRate: computeRunRate(runs, legalBalls),
      hasBalls: legalBalls > 0,
    };
  });
  const rateFor = (side: "A" | "B") => rates.find((r) => r.battingTeam === side && r.hasBalls);
  const a = rateFor("A");
  const b = rateFor("B");
  if (!a && !b) return null;

  return (
    <View className="flex-row items-center justify-between mt-1">
      <Text className="text-muted text-xs" numberOfLines={1}>
        {a ? `${cricketMatch.team_a_name} RR: ${a.runRate.toFixed(2)}` : ""}
      </Text>
      <Text className="text-muted text-xs" numberOfLines={1}>
        {b ? `${cricketMatch.team_b_name} RR: ${b.runRate.toFixed(2)}` : ""}
      </Text>
    </View>
  );
}

// Once a match is completed, the single-match "current run rate" it was
// showing while live isn't the useful number anymore — what actually
// matters at that point is each team's NET run rate across the whole
// tournament stage (the same figure already shown in Standings), reusing
// the already-computed nrrByTeam map rather than deriving anything new.
export function MatchNetRunRates({
  teamAId,
  teamBId,
  teamAName,
  teamBName,
  nrrByTeam,
}: {
  teamAId?: string | null;
  teamBId?: string | null;
  teamAName: string;
  teamBName: string;
  nrrByTeam: Map<string, number> | undefined;
}) {
  const a = teamAId ? nrrByTeam?.get(teamAId) : undefined;
  const b = teamBId ? nrrByTeam?.get(teamBId) : undefined;
  if (a === undefined && b === undefined) return null;

  const formatNrr = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(3)}`;

  return (
    <View className="flex-row items-center mt-1" style={{ gap: 8 }}>
      <Text className="text-muted text-xs" style={{ flex: 1 }} numberOfLines={1}>
        {a !== undefined ? `${teamAName} NRR: ${formatNrr(a)}` : ""}
      </Text>
      <Text className="text-muted text-xs" style={{ flex: 1, textAlign: "right" }} numberOfLines={1}>
        {b !== undefined ? `${teamBName} NRR: ${formatNrr(b)}` : ""}
      </Text>
    </View>
  );
}

// "Oct 15 · 9:00 AM" — same short style used for chat timestamps elsewhere
// in the app, just date+time together since a match card needs both.
export function formatMatchSchedule(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-PK", { month: "short", day: "numeric" });
  const time = d.toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
  return `${date} · ${time}`;
}

// Small top-right status pill every card carries — Completed (settled,
// green-tinted), Live (red, once its linked cricket scorecard is actually
// IN_PROGRESS — see liveCricketMatchIds), or Upcoming (muted) — independent
// of the ready-to-score pill, which is about who can act on the match right
// now, not its status.
export function StatusPill({ completed, live }: { completed: boolean; live?: boolean }) {
  const label = completed ? "Completed" : live ? "Live" : "Upcoming";
  const color = completed ? colors.primaryDark : live ? "#DC2626" : "#2F5BFF";
  const bg = completed ? colors.primaryLight : live ? colors.dangerLight : colors.infoLight;
  return (
    <View className="px-2.5 py-1 rounded-full" style={{ backgroundColor: bg }}>
      <Text className="text-xs font-bold" style={{ color }}>{label}</Text>
    </View>
  );
}

// A not-yet-generated future bracket round's match, shown as a "TBD vs TBD"
// placeholder — same card shape as a real MatchRow's upcoming state, just
// with no team names/actions yet, since who plays it depends on winners
// that aren't decided until earlier rounds finish. Nothing in the database
// backs this; it's pure display math (see the preview computation in
// MatchesPanel) and disappears the instant the host actually generates that
// round for real.
function TbdMatchRow({ matchNumber }: { matchNumber: number }) {
  return (
    <View
      className="rounded-2xl px-3 py-2.5"
      style={{ backgroundColor: colors.background, ...cardShadow, opacity: 0.65 }}
    >
      <View className="flex-row items-center justify-between mb-1.5">
        <Text className="text-muted text-xs font-bold">Match {matchNumber}</Text>
        <StatusPill completed={false} />
      </View>
      <View className="flex-row items-center mb-2" style={{ gap: 10 }}>
        <View style={{ width: 30, height: 30 }} />
        <Text className="flex-1 font-bold" style={{ color: colors.muted, fontSize: 14 }} numberOfLines={1}>
          TBD
        </Text>
      </View>
      <View className="flex-row items-center" style={{ gap: 10 }}>
        <View style={{ width: 30, height: 30 }} />
        <Text className="flex-1 font-bold" style={{ color: colors.muted, fontSize: 14 }} numberOfLines={1}>
          TBD
        </Text>
      </View>
    </View>
  );
}

// Every future bracket round from here to the Final, as TBD placeholder
// rows — teamsEnteringNextRound is how many winners the current round will
// produce (= its match count, since byes only ever happen in round 1, long
// past by the time there's a "next round" to preview). Pure display math,
// nothing persisted.
function computeBracketPreviewRounds(teamsEnteringNextRound: number): { label: string; matchCount: number }[] {
  const rounds: { label: string; matchCount: number }[] = [];
  let teams = teamsEnteringNextRound;
  while (teams >= 2) {
    const matchCount = Math.floor(teams / 2);
    rounds.push({ label: knockoutRoundLabel(teams), matchCount });
    teams = matchCount;
  }
  return rounds;
}

function BracketPreviewRounds({ rounds }: { rounds: { label: string; matchCount: number }[] }) {
  return (
    <>
      {rounds.map((r) => (
        <View key={r.label} className="mt-4">
          <Text className="text-muted text-xs font-semibold mb-2">{r.label} · Upcoming</Text>
          <View style={{ gap: 8 }}>
            {Array.from({ length: r.matchCount }, (_, i) => (
              <TbdMatchRow key={i} matchNumber={i + 1} />
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

export function MatchRow({
  match,
  matchNumber,
  isEligible,
  isHost,
  isAssignedScorer,
  scorerName,
  teamAStatus,
  teamBStatus,
  nrrByTeam,
  liveCricketMatchIds,
  onGoToScorecard,
  onEnterScoreManually,
  onSelectScorer,
  onSetTime,
  onViewDetails,
  onWatchScorecard,
}: {
  match: TournamentMatch;
  matchNumber: number;
  // Each team's real roster status — drives the blue (approved) vs. yellow
  // (still FORMING/PENDING) TeamStatusIcon next to its name.
  teamAStatus?: Database["public"]["Enums"]["tournament_team_status_type"];
  teamBStatus?: Database["public"]["Enums"]["tournament_team_status_type"];
  nrrByTeam?: Map<string, number>;
  // Cricket scorecards currently IN_PROGRESS — same set the "Live Now"
  // section is built from — so this card's own status pill can show "Live"
  // instead of "Upcoming" while it's actually being scored.
  liveCricketMatchIds?: Set<string>;
  // True once the venue is booked and both teams are set — the same bar
  // "Go To Scorecard"/"Enter Score Manually" always required, now checked
  // per match instead of only the single earliest one.
  isEligible: boolean;
  // The host never scores directly from here — they assign a scorer
  // instead (see onSelectScorer) — unless they've assigned themselves, in
  // which case they also get the two scoring buttons below their own
  // "Select Scorer" row.
  isHost: boolean;
  isAssignedScorer: boolean;
  scorerName?: string | null;
  onGoToScorecard?: () => void;
  onEnterScoreManually?: () => void;
  onSelectScorer?: () => void;
  // Host-only manual scheduling — opens SetMatchTimeModal for this match.
  onSetTime?: () => void;
  // Shown instead of the scoring buttons while the match isn't ready yet
  // (venue not booked, or no scorer assigned) — explains why in an alert
  // rather than leaving dead space where the mockup shows "View match
  // details".
  onViewDetails?: () => void;
  // Any tournament player (not just the scorer/host) can open the cricket
  // scorecard once one exists (match.cricket_match_id) — read-only for
  // everyone but the assigned scorer, enforced inside LiveScoringScreen
  // itself. Separate from onGoToScorecard, which also handles the "no
  // scorecard yet" case by routing into match CREATION — a viewer must
  // never land there.
  onWatchScorecard?: () => void;
}) {
  const teamAName = match.team_a?.name ?? "TBD";
  const teamBName = match.team_b?.name ?? "Bye";
  const showScoringButtons = isEligible && isAssignedScorer;
  const showSelectScorer = isEligible && isHost;
  const isReady = isEligible && (isAssignedScorer || isHost);
  const canWatch = !!match.cricket_match_id && !!onWatchScorecard;
  const isLive = !!match.cricket_match_id && !!liveCricketMatchIds?.has(match.cricket_match_id);

  if (match.status === "COMPLETED") {
    const resultLabel = match.is_draw
      ? "Draw"
      : match.winner_team
        ? `${match.winner_team.name} won`
        : match.team_b
          ? "—"
          : `${teamAName} advances`; // a bye, auto-completed at generation
    return (
      <View
        className="rounded-2xl px-3 py-2.5"
        style={{ backgroundColor: colors.background, ...cardShadow }}
      >
        <View className="flex-row items-center justify-between mb-1.5">
          <Text className="text-muted text-xs font-bold">
            Match {matchNumber}
            {match.scheduled_at ? ` · ${formatMatchSchedule(match.scheduled_at)}` : ""}
            {match.venue_name ? ` · ${match.venue_name}` : ""}
          </Text>
          <StatusPill completed />
        </View>
        <View className="flex-row items-center mb-2" style={{ gap: 10 }}>
          <TeamIdentityIcon team={match.team_a} size={30} />
          <Text className="flex-1 font-bold" style={{ color: colors.ink, fontSize: 14 }} numberOfLines={1}>{teamAName}</Text>
        </View>
        <View className="flex-row items-center" style={{ gap: 10 }}>
          <TeamIdentityIcon team={match.team_b} size={30} />
          <Text className="flex-1 font-bold" style={{ color: colors.ink, fontSize: 14 }} numberOfLines={1}>{teamBName}</Text>
        </View>
        <Text className="text-primary text-xs font-semibold mt-1.5">{resultLabel}</Text>
        {match.cricket_match_id && !match.manual_score && (
          <MatchNetRunRates
            teamAId={match.team_a?.id}
            teamBId={match.team_b?.id}
            teamAName={teamAName}
            teamBName={teamBName}
            nrrByTeam={nrrByTeam}
          />
        )}
        <LinkedMatchScoreDetails match={match} />
        {canWatch && (
          <Pressable
            onPress={onWatchScorecard}
            className="items-center rounded-2xl mt-2"
            style={{ paddingVertical: 10, borderWidth: 1.5, borderColor: colors.border }}
          >
            <Text className="text-ink text-xs font-semibold">View Scorecard</Text>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View
      className="rounded-2xl px-3 py-2.5"
      style={{ backgroundColor: colors.background, ...cardShadow }}
    >
      <View className="flex-row items-center justify-between mb-1.5">
        <Text
          className="text-xs font-bold"
          style={{ color: isReady ? colors.primaryDark : colors.muted }}
        >
          Match {matchNumber}
        </Text>
        <StatusPill completed={false} live={isLive} />
      </View>
      {match.scheduled_at ? (
        onSetTime ? (
          // Already scheduled, but still tappable for the host — re-opens
          // the same modal so the time and/or venue can be changed, not
          // just set once.
          <Pressable onPress={onSetTime} hitSlop={6} className="flex-row items-center mb-1.5" style={{ gap: 4 }}>
            <Ionicons name="calendar-outline" size={12} color={colors.muted} />
            <Text className="text-muted text-xs flex-shrink" numberOfLines={1}>
              {formatMatchSchedule(match.scheduled_at)}
              {match.venue_name ? ` · ${match.venue_name}` : ""}
            </Text>
            <Ionicons name="pencil" size={10} color={colors.muted} />
          </Pressable>
        ) : (
          <Text className="text-muted text-xs mb-1.5" numberOfLines={1}>
            {formatMatchSchedule(match.scheduled_at)}
            {match.venue_name ? ` · ${match.venue_name}` : ""}
          </Text>
        )
      ) : onSetTime ? (
        <Pressable onPress={onSetTime} hitSlop={6} className="flex-row items-center mb-1.5" style={{ gap: 4 }}>
          <Ionicons name="calendar-outline" size={12} color={colors.primary} />
          <Text className="text-primary text-xs font-semibold">Set time & venue</Text>
        </Pressable>
      ) : (
        <Text className="text-muted text-xs mb-1.5">Not scheduled yet</Text>
      )}
      <View className="flex-row items-center mb-2" style={{ gap: 10 }}>
        <TeamIdentityIcon team={match.team_a} size={30} />
        <Text className="flex-1 font-bold" style={{ color: colors.ink, fontSize: 14 }} numberOfLines={1}>{teamAName}</Text>
      </View>
      <View className="flex-row items-center" style={{ gap: 10 }}>
        <TeamIdentityIcon team={match.team_b} size={30} />
        <Text className="flex-1 font-bold" style={{ color: colors.ink, fontSize: 14 }} numberOfLines={1}>{teamBName}</Text>
      </View>
      {match.cricket_match_id && !match.manual_score && <MatchRunRates cricketMatchId={match.cricket_match_id} />}
      <LinkedMatchScoreDetails match={match} />
      {isReady ? (
        <View style={{ gap: 8, marginTop: 12 }}>
          {showScoringButtons && (
            <>
              <Pressable onPress={onGoToScorecard} style={cardShadow}>
                <GradientFill className="flex-row items-center justify-between rounded-2xl px-4" style={{ paddingVertical: 14 }}>
                  <View className="flex-row items-center" style={{ gap: 8 }}>
                    <Ionicons name="clipboard-outline" size={17} color="white" />
                    <Text className="text-jazba-white font-bold text-sm">Score this Match</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="white" />
                </GradientFill>
              </Pressable>
              <Pressable
                onPress={onEnterScoreManually}
                className="flex-row items-center justify-between bg-surface border border-primary rounded-2xl px-4"
                style={{ paddingVertical: 14 }}
              >
                <View className="flex-row items-center" style={{ gap: 8 }}>
                  <Ionicons name="pencil-outline" size={17} color={colors.primary} />
                  <Text className="text-primary font-bold text-sm">Enter Score Manually</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.primary} />
              </Pressable>
            </>
          )}
          {showSelectScorer && (() => {
            // The scorer candidate list suffixes the host's own name with
            // " (Host)" (see scorerCandidates below) — a long real name plus
            // that suffix was overflowing past the card's edge, so the name
            // alone gets truncated (numberOfLines) while "(Host)" always
            // renders in full as its own non-shrinking Text.
            const isHostScorer = !!scorerName?.endsWith(" (Host)");
            const baseScorerName = isHostScorer ? scorerName!.slice(0, -" (Host)".length) : scorerName;
            return (
              <Pressable
                onPress={onSelectScorer}
                className="flex-row items-center justify-between bg-surface border border-primary rounded-2xl px-4"
                style={{ paddingVertical: 14 }}
              >
                <View className="flex-row items-center flex-1" style={{ gap: 8 }}>
                  <Ionicons name="person-add-outline" size={17} color={colors.primary} />
                  <Text className="text-primary font-bold text-sm flex-shrink" numberOfLines={1}>
                    {scorerName ? `Scorer: ${baseScorerName}` : "Select Scorer"}
                  </Text>
                  {isHostScorer && <Text className="text-primary font-bold text-sm">(Host)</Text>}
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.primary} style={{ marginLeft: 8 }} />
              </Pressable>
            );
          })()}
          {/* The host/scorer's own buttons above already open LiveScoring
              for them — this is for anyone else who's ready (e.g. the host
              when they're not the one scoring) to watch once scoring has
              actually started. */}
          {!showScoringButtons && canWatch && (
            <Pressable
              onPress={onWatchScorecard}
              className="items-center rounded-2xl"
              style={{ paddingVertical: 12, borderWidth: 1.5, borderColor: colors.primary }}
            >
              <Text className="text-primary text-sm font-semibold">Watch Live</Text>
            </Pressable>
          )}
        </View>
      ) : canWatch ? (
        <Pressable
          onPress={onWatchScorecard}
          className="items-center rounded-2xl mt-3"
          style={{ paddingVertical: 12, borderWidth: 1.5, borderColor: colors.primary }}
        >
          <Text className="text-primary text-sm font-semibold">Watch Live</Text>
        </Pressable>
      ) : onViewDetails ? (
        <Pressable
          onPress={onViewDetails}
          className="items-center rounded-2xl mt-3"
          style={{ paddingVertical: 12, borderWidth: 1.5, borderColor: colors.border }}
        >
          <Text className="text-ink text-sm font-semibold">View match details</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// A round's teams-in-round count (for the label) and label — league round 1
// is the round-robin group stage, not a bracket round; everything else
// (knockout's own round 1, and every round 2+ in either format, since
// playoffs are always single-elimination) uses the bracket label derived
// from how many distinct teams entered that round.
function roundLabel(format: Database["public"]["Enums"]["tournament_format_type"], round: number, roundMatches: TournamentMatch[]): string {
  if (format === "LEAGUE" && round === 1) return "League Stage";
  // Manual stages are named by the host (e.g. "Quarter-Final", "Semi-Final",
  // a custom name) rather than derived from bracket size — every match in a
  // round carries that same name (see addManualMatch), so any one of them
  // has it; "Round N" is only a fallback for a round that somehow has none.
  if (format === "MANUAL") return roundMatches[0]?.manual_stage_name || `Round ${round}`;
  const teamIds = new Set<string>();
  for (const m of roundMatches) {
    if (m.team_a_id) teamIds.add(m.team_a_id);
    if (m.team_b_id) teamIds.add(m.team_b_id);
  }
  return knockoutRoundLabel(teamIds.size);
}

export type PointsSection = { key: string; label: string; teams: { id: string; name: string }[]; matches: TournamentMatch[] };

// Shared by the Dashboard tab's own Points sub-tab and the Tournament Hub's
// Points tab — turns "this tournament's pools + every match" into an
// ordered list of standings sections: one per group (built only from that
// group's own matches), then one per stage/round beyond the group stage
// (semifinal, final, ...) in whatever order they were generated/added —
// so a group-based tournament's points table keeps going stage by stage
// once the group stage finishes, instead of stopping at the group tables.
// A tournament with no pools at all (League, or a Manual tournament that
// never set up groups) keeps today's single flat table — nothing changes
// there, see the pools.length === 0 branch below.
export function computePointsSections(
  format: Database["public"]["Enums"]["tournament_format_type"],
  pools: TournamentPool[],
  teams: { id: string; name: string; pool_id: string | null }[],
  matches: TournamentMatch[]
): PointsSection[] {
  if (pools.length === 0) {
    // A Manual tournament that never set up groups keeps one flat combined
    // table — the host is adding a small, informal set of matches by hand,
    // with no group/stage structure to break it apart by.
    if (format === "MANUAL") {
      return [{ key: "all", label: "Standings", teams: teams.map((t) => ({ id: t.id, name: t.name })), matches }];
    }
    if (format !== "LEAGUE" && format !== "KNOCKOUT") return [];

    // League's own round 1 is its round-robin "League Stage" (every team
    // against every other, one combined table); Knockout has no such stage
    // at all — round 1 is already its first single-elimination round. Either
    // way, every round after that is single-elimination, so each gets its
    // own stage section (Quarter-Final, Semi-Final, Final, ...), continuing
    // automatically as the host generates each next round — same
    // round-by-round bracket logic MatchesPanel itself already uses.
    const rounds = Array.from(new Set(matches.map((m) => m.round))).sort((a, b) => a - b);
    const sections: PointsSection[] = [];
    for (const round of rounds) {
      const roundMatches = matches.filter((m) => m.round === round);
      const isLeagueStage = format === "LEAGUE" && round === 1;
      const teamIds = new Set<string>();
      roundMatches.forEach((m) => {
        if (m.team_a_id) teamIds.add(m.team_a_id);
        if (m.team_b_id) teamIds.add(m.team_b_id);
      });
      sections.push({
        key: `round-${round}`,
        label: roundLabel(format, round, roundMatches),
        teams: isLeagueStage
          ? teams.map((t) => ({ id: t.id, name: t.name }))
          : teams.filter((t) => teamIds.has(t.id)).map((t) => ({ id: t.id, name: t.name })),
        matches: roundMatches,
      });
    }
    return sections;
  }

  const poolByTeamId = new Map(teams.map((t) => [t.id, t.pool_id]));
  // POOL format tags a group-stage match with its own pool_id directly.
  // Manual format never sets match.pool_id (every match is host-added by
  // hand, see ManualMatchesPanel) — a group-stage match there is inferred
  // instead, from both teams still belonging to, and playing within, the
  // same group. Anything else (a cross-group pairing, or POOL format's own
  // pool_id-less playoff rounds) belongs to a later stage.
  const groupIdForMatch = (m: TournamentMatch): string | null => {
    if (m.pool_id) return m.pool_id;
    if (!m.team_a_id || !m.team_b_id) return null;
    const a = poolByTeamId.get(m.team_a_id);
    const b = poolByTeamId.get(m.team_b_id);
    return a && a === b ? a : null;
  };

  const sections: PointsSection[] = pools.map((pool) => ({
    key: pool.id,
    label: `${pool.name} Standings`,
    teams: teams.filter((t) => t.pool_id === pool.id).map((t) => ({ id: t.id, name: t.name })),
    matches: matches.filter((m) => groupIdForMatch(m) === pool.id),
  }));

  const stageMatches = matches.filter((m) => !!m.team_a_id && !!m.team_b_id && groupIdForMatch(m) === null);
  const rounds = Array.from(new Set(stageMatches.map((m) => m.round))).sort((a, b) => a - b);
  for (const round of rounds) {
    const roundMatches = stageMatches.filter((m) => m.round === round);
    const teamIds = new Set<string>();
    roundMatches.forEach((m) => {
      if (m.team_a_id) teamIds.add(m.team_a_id);
      if (m.team_b_id) teamIds.add(m.team_b_id);
    });
    sections.push({
      key: `round-${round}`,
      label: roundLabel(format === "MANUAL" ? "MANUAL" : "KNOCKOUT", round, roundMatches),
      teams: teams.filter((t) => teamIds.has(t.id)).map((t) => ({ id: t.id, name: t.name })),
      matches: roundMatches,
    });
  }

  return sections;
}

// The All/Upcoming/Completed filter and the tournament-stage pills are
// purely a display filter over whichever matches a round/pool/playoff
// section would already render — they never touch the round-completion,
// qualification or standings computations above (those always see every
// match, unfiltered), so there's no risk of the filter UI silently
// breaking bracket advancement.
export type MatchStatusFilter = "ALL" | "UPCOMING" | "COMPLETED";

function matchPassesStatusFilter(match: TournamentMatch, filter: MatchStatusFilter): boolean {
  if (filter === "ALL") return true;
  if (filter === "COMPLETED") return match.status === "COMPLETED";
  return match.status !== "COMPLETED";
}

// The full ranking used everywhere standings decide something (the points
// table display, a round-robin's own playoff seeding, a group's
// qualifiers) — points → wins → NRR (computeStandings), then a 2-team
// head-to-head swap on anything still tied (applyHeadToHeadTiebreak).
function rankStandings(
  teams: { id: string; name: string }[],
  matches: TournamentMatch[],
  nrrByTeam: Map<string, number> | undefined
) {
  return applyHeadToHeadTiebreak(computeStandings(teams, matches, nrrByTeam), matches);
}

function MatchesPanel({
  gameId,
  format,
  approvedTeams,
  requiredTeams,
  isHost,
  isVenueBooked,
  currentUserId,
  statusFilter,
  stageFilter,
  nrrByTeam,
  teamStatusById,
  liveCricketMatchIds,
  getScorerName,
  onGoToScorecard,
  onEnterScoreManually,
  onSelectScorer,
  onSetTime,
  onViewDetails,
  onWatchScorecard,
}: {
  gameId: string;
  format: Database["public"]["Enums"]["tournament_format_type"];
  approvedTeams: { id: string; name: string }[];
  requiredTeams: number;
  isHost: boolean;
  isVenueBooked: boolean;
  currentUserId?: string;
  statusFilter: MatchStatusFilter;
  stageFilter: string | null;
  nrrByTeam: Map<string, number> | undefined;
  teamStatusById: Map<string, Database["public"]["Enums"]["tournament_team_status_type"]>;
  liveCricketMatchIds: Set<string>;
  getScorerName: (match: TournamentMatch) => string | null;
  onGoToScorecard: (match: TournamentMatch) => void;
  onEnterScoreManually: (match: TournamentMatch) => void;
  onSelectScorer: (match: TournamentMatch) => void;
  onSetTime: (match: TournamentMatch) => void;
  onViewDetails: (match: TournamentMatch) => void;
  onWatchScorecard: (match: TournamentMatch) => void;
}) {
  const { data: matches, isLoading } = useTournamentMatches(gameId);
  const generateMatches = useGenerateMatches(gameId);
  const generateNextRound = useGenerateNextRound(gameId);

  if (isLoading) return null;

  const hasMatches = (matches?.length ?? 0) > 0;
  const canGenerate = requiredTeams > 0 && approvedTeams.length === requiredTeams;

  if (!hasMatches) {
    if (!isHost) return null;
    return (
      <View className="px-4">
        <FlatSectionHeader
          label="Matches"
          subtitle={
            canGenerate
              ? "All teams are approved — generate the matchups"
              : `Waiting on team approvals (${approvedTeams.length}/${requiredTeams || "—"})`
          }
        />
        {canGenerate ? (
          <Pressable
            onPress={() =>
              generateMatches.mutate(
                { format, teams: approvedTeams },
                { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not generate matches.")) }
              )
            }
            disabled={generateMatches.isPending}
          >
            <GradientFill className="flex-row items-center justify-center rounded-full py-3" style={{ gap: 8 }}>
              {generateMatches.isPending ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <>
                  <Ionicons name="git-network-outline" size={16} color="white" />
                  <Text className="text-jazba-white text-sm font-bold">Generate Matches</Text>
                </>
              )}
            </GradientFill>
          </Pressable>
        ) : (
          <Text className="text-muted text-xs">
            Matches will be available once all {requiredTeams || "—"} teams are approved ({approvedTeams.length}/
            {requiredTeams || "—"} so far).
          </Text>
        )}
      </View>
    );
  }

  const allMatches = matches ?? [];
  const rounds = Array.from(new Set(allMatches.map((m) => m.round))).sort((a, b) => a - b);
  const latestRound = rounds[rounds.length - 1];
  const latestRoundMatches = allMatches.filter((m) => m.round === latestRound);
  const isLatestLeagueGroupStage = format === "LEAGUE" && latestRound === 1;

  // Bracket rounds (knockout's own round 1, or any playoff round) advance
  // from the round's actual winners. A league's round-1 group stage instead
  // seeds its first playoff round from the standings' top finishers, once
  // every group-stage match is done.
  const bracketWinners = !isLatestLeagueGroupStage ? getRoundWinners(latestRoundMatches) : null;
  const isChampionDecided = bracketWinners !== null && bracketWinners.length === 1;
  const canAdvanceBracket = bracketWinners !== null && bracketWinners.length > 1;

  const isGroupStageComplete = isLatestLeagueGroupStage && latestRoundMatches.every((m) => m.status === "COMPLETED");
  const standings = isGroupStageComplete ? rankStandings(approvedTeams, allMatches, nrrByTeam) : [];
  const playoffSize = approvedTeams.length >= 4 ? 4 : Math.min(2, approvedTeams.length);
  const playoffTeams = standings.slice(0, playoffSize).map((s) => ({ id: s.teamId, name: s.name }));

  // Knockout only (a league round-robin already lists its whole fixture set
  // in one round, nothing left to preview) — every future round all the way
  // to the Final, shown as TBD placeholders until the host actually
  // generates each one for real.
  const previewRounds =
    !isLatestLeagueGroupStage && statusFilter !== "COMPLETED"
      ? computeBracketPreviewRounds(latestRoundMatches.length)
      : [];

  return (
    <View className="px-4">
      <FlatSectionHeader label="Matches" badge={TOURNAMENT_FORMAT_LABEL[format]} />

      {rounds.map((round, idx) => {
        const roundMatches = allMatches.filter((m) => m.round === round);
        const stageKey = roundLabel(format, round, roundMatches);
        if (stageFilter !== null && stageFilter !== stageKey) return null;
        const visibleMatches = roundMatches.filter((m) => matchPassesStatusFilter(m, statusFilter));
        if (visibleMatches.length === 0) return null;
        return (
          <View key={round} className={idx > 0 ? "mt-4" : undefined}>
            <Text className="text-ink text-sm font-bold mb-2">{stageKey}</Text>
            <View style={{ gap: 8 }}>
              {visibleMatches.map((m, mi) => (
                <MatchRow
                  key={m.id}
                  match={m}
                  matchNumber={mi + 1}
                  isEligible={!!m.team_a && !!m.team_b}
                  isHost={isHost}
                  isAssignedScorer={!!currentUserId && m.scorer_user_id === currentUserId}
                  scorerName={getScorerName(m)}
                  teamAStatus={m.team_a ? teamStatusById.get(m.team_a.id) : undefined}
                  teamBStatus={m.team_b ? teamStatusById.get(m.team_b.id) : undefined}
                  nrrByTeam={nrrByTeam}
                  liveCricketMatchIds={liveCricketMatchIds}
                  onGoToScorecard={() => onGoToScorecard(m)}
                  onEnterScoreManually={() => onEnterScoreManually(m)}
                  onSelectScorer={() => onSelectScorer(m)}
                  onSetTime={isHost ? () => onSetTime(m) : undefined}
                  onViewDetails={() => onViewDetails(m)}
                  onWatchScorecard={() => onWatchScorecard(m)}
                />
              ))}
            </View>
          </View>
        );
      })}

      <BracketPreviewRounds rounds={previewRounds} />

      {isHost && canAdvanceBracket && bracketWinners && (
        <Pressable
          onPress={() =>
            generateNextRound.mutate(
              { round: latestRound + 1, teams: bracketWinners },
              { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not generate the next round.")) }
            )
          }
          disabled={generateNextRound.isPending}
          className="mt-4"
        >
          <GradientFill className="flex-row items-center justify-center rounded-full py-3" style={{ gap: 8 }}>
            {generateNextRound.isPending ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <>
                <Ionicons name="git-network-outline" size={16} color="white" />
                <Text className="text-jazba-white text-sm font-bold">
                  Generate {knockoutRoundLabel(bracketWinners.length)} Matches
                </Text>
              </>
            )}
          </GradientFill>
        </Pressable>
      )}

      {isHost && isGroupStageComplete && playoffTeams.length >= 2 && (
        <Pressable
          onPress={() =>
            generateNextRound.mutate(
              { round: 2, teams: playoffTeams },
              { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not generate the playoffs.")) }
            )
          }
          disabled={generateNextRound.isPending}
          className="mt-4"
        >
          <GradientFill className="flex-row items-center justify-center rounded-full py-3" style={{ gap: 8 }}>
            {generateNextRound.isPending ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <>
                <Ionicons name="trophy-outline" size={16} color="white" />
                <Text className="text-jazba-white text-sm font-bold">
                  Generate {knockoutRoundLabel(playoffTeams.length)} Playoffs (Top {playoffTeams.length})
                </Text>
              </>
            )}
          </GradientFill>
        </Pressable>
      )}

      {isChampionDecided && bracketWinners && (
        <View className="bg-primary-light rounded-xl py-3 items-center mt-4">
          <Text className="text-primary-dark" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 15.5, letterSpacing: 0.8, textTransform: "uppercase" }}>🏆 Champion: {bracketWinners[0].name}</Text>
        </View>
      )}
    </View>
  );
}

// Display metadata for a Manual-format team's tournament-progression status
// — entirely separate from TeamStatusIcon/tournament_team_status_type above,
// which is about roster formation (FORMING/APPROVED/etc.), not progression.
const MANUAL_STATUS_META: Record<
  ManualTeamStatus,
  { label: string; pillClassName: string; textClassName: string; icon: React.ComponentProps<typeof Ionicons>["name"]; iconColor: string }
> = {
  PENDING: { label: "Pending", pillClassName: "bg-gray-100", textClassName: "text-muted", icon: "time-outline", iconColor: colors.muted },
  QUALIFIED: { label: "Qualified", pillClassName: "bg-green-50", textClassName: "text-primary", icon: "checkmark-circle", iconColor: colors.primary },
  KNOCKED_OUT: { label: "Knocked Out", pillClassName: "bg-red-50", textClassName: "text-red-600", icon: "close-circle", iconColor: "#DC2626" },
  CHAMPION: { label: "Champion", pillClassName: "bg-amber-50", textClassName: "text-amber-700", icon: "trophy", iconColor: colors.warning },
};

// Bottom sheet the host uses to pick one team for one side of a manual
// pairing — same shell/pattern as SelectScorerModal, scoped to this screen
// since it's only ever used by Manual format's match builder/editor. The
// caller is responsible for excluding Knocked Out teams from `teams` —
// this modal just lists whatever it's given.
function SelectMatchTeamModal({
  visible,
  onClose,
  teams,
  excludeId,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  teams: { id: string; name: string }[];
  // The team already picked for this pairing's other side — excluded so a
  // team can't be set to play itself.
  excludeId?: string | null;
  onSelect: (team: { id: string; name: string }) => void;
}) {
  const insets = useSafeAreaInsets();
  const selectable = teams.filter((t) => t.id !== excludeId);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="bg-sheet rounded-t-[26px]"
          style={{ paddingBottom: 20 + insets.bottom, maxHeight: "75%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="items-center pt-2.5 pb-1">
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border }} />
          </View>
          <View className="flex-row items-start justify-between px-5 pt-3 pb-4">
            <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase" }}>
              Select Team
            </Text>
            <Pressable
              onPress={onClose}
              className="items-center justify-center"
              style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised }}
              hitSlop={6}
            >
              <Ionicons name="close" size={18} color={colors.ink} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 4 }} bounces={false}>
            {selectable.length === 0 ? (
              <Text className="text-muted text-sm text-center py-6">No eligible teams available.</Text>
            ) : (
              selectable.map((team) => (
                <Pressable
                  key={team.id}
                  onPress={() => onSelect(team)}
                  className="flex-row items-center rounded-2xl px-4 py-3 mb-2"
                  style={{ gap: 10, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface }}
                >
                  <Text className="text-ink font-semibold text-sm flex-1" numberOfLines={1}>
                    {team.name}
                  </Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// A single Team A / Team B picker pair, shared by the "Add Match" inline
// form and the "Edit Match" sheet below — each box opens SelectMatchTeamModal
// for its own side. `teams` should already exclude Knocked Out teams.
function TeamVsTeamPicker({
  teams,
  teamA,
  teamB,
  onPickA,
  onPickB,
}: {
  teams: { id: string; name: string }[];
  teamA: { id: string; name: string } | null;
  teamB: { id: string; name: string } | null;
  onPickA: (team: { id: string; name: string }) => void;
  onPickB: (team: { id: string; name: string }) => void;
}) {
  const [pickingSide, setPickingSide] = useState<"A" | "B" | null>(null);
  return (
    <>
      <View className="flex-row items-center" style={{ gap: 10 }}>
        <Pressable
          onPress={() => setPickingSide("A")}
          className="flex-1 rounded-xl px-3 py-2.5"
          style={{ borderWidth: 1.5, borderColor: teamA ? colors.primary : colors.border, backgroundColor: colors.surface }}
        >
          <Text className="text-xs text-muted">Team A</Text>
          <Text className="text-ink text-sm font-semibold" numberOfLines={1}>{teamA?.name ?? "Pick a team"}</Text>
        </Pressable>
        <Text className="text-muted text-xs font-bold">VS</Text>
        <Pressable
          onPress={() => setPickingSide("B")}
          className="flex-1 rounded-xl px-3 py-2.5"
          style={{ borderWidth: 1.5, borderColor: teamB ? colors.primary : colors.border, backgroundColor: colors.surface }}
        >
          <Text className="text-xs text-muted">Team B</Text>
          <Text className="text-ink text-sm font-semibold" numberOfLines={1}>{teamB?.name ?? "Pick a team"}</Text>
        </Pressable>
      </View>
      <SelectMatchTeamModal
        visible={pickingSide !== null}
        onClose={() => setPickingSide(null)}
        teams={teams}
        excludeId={pickingSide === "A" ? teamB?.id : teamA?.id}
        onSelect={(team) => {
          if (pickingSide === "A") onPickA(team);
          else onPickB(team);
          setPickingSide(null);
        }}
      />
    </>
  );
}

// Bottom sheet for re-picking an existing manual match's two teams — opened
// from the pencil icon on a match's card. Remounted fresh per match (keyed
// by match id at the call site) so its draft always starts from that
// match's current teams.
function ManualMatchEditorModal({
  visible,
  onClose,
  teams,
  initialTeamA,
  initialTeamB,
  onSave,
  submitting,
}: {
  visible: boolean;
  onClose: () => void;
  teams: { id: string; name: string }[];
  initialTeamA: { id: string; name: string } | null;
  initialTeamB: { id: string; name: string } | null;
  onSave: (teamA: { id: string; name: string }, teamB: { id: string; name: string }) => void;
  submitting: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [teamA, setTeamA] = useState(initialTeamA);
  const [teamB, setTeamB] = useState(initialTeamB);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="bg-sheet rounded-t-[26px] px-5 pt-5"
          style={{ paddingBottom: 24 + insets.bottom, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="flex-row items-center justify-between mb-4">
            <Text className="text-lg font-bold text-ink">Edit Match</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={colors.muted} />
            </Pressable>
          </View>
          <TeamVsTeamPicker teams={teams} teamA={teamA} teamB={teamB} onPickA={setTeamA} onPickB={setTeamB} />
          <Pressable
            onPress={() => teamA && teamB && onSave(teamA, teamB)}
            disabled={!teamA || !teamB || submitting}
            className="mt-4"
          >
            <GradientFill
              className="flex-row items-center justify-center rounded-full py-3"
              style={{ gap: 8, opacity: !teamA || !teamB ? 0.5 : 1 }}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Text className="text-jazba-white text-sm font-bold">Save Changes</Text>
              )}
            </GradientFill>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// Bottom sheet listing Pending/Qualified/Knocked Out/Champion — tapping an
// option reports it straight to the caller, which decides whether that
// particular transition needs a confirmation (see ManualTeamsPanel).
function ManualTeamStatusModal({
  visible,
  onClose,
  teamName,
  currentStatus,
  onSelect,
  submitting,
}: {
  visible: boolean;
  onClose: () => void;
  teamName: string;
  currentStatus: ManualTeamStatus;
  onSelect: (status: ManualTeamStatus) => void;
  submitting: boolean;
}) {
  const insets = useSafeAreaInsets();
  const options: ManualTeamStatus[] = ["PENDING", "QUALIFIED", "KNOCKED_OUT", "CHAMPION"];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="bg-sheet rounded-t-[26px]"
          style={{ paddingBottom: 20 + insets.bottom, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="items-center pt-2.5 pb-1">
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border }} />
          </View>
          <View className="flex-row items-start justify-between px-5 pt-3 pb-4">
            <View className="flex-1">
              <Text className="text-ink font-extrabold" style={{ fontSize: 20 }} numberOfLines={1}>
                {teamName}
              </Text>
              <Text className="text-muted" style={{ fontSize: 13.5, marginTop: 2 }}>
                Set this team's tournament status
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              className="items-center justify-center"
              style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised }}
              hitSlop={6}
            >
              <Ionicons name="close" size={18} color={colors.ink} />
            </Pressable>
          </View>
          <View style={{ paddingHorizontal: 20, paddingBottom: 4, gap: 8 }}>
            {options.map((opt) => {
              const meta = MANUAL_STATUS_META[opt];
              const isCurrent = opt === currentStatus;
              return (
                <Pressable
                  key={opt}
                  onPress={() => onSelect(opt)}
                  disabled={submitting}
                  className="flex-row items-center rounded-2xl px-4 py-3"
                  style={{
                    gap: 10,
                    borderWidth: 1.5,
                    borderColor: isCurrent ? colors.primary : colors.border,
                    backgroundColor: isCurrent ? colors.primaryLight : colors.surface,
                  }}
                >
                  <Ionicons name={meta.icon} size={18} color={isCurrent ? colors.primaryDark : meta.iconColor} />
                  <Text
                    className="flex-1 font-semibold text-sm"
                    style={{ color: isCurrent ? colors.primaryDark : colors.ink }}
                  >
                    {meta.label}
                  </Text>
                  {isCurrent && <Ionicons name="checkmark" size={16} color={colors.primaryDark} />}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

// Manual format's "Groups" card — replaces the old flat "Teams" list (every
// team in one ungrouped column) with host-created groups ("Group 1",
// "Group 2", ...), each showing just its own assigned teams. Each team still
// carries the same Pending/Qualified/Knocked Out/Champion status as before
// (ManualTeamStatusModal, tournament_teams.manual_status) — marking a team
// "Qualified" while it's shown under "Group 1" *is* "this team qualified
// from Group 1"; there's no separate per-group qualifier flag to track.
// Entirely host-driven: nothing here is ever set by a match result
// automatically. Knocked Out and Champion ask for confirmation first since
// they're the most consequential; Pending and Qualified apply immediately.
// Same bottom-sheet shape as CreateTeamModal — creating a group is an
// occasional setup action, so it lives behind its own small modal (opened
// from the "+ Add Group" link below) rather than taking up permanent space
// in the main "Choose Qualified Teams" card.
function CreateGroupModal({
  visible,
  onClose,
  onSubmit,
  submitting,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (name: string) => void;
  submitting: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState("");

  const handleCreate = () => {
    if (!name.trim()) return;
    onSubmit(name.trim());
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <KeyboardAvoidingView behavior="padding">
          <View
            className="bg-sheet rounded-t-[26px] px-5 pt-5"
            style={{ paddingBottom: 32 + insets.bottom, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
          >
            <View className="flex-row items-center justify-between mb-1">
              <Text className="text-lg font-bold text-ink">Add Group</Text>
              <Pressable onPress={onClose} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>
            <Text className="text-muted text-sm mb-2">
              Organize teams into groups so you can choose which ones qualify from each.
            </Text>

            <SectionLabel title="Group Name" required />
            <FieldInput value={name} onChangeText={setName} placeholder="e.g. Group 3" maxLength={40} autoFocus />

            <Pressable
              onPress={handleCreate}
              disabled={!name.trim() || submitting}
              className="mt-6"
              style={name.trim() ? primaryButtonShadow : undefined}
            >
              {name.trim() ? (
                <GradientFill className="rounded-xl py-4 items-center">
                  {submitting ? <ActivityIndicator color="white" /> : <Text className="font-semibold text-base text-jazba-white">Add Group</Text>}
                </GradientFill>
              ) : (
                <View className="rounded-xl py-4 items-center bg-gray-200">
                  {submitting ? <ActivityIndicator color="white" /> : <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 18.5, letterSpacing: 0.8, textTransform: "uppercase" }}>Add Group</Text>}
                </View>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

// Manual format's "Choose Qualified Teams" card — host-created groups
// ("Group 1", "Group 2", ...), each showing just its own assigned teams.
// Each team still carries the same Pending/Qualified/Knocked Out/Champion
// status as before (ManualTeamStatusModal, tournament_teams.manual_status)
// — marking a team "Qualified" while it's shown under "Group 1" *is* "this
// team qualified from Group 1"; there's no separate per-group qualifier
// flag to track. Entirely host-driven: nothing here is ever set by a match
// result automatically. Knocked Out and Champion ask for confirmation first
// since they're the most consequential; Pending and Qualified apply
// immediately. Collapsed behind a dropdown by default, same as the
// Game/Tournament Details card on GameDetailScreen.
function ManualGroupsPanel({
  gameId,
  teams,
  pools,
  isHost,
  startedTeamIds,
}: {
  gameId: string;
  teams: { id: string; name: string; manualStatus: ManualTeamStatus; poolId: string | null }[];
  pools: TournamentPool[];
  isHost: boolean;
  // A team already paired into a match that's scoring/finished can no
  // longer be removed from its group (or moved to a different one) —
  // enforce_pool_assignment blocks it server-side regardless, this just
  // keeps the control from being offered at all once that's the case.
  startedTeamIds: Set<string>;
}) {
  const setStatus = useSetTeamManualStatus(gameId);
  const createPool = useCreatePool(gameId);
  const assignTeam = useAssignTeamToPool(gameId);
  const removeFromPool = useRemoveTeamFromPool(gameId);
  const [statusModalTeam, setStatusModalTeam] = useState<{ id: string; name: string; manualStatus: ManualTeamStatus } | null>(null);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [openPoolId, setOpenPoolId] = useState<string | null>(null);

  if (teams.length === 0) return null;
  const champion = teams.find((t) => t.manualStatus === "CHAMPION");
  const unassigned = teams.filter((t) => !t.poolId);

  const handleSelectStatus = (status: ManualTeamStatus) => {
    if (!statusModalTeam) return;
    const proceed = () =>
      setStatus.mutate(
        { teamId: statusModalTeam.id, manualStatus: status },
        {
          onSuccess: () => setStatusModalTeam(null),
          onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not update the team's status.")),
        }
      );
    if (status === "KNOCKED_OUT" || status === "CHAMPION") {
      Alert.alert(
        status === "CHAMPION" ? "Mark as Champion?" : "Knock Out This Team?",
        status === "CHAMPION"
          ? `${statusModalTeam.name} will be shown as the Tournament Champion.`
          : `${statusModalTeam.name} won't be selectable for future matches, unless you reverse this later.`,
        [{ text: "Cancel", style: "cancel" }, { text: "Confirm", onPress: proceed }]
      );
    } else {
      proceed();
    }
  };

  const handleCreateGroup = (name: string) => {
    createPool.mutate(name, {
      onSuccess: () => setCreateGroupOpen(false),
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not create the group.")),
    });
  };

  const handleAssign = (teamId: string, teamName: string, poolId: string, poolName: string) => {
    assignTeam.mutate(
      { teamId, poolId },
      { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, `Could not add "${teamName}" to ${poolName}.`)) }
    );
  };

  const handleRemoveFromGroup = (teamId: string, teamName: string, poolName: string) => {
    Alert.alert("Remove from Group", `Remove "${teamName}" from ${poolName}? You can add it to a group again afterward.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () =>
          removeFromPool.mutate(teamId, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, `Could not remove "${teamName}" from the group.`)),
          }),
      },
    ]);
  };

  // showRemove is only ever true for a team already in a group (there's
  // nothing to remove an unassigned team from) — see the two call sites below.
  // variant "card" is a standalone rounded row (inside a group's expanded
  // team list); "list" is a flat divider row (the Qualified Teams card,
  // matching the Manage-tab screenshot's plain list look).
  const renderTeamRow = (t: { id: string; name: string; manualStatus: ManualTeamStatus; poolId: string | null }, showRemove: boolean, variant: "card" | "list" = "card") => {
    const meta = MANUAL_STATUS_META[t.manualStatus];
    const pool = t.poolId ? pools.find((p) => p.id === t.poolId) : undefined;
    const canRemove = showRemove && isHost && pool && !startedTeamIds.has(t.id);
    return (
      <View
        key={t.id}
        className={variant === "card" ? "flex-row items-center justify-between rounded-2xl px-3 py-2.5" : "flex-row items-center justify-between border-b border-border py-3"}
        style={variant === "card" ? { gap: 8, backgroundColor: colors.background } : { gap: 8 }}
      >
        <Pressable
          onPress={() => isHost && setStatusModalTeam(t)}
          disabled={!isHost}
          className="flex-row items-center justify-between flex-1"
          style={{ gap: 10 }}
        >
          <Text className="text-ink text-base font-medium flex-1" numberOfLines={1}>
            {t.name}
          </Text>
          {/* Still-Pending reads as an action to take ("Select Status"),
              not a status worth displaying — Qualified/Knocked Out/Champion
              are real outcomes worth their own pill once chosen. */}
          {t.manualStatus === "PENDING" ? (
            <View
              className="flex-row items-center rounded-full px-3 py-1.5"
              style={{ gap: 4, borderWidth: 1.5, borderColor: colors.primary }}
            >
              <Text className="text-sm font-bold text-primary">Select Status</Text>
              <Ionicons name="chevron-down" size={14} color={colors.primary} />
            </View>
          ) : (
            <View className={`flex-row items-center rounded-full px-3 py-1.5 ${meta.pillClassName}`} style={{ gap: 4 }}>
              <Ionicons name={meta.icon} size={14} color={meta.iconColor} />
              <Text className={`text-sm font-bold ${meta.textClassName}`}>{meta.label}</Text>
            </View>
          )}
        </Pressable>
        {canRemove && (
          <Pressable
            onPress={() => handleRemoveFromGroup(t.id, t.name, pool!.name)}
            disabled={removeFromPool.isPending}
            hitSlop={8}
          >
            <Ionicons name="close-circle" size={20} color={colors.muted} />
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <>
      <View className="mx-4 mt-4">
        <ManageSection icon="layers-outline" title="Groups (Optional)" description="Create and manage groups for the tournament.">
          {pools.length > 0 && (
            <View className="flex-row flex-wrap mb-3" style={{ gap: 10 }}>
              {pools.map((pool) => {
                const teamsInPool = teams.filter((t) => t.poolId === pool.id);
                const open = openPoolId === pool.id;
                return (
                  <View key={pool.id} style={{ flexBasis: "47%", flexGrow: 1 }}>
                    <Pressable
                      onPress={() => setOpenPoolId((id) => (id === pool.id ? null : pool.id))}
                      className="flex-row items-center rounded-2xl px-3.5 py-3"
                      style={{ gap: 10, backgroundColor: colors.background }}
                    >
                      <View className="items-center justify-center rounded-full" style={{ width: 32, height: 32, backgroundColor: colors.primaryLight }}>
                        <Ionicons name="people-outline" size={15} color={colors.primaryDark} />
                      </View>
                      <View className="flex-1">
                        <Text className="text-ink font-bold text-sm" numberOfLines={1}>{pool.name}</Text>
                        <Text className="text-muted text-xs">{teamsInPool.length} {teamsInPool.length === 1 ? "Team" : "Teams"}</Text>
                      </View>
                      <Ionicons name={open ? "chevron-up" : "chevron-forward"} size={16} color={colors.muted} />
                    </Pressable>
                    {open && (
                      <View className="mt-2" style={{ gap: 8 }}>
                        {teamsInPool.length === 0 ? (
                          <Text className="text-muted text-sm px-1">No teams assigned yet.</Text>
                        ) : (
                          teamsInPool.map((t) => renderTeamRow(t, true, "card"))
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}

          {isHost && (
            <Pressable
              onPress={() => setCreateGroupOpen(true)}
              className="flex-row items-center justify-center rounded-full py-3"
              style={{ gap: 6, borderWidth: 1.5, borderColor: colors.primary }}
            >
              <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
              <Text className="font-bold text-sm" style={{ color: colors.primary }}>Add Group</Text>
            </Pressable>
          )}

          {isHost && pools.length > 0 && unassigned.length > 0 && (
            <View className="mt-3 pt-3 border-t border-border">
              <Text className="text-ink text-sm font-bold mb-3">Add to a Group</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingRight: 4 }}>
                {unassigned.map((t) => (
                  <View key={t.id} className="border border-border rounded-2xl bg-gray-50 p-4" style={{ width: 200 }}>
                    <Text className="text-ink text-base font-bold mb-3" numberOfLines={1}>
                      {t.name}
                    </Text>
                    <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                      {pools.map((pool) => (
                        <Pressable
                          key={pool.id}
                          onPress={() => handleAssign(t.id, t.name, pool.id, pool.name)}
                          disabled={assignTeam.isPending}
                          className="rounded-lg px-3.5 py-2.5 border border-primary"
                        >
                          <Text className="text-sm font-bold text-primary">{pool.name}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>
          )}
        </ManageSection>
      </View>

      <View className="mx-4 mt-4">
        <ManageSection icon="people-outline" title="Qualified Teams" description="Choose and manage the teams that qualified for this tournament.">
          {champion && (
            <View className="bg-primary-light rounded-xl py-3 items-center mb-3">
              <Text className="text-primary-dark" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 15.5, letterSpacing: 0.8, textTransform: "uppercase" }}>🏆 Tournament Champion: {champion.name}</Text>
            </View>
          )}
          <View>{teams.map((t) => renderTeamRow(t, false, "list"))}</View>
        </ManageSection>
      </View>

      {statusModalTeam && (
        <ManualTeamStatusModal
          visible
          onClose={() => setStatusModalTeam(null)}
          teamName={statusModalTeam.name}
          currentStatus={statusModalTeam.manualStatus}
          onSelect={handleSelectStatus}
          submitting={setStatus.isPending}
        />
      )}

      <CreateGroupModal
        visible={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        onSubmit={handleCreateGroup}
        submitting={createPool.isPending}
      />
    </>
  );
}

// Preset stage names the host can quickly pick from when starting a brand
// new round/stage, plus a free-text option — "Flexible Stage Management"
// requires custom names too, so this is a starting point, not a fixed list.
const MANUAL_STAGE_PRESETS = ["Round of 16", "Quarter-Final", "Semi-Final", "Final", "Third Place"];

// Manual format's Matches panel — a drop-in replacement for MatchesPanel
// (same prop shape, minus `format` since it's always "MANUAL") used only
// when the tournament's format is Manual. Unlike every other format, no
// pairing or qualification is ever computed: the host adds every match by
// hand, into any stage he names (any of the presets above, or a custom
// name), and can edit or remove a match afterward. Which teams "qualify"
// for a stage is simply whichever teams the host pairs there — see
// ManualTeamsPanel for the separate, explicit Pending/Qualified/Knocked
// Out/Champion status every team also carries. MatchRow itself (shared
// with every other format) stays completely unchanged — the Edit/Remove
// controls are rendered around it here instead.
function ManualMatchesPanel({
  gameId,
  teams,
  pools,
  isHost,
  currentUserId,
  statusFilter,
  stageFilter,
  nrrByTeam,
  teamStatusById,
  liveCricketMatchIds,
  getScorerName,
  onGoToScorecard,
  onEnterScoreManually,
  onSelectScorer,
  onSetTime,
  onViewDetails,
  onWatchScorecard,
}: {
  gameId: string;
  teams: { id: string; name: string; manualStatus: ManualTeamStatus }[];
  // The host's own groups (ManualGroupsPanel) — when any exist, adding a
  // match asks which one it counts toward, same way Pool format's matches
  // already carry their own pool_id; see computePointsSections, which reads
  // this directly instead of only ever inferring a match's group from both
  // teams' own assignment.
  pools: TournamentPool[];
  isHost: boolean;
  currentUserId?: string;
  statusFilter: MatchStatusFilter;
  stageFilter: string | null;
  nrrByTeam: Map<string, number> | undefined;
  teamStatusById: Map<string, Database["public"]["Enums"]["tournament_team_status_type"]>;
  liveCricketMatchIds: Set<string>;
  getScorerName: (match: TournamentMatch) => string | null;
  onGoToScorecard: (match: TournamentMatch) => void;
  onEnterScoreManually: (match: TournamentMatch) => void;
  onSelectScorer: (match: TournamentMatch) => void;
  onSetTime: (match: TournamentMatch) => void;
  onViewDetails: (match: TournamentMatch) => void;
  onWatchScorecard: (match: TournamentMatch) => void;
}) {
  const insets = useSafeAreaInsets();
  const { data: matches, isLoading } = useTournamentMatches(gameId);
  const addManualMatch = useAddManualMatch(gameId);
  const updateManualMatchTeams = useUpdateManualMatchTeams(gameId);
  const deleteManualMatch = useDeleteManualMatch(gameId);
  const [draftTeamA, setDraftTeamA] = useState<{ id: string; name: string } | null>(null);
  const [draftTeamB, setDraftTeamB] = useState<{ id: string; name: string } | null>(null);
  const [targetRound, setTargetRound] = useState<number | null>(null);
  const [newStageName, setNewStageName] = useState("");
  const [editingMatch, setEditingMatch] = useState<TournamentMatch | null>(null);
  // "unset" (not yet picked) only ever matters while pools exist — see
  // groupPickRequired below. null is itself a real choice ("No Group",
  // for a cross-group stage like Semi-Final/Final), not "not chosen yet".
  const [draftPoolId, setDraftPoolId] = useState<string | null | "unset">("unset");
  // Add-match form now lives behind a modal (the Manage-tab screenshot's
  // own "+ Add a Match" button) instead of always inline — same fields/
  // validation/mutation as before, just a different presentation.
  const [addMatchOpen, setAddMatchOpen] = useState(false);

  if (isLoading) return null;

  // Prevents a knocked-out team from being selected for future matches by
  // default — the host can only get one back into the picker by reversing
  // its status first (see ManualTeamsPanel), not via any override here.
  const pickableTeams = teams.filter((t) => t.manualStatus !== "KNOCKED_OUT").map((t) => ({ id: t.id, name: t.name }));

  // Once a Final-stage match has crowned a champion (see
  // crownFinalWinnerIfApplicable), the tournament is over — no further
  // matches can be added, regardless of how many teams would otherwise be
  // eligible.
  const champion = teams.find((t) => t.manualStatus === "CHAMPION") ?? null;

  const allMatches = matches ?? [];
  const hasMatches = allMatches.length > 0;
  const canAddMatches = isHost && !champion && pickableTeams.length >= 2;
  const rounds = Array.from(new Set(allMatches.map((m) => m.round))).sort((a, b) => a - b);
  const latestRound = rounds.length > 0 ? rounds[rounds.length - 1] : 0;
  const effectiveRound = targetRound ?? (latestRound || 1);
  const newRoundNumber = latestRound + 1;
  const isNewStage = effectiveRound === newRoundNumber;
  const existingStageName = allMatches.find((m) => m.round === effectiveRound)?.manual_stage_name ?? null;
  // The Final stage (any case, preset or custom-typed) is capped at exactly
  // one match tournament-wide — this checks across every round, not just
  // the one currently targeted, so a host can't work around the cap by
  // naming a second, different round "Final" too.
  const finalStageHasMatch = allMatches.some((m) => (m.manual_stage_name ?? "").trim().toLowerCase() === "final");
  const targetStageName = (isNewStage ? newStageName : existingStageName ?? "").trim();
  const finalStageLimitReached = targetStageName.toLowerCase() === "final" && finalStageHasMatch;
  // Once the host has set groups up at all, every new match must say which
  // one it's for — including "No Group", for a cross-group stage like
  // Semi-Final/Final — so it's never silently left unset.
  const groupPickRequired = pools.length > 0;
  const groupPicked = !groupPickRequired || draftPoolId !== "unset";

  const handleAddMatch = () => {
    if (!draftTeamA || !draftTeamB || !groupPicked) return;
    const stageName = isNewStage ? newStageName.trim() : existingStageName || `Round ${effectiveRound}`;
    if (isNewStage && !stageName) return;
    if (stageName.toLowerCase() === "final" && finalStageHasMatch) {
      Alert.alert("Final Stage Full", "Only one match can be added to the Final stage.");
      return;
    }
    const sortOrder = allMatches.filter((m) => m.round === effectiveRound).length;
    addManualMatch.mutate(
      {
        round: effectiveRound,
        stageName,
        sortOrder,
        teamAId: draftTeamA.id,
        teamBId: draftTeamB.id,
        poolId: draftPoolId === "unset" ? null : draftPoolId,
      },
      {
        onSuccess: () => {
          setDraftTeamA(null);
          setDraftTeamB(null);
          setDraftPoolId("unset");
          setAddMatchOpen(false);
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not add the match.")),
      }
    );
  };

  const handleSaveEdit = (teamA: { id: string; name: string }, teamB: { id: string; name: string }) => {
    if (!editingMatch) return;
    updateManualMatchTeams.mutate(
      { matchId: editingMatch.id, teamAId: teamA.id, teamBId: teamB.id },
      {
        onSuccess: () => setEditingMatch(null),
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not update the match.")),
      }
    );
  };

  const handleDeleteMatch = (match: TournamentMatch) => {
    Alert.alert("Remove Match", "Remove this match? This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () =>
          deleteManualMatch.mutate(match.id, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not remove the match.")),
          }),
      },
    ]);
  };

  const addMatchForm = canAddMatches ? (
    <View>
      {rounds.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 10 }}>
          {rounds.map((r) => {
            const label = allMatches.find((m) => m.round === r)?.manual_stage_name || `Round ${r}`;
            return (
              <Pressable
                key={r}
                onPress={() => setTargetRound(r)}
                className="rounded-full px-4 py-2.5"
                style={{
                  borderWidth: 1.5,
                  borderColor: effectiveRound === r ? colors.primary : colors.border,
                  backgroundColor: effectiveRound === r ? colors.primaryLight : colors.surface,
                }}
              >
                <Text className="text-sm font-bold" style={{ color: effectiveRound === r ? colors.primaryDark : colors.muted }} numberOfLines={1}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setTargetRound(newRoundNumber)}
            className="flex-row items-center rounded-full px-4 py-2.5"
            style={{
              gap: 5,
              borderWidth: 1.5,
              borderColor: effectiveRound === newRoundNumber ? colors.primary : colors.border,
              backgroundColor: effectiveRound === newRoundNumber ? colors.primaryLight : colors.surface,
            }}
          >
            <Ionicons name="add" size={16} color={effectiveRound === newRoundNumber ? colors.primaryDark : colors.muted} />
            <Text className="text-sm font-bold" style={{ color: effectiveRound === newRoundNumber ? colors.primaryDark : colors.muted }}>
              New Stage
            </Text>
          </Pressable>
        </ScrollView>
      )}

      {isNewStage && (
        <View className="mb-3">
          <Text className="text-ink text-sm font-bold mb-2">Name this stage</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
            {MANUAL_STAGE_PRESETS.map((preset) => {
              // The Final preset is greyed out (not hidden) once a Final
              // match already exists anywhere in the tournament — selecting
              // it anyway would just show the same "already full" message.
              const presetBlocked = preset.toLowerCase() === "final" && finalStageHasMatch;
              return (
                <Pressable
                  key={preset}
                  onPress={() => setNewStageName(preset)}
                  disabled={presetBlocked}
                  className="rounded-full px-4 py-2.5"
                  style={{
                    borderWidth: 1.5,
                    borderColor: newStageName === preset ? colors.primary : colors.border,
                    backgroundColor: newStageName === preset ? colors.primaryLight : colors.surface,
                    opacity: presetBlocked ? 0.4 : 1,
                  }}
                >
                  <Text className="text-sm font-bold" style={{ color: newStageName === preset ? colors.primaryDark : colors.muted }}>
                    {preset}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <FieldInput maxLength={SHORT_NAME_MAX_LENGTH}
            value={newStageName}
            onChangeText={setNewStageName}
            placeholder="Or type a custom stage name"
            compact
          />
        </View>
      )}

      {finalStageLimitReached ? (
        <View className="rounded-xl px-3.5 py-3" style={{ backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border }}>
          <Text className="text-muted text-sm">
            Only one match is allowed in the Final stage, and it's already been added. Pick a different stage to add more matches.
          </Text>
        </View>
      ) : (
        <>
          {groupPickRequired && (
            <View className="mb-3">
              <Text className="text-ink text-sm font-bold mb-2">Which group is this match for?</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {pools.map((pool) => (
                  <Pressable
                    key={pool.id}
                    onPress={() => setDraftPoolId(pool.id)}
                    className="rounded-full px-4 py-2.5"
                    style={{
                      borderWidth: 1.5,
                      borderColor: draftPoolId === pool.id ? colors.primary : colors.border,
                      backgroundColor: draftPoolId === pool.id ? colors.primaryLight : colors.surface,
                    }}
                  >
                    <Text className="text-sm font-bold" style={{ color: draftPoolId === pool.id ? colors.primaryDark : colors.muted }} numberOfLines={1}>
                      {pool.name}
                    </Text>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => setDraftPoolId(null)}
                  className="rounded-full px-4 py-2.5"
                  style={{
                    borderWidth: 1.5,
                    borderColor: draftPoolId === null ? colors.primary : colors.border,
                    backgroundColor: draftPoolId === null ? colors.primaryLight : colors.surface,
                  }}
                >
                  <Text className="text-sm font-bold" style={{ color: draftPoolId === null ? colors.primaryDark : colors.muted }}>
                    No Group
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
          )}

          <TeamVsTeamPicker teams={pickableTeams} teamA={draftTeamA} teamB={draftTeamB} onPickA={setDraftTeamA} onPickB={setDraftTeamB} />

          <Pressable
            onPress={handleAddMatch}
            disabled={!draftTeamA || !draftTeamB || !groupPicked || (isNewStage && !newStageName.trim()) || addManualMatch.isPending}
            className="mt-3"
          >
            <GradientFill
              className="flex-row items-center justify-center rounded-full py-3.5"
              style={{ gap: 8, opacity: !draftTeamA || !draftTeamB || !groupPicked || (isNewStage && !newStageName.trim()) ? 0.5 : 1 }}
            >
              {addManualMatch.isPending ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <>
                  <Ionicons name="add-circle-outline" size={18} color="white" />
                  <Text className="text-jazba-white text-base font-bold">
                    Add to {isNewStage ? newStageName.trim() || "New Stage" : existingStageName || `Round ${effectiveRound}`}
                  </Text>
                </>
              )}
            </GradientFill>
          </Pressable>
        </>
      )}
    </View>
  ) : null;

  const addMatchModal = (
    <Modal visible={addMatchOpen} animationType="slide" transparent onRequestClose={() => setAddMatchOpen(false)}>
      <View className="flex-1 bg-black/40 justify-end">
        <KeyboardAvoidingView behavior="padding">
          <ScrollView
            className="bg-sheet rounded-t-[26px] px-5 pt-5"
            style={{ maxHeight: "85%" }}
            contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
          >
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-lg font-bold text-ink">Add a Match</Text>
              <Pressable onPress={() => setAddMatchOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>
            {addMatchForm}
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );

  if (!hasMatches) {
    if (!isHost) return null;
    return (
      <View className="mx-4 mt-4">
        <ManageSection icon="calendar-outline" title="Matches" description="Add this tournament's first match by hand." badge={TOURNAMENT_FORMAT_LABEL.MANUAL}>
          {canAddMatches ? (
            addMatchForm
          ) : (
            <Text className="text-muted text-xs">Add at least 2 eligible teams to this tournament before creating matches.</Text>
          )}
        </ManageSection>
      </View>
    );
  }

  return (
    <View className="mx-4 mt-4">
      <ManageSection icon="calendar-outline" title="Matches" description="View and manage tournament matches." badge={TOURNAMENT_FORMAT_LABEL.MANUAL}>
        {rounds.map((round, idx) => {
          const roundMatches = allMatches.filter((m) => m.round === round);
          const stageKey = roundLabel("MANUAL", round, roundMatches);
          if (stageFilter !== null && stageFilter !== stageKey) return null;
          const visibleMatches = roundMatches.filter((m) => matchPassesStatusFilter(m, statusFilter));
          if (visibleMatches.length === 0) return null;
          return (
            <View key={round} className={idx > 0 ? "mt-4" : undefined}>
              <View
                className="self-start rounded-full px-4 py-2 mb-3"
                style={{ backgroundColor: colors.primaryDark }}
              >
                <Text className="text-[#0B0B14]" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 16, letterSpacing: 0.8, textTransform: "uppercase" }}>{stageKey}</Text>
              </View>
              <View style={{ gap: 8 }}>
                {visibleMatches.map((m, mi) => (
                  <View key={m.id}>
                    {isHost && m.status !== "COMPLETED" && (
                      <View className="flex-row justify-end mb-1" style={{ gap: 14 }}>
                        <Pressable onPress={() => setEditingMatch(m)} hitSlop={8} className="flex-row items-center" style={{ gap: 5 }}>
                          <Ionicons name="pencil-outline" size={16} color={colors.muted} />
                          <Text className="text-muted text-sm font-bold">Edit</Text>
                        </Pressable>
                        <Pressable onPress={() => handleDeleteMatch(m)} hitSlop={8} className="flex-row items-center" style={{ gap: 5 }}>
                          <Ionicons name="trash-outline" size={16} color="#DC2626" />
                          <Text className="text-sm font-bold" style={{ color: "#DC2626" }}>Remove</Text>
                        </Pressable>
                      </View>
                    )}
                    <MatchRow
                      match={m}
                      matchNumber={mi + 1}
                      isEligible={!!m.team_a && !!m.team_b}
                      isHost={isHost}
                      isAssignedScorer={!!currentUserId && m.scorer_user_id === currentUserId}
                      scorerName={getScorerName(m)}
                      teamAStatus={m.team_a ? teamStatusById.get(m.team_a.id) : undefined}
                      teamBStatus={m.team_b ? teamStatusById.get(m.team_b.id) : undefined}
                      nrrByTeam={nrrByTeam}
                      liveCricketMatchIds={liveCricketMatchIds}
                      onGoToScorecard={() => onGoToScorecard(m)}
                      onEnterScoreManually={() => onEnterScoreManually(m)}
                      onSelectScorer={() => onSelectScorer(m)}
                      onSetTime={isHost ? () => onSetTime(m) : undefined}
                      onViewDetails={() => onViewDetails(m)}
                      onWatchScorecard={() => onWatchScorecard(m)}
                    />
                  </View>
                ))}
              </View>
            </View>
          );
        })}

        {champion ? (
          <View className="bg-primary-light rounded-xl py-3 items-center mt-4">
            <Text className="text-primary-dark text-xs font-semibold">
              🏆 {champion.name} won the Final — tournament complete, no further matches can be added
            </Text>
          </View>
        ) : (
          canAddMatches && (
            <Pressable
              onPress={() => setAddMatchOpen(true)}
              className="flex-row items-center justify-center rounded-full py-3 mt-4"
              style={{ gap: 6, borderWidth: 1.5, borderColor: colors.primary }}
            >
              <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
              <Text className="font-bold text-sm" style={{ color: colors.primary }}>Add a Match</Text>
            </Pressable>
          )
        )}
      </ManageSection>

      {addMatchModal}

      {editingMatch && (
        <ManualMatchEditorModal
          key={editingMatch.id}
          visible
          onClose={() => setEditingMatch(null)}
          teams={pickableTeams}
          initialTeamA={editingMatch.team_a}
          initialTeamB={editingMatch.team_b}
          onSave={handleSaveEdit}
          submitting={updateManualMatchTeams.isPending}
        />
      )}
    </View>
  );
}

export function StandingsPanel({
  teams,
  matches,
  label = "Standings",
  nrrByTeam,
  showNRR,
  onShare,
}: {
  teams: { id: string; name: string }[];
  matches: TournamentMatch[];
  label?: string;
  nrrByTeam?: Map<string, number>;
  // NRR only exists for cricket (see useTournamentNRR) — other sports just
  // show Team/P/W/D/L/Pts, same as before.
  showNRR?: boolean;
  // Optional — only the Tournament Hub's Points tab passes this (a small
  // "Share" pill next to the group's title); the Dashboard tab's own
  // Standings/Points usage never does, so this is purely additive and
  // changes nothing about how it renders there.
  onShare?: () => void;
}) {
  const standings = rankStandings(teams, matches, nrrByTeam);
  if (standings.length === 0 || standings.every((s) => s.played === 0)) return null;

  return (
    <View className="mx-4 mt-4 rounded-2xl bg-surface p-4" style={cardShadow}>
      <View className="flex-row items-center">
        <View className="flex-1">
          <CardHeader icon="stats-chart-outline" title={label} />
        </View>
        {onShare && (
          <Pressable
            onPress={onShare}
            className="rounded-[10px] px-3 py-1.5 mb-3"
            style={{ backgroundColor: colors.primaryLight }}
          >
            <Text className="" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase", color: colors.primaryDark }}>Share</Text>
          </Pressable>
        )}
      </View>
      <View className="flex-row items-center pb-2 border-b border-border">
        <Text className="text-muted text-xs font-semibold flex-1">Team</Text>
        <Text className="text-muted text-xs font-semibold" style={{ width: 28, textAlign: "center" }}>P</Text>
        <Text className="text-muted text-xs font-semibold" style={{ width: 28, textAlign: "center" }}>W</Text>
        <Text className="text-muted text-xs font-semibold" style={{ width: 28, textAlign: "center" }}>D</Text>
        <Text className="text-muted text-xs font-semibold" style={{ width: 28, textAlign: "center" }}>L</Text>
        <Text className="text-muted text-xs font-bold" style={{ width: 32, textAlign: "center" }}>Pts</Text>
        {showNRR && (
          <Text className="text-muted text-xs font-semibold" style={{ width: 50, textAlign: "center" }}>NRR</Text>
        )}
      </View>
      {standings.map((s) => (
        <View key={s.teamId} className="flex-row items-center py-2 border-b border-border">
          <Text className="text-ink text-sm flex-1" numberOfLines={1}>{s.name}</Text>
          <Text className="text-ink text-sm" style={{ width: 28, textAlign: "center" }}>{s.played}</Text>
          <Text className="text-ink text-sm" style={{ width: 28, textAlign: "center" }}>{s.won}</Text>
          <Text className="text-ink text-sm" style={{ width: 28, textAlign: "center" }}>{s.drawn}</Text>
          <Text className="text-ink text-sm" style={{ width: 28, textAlign: "center" }}>{s.lost}</Text>
          <Text className="text-ink text-sm font-bold" style={{ width: 32, textAlign: "center" }}>{s.points}</Text>
          {showNRR && (
            <Text className="text-ink text-sm" style={{ width: 50, textAlign: "center" }}>
              {s.nrr === null ? "—" : `${s.nrr > 0 ? "+" : ""}${s.nrr.toFixed(3)}`}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

// Pool format: shows each group and which approved teams are in it, plus
// (host-only) a way to assign any approved-but-unassigned team to one.
// Assignment is host-only server-side too (enforce_pool_assignment trigger)
// — this UI just doesn't offer the control to anyone else.
function GroupsPanel({
  gameId,
  pools,
  approvedTeams,
  requiredTeams,
  isHost,
}: {
  gameId: string;
  pools: TournamentPool[];
  approvedTeams: TournamentTeam[];
  requiredTeams: number;
  isHost: boolean;
}) {
  const assignTeam = useAssignTeamToPool(gameId);
  const unassigned = approvedTeams.filter((t) => !t.pool_id);
  // Every group's fair share of the tournament's total team count — capped
  // here so the host can't overfill one group while leaving another short
  // (CreateGameScreen already only lets group count/team count combos that
  // divide evenly, so this is always a whole number).
  const expectedPerGroup = pools.length > 0 ? requiredTeams / pools.length : 0;

  const handleAssign = (teamId: string, teamName: string, poolId: string, poolName: string) => {
    Alert.alert("Assign to Group", `Add "${teamName}" to ${poolName}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Assign",
        onPress: () =>
          assignTeam.mutate(
            { teamId, poolId },
            { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not assign team.")) }
          ),
      },
    ]);
  };

  return (
    <View className="px-4">
      <FlatSectionHeader label="Groups" />
      {pools.map((pool) => {
        const teamsInPool = approvedTeams.filter((t) => t.pool_id === pool.id);
        return (
          <View key={pool.id} className="mb-3">
            <View className="flex-row items-center justify-between mb-1.5">
              <Text className="text-ink text-sm font-bold">{pool.name}</Text>
              {expectedPerGroup > 0 && (
                <Text className="text-muted text-sm">
                  {teamsInPool.length}/{expectedPerGroup}
                </Text>
              )}
            </View>
            {teamsInPool.length === 0 ? (
              <Text className="text-muted text-sm">No teams assigned yet.</Text>
            ) : (
              <View style={{ gap: 4 }}>
                {teamsInPool.map((t) => (
                  <Text key={t.id} className="text-ink text-sm">{t.name}</Text>
                ))}
              </View>
            )}
          </View>
        );
      })}

      {isHost && unassigned.length > 0 && (
        <View className="mt-2 pt-3 border-t border-border">
          <Text className="text-ink text-sm font-bold mb-3">Assign Teams to a Group</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 16, paddingRight: 4 }}
          >
            {unassigned.map((t) => (
              <View key={t.id} className="border border-border rounded-2xl bg-gray-50 p-4" style={{ width: 220 }}>
                <Text className="text-ink text-base font-bold mb-3" numberOfLines={1}>
                  {t.name}
                </Text>
                <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                  {pools.map((pool) => {
                    const teamsInPool = approvedTeams.filter((tt) => tt.pool_id === pool.id);
                    const isFull = expectedPerGroup > 0 && teamsInPool.length >= expectedPerGroup;
                    return (
                      <Pressable
                        key={pool.id}
                        onPress={() => handleAssign(t.id, t.name, pool.id, pool.name)}
                        disabled={assignTeam.isPending || isFull}
                        className={`rounded-lg px-3.5 py-2.5 ${
                          isFull ? "border border-border bg-gray-100" : "border border-primary"
                        }`}
                      >
                        <Text className={`text-sm font-bold ${isFull ? "text-muted" : "text-primary"}`}>
                          {pool.name}
                          {isFull ? " · Full" : ""}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

// Pool format's group-stage matches — round-robin *within* each group
// separately, generated once every approved team has a group. Draws are
// always allowed here (every pool match is inherently round-robin-style,
// there's no knockout stage in this format), unlike knockout/playoff
// rounds in MatchesPanel.
function PoolMatchesPanel({
  gameId,
  pools,
  approvedTeams,
  requiredTeams,
  isHost,
  isVenueBooked,
  currentUserId,
  statusFilter,
  stageFilter,
  nrrByTeam,
  teamStatusById,
  liveCricketMatchIds,
  getScorerName,
  onGoToScorecard,
  onEnterScoreManually,
  onSelectScorer,
  onSetTime,
  onViewDetails,
  onWatchScorecard,
}: {
  gameId: string;
  pools: TournamentPool[];
  approvedTeams: TournamentTeam[];
  requiredTeams: number;
  isHost: boolean;
  isVenueBooked: boolean;
  currentUserId?: string;
  statusFilter: MatchStatusFilter;
  stageFilter: string | null;
  nrrByTeam: Map<string, number> | undefined;
  teamStatusById: Map<string, Database["public"]["Enums"]["tournament_team_status_type"]>;
  liveCricketMatchIds: Set<string>;
  getScorerName: (match: TournamentMatch) => string | null;
  onGoToScorecard: (match: TournamentMatch) => void;
  onEnterScoreManually: (match: TournamentMatch) => void;
  onSelectScorer: (match: TournamentMatch) => void;
  onSetTime: (match: TournamentMatch) => void;
  onViewDetails: (match: TournamentMatch) => void;
  onWatchScorecard: (match: TournamentMatch) => void;
}) {
  const { data: matches, isLoading } = useTournamentMatches(gameId);
  const generatePoolMatches = useGeneratePoolMatches(gameId);

  if (isLoading) return null;

  const allMatches = matches ?? [];
  const hasMatches = allMatches.length > 0;
  const unassigned = approvedTeams.filter((t) => !t.pool_id);
  // Full roster required, not just "no unassigned" — otherwise matches
  // could be generated while teams are still joining, leaving a group
  // permanently short once the rest of the roster fills in.
  const canGenerate =
    pools.length > 0 && requiredTeams > 0 && approvedTeams.length === requiredTeams && unassigned.length === 0;

  if (!hasMatches) {
    if (!isHost) return null;
    return (
      <View className="px-4">
        <FlatSectionHeader
          label="Matches"
          subtitle={canGenerate ? "Every approved team has a group — generate the group-stage matchups" : undefined}
        />
        {canGenerate ? (
          <Pressable
            onPress={() =>
              generatePoolMatches.mutate(
                pools.map((pool) => ({
                  poolId: pool.id,
                  teams: approvedTeams
                    .filter((t) => t.pool_id === pool.id)
                    .map((t) => ({ id: t.id, name: t.name })),
                })),
                { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not generate the group matches.")) }
              )
            }
            disabled={generatePoolMatches.isPending}
          >
            <GradientFill className="flex-row items-center justify-center rounded-full py-3" style={{ gap: 8 }}>
              {generatePoolMatches.isPending ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <>
                  <Ionicons name="git-network-outline" size={16} color="white" />
                  <Text className="text-jazba-white text-sm font-bold">Generate Group Matches</Text>
                </>
              )}
            </GradientFill>
          </Pressable>
        ) : (
          <Text className="text-muted text-xs">
            {approvedTeams.length < requiredTeams
              ? `Matches will be available once all ${requiredTeams} teams are approved (${approvedTeams.length}/${requiredTeams} so far).`
              : unassigned.length > 0
                ? `Assign all approved teams to a group first (${unassigned.length} left).`
                : "Matches will be available once teams are approved and assigned to groups."}
          </Text>
        )}
      </View>
    );
  }


  return (
    <View className="px-4">
      <FlatSectionHeader label="Matches" badge="Pool" />
      {pools.map((pool, idx) => {
        if (stageFilter !== null && stageFilter !== pool.name) return null;
        const poolMatches = allMatches.filter((m) => m.pool_id === pool.id);
        const visibleMatches = poolMatches.filter((m) => matchPassesStatusFilter(m, statusFilter));
        if (visibleMatches.length === 0) return null;
        return (
          <View key={pool.id} className={idx > 0 ? "mt-4" : undefined}>
            <Text className="text-ink text-sm font-bold mb-2">{pool.name}</Text>
            <View style={{ gap: 8 }}>
              {visibleMatches.map((m, mi) => (
                <MatchRow
                  key={m.id}
                  match={m}
                  matchNumber={mi + 1}
                  isEligible={!!m.team_a && !!m.team_b}
                  isHost={isHost}
                  isAssignedScorer={!!currentUserId && m.scorer_user_id === currentUserId}
                  scorerName={getScorerName(m)}
                  teamAStatus={m.team_a ? teamStatusById.get(m.team_a.id) : undefined}
                  teamBStatus={m.team_b ? teamStatusById.get(m.team_b.id) : undefined}
                  nrrByTeam={nrrByTeam}
                  liveCricketMatchIds={liveCricketMatchIds}
                  onGoToScorecard={() => onGoToScorecard(m)}
                  onEnterScoreManually={() => onEnterScoreManually(m)}
                  onSelectScorer={() => onSelectScorer(m)}
                  onSetTime={isHost ? () => onSetTime(m) : undefined}
                  onViewDetails={() => onViewDetails(m)}
                  onWatchScorecard={() => onWatchScorecard(m)}
                />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// Pool format's knockout stage — every real multi-group tournament needs a
// way to actually crown a winner once the round-robin groups are done, which
// nothing above provides (PoolMatchesPanel only ever plays the group stage).
// Qualifiers come straight from each pool's standings: with exactly two
// pools, the top two from each cross-pair into a semifinal (1st-of-A vs
// 2nd-of-B, 1st-of-B vs 2nd-of-A) so pool-mates don't meet again
// immediately; with any other pool count, each pool's own winner goes
// straight into a knockout bracket sized to the number of pools. From there
// it's the exact same bracket-advancement machinery Knockout/League already
// use (generateNextRound + pairTeamsForFixtures("KNOCKOUT", ...)) — these
// rounds are just persisted with pool_id null, same as any other playoff.
function PoolPlayoffPanel({
  gameId,
  pools,
  approvedTeams,
  requiredTeams,
  isHost,
  isVenueBooked,
  currentUserId,
  statusFilter,
  stageFilter,
  nrrByTeam,
  teamStatusById,
  liveCricketMatchIds,
  qualifiersPerGroup,
  getScorerName,
  onGoToScorecard,
  onEnterScoreManually,
  onSelectScorer,
  onSetTime,
  onViewDetails,
  onWatchScorecard,
}: {
  gameId: string;
  pools: TournamentPool[];
  approvedTeams: TournamentTeam[];
  requiredTeams: number;
  isHost: boolean;
  isVenueBooked: boolean;
  currentUserId?: string;
  statusFilter: MatchStatusFilter;
  stageFilter: string | null;
  nrrByTeam: Map<string, number> | undefined;
  teamStatusById: Map<string, Database["public"]["Enums"]["tournament_team_status_type"]>;
  liveCricketMatchIds: Set<string>;
  // Uniform across every group — host-set at creation time
  // (games.pool_qualifiers_per_group); falls back to the pre-existing
  // default (2 when there are exactly 2 groups, else 1) for tournaments
  // created before that setting existed.
  qualifiersPerGroup: number;
  getScorerName: (match: TournamentMatch) => string | null;
  onGoToScorecard: (match: TournamentMatch) => void;
  onEnterScoreManually: (match: TournamentMatch) => void;
  onSelectScorer: (match: TournamentMatch) => void;
  onSetTime: (match: TournamentMatch) => void;
  onViewDetails: (match: TournamentMatch) => void;
  onWatchScorecard: (match: TournamentMatch) => void;
}) {
  const { data: matches, isLoading } = useTournamentMatches(gameId);
  const generateNextRound = useGenerateNextRound(gameId);

  if (isLoading) return null;

  const allMatches = matches ?? [];
  const groupMatches = allMatches.filter((m) => m.pool_id !== null);
  const playoffMatches = allMatches.filter((m) => m.pool_id === null);
  const unassigned = approvedTeams.filter((t) => !t.pool_id);

  const groupStageComplete =
    pools.length > 0 &&
    requiredTeams > 0 &&
    approvedTeams.length === requiredTeams &&
    unassigned.length === 0 &&
    pools.every((p) => {
      const ms = groupMatches.filter((m) => m.pool_id === p.id);
      return ms.length > 0 && ms.every((m) => m.status === "COMPLETED");
    });

  if (!groupStageComplete) return null;

  if (playoffMatches.length === 0) {
    const poolStandings = (poolId: string) =>
      rankStandings(
        approvedTeams.filter((t) => t.pool_id === poolId).map((t) => ({ id: t.id, name: t.name })),
        groupMatches.filter((m) => m.pool_id === poolId),
        nrrByTeam
      );

    // The same number of qualifiers from every group, interleaved by rank
    // (every group's winner, then every group's runner-up, ...) rather than
    // grouped together — spreads same-group teams apart in the seed order,
    // reducing (not guaranteeing — a real draw would need bracket-position
    // awareness) the chance of an immediate same-group rematch. Seeded into
    // the same bye-aware bracket generator Knockout uses, so a qualifier
    // count that isn't a power of 2 (5 groups × 1, 3 groups × 2, ...) just
    // works via byes instead of needing pools.length === 2 as a special case.
    const allPoolStandings = pools.map((p) => poolStandings(p.id));
    const qualifiers: { id: string; name: string }[] = [];
    for (let rank = 0; rank < qualifiersPerGroup; rank++) {
      for (const standings of allPoolStandings) {
        const s = standings[rank];
        if (s) qualifiers.push({ id: s.teamId, name: s.name });
      }
    }

    if (qualifiers.length < 2) return null;

    return (
      <View className="px-4">
        <FlatSectionHeader
          label="Playoffs"
          subtitle={`Every group is done — generate the ${knockoutRoundLabel(qualifiers.length).toLowerCase()}${qualifiers.length > 2 ? "s" : ""} from the group standings`}
        />
        {isHost && (
          <Pressable
            onPress={() =>
              generateNextRound.mutate(
                { round: 2, teams: qualifiers },
                { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not generate the playoffs.")) }
              )
            }
            disabled={generateNextRound.isPending}
          >
            <GradientFill className="flex-row items-center justify-center rounded-full py-3" style={{ gap: 8 }}>
              {generateNextRound.isPending ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <>
                  <Ionicons name="trophy-outline" size={16} color="white" />
                  <Text className="text-jazba-white text-sm font-bold">
                    Generate {knockoutRoundLabel(qualifiers.length)}{qualifiers.length > 2 ? "s" : ""}
                  </Text>
                </>
              )}
            </GradientFill>
          </Pressable>
        )}
        {statusFilter !== "COMPLETED" && (
          <BracketPreviewRounds rounds={computeBracketPreviewRounds(qualifiers.length)} />
        )}
      </View>
    );
  }

  const rounds = Array.from(new Set(playoffMatches.map((m) => m.round))).sort((a, b) => a - b);
  const latestRound = rounds[rounds.length - 1];
  const latestRoundMatches = playoffMatches.filter((m) => m.round === latestRound);
  const bracketWinners = getRoundWinners(latestRoundMatches);
  const isChampionDecided = bracketWinners !== null && bracketWinners.length === 1;
  const canAdvanceBracket = bracketWinners !== null && bracketWinners.length > 1;
  const previewRounds = statusFilter !== "COMPLETED" ? computeBracketPreviewRounds(latestRoundMatches.length) : [];

  return (
    <View className="px-4">
      <FlatSectionHeader label="Playoffs" />
      {rounds.map((round, idx) => {
        const roundMatches = playoffMatches.filter((m) => m.round === round);
        const stageKey = roundLabel("KNOCKOUT", round, roundMatches);
        if (stageFilter !== null && stageFilter !== stageKey) return null;
        const visibleMatches = roundMatches.filter((m) => matchPassesStatusFilter(m, statusFilter));
        if (visibleMatches.length === 0) return null;
        return (
          <View key={round} className={idx > 0 ? "mt-4" : undefined}>
            <Text className="text-ink text-sm font-bold mb-2">{stageKey}</Text>
            <View style={{ gap: 8 }}>
              {visibleMatches.map((m, mi) => (
                <MatchRow
                  key={m.id}
                  match={m}
                  matchNumber={mi + 1}
                  isEligible={!!m.team_a && !!m.team_b}
                  isHost={isHost}
                  isAssignedScorer={!!currentUserId && m.scorer_user_id === currentUserId}
                  scorerName={getScorerName(m)}
                  teamAStatus={m.team_a ? teamStatusById.get(m.team_a.id) : undefined}
                  teamBStatus={m.team_b ? teamStatusById.get(m.team_b.id) : undefined}
                  nrrByTeam={nrrByTeam}
                  liveCricketMatchIds={liveCricketMatchIds}
                  onGoToScorecard={() => onGoToScorecard(m)}
                  onEnterScoreManually={() => onEnterScoreManually(m)}
                  onSelectScorer={() => onSelectScorer(m)}
                  onSetTime={isHost ? () => onSetTime(m) : undefined}
                  onViewDetails={() => onViewDetails(m)}
                  onWatchScorecard={() => onWatchScorecard(m)}
                />
              ))}
            </View>
          </View>
        );
      })}

      <BracketPreviewRounds rounds={previewRounds} />

      {isHost && canAdvanceBracket && bracketWinners && (
        <Pressable
          onPress={() =>
            generateNextRound.mutate(
              { round: latestRound + 1, teams: bracketWinners },
              { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not generate the next round.")) }
            )
          }
          disabled={generateNextRound.isPending}
          className="mt-4"
        >
          <GradientFill className="flex-row items-center justify-center rounded-full py-3" style={{ gap: 8 }}>
            {generateNextRound.isPending ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <>
                <Ionicons name="git-network-outline" size={16} color="white" />
                <Text className="text-jazba-white text-sm font-bold">
                  Generate {knockoutRoundLabel(bracketWinners.length)} Matches
                </Text>
              </>
            )}
          </GradientFill>
        </Pressable>
      )}

      {isChampionDecided && bracketWinners && (
        <View className="bg-primary-light rounded-xl py-3 items-center mt-4">
          <Text className="text-primary-dark" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 15.5, letterSpacing: 0.8, textTransform: "uppercase" }}>🏆 Champion: {bracketWinners[0].name}</Text>
        </View>
      )}
    </View>
  );
}

// The Tournament Hub screen's "Scoring" tab — what every non-host member
// sees in the tab slot that shows "Manage" for the host/co-hosts (that
// still renders the full TournamentDashboardTab below). Unlike the
// read-only Matches tab (HubMatchCard, TournamentHubScreen.tsx), this one
// is scored off MatchRow — the same card the host's own Dashboard uses —
// so a member who's been assigned as this match's scorer (useSetMatchScorer,
// host-only) sees the exact same "Go To Scorecard"/"Enter Score Manually"
// buttons the host would, while everyone else just gets a "Watch Live"/
// "View Scorecard" button. Only matches that already have (or had) a
// scorecard are listed — a match with no scorer/scorecard yet has nothing
// for a non-host member to do here; that's still entirely the host's setup
// job on the Manage tab.
export function TournamentScoringTab({ gameId }: { gameId: string }) {
  const navigation = useNavigation<Nav>();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: game, isLoading: gameLoading } = useGameDetail(gameId);
  const { data: teamsData, isLoading: teamsLoading } = useTournamentTeams(gameId);
  const { data: matches, isLoading: matchesLoading } = useTournamentMatches(gameId);
  const { data: nrrByTeam } = useTournamentNRR(gameId, matches);
  const linkedCricketMatchIds = (matches ?? []).filter((m) => m.cricket_match_id).map((m) => m.cricket_match_id as string);
  const { data: liveCricketMatchesRaw } = useLiveCricketMatches(linkedCricketMatchIds);
  const completedCricketMatchIds = new Set(
    (matches ?? []).filter((m) => m.status === "COMPLETED" && m.cricket_match_id).map((m) => m.cricket_match_id as string)
  );
  const liveCricketMatchIds = new Set(
    (liveCricketMatchesRaw ?? []).filter((lm) => !completedCricketMatchIds.has(lm.id)).map((lm) => lm.id)
  );

  if (gameLoading || teamsLoading || matchesLoading || !game) {
    return (
      <View className="flex-1 items-center justify-center" style={{ backgroundColor: colors.surface }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const teams = (teamsData ?? []).map((t) => ({
    ...t,
    name: soloAwareTeamName(
      t.name,
      t.tournament_team_members.map((m) => ({ status: m.status, full_name: m.profiles?.full_name }))
    ),
  }));
  const teamStatusById = new Map(teams.map((t) => [t.id, t.status]));

  const sportName = (game.sports?.name ?? "").trim().toLowerCase();
  const isCricketSport = isCricketFamily(sportName);

  // Same "has a scorecard" definition the Home tab's own Recent Matches
  // section already uses — completed (any sport), or a cricket match
  // that's live right now.
  // Plus every match this viewer has been made the scorer of, even before
  // scoring starts — that card is where their "Score this Match" button is.
  const scoringMatches = (matches ?? [])
    .filter((m) => m.status === "COMPLETED" || !!m.cricket_match_id || (!!userId && m.scorer_user_id === userId))
    .slice()
    .sort((a, b) => a.round - b.round || a.sort_order - b.sort_order);

  if (scoringMatches.length === 0) {
    return (
      <View className="items-center px-6" style={{ paddingTop: 48, backgroundColor: colors.surface, flex: 1 }}>
        <Text className="text-center" style={{ color: colors.muted, fontSize: 13 }}>
          Live and completed scorecards will show up here once matches get underway.
        </Text>
      </View>
    );
  }

  const rosterByTeamId = new Map<string, ScorecardPrefillPlayer[]>();
  for (const t of teams) {
    rosterByTeamId.set(
      t.id,
      t.tournament_team_members
        .filter((m) => m.status === "JOINED")
        .map((m) => ({ name: m.profiles?.full_name ?? m.manual_name ?? "Player", userId: m.user_id }))
    );
  }

  const buildPrefill = (match: TournamentMatch): ScorecardPrefill | null => {
    if (!match.team_a || !match.team_b) return null;
    const rawTeamAPlayers = rosterByTeamId.get(match.team_a.id) ?? [];
    const rawTeamBPlayers = rosterByTeamId.get(match.team_b.id) ?? [];
    const { teamANames, teamBNames } = disambiguateRoster(
      rawTeamAPlayers.map((p) => ({ name: p.name, sourceId: p.userId })),
      rawTeamBPlayers.map((p) => ({ name: p.name, sourceId: p.userId }))
    );
    return {
      tournamentMatchId: match.id,
      gameId: gameId,
      teamAName: match.team_a.name,
      teamBName: match.team_b.name,
      teamAPlayers: rawTeamAPlayers.map((p, i) => ({ ...p, name: teamANames[i] })),
      teamBPlayers: rawTeamBPlayers.map((p, i) => ({ ...p, name: teamBNames[i] })),
      venue: game.venues?.name ?? game.custom_venue_name ?? undefined,
      sportId: game.sports?.id,
    };
  };

  const teamsReadyToScore = (match: TournamentMatch): boolean =>
    !!match.team_a &&
    !!match.team_b &&
    teamStatusById.get(match.team_a.id) === "APPROVED" &&
    teamStatusById.get(match.team_b.id) === "APPROVED";

  const requireTeamsReady = (match: TournamentMatch): boolean => {
    if (teamsReadyToScore(match)) return true;
    Alert.alert(
      "Complete the team members",
      "Both teams in this match need their full roster filled and approved before scoring can continue."
    );
    return false;
  };

  const handleWatchScorecard = (match: TournamentMatch) => {
    if (isCricketSport && match.cricket_match_id) {
      navigation.navigate("LiveScoring", {
        matchId: match.cricket_match_id,
        teamAName: match.team_a?.name,
        teamBName: match.team_b?.name,
      });
    }
  };

  const handleViewMatchDetails = (match: TournamentMatch) => {
    const bothTeamsReady =
      !!match.team_a &&
      !!match.team_b &&
      teamStatusById.get(match.team_a.id) === "APPROVED" &&
      teamStatusById.get(match.team_b.id) === "APPROVED";
    const reason = !match.team_a || !match.team_b
      ? "Waiting for both teams to be decided."
      : !bothTeamsReady
        ? "Waiting for both teams' rosters to be filled and approved."
        : "Waiting for a scorer to be assigned.";
    Alert.alert(
      `${match.team_a?.name ?? "TBD"} vs ${match.team_b?.name ?? "Bye"}`,
      [match.scheduled_at ? formatMatchSchedule(match.scheduled_at) : "Not scheduled yet", reason].join("\n")
    );
  };

  const handleEnterScoreManually = (match: TournamentMatch) => {
    if (!requireTeamsReady(match)) return;
    const prefill = buildPrefill(match);
    const manualSport = manualSportForName(sportName);
    if (!prefill || !manualSport) return;
    const allowDraw = !!match.pool_id || (game.tournament_format === "LEAGUE" && match.round === 1);
    navigation.navigate("ManualScore", { sport: manualSport, allowDraw, prefill });
  };

  const handleGoToScorecard = (match: TournamentMatch) => {
    if (!requireTeamsReady(match)) return;
    const prefill = buildPrefill(match);
    if (!prefill) return;

    if (isCricketSport) {
      if (match.cricket_match_id) navigation.navigate("LiveScoring", { matchId: match.cricket_match_id, teamAName: match.team_a?.name, teamBName: match.team_b?.name });
      else navigation.navigate("NewMatch", { prefill });
      return;
    }

    switch (sportName) {
      case "padel":
        if (match.padel_match_id) navigation.navigate("PadelLiveScoring", { matchId: match.padel_match_id });
        else navigation.navigate("PadelNewMatch", { prefill });
        return;
      case "tennis":
        if (match.tennis_match_id) navigation.navigate("TennisLiveScoring", { matchId: match.tennis_match_id });
        else navigation.navigate("TennisNewMatch", { prefill });
        return;
      case "badminton":
        if (match.badminton_match_id) navigation.navigate("BadmintonLiveScoring", { matchId: match.badminton_match_id });
        else navigation.navigate("BadmintonNewMatch", { prefill });
        return;
      case "pickleball":
        if (match.pickleball_match_id) navigation.navigate("PickleballLiveScoring", { matchId: match.pickleball_match_id });
        else navigation.navigate("PickleballNewMatch", { prefill });
        return;
      case "table tennis":
        if (match.table_tennis_match_id) navigation.navigate("TableTennisLiveScoring", { matchId: match.table_tennis_match_id });
        else navigation.navigate("TableTennisNewMatch", { prefill });
        return;
      case "football":
        if (match.football_match_id) navigation.navigate("FootballLiveScoring", { matchId: match.football_match_id });
        else navigation.navigate("FootballNewMatch", { prefill });
        return;
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
      {scoringMatches.map((m, idx) => (
        <MatchRow
          key={m.id}
          match={m}
          matchNumber={idx + 1}
          isEligible={!!m.team_a && !!m.team_b}
          isHost={false}
          isAssignedScorer={!!userId && !!m.scorer_user_id && m.scorer_user_id === userId}
          teamAStatus={m.team_a ? teamStatusById.get(m.team_a.id) : undefined}
          teamBStatus={m.team_b ? teamStatusById.get(m.team_b.id) : undefined}
          nrrByTeam={nrrByTeam}
          liveCricketMatchIds={liveCricketMatchIds}
          onGoToScorecard={() => handleGoToScorecard(m)}
          onEnterScoreManually={() => handleEnterScoreManually(m)}
          onViewDetails={() => handleViewMatchDetails(m)}
          onWatchScorecard={() => handleWatchScorecard(m)}
        />
      ))}
    </ScrollView>
  );
}

// ── screen ────────────────────────────────────────────────────────────────────

// The Tournament Hub screen's "Dashboard" tab — this is the screen's full
// original body (header, stat row, status/stage filters, Matches/Points
// sub-tabs, every host control) extracted unchanged behind a `gameId` prop
// instead of reading it off useRoute directly, so TournamentHubScreen.tsx
// can render it as one of its tabs. See the thin TournamentMatchesScreen
// default export below for the route-params entry point this used to be.
export function TournamentDashboardTab({ gameId, embedded }: { gameId: string; embedded?: boolean }) {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);

  const { data: game, isLoading: gameLoading, refetch: refetchGame, isRefetching: gameRefetching } = useGameDetail(gameId);
  const { data: teamsData, isLoading: teamsLoading, refetch: refetchTeams, isRefetching: teamsRefetching } = useTournamentTeams(gameId);
  const { data: matches, refetch: refetchMatches, isRefetching: matchesRefetching } = useTournamentMatches(gameId);
  const { data: nrrByTeam } = useTournamentNRR(gameId, matches);
  const linkedCricketMatchIds = (matches ?? []).filter((m) => m.cricket_match_id).map((m) => m.cricket_match_id as string);
  const { data: liveCricketMatchesRaw } = useLiveCricketMatches(linkedCricketMatchIds);
  // Safety net on top of useLiveCricketMatches' own cricket_matches realtime
  // channel: tournament_matches has its own separate, game_id-filtered
  // realtime subscription (useTournamentMatches above) that's already proven
  // reliable elsewhere on this screen, and gets flipped to COMPLETED the
  // moment a linked scorecard finishes (syncCricketMatchResult). Cross-
  // checking against it means a just-finished match can never keep showing
  // under Live Now even in the rare case the other channel's event is
  // delayed or dropped.
  const completedCricketMatchIds = new Set(
    (matches ?? [])
      .filter((m) => m.status === "COMPLETED" && m.cricket_match_id)
      .map((m) => m.cricket_match_id as string)
  );
  const liveCricketMatches = (liveCricketMatchesRaw ?? []).filter((lm) => !completedCricketMatchIds.has(lm.id));
  // Same set, as cricket_match_ids only — lets each match card's own
  // StatusPill show "Live" without every MatchRow needing the full
  // LiveCricketMatchSummary objects.
  const liveCricketMatchIds = new Set(liveCricketMatches.map((lm) => lm.id));
  const { data: pools, refetch: refetchPools, isRefetching: poolsRefetching } = useTournamentPools(gameId);
  // Every query here already has its own realtime subscription, so this is
  // a manual "just in case" fallback more than something load-bearing.
  const isRefreshing = gameRefetching || teamsRefetching || matchesRefetching || poolsRefetching;
  const handleRefresh = () => {
    refetchGame();
    refetchTeams();
    refetchMatches();
    refetchPools();
  };
  const setMatchScorer = useSetMatchScorer(gameId);
  const updateMatchSchedule = useUpdateMatchSchedule(gameId);
  const cancelGame = useCancelGame();
  // Scorers can be any app user now (not only members) — their names are
  // looked up here when they aren't in the members list.
  const { data: scorerProfileNames } = useProfileNames((matches ?? []).map((m) => m.scorer_user_id));
  const [scorerModalMatchId, setScorerModalMatchId] = useState<string | null>(null);
  const [scheduleModalMatchId, setScheduleModalMatchId] = useState<string | null>(null);
  // Always "every status"/"every stage" now — the All/Upcoming/Completed and
  // Tournament-stage filter pills were removed from this tab (the Hub's own
  // Points tab already covers standings; this tab just lists every match).
  // Still threaded through to the panels below exactly like a real filter
  // would be, so none of their own filtering logic needed to change.
  const statusFilter: MatchStatusFilter = "ALL";
  const stageFilter: string | null = null;

  if (gameLoading || teamsLoading || !game) {
    return (
      <View className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const isHost = game.creator_id === userId || (!!userId && (game.co_host_ids ?? []).includes(userId));
  // A team with just one joined player is shown by that player's name.
  const teams = (teamsData ?? []).map((t) => ({
    ...t,
    name: soloAwareTeamName(
      t.name,
      t.tournament_team_members.map((m) => ({ status: m.status, full_name: m.profiles?.full_name }))
    ),
  }));
  const approvedTeamsFull = teams.filter((t) => t.status === "APPROVED");
  const approvedTeams = approvedTeamsFull.map((t) => ({ id: t.id, name: t.name }));
  const activeTeams = teams.filter((t) => t.status !== "REJECTED");
  // Every team *slot* (placeholder "Team A"/"Team B"/...) already exists from
  // the moment the tournament is created — see createTournamentTeamPlaceholders
  // — only each slot's roster fills in over time. So match *generation* (who
  // plays whom) only needs every slot to exist, not every slot to be fully
  // filled/approved yet: the pairing is by team id, which never changes as
  // members join. Whether a given match can actually be *scored* is a
  // separate, per-match check at the moment the host taps in (see
  // teamIsReadyToScore / handleGoToScorecard below).
  const teamsForGeneration = activeTeams.map((t) => ({ id: t.id, name: t.name }));
  // Manual format only — every active team's progression status, read
  // straight off tournament_teams.manual_status (defaults to Pending for
  // every team, including in every other format, where it's just unused).
  const manualTeams = activeTeams.map((t) => ({ id: t.id, name: t.name, manualStatus: t.manual_status, poolId: t.pool_id }));
  const teamStatusById = new Map(teams.map((t) => [t.id, t.status]));
  const requiredTeams = game.number_of_teams ?? 0;
  const hasMatches = (matches?.length ?? 0) > 0;
  const isPoolFormat = game.tournament_format === "POOL";

  // "Go To Scorecard" exists for every sport, and only once the venue is
  // settled — a real booking for a dropdown-picked venue, or immediately
  // for a manually typed one (see the identical rule on GameDetailScreen's
  // "Book Venue"). It opens that sport's own New Match screen with team
  // names/rosters/venue pre-filled and locked, letting the host pick the
  // rest of the match rules there (see handleGoToScorecard below).
  const sportName = (game.sports?.name ?? "").trim().toLowerCase();
  const isCricketSport = isCricketFamily(sportName);
  const isVenueBooked = game.venue_id ? !!game.booking_id || game.venue_contacted : !!game.custom_venue_name;

  // Same Book Venue / Cancel logic GameDetailScreen's own details page used
  // before the tabbed redesign — lives in this tab's "Tournament Setup"
  // card instead of the Hub's Home tab, per the Manage-tab-redesign
  // screenshot.
  const hasEndedForSetup = new Date(`${game.end_date ?? game.game_date}T${game.end_time}+05:00`).getTime() < Date.now();
  const isOpenForSetup = (game.status === "OPEN" || game.status === "FULL") && !hasEndedForSetup;
  const showBookVenue = !!game.venue_id || !!game.custom_venue_name;
  // Delete stays available until scoring starts on any match — not tied to
  // whether the venue was booked.
  const canDelete = isHost && matches !== undefined && canHostDeleteGame(game.status, matches);
  const showSetup = (isHost && isOpenForSetup && showBookVenue) || canDelete;

  const handleCancelTournament = () => {
    Alert.alert("Delete Tournament", "This will delete the tournament for all players. This cannot be undone.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete Tournament",
        style: "destructive",
        onPress: () => cancelGame.mutate(game.id, { onSuccess: () => navigation.goBack(), onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not cancel.")) }),
      },
    ]);
  };

  const allMatchesFlat = matches ?? [];
  // Manual format only — a team already paired into a match that's scoring/
  // finished can no longer be moved between groups (or removed from one),
  // see enforce_pool_assignment and ManualGroupsPanel.
  const startedTeamIds = new Set(
    allMatchesFlat
      .filter((m) => m.status === "COMPLETED" || !!m.cricket_match_id || !!m.manual_score)
      .flatMap((m) => [m.team_a_id, m.team_b_id])
      .filter((id): id is string => !!id)
  );
  const totalMatchesCount = allMatchesFlat.length;

  const scheduleModalMatch = allMatchesFlat.find((m) => m.id === scheduleModalMatchId) ?? null;
  const handleConfirmSchedule = (iso: string, venueName: string | null) => {
    if (!scheduleModalMatchId) return;
    updateMatchSchedule.mutate(
      { matchId: scheduleModalMatchId, scheduledAt: iso, venueName },
      {
        onSuccess: () => setScheduleModalMatchId(null),
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not set match time.")),
      }
    );
  };

  // Stands in for the mockup's "View match details" — rather than a
  // separate screen, a quick summary of why it isn't ready to score yet.
  // Any tournament player can watch a cricket match's live/finished
  // scorecard once one exists — unlike handleGoToScorecard, this never
  // falls back to match creation, since a viewer must never land there.
  // Cricket-only for now (see LiveScoringScreen's own isScorer gate, which
  // is what actually makes this read-only for everyone but the scorer).
  const handleWatchScorecard = (match: TournamentMatch) => {
    if (isCricketSport && match.cricket_match_id) {
      navigation.navigate("LiveScoring", {
        matchId: match.cricket_match_id,
        teamAName: match.team_a?.name,
        teamBName: match.team_b?.name,
      });
    }
  };

  const handleViewMatchDetails = (match: TournamentMatch) => {
    const bothTeamsReady =
      !!match.team_a &&
      !!match.team_b &&
      teamStatusById.get(match.team_a.id) === "APPROVED" &&
      teamStatusById.get(match.team_b.id) === "APPROVED";
    const reason = !match.team_a || !match.team_b
      ? "Waiting for both teams to be decided."
      : !bothTeamsReady
        ? "Waiting for both teams' rosters to be filled and approved."
        : "Waiting for a scorer to be assigned.";
    Alert.alert(
      `${match.team_a?.name ?? "TBD"} vs ${match.team_b?.name ?? "Bye"}`,
      [match.scheduled_at ? formatMatchSchedule(match.scheduled_at) : "Not scheduled yet", reason].join("\n")
    );
  };

  const rosterByTeamId = new Map<string, ScorecardPrefillPlayer[]>();
  for (const t of teams) {
    rosterByTeamId.set(
      t.id,
      t.tournament_team_members
        .filter((m) => m.status === "JOINED")
        .map((m) => ({ name: m.profiles?.full_name ?? m.manual_name ?? "Player", userId: m.user_id }))
    );
  }

  // Every joined member across every active team — the pool the host picks
  // a match's scorer from (not just the two teams playing that match, per
  // spec: "all the members of tournament will show in drop down list").
  // Manually-added players (no real account) can never be picked — there's
  // no one to assign — so when a team is filled entirely with them, this
  // list would otherwise be completely empty with no way to assign anyone.
  // The host is always added as a fallback candidate (deduped below in case
  // they're also a joined team member) so there's always at least one
  // person who can score. Every candidate who IS the host (whichever way
  // they ended up in the list) is labeled "(Host)" on their name, so it's
  // always clear in the picker which entry that is.
  const rawScorerCandidates: ScorerCandidate[] = activeTeams.flatMap((t) =>
    t.tournament_team_members
      .filter((m) => m.status === "JOINED" && m.user_id)
      .map((m) => ({ id: m.user_id as string, name: m.profiles?.full_name ?? "Player", teamName: t.name }))
  );
  if (game.creator_id) {
    rawScorerCandidates.push({
      id: game.creator_id,
      name: game.profiles?.full_name ?? "Host",
      teamName: "Tournament Host",
    });
  }
  for (const host of game.hosts ?? []) {
    if (host.id !== game.creator_id) {
      rawScorerCandidates.push({ id: host.id, name: host.full_name ?? "Host", teamName: "Game Host" });
    }
  }
  const scorerCandidates: ScorerCandidate[] = Array.from(
    new Map(rawScorerCandidates.map((c) => [c.id, c])).values()
  ).map((c) => ((c.id === game.creator_id || (game.co_host_ids ?? []).includes(c.id)) ? { ...c, name: `${c.name} (Host)` } : c));
  const scorerNameById = new Map(scorerCandidates.map((c) => [c.id, c.name]));
  const getScorerName = (match: TournamentMatch): string | null =>
    match.scorer_user_id
      ? scorerNameById.get(match.scorer_user_id) ?? scorerProfileNames?.get(match.scorer_user_id) ?? "Assigned scorer"
      : null;

  const scorerModalMatch = (matches ?? []).find((m) => m.id === scorerModalMatchId) ?? null;
  const handleSelectScorer = (userId: string) => {
    if (!scorerModalMatchId) return;
    setMatchScorer.mutate(
      { matchId: scorerModalMatchId, scorerUserId: userId },
      {
        onSuccess: () => setScorerModalMatchId(null),
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not assign scorer.")),
      }
    );
  };

  const buildPrefill = (match: TournamentMatch): ScorecardPrefill | null => {
    if (!match.team_a || !match.team_b) return null;
    const rawTeamAPlayers = rosterByTeamId.get(match.team_a.id) ?? [];
    const rawTeamBPlayers = rosterByTeamId.get(match.team_b.id) ?? [];
    // Manually-typed names (no account to tell them apart) can collide —
    // two different players both entered as "Ali" — and since the New Match
    // screen locks a prefilled roster's names, that collision would
    // otherwise leave the Start button permanently disabled with no way to
    // fix it. Suffix duplicates ("Ali (2)") here, before the roster ever
    // reaches that screen.
    const { teamANames, teamBNames } = disambiguateRoster(
      rawTeamAPlayers.map((p) => ({ name: p.name, sourceId: p.userId })),
      rawTeamBPlayers.map((p) => ({ name: p.name, sourceId: p.userId }))
    );
    return {
      tournamentMatchId: match.id,
      gameId: gameId,
      teamAName: match.team_a.name,
      teamBName: match.team_b.name,
      teamAPlayers: rawTeamAPlayers.map((p, i) => ({ ...p, name: teamANames[i] })),
      teamBPlayers: rawTeamBPlayers.map((p, i) => ({ ...p, name: teamBNames[i] })),
      venue: game.venues?.name ?? game.custom_venue_name ?? undefined,
      sportId: game.sports?.id,
    };
  };

  // Match cards (and their scoring buttons) show immediately once a match
  // exists — team slots are created up front at tournament creation (see
  // teamsForGeneration above), so there's no need to wait on roster fill
  // status to see the card. Whether a *specific* match can actually be
  // scored still depends on both its own teams having a full, approved
  // roster (auto_approve_full_team flips a team to APPROVED once its
  // roster is complete) — checked here, at the moment the host taps in,
  // rather than hiding the buttons in advance.
  const teamsReadyToScore = (match: TournamentMatch): boolean =>
    !!match.team_a &&
    !!match.team_b &&
    teamStatusById.get(match.team_a.id) === "APPROVED" &&
    teamStatusById.get(match.team_b.id) === "APPROVED";

  const requireTeamsReady = (match: TournamentMatch): boolean => {
    if (teamsReadyToScore(match)) return true;
    Alert.alert(
      "Complete the team members",
      "Both teams in this match need their full roster filled and approved before you can start scoring it."
    );
    return false;
  };

  // A draw is only a valid result in a league's group stage / a pool's group
  // matches — every bracket match needs a winner.
  const handleEnterScoreManually = (match: TournamentMatch) => {
    if (!requireTeamsReady(match)) return;
    const prefill = buildPrefill(match);
    const manualSport = manualSportForName(sportName);
    if (!prefill || !manualSport) return;
    const allowDraw = !!match.pool_id || (game.tournament_format === "LEAGUE" && match.round === 1);
    navigation.navigate("ManualScore", { sport: manualSport, allowDraw, prefill });
  };

  const handleGoToScorecard = (match: TournamentMatch) => {
    if (!requireTeamsReady(match)) return;
    const prefill = buildPrefill(match);
    if (!prefill) return;

    if (isCricketSport) {
      if (match.cricket_match_id) navigation.navigate("LiveScoring", { matchId: match.cricket_match_id, teamAName: match.team_a?.name, teamBName: match.team_b?.name });
      else navigation.navigate("NewMatch", { prefill });
      return;
    }

    switch (sportName) {
      case "padel":
        if (match.padel_match_id) navigation.navigate("PadelLiveScoring", { matchId: match.padel_match_id });
        else navigation.navigate("PadelNewMatch", { prefill });
        return;
      case "tennis":
        if (match.tennis_match_id) navigation.navigate("TennisLiveScoring", { matchId: match.tennis_match_id });
        else navigation.navigate("TennisNewMatch", { prefill });
        return;
      case "badminton":
        if (match.badminton_match_id) navigation.navigate("BadmintonLiveScoring", { matchId: match.badminton_match_id });
        else navigation.navigate("BadmintonNewMatch", { prefill });
        return;
      case "pickleball":
        if (match.pickleball_match_id) navigation.navigate("PickleballLiveScoring", { matchId: match.pickleball_match_id });
        else navigation.navigate("PickleballNewMatch", { prefill });
        return;
      case "table tennis":
        if (match.table_tennis_match_id) navigation.navigate("TableTennisLiveScoring", { matchId: match.table_tennis_match_id });
        else navigation.navigate("TableTennisNewMatch", { prefill });
        return;
      case "football":
        if (match.football_match_id) navigation.navigate("FootballLiveScoring", { matchId: match.football_match_id });
        else navigation.navigate("FootballNewMatch", { prefill });
        return;
    }
  };

  return (
    <View className="flex-1" style={{ backgroundColor: colors.surface, position: "relative" }}>
      {/* Compact tournament header with the existing back action and
          summary — skipped when embedded as the Tournament Hub's Dashboard
          tab, since the Hub's own persistent header already provides back
          navigation and this would otherwise duplicate it. */}
      {!embedded && (
        <BrandHeader
          style={{
            paddingTop: insets.top + 8,
            paddingBottom: 12,
            paddingHorizontal: 16,
            backgroundColor: colors.surface,
          }}
        >
          <View className="flex-row items-center" style={{ gap: 10 }}>
            <BrandIconButton onPress={() => navigation.goBack()} />
            <View className="flex-1">
              <Text className="text-muted" style={{ fontSize: 11, fontWeight: "700", letterSpacing: 0.5 }}>
                TOURNAMENT DASHBOARD
              </Text>
              <Text className="text-ink font-black" style={{ fontSize: 23 }} numberOfLines={1}>
                {game.title}
              </Text>
              <View className="flex-row items-center mt-1.5 flex-wrap" style={{ gap: 8 }}>
                <View className="rounded-[10px] px-2.5 py-1" style={{ backgroundColor: "rgba(255,255,255,0.12)" }}>
                  <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase" }}>
                    {game.tournament_format ? TOURNAMENT_FORMAT_LABEL[game.tournament_format] : "—"}
                  </Text>
                </View>
                <Text className="text-muted text-xs">
                  {approvedTeamsFull.length} teams · {totalMatchesCount} matches
                </Text>
              </View>
            </View>
          </View>
        </BrandHeader>
      )}

      {/* Live Now — any match a scorer has actually started, surfaced
          immediately to every tournament player via useLiveCricketMatches'
          realtime subscription (no refresh needed the instant one starts
          or finishes). */}
      {!!liveCricketMatches && liveCricketMatches.length > 0 && (
        <View className="mx-4 mt-3 rounded-2xl p-4" style={{ backgroundColor: colors.dangerLight, borderWidth: 1, borderColor: "#FCA5A5" }}>
          <View className="flex-row items-center mb-3" style={{ gap: 6 }}>
            <View className="flex-row items-center bg-red-500 rounded-full px-2 py-0.5" style={{ gap: 4 }}>
              <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.ink }} />
              <Text className="text-jazba-white text-[10px] font-bold">LIVE</Text>
            </View>
            <Text className="font-bold text-sm" style={{ color: "#991B1B" }}>Live Now</Text>
          </View>
          <View style={{ gap: 8 }}>
            {liveCricketMatches.map((lm) => (
              <Pressable
                key={lm.id}
                onPress={() => navigation.navigate("LiveScoring", { matchId: lm.id })}
                className="flex-row items-center justify-between bg-surface rounded-xl px-3.5 py-3"
                style={cardShadow}
              >
                <Text className="text-ink text-sm font-semibold flex-1" numberOfLines={1}>
                  {lm.team_a_name} vs {lm.team_b_name}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.muted} />
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={<PullToRefresh refreshing={isRefreshing} onRefresh={handleRefresh} />}
      >
        {showSetup && (
          <View className="mx-4 mt-4">
            <ManageSection icon="settings-outline" title="Tournament Setup" description="Manage venue and tournament status.">
              {cancelGame.isPending ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <View className="flex-row" style={{ gap: 12 }}>
                  {isOpenForSetup && showBookVenue && (
                    <Pressable
                      onPress={() => {
                        if (isVenueBooked) return;
                        navigation.navigate("VenueDetail", { venueId: game.venue_id!, forGameId: game.id });
                      }}
                      disabled={isVenueBooked}
                      className="flex-1 flex-row items-center justify-center rounded-full py-3"
                      style={{ gap: 6, borderWidth: 1.5, borderColor: isVenueBooked ? colors.border : colors.primary }}
                    >
                      <Ionicons name="location-outline" size={16} color={isVenueBooked ? colors.muted : colors.primary} />
                      <Text className="font-bold text-sm" style={{ color: isVenueBooked ? colors.muted : colors.primary }}>
                        {isVenueBooked ? "Venue Booked" : "Book Venue"}
                      </Text>
                    </Pressable>
                  )}
                  {canDelete && (
                    <Pressable
                      onPress={handleCancelTournament}
                      className="flex-1 flex-row items-center justify-center rounded-full py-3"
                      style={{ gap: 6, borderWidth: 1.5, borderColor: colors.danger }}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                      <Text className="font-bold text-sm" style={{ color: colors.danger }}>Delete Tournament</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </ManageSection>
          </View>
        )}
        {isPoolFormat ? (
          <>
            <GroupsPanel
              gameId={game.id}
              pools={pools ?? []}
              approvedTeams={activeTeams}
              requiredTeams={requiredTeams}
              isHost={isHost}
            />
            <PoolMatchesPanel
              gameId={game.id}
              pools={pools ?? []}
              approvedTeams={activeTeams}
              requiredTeams={requiredTeams}
              isHost={isHost}
              isVenueBooked={isVenueBooked}
              currentUserId={userId}
              statusFilter={statusFilter}
              stageFilter={stageFilter}
              nrrByTeam={nrrByTeam}
              teamStatusById={teamStatusById}
              liveCricketMatchIds={liveCricketMatchIds}
              getScorerName={getScorerName}
              onGoToScorecard={handleGoToScorecard}
              onEnterScoreManually={handleEnterScoreManually}
              onSelectScorer={(match) => setScorerModalMatchId(match.id)}
              onSetTime={(match) => setScheduleModalMatchId(match.id)}
              onViewDetails={handleViewMatchDetails}
              onWatchScorecard={handleWatchScorecard}
            />
            <PoolPlayoffPanel
              gameId={game.id}
              pools={pools ?? []}
              approvedTeams={activeTeams}
              requiredTeams={requiredTeams}
              isHost={isHost}
              isVenueBooked={isVenueBooked}
              currentUserId={userId}
              statusFilter={statusFilter}
              stageFilter={stageFilter}
              nrrByTeam={nrrByTeam}
              teamStatusById={teamStatusById}
              liveCricketMatchIds={liveCricketMatchIds}
              qualifiersPerGroup={game.pool_qualifiers_per_group ?? ((pools ?? []).length === 2 ? 2 : 1)}
              getScorerName={getScorerName}
              onGoToScorecard={handleGoToScorecard}
              onEnterScoreManually={handleEnterScoreManually}
              onSelectScorer={(match) => setScorerModalMatchId(match.id)}
              onSetTime={(match) => setScheduleModalMatchId(match.id)}
              onViewDetails={handleViewMatchDetails}
              onWatchScorecard={handleWatchScorecard}
            />
          </>
        ) : (
          <>
            {/* Before matches exist: a computed preview of who plays whom, from
                whichever teams are currently active. Once the host generates real
                matches (only possible once every team slot is APPROVED), that
                preview is replaced by the persisted, result-entry version below —
                so there's never a redundant/conflicting fixtures list on screen. */}
            {game.tournament_format && game.tournament_format !== "MANUAL" && !hasMatches && (
              <FixturesPanel format={game.tournament_format} teams={activeTeams.map((t) => ({ name: t.name, status: t.status }))} />
            )}
            {game.tournament_format === "MANUAL" ? (
              <>
                <ManualGroupsPanel
                  gameId={game.id}
                  teams={manualTeams}
                  pools={pools ?? []}
                  isHost={isHost}
                  startedTeamIds={startedTeamIds}
                />
                <ManualMatchesPanel
                  gameId={game.id}
                  teams={manualTeams}
                  pools={pools ?? []}
                  isHost={isHost}
                  currentUserId={userId}
                  statusFilter={statusFilter}
                  stageFilter={stageFilter}
                  nrrByTeam={nrrByTeam}
                  teamStatusById={teamStatusById}
                  liveCricketMatchIds={liveCricketMatchIds}
                  getScorerName={getScorerName}
                  onGoToScorecard={handleGoToScorecard}
                  onEnterScoreManually={handleEnterScoreManually}
                  onSelectScorer={(match) => setScorerModalMatchId(match.id)}
                  onSetTime={(match) => setScheduleModalMatchId(match.id)}
                  onViewDetails={handleViewMatchDetails}
                  onWatchScorecard={handleWatchScorecard}
                />
              </>
            ) : game.tournament_format && (
              <MatchesPanel
                gameId={game.id}
                format={game.tournament_format}
                approvedTeams={teamsForGeneration}
                requiredTeams={requiredTeams}
                isHost={isHost}
                isVenueBooked={isVenueBooked}
                currentUserId={userId}
                statusFilter={statusFilter}
                stageFilter={stageFilter}
                nrrByTeam={nrrByTeam}
                teamStatusById={teamStatusById}
                liveCricketMatchIds={liveCricketMatchIds}
                getScorerName={getScorerName}
                onGoToScorecard={handleGoToScorecard}
                onEnterScoreManually={handleEnterScoreManually}
                onSelectScorer={(match) => setScorerModalMatchId(match.id)}
                onSetTime={(match) => setScheduleModalMatchId(match.id)}
                onViewDetails={handleViewMatchDetails}
              onWatchScorecard={handleWatchScorecard}
              />
            )}
          </>
        )}
      </ScrollView>

      <SelectScorerModal
        visible={!!scorerModalMatchId}
        onClose={() => setScorerModalMatchId(null)}
        members={scorerCandidates}
        currentScorerId={scorerModalMatch?.scorer_user_id ?? null}
        onSelect={handleSelectScorer}
        submitting={setMatchScorer.isPending}
      />

      <SetMatchTimeModal
        visible={!!scheduleModalMatchId}
        onClose={() => setScheduleModalMatchId(null)}
        initialIso={scheduleModalMatch?.scheduled_at ?? null}
        initialVenueName={scheduleModalMatch?.venue_name ?? null}
        onConfirm={handleConfirmSchedule}
        submitting={updateMatchSchedule.isPending}
        sportId={game?.sports?.id ?? null}
      />
    </View>
  );
}

// Kept as the route-level entry point in case anything still imports this
// screen directly (nothing currently does — every navigator now points at
// TournamentHubScreen instead, see that file) — a 1-line wrapper around the
// extracted body above, reading gameId off the route the same way this
// screen always has.
export default function TournamentMatchesScreen() {
  const { params } = useRoute<Route>();
  return <TournamentDashboardTab gameId={params.gameId} />;
}
