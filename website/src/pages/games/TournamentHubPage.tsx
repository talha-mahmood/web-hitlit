import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useParams, useSearchParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useGameDetail, useFavoriteGameIds, useToggleFavoriteGame, useUpdateGame, useCancelGame } from "@app/hooks/useGames";
import { useGameChatUnreadCount } from "@app/hooks/useGameMessages";
import { useTournamentTeams, useUpdateTeamName } from "@app/hooks/useTournamentTeams";
import { usePaymentStatusMap } from "@app/hooks/usePaymentReceipts";
import { gameLifecycle } from "@app/lib/api/games";
import { teamCaptainUserId } from "@app/lib/api/tournamentTeams";
import { usesTournamentJoinFlow } from "@app/lib/gameJoinMode";
import { useTournamentMatches, useTournamentNRR, useTournamentMatchNRREntries, useLiveCricketMatches } from "@app/hooks/useTournamentMatches";
import { useTournamentPools } from "@app/hooks/useTournamentPools";
import { useTournamentCricketStats } from "@app/hooks/useTournamentCricketStats";
import type { TournamentPlayerRow } from "@app/lib/tournamentCricketStats";
import { useAuthStore } from "@app/store/authStore";
import { buildGameShareUrl, shareWithLink } from "@app/lib/shareLinks";
import { getSportIcon } from "@app/lib/sportIcons";
import { GAME_SKILL_COLORS, GENDER_COLORS } from "@app/lib/badgeColors";
import { addMinutesWithOverflow, addDays, diffMinutes, dailyHoursForWindow } from "@app/lib/gameFormHelpers";
import { isCricketFamily } from "@app/lib/api/sports";
import { soloAwareTeamName, aggregateNRRForMatches, type TournamentMatch, type SquadVisual } from "@app/lib/api/tournamentMatches";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import type { Database } from "@app/types/database.types";
import { Alert } from "@/lib/alert";
import { Ionicon, MCIcon } from "@/components/icons/Icon";
import Spinner from "@/components/ui/Spinner";
import { BackLink } from "@/components/ui/PlainHeader";
import { SkeletonDetailHeader } from "@/components/ui/Skeleton";
import { BrandButton } from "@/components/ui/Button";
import { ChatIcon } from "@/components/ui/Decor";
import GeneratedEntityVisual from "@/components/GeneratedEntityVisual";
import { BrandGameTile } from "@/components/home/BrandVisuals";
import { LinkedMatchScoreDetails } from "@/components/games/MatchScoreDetails";
import TournamentTeamsSection, { useScoreMatchAction } from "@/components/games/TournamentTeamsSection";
import { LifecycleStatusPill, PaymentStar, ScoreThisMatchButton, ShareButton, type PaymentStatus } from "@/components/games/StatusParts";
import { RenameTeamModal } from "@/components/games/GameModals";
import { TeamRatingWrap } from "@/components/ui/RatingBadge";
import {
  TournamentDashboardTab,
  TournamentScoringTab,
  GameMatchCard,
  ManageSection,
  StatusPill,
  TeamIdentityIcon,
  MatchRunRates,
  MatchNetRunRates,
  StandingsPanel,
  TabSpinner,
  formatMatchSchedule,
  computePointsSections,
} from "@/components/games/TournamentDashboard";
import {
  LocationChoiceModal,
  SelectTimeRangeModal,
  OptionPickerModal,
  StatisticsDetailModal,
  StatAvatar,
  type LocationChoiceResult,
  type StatCategory,
  type StatRow,
} from "@/components/games/HubModals";
import { CoverImageBackdrop } from "@/components/create/CreateImagePickerCard";
import EditDescriptionModal from "@/components/create/EditDescriptionModal";
import PaymentSection from "@/components/create/PaymentSection";
import { canHostDeleteGame, hasScoringStarted } from "@app/lib/gameDeletion";
import { todayIso } from "@/components/forms/UnderlineForm";
import Modal from "@/components/ui/Modal";
import { useAppNavigate, useGoBack } from "@/routes/navigation";
import { paths } from "@/routes/paths";

// Port of the app's TournamentHubScreen — what a team-based game or a
// tournament opens into: a dark brand header (sport tile, title, format /
// team-count chips) with HOME / JOIN / MANAGE (SCORING for a tournament's
// non-hosts) / TEAMS / MATCHES / POINTS / STATISTICS tabs. The active tab
// lives in ?tab= so it survives reloads and can be linked to.

const HUB_TABS = ["HOME", "JOIN", "MANAGE", "TEAMS", "MATCHES", "POINTS", "STATISTICS"] as const;
type HubTab = (typeof HUB_TABS)[number];

function hubTabLabel(t: HubTab, isHost: boolean, isTournament: boolean) {
  if (t === "MANAGE" && !isHost && isTournament) return "SCORING";
  if (t === "MATCHES" && !isTournament) return "MATCH";
  return t;
}

type HubTeam = { id: string; name: string; squad: SquadVisual | null; tournament_team_members: { status: string; profiles: { full_name: string | null } | null }[] };
const displayTeamName = (t: Pick<HubTeam, "name" | "tournament_team_members">) =>
  soloAwareTeamName(t.name, t.tournament_team_members.map((m) => ({ status: m.status, full_name: m.profiles?.full_name })));

const formatDateOnly = (iso: string) => new Date(iso).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
const formatTime = (date: string, time: string) => new Date(`${date}T${time}+05:00`).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
const err = (fallback: string) => (e: unknown) => Alert.alert("Error", getFriendlyErrorMessage(e, fallback));

function EmptyNote({ text }: { text: string }) {
  return <p className="px-6 pb-10 pt-12 text-center text-[13px] text-muted">{text}</p>;
}

function SectionLabel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <h2 className={`section-title ${className}`}>{children}</h2>;
}

function TeamVisual({ team, size }: { team: { id: string; name: string; squad: SquadVisual | null }; size: number }) {
  const sq = team.squad;
  if (!sq) return <GeneratedEntityVisual id={team.id} name={team.name} kind="team" size={size} />;
  const image = <GeneratedEntityVisual id={sq.id} name={sq.name} sport={sq.sport} kind={sq.kind} imageUrl={sq.imageUrl} size={size} />;
  return sq.kind === "team" ? (
    <TeamRatingWrap teamName={sq.name} sportName={sq.sport} size={size}>
      {image}
    </TeamRatingWrap>
  ) : (
    image
  );
}

// Shared by every tab: one call per hook, so all tabs read the same cache.
function useHubCore(gameId: string) {
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: game, isLoading: gameLoading } = useGameDetail(gameId);
  const { data: teamsData, isLoading: teamsLoading } = useTournamentTeams(gameId);
  const { data: matches, isLoading: matchesLoading } = useTournamentMatches(gameId);
  const { data: nrrByTeam } = useTournamentNRR(gameId, matches);
  const { data: pools } = useTournamentPools(gameId);
  const linkedIds = (matches ?? []).filter((m) => m.cricket_match_id).map((m) => m.cricket_match_id as string);
  const { data: liveRaw } = useLiveCricketMatches(linkedIds);
  const completedIds = new Set((matches ?? []).filter((m) => m.status === "COMPLETED" && m.cricket_match_id).map((m) => m.cricket_match_id as string));
  const liveCricketMatchIds = new Set((liveRaw ?? []).filter((lm) => !completedIds.has(lm.id)).map((lm) => lm.id));
  const coreLoading = gameLoading || teamsLoading || !game;
  return {
    userId,
    game,
    teamsData,
    matches: matches ?? [],
    nrrByTeam,
    pools: pools ?? [],
    liveCricketMatchIds,
    coreLoading,
    isLoading: coreLoading || matchesLoading,
    isCricketSport: isCricketFamily(game?.sports?.name ?? ""),
  };
}

function groupLabelForMatch(m: TournamentMatch, poolsById: Map<string, { name: string }>) {
  if (m.pool_id) return poolsById.get(m.pool_id)?.name ?? "Group";
  if (m.manual_stage_name) return m.manual_stage_name;
  return `Round ${m.round}`;
}

// The viewer is this match's assigned scorer and it isn't finished: their
// match card shows "Score this Match".
const isMyMatchToScore = (m: TournamentMatch, userId: string | null | undefined) => !!userId && m.scorer_user_id === userId && m.status !== "COMPLETED" && !!m.team_a && !!m.team_b;

function useMatchPress(isCricketSport: boolean) {
  const navigate = useAppNavigate();
  return (m: TournamentMatch) => {
    if (isCricketSport && m.cricket_match_id) navigate(paths.match("cricket", m.cricket_match_id), { state: { tab: "scorecard" } });
  };
}

function useTeamPress(gameId: string) {
  const navigate = useAppNavigate();
  return (t: { id: string; squad: SquadVisual | null }) => (t.squad ? navigate(paths.squad(t.squad.id)) : navigate(paths.tournamentTeam(gameId, t.id)));
}

function HubMatchCard({ match, groupLabel, nrrByTeam, liveIds, onPress, onScore, className = "" }: { match: TournamentMatch; groupLabel: string; nrrByTeam?: Map<string, number>; liveIds: Set<string>; onPress: () => void; onScore?: () => void; className?: string }) {
  const aName = match.team_a?.name ?? "TBD";
  const bName = match.team_b?.name ?? "Bye";
  const isLive = !!match.cricket_match_id && liveIds.has(match.cricket_match_id);
  const isCompleted = match.status === "COMPLETED";
  const clickable = !!match.cricket_match_id;
  return (
    <div
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? onPress : undefined}
      onKeyDown={clickable ? (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPress()) : undefined}
      className={`rounded-card border border-border bg-surface p-3.5 shadow-card ${clickable ? "lift cursor-pointer" : ""} ${className}`}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[11px] font-bold tracking-[0.02em] text-muted">
          {groupLabel.toUpperCase()}
          {match.scheduled_at ? ` · ${formatMatchSchedule(match.scheduled_at)}` : ""}
        </span>
        <StatusPill completed={isCompleted} live={isLive} />
      </div>
      <div className="mb-2 flex items-center gap-2.5">
        <TeamIdentityIcon team={match.team_a} size={30} />
        <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">{aName}</span>
      </div>
      <div className="flex items-center gap-2.5">
        <TeamIdentityIcon team={match.team_b} size={30} />
        <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">{bName}</span>
      </div>
      {isCompleted ? (
        <>
          {match.cricket_match_id && !match.manual_score && <MatchNetRunRates aId={match.team_a?.id} bId={match.team_b?.id} aName={aName} bName={bName} nrr={nrrByTeam} />}
          {match.is_draw ? (
            <p className="mt-1.5 text-xs font-semibold text-primary-dark">Draw</p>
          ) : match.winner_team ? (
            <p className="mt-1.5 text-xs font-semibold text-primary-dark">{match.winner_team.name} won</p>
          ) : null}
        </>
      ) : (
        match.cricket_match_id && !match.manual_score && <MatchRunRates cricketMatchId={match.cricket_match_id} />
      )}
      <LinkedMatchScoreDetails match={match} />
      {onScore && !isCompleted && (
        <div className="mt-3">
          <ScoreThisMatchButton onPress={onScore} compact />
        </div>
      )}
    </div>
  );
}

const vsDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).replace(",", "") : "Date not set");
const vsTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }) : "Time not set");

function VsMatchSide({ team, name }: { team: TournamentMatch["team_a"]; name: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
      {team ? (
        <TeamIdentityIcon team={team} size={72} />
      ) : (
        // No team decided for this side yet.
        <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-[1.5px] border-dashed border-border bg-surface-raised">
          <Ionicon name="add" size={30} color={colors.muted} />
        </span>
      )}
      <span className="max-w-full truncate font-sans-only text-[14.5px] font-bold text-ink">{name}</span>
    </div>
  );
}

// Matches tab card: stage title with the status pill, Team A VS Team B,
// venue, date and time, then the team size and sport.
function MatchVsCard({ match, groupLabel, summary, nrrByTeam, liveIds, onPress, onScore }: { match: TournamentMatch; groupLabel: string; summary: string; nrrByTeam?: Map<string, number>; liveIds: Set<string>; onPress: () => void; onScore?: () => void }) {
  const aName = match.team_a?.name ?? "TBD";
  const bName = match.team_b?.name ?? "Bye";
  const isLive = !!match.cricket_match_id && liveIds.has(match.cricket_match_id);
  const isCompleted = match.status === "COMPLETED";
  const clickable = !!match.cricket_match_id;
  const cell = "truncate border-b border-border pb-[5px] text-center text-[13px] text-ink";
  return (
    <div
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? onPress : undefined}
      onKeyDown={clickable ? (e) => e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPress()) : undefined}
      className={`rounded-[22px] border border-border bg-surface px-[18px] pb-3.5 pt-4 shadow-card ${clickable ? "lift cursor-pointer" : ""}`}
    >
      <div className="flex items-center justify-between gap-2.5">
        <p className="min-w-0 truncate font-display text-[22px] font-black uppercase leading-tight text-ink">{groupLabel}</p>
        <StatusPill completed={isCompleted} live={isLive} />
      </div>
      <div className="mt-3 flex gap-3">
        <VsMatchSide team={match.team_a} name={aName} />
        <span className="flex h-[72px] items-center font-display text-[22px] font-black text-muted">VS</span>
        <VsMatchSide team={match.team_b} name={bName} />
      </div>
      <p className={`${cell} mt-2.5`}>{match.venue_name || "Venue not set"}</p>
      <div className="mt-2 flex gap-3.5">
        <p className={`${cell} flex-1`}>{vsDate(match.scheduled_at)}</p>
        <p className={`${cell} flex-1`}>{vsTime(match.scheduled_at)}</p>
      </div>
      {summary && <p className="mt-2 truncate text-center text-[13px] text-ink">{summary}</p>}
      {isCompleted ? (
        <>
          {match.cricket_match_id && !match.manual_score && <MatchNetRunRates aId={match.team_a?.id} bId={match.team_b?.id} aName={aName} bName={bName} nrr={nrrByTeam} />}
          {match.is_draw || match.winner_team ? <p className="mt-1.5 text-center text-[13px] font-semibold text-primary-dark">{match.is_draw ? "Draw" : `${match.winner_team?.name} won`}</p> : null}
        </>
      ) : (
        match.cricket_match_id && !match.manual_score && <MatchRunRates cricketMatchId={match.cricket_match_id} />
      )}
      <LinkedMatchScoreDetails match={match} />
      {onScore && !isCompleted && (
        <div className="mt-3">
          <ScoreThisMatchButton onPress={onScore} />
        </div>
      )}
    </div>
  );
}

function StatTile({ label, value, name, team }: { label: string; value: string; name?: string; team?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center rounded-card border border-border bg-surface px-3 py-4 text-center shadow-card">
      <span className="font-display text-[30px] font-black leading-none text-ink">{value}</span>
      <span className="mt-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</span>
      {name && <span className="mt-1.5 max-w-full truncate text-xs font-bold text-ink">{name}</span>}
      {team && <span className="max-w-full truncate text-[10px] uppercase text-muted">{team}</span>}
    </div>
  );
}

// ── HOME ────────────────────────────────────────────────────────────────────

type SkillLevel = Database["public"]["Enums"]["game_skill_level_type"];
type GameGender = Database["public"]["Enums"]["game_gender_type"];

// Host edits the date: a game picks one date; a tournament its Start and
// End Date (the app shows these as two calendar sheets in a row).
function EditDatesModal({
  open,
  onClose,
  isTournament,
  initialStart,
  initialEnd,
  submitting,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  isTournament: boolean;
  initialStart: string;
  initialEnd: string | null;
  submitting: boolean;
  onConfirm: (start: string, end: string | null) => void;
}) {
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState<string | null>(initialEnd);
  useEffect(() => {
    if (!open) return;
    const today = todayIso();
    setStart(initialStart < today ? today : initialStart);
    setEnd(initialEnd);
    // Reset only when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const endValue = end && end >= start ? end : start;
  const inputCls = "w-full rounded-2xl border-[1.5px] border-border bg-surface px-4 py-3 font-semibold text-ink outline-none focus:border-primary";
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isTournament ? "Select Dates" : "Select Date"}
      maxWidth={420}
      footer={
        <div className="flex gap-3">
          <BrandButton kind="out" label="Cancel" onClick={onClose} className="flex-1" />
          <BrandButton label={submitting ? "Saving…" : "Save"} disabled={submitting || !start} onClick={() => onConfirm(start, isTournament ? endValue : null)} className="flex-1" />
        </div>
      }
    >
      <div className={`flex gap-3 pb-2 ${isTournament ? "" : "flex-col"}`}>
        <label className="flex-1">
          <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">{isTournament ? "Start Date" : "Date"}</span>
          <input type="date" value={start} min={todayIso()} onChange={(e) => e.target.value && setStart(e.target.value)} className={inputCls} />
        </label>
        {isTournament && (
          <label className="flex-1">
            <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">End Date</span>
            <input type="date" value={endValue} min={start} onChange={(e) => setEnd(e.target.value || null)} className={inputCls} />
          </label>
        )}
      </div>
    </Modal>
  );
}

function HomeTab({ gameId }: { gameId: string }) {
  const core = useHubCore(gameId);
  const onTeam = useTeamPress(gameId);
  const onMatch = useMatchPress(core.isCricketSport);
  const { data: favoriteIds } = useFavoriteGameIds(core.userId);
  const toggleFavorite = useToggleFavoriteGame();
  const { data: stats } = useTournamentCricketStats(gameId, core.matches);
  const updateGame = useUpdateGame();
  const [codeCopied, setCodeCopied] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [levelOpen, setLevelOpen] = useState(false);
  const [genderOpen, setGenderOpen] = useState(false);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const updateTeamName = useUpdateTeamName(gameId);
  const paymentStatuses = usePaymentStatusMap("game", gameId);
  const scoreMatch = useScoreMatchAction(gameId);

  if (!core.game) {
    return (
      <div className="px-4 pt-4 lg:px-0">
        <SkeletonDetailHeader />
      </div>
    );
  }
  const { game, userId } = core;
  // Once every match has been scored the details are locked — the host sees
  // them read-only, exactly like a member does.
  const allMatchesScored = core.matches.length > 0 && core.matches.every((m) => m.status === "COMPLETED");
  const isHost = !!userId && (game.creator_id === userId || (game.co_host_ids ?? []).includes(userId)) && !allMatchesScored;
  // Time and date lock as soon as scoring has started on any match (a
  // scorecard was opened, or a result entered; a bye doesn't count).
  const canEditTime = isHost && !hasScoringStarted(core.matches);

  // The viewer's own team/game membership — re-checks their payment
  // receipt access the moment they join, leave or get approved.
  const paymentViewerKey = [
    ...(core.teamsData ?? []).flatMap((t) => t.tournament_team_members.filter((m) => m.user_id === userId).map((m) => `${t.id}:${m.status}`)),
    ...(game.game_players ?? []).filter((p) => p.user_id === userId).map((p) => p.status),
  ].join("|");

  const base = () => ({
    gameId: game.id,
    title: game.title,
    venueId: game.venue_id,
    customVenueName: game.custom_venue_name,
    gameDate: game.game_date,
    startTime: game.start_time,
    endTime: game.end_time,
    maxPlayers: game.max_players,
    skillLevel: game.skill_level,
    visibility: game.visibility,
    gender: game.gender,
    description: game.description ?? "",
    entryFee: game.entry_fee,
    numberOfTeams: game.number_of_teams,
    playersPerTeam: game.players_per_team,
    endDate: game.end_date,
  });
  const saveLocation = (r: LocationChoiceResult) =>
    updateGame.mutate(
      {
        ...base(),
        venueId: r.kind === "venue" ? r.venueId : null,
        customVenueName: r.kind === "manual" ? r.name : null,
        customVenueLat: r.kind === "manual" ? r.lat : null,
        customVenueLng: r.kind === "manual" ? r.lng : null,
      },
      { onError: err("Could not set the location.") }
    );
  // Same end-date rule as saveTime: a multi-day tournament keeps its own End
  // Date; a single day only runs into the next day if the Start→End time
  // window crosses midnight.
  const saveDates = (startDate: string, pickedEndDate: string | null) => {
    const startHm = (game.start_time ?? "09:00").slice(0, 5);
    const endHm = (game.end_time ?? "10:00").slice(0, 5);
    const dayEnd = addMinutesWithOverflow(startHm, diffMinutes(startHm, endHm));
    const isMultiDay = !!pickedEndDate && pickedEndDate !== startDate;
    const endDate = isMultiDay ? pickedEndDate : dayEnd.daysOverflow > 0 ? addDays(startDate, dayEnd.daysOverflow) : null;
    updateGame.mutate({ ...base(), gameDate: startDate, endDate }, { onSuccess: () => setDateOpen(false), onError: err("Could not save the date.") });
  };
  const saveTime = (startTime: string, endTime: string) => {
    const dailyHours = dailyHoursForWindow(startTime, endTime);
    const dayEnd = addMinutesWithOverflow(startTime, diffMinutes(startTime, endTime));
    const isMultiDay = !!game.end_date && game.end_date !== game.game_date;
    const endDate = isMultiDay ? game.end_date : dayEnd.daysOverflow > 0 ? addDays(game.game_date, dayEnd.daysOverflow) : null;
    updateGame.mutate({ ...base(), startTime: `${startTime}:00`, endTime: `${endTime}:00`, endDate, dailyHours }, { onError: err("Could not set the time.") });
    setTimeOpen(false);
  };
  const saveLevel = (level: SkillLevel) => {
    updateGame.mutate({ ...base(), skillLevel: level }, { onError: err("Could not set the level.") });
    setLevelOpen(false);
  };
  const saveGender = (gender: GameGender) => {
    updateGame.mutate({ ...base(), gender }, { onError: err("Could not set the gender.") });
    setGenderOpen(false);
  };

  const isFavorite = !!favoriteIds?.has(gameId);
  const sportIcon = game.sports?.name ? getSportIcon(game.sports.name) : null;
  const poolsById = new Map(core.pools.map((p) => [p.id, { name: p.name }]));
  const dateRange = game.end_date && game.end_date !== game.game_date ? `${formatDateOnly(game.game_date)} – ${formatDateOnly(game.end_date)}` : formatDateOnly(game.game_date);
  const locationLine = game.venues?.name ?? game.custom_venue_name ?? null;
  const timeNotSet = game.daily_hours == null;
  const timeLine = `${formatTime(game.game_date, game.start_time)} – ${formatTime(game.game_date, game.end_time)}`;
  const skillLabel = !game.skill_level ? (isHost ? "Select Level" : "Any Level") : game.skill_level === "BEGINNER" ? "Beginner" : game.skill_level === "INTERMEDIATE" ? "Intermediate" : game.skill_level === "ADVANCED" ? "Advanced" : "Pro";
  const skillColor = game.skill_level ? GAME_SKILL_COLORS[game.skill_level] : isHost ? colors.primary : colors.muted;
  const genderLabel = game.gender === "male" ? "Male Only" : game.gender === "female" ? "Female Only" : isHost ? "Select Gender" : "Everyone";
  const genderColor = game.gender === "male" ? GENDER_COLORS.male : game.gender === "female" ? GENDER_COLORS.female : isHost ? colors.primary : colors.muted;

  const teams = (core.teamsData ?? []).filter((t) => t.status !== "REJECTED");
  // Tournaments and games created "as a Team": the entry fee is per team,
  // paid by each team's captain.
  const teamFlow = usesTournamentJoinFlow(game);
  const teamCaptains = new Map<string, string>();
  teams.forEach((t) => {
    const c = teamCaptainUserId(t);
    if (c && !teamCaptains.has(c)) teamCaptains.set(c, t.name);
  });
  // Star on a team: its captain's receipt, or (in a game where every player
  // pays) green once all joined players are approved, red if any is rejected.
  const teamPaymentStatus = (t: (typeof teams)[number]): PaymentStatus => {
    if (teamFlow) {
      const c = teamCaptainUserId(t);
      return c ? paymentStatuses.get(c) : undefined;
    }
    const statuses = t.tournament_team_members.filter((m) => m.status === "JOINED" && m.user_id).map((m) => paymentStatuses.get(m.user_id as string));
    if (statuses.length === 0) return undefined;
    if (statuses.some((s) => s === "rejected")) return "rejected";
    return statuses.every((s) => s === "approved") ? "approved" : undefined;
  };
  // Matches the viewer scores (not finished yet) come first.
  const recent = core.matches
    .filter((m) => m.status === "COMPLETED" || !!m.cricket_match_id || isMyMatchToScore(m, userId))
    .slice()
    .sort((a, b) => Number(isMyMatchToScore(b, userId)) - Number(isMyMatchToScore(a, userId)) || new Date(b.updated_at ?? b.created_at).getTime() - new Date(a.updated_at ?? a.created_at).getTime())
    .slice(0, 8);
  const players = stats?.players ?? [];
  const topRuns = [...players].sort((a, b) => b.batting.runs - a.batting.runs)[0];
  const topWickets = [...players].sort((a, b) => b.bowling.wickets - a.bowling.wickets)[0];
  const sixes = players.reduce((s, p) => s + p.batting.sixes, 0);
  const fours = players.reduce((s, p) => s + p.batting.fours, 0);

  const share = () => void shareWithLink(buildGameShareUrl(game.id), `${game.title}${locationLine ? ` at ${locationLine}` : ""} — ${dateRange}`);
  const copyCode = async () => {
    if (!game.game_code) return;
    try {
      await navigator.clipboard.writeText(game.game_code);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 1500);
    } catch {
      // Clipboard blocked — the code is on screen.
    }
  };
  const editable = (onClick: () => void) => (isHost ? { onClick, className: "hover:underline" } : { disabled: true, className: "cursor-default" });
  const pill = (label: string, bg: string, onClick: () => void) => (
    <button type="button" disabled={!isHost} onClick={onClick} className={`rounded-full px-2.5 py-1 text-[11px] font-bold text-white ${isHost ? "hover:brightness-110" : "cursor-default"}`} style={{ backgroundColor: bg }}>
      {label}
    </button>
  );
  const circle = (label: string, icon: string, color: string, onClick: () => void) => (
    <button type="button" aria-label={label} onClick={onClick} className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-raised shadow-card hover:border-primary/50">
      <Ionicon name={icon} size={17} color={color} />
    </button>
  );

  return (
    <div className="pb-10">
      <div className="mx-4 mt-4 flex items-start gap-4 rounded-card border border-border bg-surface p-4 shadow-card sm:p-5 lg:mx-0">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[22px] font-black leading-tight text-ink sm:text-[26px]">{game.title}</h2>
          {(locationLine || isHost) && (
            <button type="button" {...editable(() => setLocationOpen(true))} className={`mt-1 flex max-w-full items-center gap-1.5 text-left text-[13px] ${locationLine ? "text-muted" : "font-semibold text-primary"} ${editable(() => {}).className}`}>
              <Ionicon name="location-outline" size={14} color={locationLine ? colors.muted : colors.primary} />
              <span className="truncate">{locationLine ?? "Set Location"}</span>
            </button>
          )}
          {/* Date and time stay editable (orange) for the host until scoring starts. */}
          <button type="button" disabled={!canEditTime} onClick={() => setDateOpen(true)} className={`mt-1 flex items-center gap-1.5 text-left text-[13px] ${canEditTime ? "text-primary hover:underline" : "cursor-default text-muted"}`}>
            <Ionicon name="calendar-outline" size={14} color={canEditTime ? colors.primary : colors.muted} />
            {dateRange}
          </button>
          {(!timeNotSet || canEditTime) && (
            <button type="button" disabled={!canEditTime} onClick={() => setTimeOpen(true)} className={`mt-1 flex items-center gap-1.5 text-left text-[13px] ${timeNotSet ? "font-semibold text-primary" : canEditTime ? "text-primary" : "text-muted"} ${canEditTime ? "hover:underline" : "cursor-default"}`}>
              <Ionicon name="time-outline" size={14} color={timeNotSet || canEditTime ? colors.primary : colors.muted} />
              {timeNotSet ? "Select Time" : timeLine}
            </button>
          )}
          {!!game.game_code && (
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-xs text-muted">{game.game_type === "TOURNAMENT" ? "Tour ID" : "Game ID"}: {game.game_code}</span>
              <button type="button" onClick={copyCode} className="flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-xs font-medium text-muted hover:text-ink">
                <Ionicon name={codeCopied ? "checkmark" : "copy-outline"} size={12} color={codeCopied ? colors.primary : colors.muted} />
                <span className={codeCopied ? "text-primary" : ""}>{codeCopied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <LifecycleStatusPill status={gameLifecycle(game)} />
            {(!!game.skill_level || isHost) && pill(skillLabel, skillColor, () => setLevelOpen(true))}
            {(game.gender !== "mixed" || isHost) && pill(genderLabel, genderColor, () => setGenderOpen(true))}
            {game.entry_fee > 0 && <span className="rounded-full bg-surface-raised px-2.5 py-1 text-[11px] font-bold text-ink">Entry Fee ₹{game.entry_fee} / team</span>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-2">
          <div className="flex gap-2">
            {circle(isFavorite ? "Unfollow" : "Follow", isFavorite ? "heart" : "heart-outline", isFavorite ? colors.danger : colors.ink, () => userId && toggleFavorite.mutate({ gameId, isFavorite: !isFavorite }))}
            <ShareButton onPress={share} />
          </div>
          <span className="text-[11px] font-bold text-muted">{isFavorite ? "Following" : "Follow"}</span>
          {sportIcon && (
            <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: sportIcon.bg }}>
              <MCIcon name={sportIcon.icon} size={16} color={sportIcon.fg} />
            </span>
          )}
        </div>
      </div>

      {/* Payment details + receipts (only when the host added payment details). */}
      <PaymentSection entityType="game" entityId={game.id} viewerKey={paymentViewerKey} teamCaptains={teamFlow ? teamCaptains : undefined} className="mt-4 px-4 lg:px-0" />

      {/* Host-only placeholder, same as "Select Time" above — a member sees
          nothing until the host has actually written one. */}
      {(!!game.description || isHost) && (
        <>
          <div className="mx-4 mt-4 h-px bg-border lg:mx-0" />
          <button type="button" disabled={!isHost} onClick={() => setDescriptionOpen(true)} className="block w-full px-4 pt-4 text-left lg:px-0">
            <span className="flex items-center gap-1.5">
              <span className="flex-1 text-xs font-bold tracking-[0.03em] text-muted">ABOUT</span>
              {isHost && !!game.description ? <Ionicon name="create-outline" size={15} color={colors.primary} /> : null}
            </span>
            {game.description ? (
              <span className="mt-1.5 block whitespace-pre-line text-[13px] leading-[19px] text-ink">{game.description}</span>
            ) : (
              <span className="mt-1.5 block text-[13px] text-primary hover:underline">Add Description</span>
            )}
          </button>
        </>
      )}

      {teams.length > 0 && (
        <section className="mt-6 px-4 lg:px-0">
          <SectionLabel>Teams</SectionLabel>
          <div className="no-scrollbar mt-3 flex gap-4 overflow-x-auto pb-1">
            {teams.map((t) => (
              <div key={t.id} className="flex w-[84px] shrink-0 flex-col items-center pt-1 text-center">
                <button type="button" onClick={() => onTeam(t)} aria-label={t.name} className="lift relative">
                  <TeamVisual team={t} size={60} />
                  <PaymentStar status={teamPaymentStatus(t)} size={13} />
                </button>
                <span className="mt-1.5 flex max-w-full items-center justify-center gap-1">
                  <button type="button" onClick={() => onTeam(t)} className="line-clamp-2 min-w-0 text-[11px] font-bold text-ink">
                    {t.name}
                  </button>
                  {isHost && (
                    <button type="button" aria-label={`Rename ${t.name}`} onClick={() => setRenaming({ id: t.id, name: t.name })} className="shrink-0 p-0.5">
                      <Ionicon name="pencil" size={12} color={colors.primary} />
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {(topRuns || topWickets) && (
        <section className="mt-6 px-4 lg:px-0">
          <SectionLabel>Top Players</SectionLabel>
          <div className="mt-3 flex gap-3">
            <StatTile label="Most Runs" value={topRuns ? `${topRuns.batting.runs}` : "—"} name={topRuns?.name} team={topRuns?.teamName} />
            <StatTile label="Most Wickets" value={topWickets ? `${topWickets.bowling.wickets}` : "—"} name={topWickets?.name} team={topWickets?.teamName} />
          </div>
        </section>
      )}

      {(sixes > 0 || fours > 0) && (
        <section className="mt-6 px-4 lg:px-0">
          <SectionLabel>Tournament Boundaries</SectionLabel>
          <div className="mt-3 flex gap-3">
            <StatTile label="Sixes" value={`${sixes}`} />
            <StatTile label="Fours" value={`${fours}`} />
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section className="mt-6">
          <SectionLabel className="px-4 lg:px-0">Recent Matches</SectionLabel>
          <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto px-4 pb-2 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0 xl:grid-cols-3">
            {recent.map((m) => (
              <HubMatchCard key={m.id} match={m} groupLabel={groupLabelForMatch(m, poolsById)} nrrByTeam={core.nrrByTeam} liveIds={core.liveCricketMatchIds} onPress={() => onMatch(m)} onScore={isMyMatchToScore(m, userId) ? () => scoreMatch(m) : undefined} className="w-[280px] shrink-0 lg:w-auto" />
            ))}
          </div>
        </section>
      )}

      {isHost && (
        <RenameTeamModal
          open={!!renaming}
          initialName={renaming?.name ?? ""}
          onClose={() => setRenaming(null)}
          submitting={updateTeamName.isPending}
          onSubmit={(name) => renaming && updateTeamName.mutate({ teamId: renaming.id, name }, { onSuccess: () => setRenaming(null), onError: err("Could not rename team.") })}
        />
      )}
      <LocationChoiceModal open={locationOpen} onClose={() => setLocationOpen(false)} sportId={game.sport_id} onConfirm={saveLocation} />
      <SelectTimeRangeModal
        open={timeOpen}
        onClose={() => setTimeOpen(false)}
        initialStartTime={game.start_time}
        initialEndTime={game.end_time}
        description={`Set your ${game.game_type === "TOURNAMENT" ? "tournament's" : "game's"} start time and end time.`}
        submitting={updateGame.isPending}
        onConfirm={saveTime}
      />
      <EditDatesModal
        open={dateOpen}
        onClose={() => setDateOpen(false)}
        isTournament={game.game_type === "TOURNAMENT"}
        initialStart={game.game_date}
        initialEnd={game.end_date}
        submitting={updateGame.isPending}
        onConfirm={saveDates}
      />
      <EditDescriptionModal
        open={descriptionOpen}
        onClose={() => setDescriptionOpen(false)}
        initialDescription={game.description ?? ""}
        description={`Tell players what this ${game.game_type === "TOURNAMENT" ? "tournament" : "game"} is about — meeting point, rules, prizes, etc.`}
        submitting={updateGame.isPending}
        onConfirm={(description) => updateGame.mutate({ ...base(), description }, { onSuccess: () => setDescriptionOpen(false), onError: err("Could not save the description.") })}
      />
      <OptionPickerModal<SkillLevel>
        open={levelOpen}
        onClose={() => setLevelOpen(false)}
        title="Select Level"
        options={[
          { label: "Beginner", value: "BEGINNER" },
          { label: "Intermediate", value: "INTERMEDIATE" },
          { label: "Advanced", value: "ADVANCED" },
          { label: "Pro", value: "PRO" },
        ]}
        value={game.skill_level}
        onChange={saveLevel}
      />
      <OptionPickerModal<GameGender>
        open={genderOpen}
        onClose={() => setGenderOpen(false)}
        title="Select Gender"
        options={[
          { label: "Everyone", value: "mixed" },
          { label: "Male Only", value: "male" },
          { label: "Female Only", value: "female" },
        ]}
        value={game.gender}
        onChange={saveGender}
      />
    </div>
  );
}

// ── JOIN ────────────────────────────────────────────────────────────────────

function JoinTab({ gameId }: { gameId: string }) {
  const core = useHubCore(gameId);
  if (core.isLoading || !core.game) return <TabSpinner />;
  return (
    <div className="px-4 pb-10 pt-2 lg:px-0">
      <TournamentTeamsSection game={core.game} hideMatchesLink />
    </div>
  );
}

// ── TEAMS ───────────────────────────────────────────────────────────────────

function TeamsTab({ gameId }: { gameId: string }) {
  const { data: teamsData, isLoading } = useTournamentTeams(gameId);
  const onTeam = useTeamPress(gameId);
  const [query, setQuery] = useState("");
  const paymentStatuses = usePaymentStatusMap("game", gameId);
  if (isLoading) return <TabSpinner />;
  const teams = (teamsData ?? []).filter((t) => t.status !== "REJECTED");
  const q = query.trim().toLowerCase();
  const filtered = q ? teams.filter((t) => displayTeamName(t).toLowerCase().includes(q)) : teams;
  return (
    <div className="px-4 pb-10 pt-4 lg:px-0">
      <label className="flex h-11 max-w-xl items-center gap-2 rounded-btn border border-border bg-surface px-3 focus-within:border-primary">
        <Ionicon name="search" size={16} color={colors.muted} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search teams" aria-label="Search teams" className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted" />
      </label>
      {filtered.length === 0 ? (
        <EmptyNote text="No teams found." />
      ) : (
        <div className="mt-5 grid grid-cols-3 gap-5 sm:grid-cols-4 md:grid-cols-6">
          {filtered.map((t) => (
            <button key={t.id} type="button" onClick={() => onTeam(t)} className="lift flex flex-col items-center text-center">
              <span className="relative">
                <TeamVisual team={t} size={72} />
                <PaymentStar status={paymentStatuses.get(teamCaptainUserId(t) ?? "")} size={14} />
              </span>
              <span className="mt-2 line-clamp-2 text-xs font-bold uppercase text-ink">{displayTeamName(t)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── MATCHES ─────────────────────────────────────────────────────────────────

function MatchesTab({ gameId }: { gameId: string }) {
  const core = useHubCore(gameId);
  const onMatch = useMatchPress(core.isCricketSport);
  const scoreMatch = useScoreMatchAction(gameId);
  if (core.isLoading) return <TabSpinner />;
  const summary = [core.game?.players_per_team ? `${core.game.players_per_team} Players` : null, core.game?.sports?.name].filter(Boolean).join(" - ");
  const poolsById = new Map(core.pools.map((p) => [p.id, { name: p.name }]));
  const matches = [...core.matches].sort((a, b) => a.round - b.round || a.sort_order - b.sort_order);
  if (matches.length === 0) return <EmptyNote text="No matches have been scheduled yet." />;
  return (
    <div className="grid gap-3 px-4 pb-10 pt-4 lg:grid-cols-2 lg:px-0 xl:grid-cols-3">
      {matches.map((m) => (
        <MatchVsCard
          key={m.id}
          match={m}
          groupLabel={groupLabelForMatch(m, poolsById)}
          summary={summary}
          nrrByTeam={core.nrrByTeam}
          liveIds={core.liveCricketMatchIds}
          onPress={() => onMatch(m)}
          onScore={isMyMatchToScore(m, core.userId) ? () => scoreMatch(m) : undefined}
        />
      ))}
    </div>
  );
}

// ── POINTS ──────────────────────────────────────────────────────────────────

function PointsTab({ gameId }: { gameId: string }) {
  const core = useHubCore(gameId);
  // Each table's NRR counts only that table's own matches.
  const { data: nrrEntriesByMatch } = useTournamentMatchNRREntries(gameId, core.matches);
  if (core.isLoading || !core.game) return <TabSpinner />;
  const { game } = core;
  const teams = (core.teamsData ?? []).filter((t) => t.status !== "REJECTED").map((t) => ({ id: t.id, name: displayTeamName(t), pool_id: t.pool_id }));
  const sections = computePointsSections(game.tournament_format ?? "KNOCKOUT", core.pools, teams, core.matches);
  if (sections.length === 0) return <EmptyNote text={game.tournament_format === "POOL" ? "No groups have been created yet." : "The points table will show up once matches are generated."} />;
  const share = (label: string, ids: string[]) =>
    void shareWithLink(buildGameShareUrl(gameId), `${label}\n${ids.map((id) => teams.find((t) => t.id === id)?.name ?? "").filter(Boolean).join("\n")}`);
  return (
    <div className="pb-10 lg:grid lg:grid-cols-2 lg:gap-x-4">
      {sections.map((s) => (
        <StandingsPanel key={s.key} label={s.label} teams={s.teams} matches={s.matches} nrrByTeam={aggregateNRRForMatches(nrrEntriesByMatch, s.matches.map((m) => m.id))} showNRR={core.isCricketSport} onShare={() => share(s.label, s.teams.map((t) => t.id))} />
      ))}
    </div>
  );
}

// ── STATISTICS ──────────────────────────────────────────────────────────────

type Partnership = { matchId: string; teamName: string; batterA: string; runsA: number; batterB: string; runsB: number; totalRuns: number; totalBalls: number };

const rank = (players: TournamentPlayerRow[], value: (p: TournamentPlayerRow) => number, dir: "asc" | "desc", keep: (p: TournamentPlayerRow) => boolean) =>
  players.filter(keep).sort((a, b) => (dir === "desc" ? value(b) - value(a) : value(a) - value(b)));
const toRows = (sorted: TournamentPlayerRow[], fmt: (p: TournamentPlayerRow) => string): StatRow[] => sorted.map((p, i) => ({ id: `${p.name}-${i}`, name: p.name, team: p.teamName, value: fmt(p) }));

function buildStatCategories(players: TournamentPlayerRow[], partnerships: Partnership[]): StatCategory[] {
  return [
    { key: "runs", label: "Runs", rows: toRows(rank(players, (p) => p.batting.runs, "desc", (p) => p.batting.runs > 0), (p) => `${p.batting.runs}`) },
    { key: "wickets", label: "Wickets", rows: toRows(rank(players, (p) => p.bowling.wickets, "desc", (p) => p.bowling.wickets > 0), (p) => `${p.bowling.wickets}`) },
    { key: "highestScore", label: "Highest Score", rows: toRows(rank(players, (p) => p.batting.highScore, "desc", (p) => p.batting.innings > 0), (p) => `${p.batting.highScore}${p.batting.highScoreNotOut ? "*" : ""}`) },
    {
      key: "bestBowling",
      label: "Best Bowling",
      rows: toRows(
        [...players].filter((p) => p.bowling.innings > 0).sort((a, b) => b.bowling.bestWickets - a.bowling.bestWickets || a.bowling.bestRuns - b.bowling.bestRuns),
        (p) => `${p.bowling.bestWickets}-${p.bowling.bestRuns}`
      ),
    },
    { key: "sixes", label: "Most Sixes", rows: toRows(rank(players, (p) => p.batting.sixes, "desc", (p) => p.batting.sixes > 0), (p) => `${p.batting.sixes}`) },
    { key: "fours", label: "Most Fours", rows: toRows(rank(players, (p) => p.batting.fours, "desc", (p) => p.batting.fours > 0), (p) => `${p.batting.fours}`) },
    { key: "stumpings", label: "Stumpings", rows: toRows(rank(players, (p) => p.fielding.stumpings, "desc", (p) => p.fielding.stumpings > 0), (p) => `${p.fielding.stumpings}`) },
    { key: "catches", label: "Catches", rows: toRows(rank(players, (p) => p.fielding.catches, "desc", (p) => p.fielding.catches > 0), (p) => `${p.fielding.catches}`) },
    { key: "runouts", label: "Runouts", rows: toRows(rank(players, (p) => p.fielding.runouts, "desc", (p) => p.fielding.runouts > 0), (p) => `${p.fielding.runouts}`) },
    { key: "fastest50", label: "Fastest 50", rows: toRows(rank(players, (p) => p.fastestFifty ?? Infinity, "asc", (p) => p.fastestFifty !== null), (p) => `${p.fastestFifty} balls`) },
    { key: "fastest100", label: "Fastest 100", rows: toRows(rank(players, (p) => p.fastestHundred ?? Infinity, "asc", (p) => p.fastestHundred !== null), (p) => `${p.fastestHundred} balls`) },
    {
      key: "partnership",
      label: "Best Partnership",
      rows: partnerships.map((p, i) => ({ id: `${p.matchId}-${i}`, name: `${p.batterA} & ${p.batterB}`, team: p.teamName, value: `${p.totalRuns} (${p.totalBalls}b)` })),
    },
    { key: "ballsFaced", label: "Most Balls Faced", rows: toRows(rank(players, (p) => p.batting.balls, "desc", (p) => p.batting.balls > 0), (p) => `${p.batting.balls}`) },
    { key: "innings6s", label: "Innings 6's", rows: toRows(rank(players, (p) => p.mostSixesInnings, "desc", (p) => p.mostSixesInnings > 0), (p) => `${p.mostSixesInnings}`) },
    { key: "innings4s", label: "Innings 4's", rows: toRows(rank(players, (p) => p.mostFoursInnings, "desc", (p) => p.mostFoursInnings > 0), (p) => `${p.mostFoursInnings}`) },
    { key: "battingAvg", label: "Bat Average", rows: toRows(rank(players, (p) => p.batting.average, "desc", (p) => p.batting.innings > 0), (p) => p.batting.average.toFixed(2)) },
    { key: "battingSR", label: "Bat Strike Rate", rows: toRows(rank(players, (p) => p.batting.strikeRate, "desc", (p) => p.batting.balls > 0), (p) => p.batting.strikeRate.toFixed(1)) },
    { key: "economy", label: "Best Economy", rows: toRows(rank(players, (p) => p.bestInningsEconomy ?? Infinity, "asc", (p) => p.bestInningsEconomy !== null), (p) => (p.bestInningsEconomy as number).toFixed(2)) },
    { key: "maidens", label: "Most Maidens", rows: toRows(rank(players, (p) => p.bowling.maidens, "desc", (p) => p.bowling.maidens > 0), (p) => `${p.bowling.maidens}`) },
    { key: "dots", label: "Bowl Dots", rows: toRows(rank(players, (p) => p.bowling.dots, "desc", (p) => p.bowling.dots > 0), (p) => `${p.bowling.dots}`) },
  ];
}

function StatisticsTab({ gameId }: { gameId: string }) {
  const core = useHubCore(gameId);
  const { data: stats, isLoading: statsLoading } = useTournamentCricketStats(gameId, core.matches);
  const [showMore, setShowMore] = useState(false);
  if (core.isLoading) return <TabSpinner />;
  if (!core.isCricketSport) return <EmptyNote text="Statistics aren't available for this sport yet." />;
  if (statsLoading) return <TabSpinner />;
  const players = stats?.players ?? [];
  if (players.length === 0) return <EmptyNote text="Statistics will appear here once matches are completed." />;
  const categories = buildStatCategories(players, stats?.partnerships ?? []);
  const overviewKeys = ["runs", "wickets", "highestScore", "bestBowling", "sixes", "fours", "stumpings", "catches"];
  const overview = categories.filter((c) => overviewKeys.includes(c.key) && c.rows.length > 0);
  return (
    <div className="px-4 pb-10 pt-4 lg:px-0">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {overview.map((c) => {
          const leader = c.rows[0];
          return (
            <div key={c.key} className="flex flex-col items-center rounded-card border border-border bg-surface px-3 py-4 text-center shadow-card">
              <StatAvatar seed={leader.name} size={48} />
              <span className="mt-2 font-display text-[26px] font-black leading-none text-ink">{leader.value}</span>
              <span className="mt-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">{c.label}</span>
              <span className="mt-1 max-w-full truncate text-xs font-bold text-ink">{leader.name}</span>
              <span className="max-w-full truncate text-[10px] uppercase text-muted">{leader.team}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-5 flex justify-center">
        <BrandButton kind="out" label="More Statistics" onClick={() => setShowMore(true)} className="!w-auto px-6" />
      </div>
      <StatisticsDetailModal
        open={showMore}
        onClose={() => setShowMore(false)}
        categories={categories}
        onShare={(c) => void shareWithLink(buildGameShareUrl(gameId), `${c.label}\n${c.rows.map((r, i) => `${i + 1}. ${r.name} (${r.team}) — ${r.value}`).join("\n")}`)}
      />
    </div>
  );
}

// ── MANAGE (regular team-based game, host only) ─────────────────────────────

function GameManageTab({ gameId }: { gameId: string }) {
  const navigate = useAppNavigate();
  const goBack = useGoBack(paths.games());
  const { data: game, isLoading } = useGameDetail(gameId);
  const { data: gameMatches } = useTournamentMatches(gameId);
  const cancelGame = useCancelGame();
  if (isLoading || !game) return <TabSpinner />;
  const isTeamBased = game.number_of_teams != null;
  const hasEnded = new Date(`${game.end_date ?? game.game_date}T${game.end_time}+05:00`).getTime() < Date.now();
  const isOpen = (game.status === "OPEN" || game.status === "FULL") && !hasEnded;
  const hasLinkedVenue = !!game.venue_id;
  const hasCustomVenue = !!game.custom_venue_name;
  const isVenueBooked = hasLinkedVenue ? !!game.booking_id || game.venue_contacted : hasCustomVenue;
  const showBookVenue = isTeamBased && (hasLinkedVenue || hasCustomVenue);
  // Delete stays available until scoring starts on any match — not tied to
  // whether the venue was booked.
  const canDelete = gameMatches !== undefined && canHostDeleteGame(game.status, gameMatches);
  const showSetup = (isOpen && showBookVenue) || canDelete;
  const cancel = () =>
    Alert.alert("Delete Game", "This will delete the game for all players. This cannot be undone.", [
      { text: "Keep", style: "cancel" },
      { text: "Delete Game", style: "destructive", onPress: () => cancelGame.mutate(game.id, { onSuccess: goBack, onError: err("Could not delete.") }) },
    ]);
  return (
    <div className="pb-10">
      {showSetup && (
        <ManageSection icon="settings-outline" title="Game Setup" description="Manage venue and game status.">
          {cancelGame.isPending ? (
            <div className="flex justify-center py-2">
              <Spinner />
            </div>
          ) : (
            <div className="flex gap-3">
              {isOpen && showBookVenue && (
                <BrandButton
                  kind={isVenueBooked ? "mute" : "out"}
                  icon="location-outline"
                  label={isVenueBooked ? "Venue Booked" : "Book Venue"}
                  disabled={isVenueBooked}
                  onClick={() => !isVenueBooked && game.venue_id && navigate(paths.venue(game.venue_id, { forGameId: game.id }))}
                  className="flex-1"
                />
              )}
              {canDelete && <BrandButton kind="dan" icon="trash-outline" label="Delete Game" onClick={cancel} className="flex-1" />}
            </div>
          )}
        </ManageSection>
      )}
      {/* The game's one match — same match card as a tournament's Manage tab. */}
      {isTeamBased && game.status !== "CANCELLED" && <GameMatchCard gameId={gameId} />}
      {isTeamBased ? (
        <p className="mt-5 px-4 text-center text-xs text-muted">Invite players or fill slots from each team's card on the Home or Join tab.</p>
      ) : (
        <div className="mt-5 px-4 text-center lg:px-0">
          <BrandButton kind="out" icon="person-add-outline" label="Invite & Manage Players" onClick={() => navigate(paths.game(game.id))} className="!w-auto px-6" />
        </div>
      )}
    </div>
  );
}

// ── page ────────────────────────────────────────────────────────────────────

export default function TournamentHubPage() {
  const { gameId = "" } = useParams();
  const navigate = useAppNavigate();
  const [search, setSearch] = useSearchParams();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: game, isLoading } = useGameDetail(gameId);
  const { data: teamsData } = useTournamentTeams(gameId);
  const { data: chatUnread } = useGameChatUnreadCount(gameId, userId);
  // The server marks the game COMPLETED once its last match is scored; reload
  // it then so this page and the lists show it straight away.
  const queryClient = useQueryClient();
  const { data: hubMatches } = useTournamentMatches(gameId);
  const allScoredKey = hubMatches?.length && hubMatches.every((m) => m.status === "COMPLETED") ? hubMatches.map((m) => m.id).join(",") : "";
  const gameStatus = game?.status;
  useEffect(() => {
    if (!allScoredKey || !gameStatus || gameStatus === "COMPLETED" || gameStatus === "CANCELLED") return;
    const t = setTimeout(() => {
      queryClient.invalidateQueries({ queryKey: ["game", gameId] });
      queryClient.invalidateQueries({ queryKey: ["games"] });
    }, 1500);
    return () => clearTimeout(t);
  }, [allScoredKey, gameStatus, gameId, queryClient]);

  const isHost = !!game && (game.creator_id === userId || (!!userId && (game.co_host_ids ?? []).includes(userId)));
  const isApprovedParticipant = !!userId && (teamsData ?? []).some((t) => t.status === "APPROVED" && t.tournament_team_members.some((m) => m.user_id === userId && m.status === "JOINED"));
  const canOpenChat = isHost || isApprovedParticipant;
  const isTournament = game?.game_type === "TOURNAMENT";
  const isCompletedTournament = isTournament && game?.status === "COMPLETED";
  // A regular game is a single Team A vs Team B match, so the tournament-only
  // tabs (TEAMS list, POINTS table, STATISTICS) aren't shown there.
  const GAME_ONLY_HIDDEN: readonly HubTab[] = ["TEAMS", "POINTS", "STATISTICS"];
  const visibleTabs: readonly HubTab[] = isCompletedTournament
    ? HUB_TABS.filter((t) => t !== "MANAGE" && t !== "JOIN")
    : !isTournament
      ? HUB_TABS.filter((t) => !GAME_ONLY_HIDDEN.includes(t) && (isHost || t !== "MANAGE"))
      : HUB_TABS;
  const requested = (search.get("tab") ?? "home").toUpperCase() as HubTab;
  const activeTab: HubTab = visibleTabs.includes(requested) ? requested : "HOME";
  const setTab = (t: HubTab) => setSearch(t === "HOME" ? {} : { tab: t.toLowerCase() }, { replace: true });

  if (!isLoading && !game) {
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center">
        <p className="text-base font-semibold text-ink">This {isTournament ? "tournament" : "game"} couldn't be found.</p>
        <button type="button" onClick={() => navigate(paths.games())} className="mt-3 font-medium text-primary hover:underline">
          Back to games
        </button>
      </div>
    );
  }

  const chips = game
    ? [
        ...(game.status === "CANCELLED" ? [{ label: "Cancelled", cls: "bg-[#E11D48] text-white" }] : []),
        ...(game.tournament_format ? [{ label: game.tournament_format === "POOL" ? "Groups + Knockout" : game.tournament_format, cls: "bg-white/[0.12] text-[#F4F3F0]" }] : []),
        ...(game.number_of_teams ? [{ label: `${game.number_of_teams} Teams`, cls: "bg-white/[0.12] text-[#F4F3F0]" }] : []),
      ]
    : [];

  return (
    <div className="mx-auto w-full max-w-7xl lg:px-8">
      <div className="sm:px-6 sm:pt-5 lg:px-0">
        <header className="brand-banner relative overflow-hidden rounded-b-[26px] px-4 pt-4 sm:rounded-hero sm:px-6 sm:pt-5 lg:px-8">
          {game?.cover_url && (
            <>
              <CoverImageBackdrop uri={game.cover_url} />
              <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(11,11,20,0.35) 0%, rgba(11,11,20,0.55) 45%, rgba(11,11,20,0.94) 100%)" }} />
            </>
          )}
          <div className="relative">
            <div className="flex min-h-[38px] items-center justify-between gap-3">
              <BackLink fallback={paths.games()} light />
              <span className="font-sans-only min-w-0 flex-1 truncate text-center text-[11px] font-bold uppercase tracking-[0.14em] text-[#FF7A45]">
                {[isTournament ? "Tournament" : "Game", game?.sports?.name].filter(Boolean).join(" · ")}
              </span>
              {canOpenChat ? (
                <button
                  type="button"
                  aria-label="Open chat"
                  onClick={() => navigate(paths.gameChat(gameId), { state: { gameTitle: game?.title, isTournament, sportName: game?.sports?.name } })}
                  className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-white/[0.12] bg-white/10 transition hover:bg-white/15"
                >
                  <ChatIcon size={20} unreadCount={chatUnread} />
                </button>
              ) : (
                <span className="w-[38px]" />
              )}
            </div>
            {game ? (
              <>
                <div className="mt-4 flex items-center gap-3 sm:gap-4">
                  <BrandGameTile id={game.id} sport={game.sports?.name} imageUrl={game.icon_url} size={58} />
                  <div className="min-w-0 flex-1">
                    <h1 className="line-clamp-2 font-display text-[27px] font-black leading-[1.02] text-[#F4F3F0] sm:text-[34px] lg:text-[40px]">{game.title}</h1>
                    {(game.venues?.name ?? game.custom_venue_name) && <p className="mt-1 truncate text-[12.5px] text-white/70">{game.venues?.name ?? game.custom_venue_name}</p>}
                  </div>
                </div>
                {chips.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {chips.map((c) => (
                      <span key={c.label} className={`flex h-[22px] items-center rounded-tag px-2 font-display text-[13px] font-extrabold tracking-[0.07em] ${c.cls}`}>
                        {c.label}
                      </span>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="mt-4 h-[58px]" />
            )}
            <div role="tablist" aria-label={isTournament ? "Tournament sections" : "Game sections"} className="no-scrollbar -mx-4 mt-4 flex gap-5 overflow-x-auto border-t border-white/10 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:gap-7 lg:px-8">
              {visibleTabs.map((t) => {
                const sel = t === activeTab;
                return (
                  <button key={t} type="button" role="tab" aria-selected={sel} onClick={() => setTab(t)} className={`shrink-0 pt-3 font-display text-[15px] font-extrabold tracking-[0.09em] transition-colors ${sel ? "text-white" : "text-white/50 hover:text-white/80"}`}>
                    {hubTabLabel(t, isHost, isTournament)}
                    <span className={`mt-2.5 block h-[3px] rounded-sm ${sel ? "bg-blaze" : "bg-transparent"}`} />
                  </button>
                );
              })}
            </div>
          </div>
        </header>
      </div>

      <div role="tabpanel">
        {activeTab === "HOME" && <HomeTab gameId={gameId} />}
        {activeTab === "JOIN" && <JoinTab gameId={gameId} />}
        {activeTab === "TEAMS" && <TeamsTab gameId={gameId} />}
        {activeTab === "MATCHES" && <MatchesTab gameId={gameId} />}
        {activeTab === "POINTS" && <PointsTab gameId={gameId} />}
        {activeTab === "STATISTICS" && <StatisticsTab gameId={gameId} />}
        {activeTab === "MANAGE" && (isTournament ? isHost ? <TournamentDashboardTab gameId={gameId} /> : <TournamentScoringTab gameId={gameId} /> : isHost ? <GameManageTab gameId={gameId} /> : null)}
      </div>
    </div>
  );
}
