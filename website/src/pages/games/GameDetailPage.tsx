import { useState } from "react";
import { Navigate, useParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useGameDetail, useUpdateGame, useJoinGame, useLeaveGame, useCancelGame, useApprovePlayer, useRejectPlayer, useRemovePlayer, useAddManualGamePlayer } from "@app/hooks/useGames";
import { useGameChatUnreadCount } from "@app/hooks/useGameMessages";
import { useTournamentTeams } from "@app/hooks/useTournamentTeams";
import { useMyPendingGameInvite, useCreateGameInvite, useAcceptGameInvite, useDeclineGameInvite, useMyPendingTeamInvite, useAcceptTeamInvite, useDeclineTeamInvite } from "@app/hooks/useInvites";
import { useSquadFillGameSlots, useSendGameSquadInvite, useGameSquadInvitesForGame } from "@app/hooks/useSquadTeamFill";
import { useDismissedInvites } from "@app/lib/useDismissedInvites";
import { useAuthStore } from "@app/store/authStore";
import { getSportIcon } from "@app/lib/sportIcons";
import { GAME_SKILL_COLORS, timeBadgeColor, dayLabel } from "@app/lib/badgeColors";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { addMinutesWithOverflow } from "@app/lib/gameFormHelpers";
import { Alert } from "@/lib/alert";
import manualAvatar from "@/assets/web/avatar.webp";
import { Ionicon } from "@/components/icons/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { PlayerRatingWrap } from "@/components/ui/RatingBadge";
import Spinner from "@/components/ui/Spinner";
import { SkeletonDetailHeader } from "@/components/ui/Skeleton";
import { BlinkingEyeIcon, ChatIcon } from "@/components/ui/Decor";
import { BrandButton } from "@/components/ui/Button";
import { BrandCourtArt, BrandPill } from "@/components/home/BrandVisuals";
import { CoverImageBackdrop } from "@/components/create/CreateImagePickerCard";
import PaymentSection from "@/components/create/PaymentSection";
import { StickyActionBar } from "@/components/booking/BookingParts";
import { useTournamentMatches } from "@app/hooks/useTournamentMatches";
import { canHostDeleteGame } from "@app/lib/gameDeletion";
import { AddManualMemberModal, InviteSquadModal, InviteUsersModal, SquadFillModal } from "@/components/games/GameModals";
import TournamentTeamsSection from "@/components/games/TournamentTeamsSection";
import { LocationChoiceModal, type LocationChoiceResult } from "@/components/games/HubModals";
import Modal from "@/components/ui/Modal";
import FieldInput from "@/components/ui/FieldInput";
import { InfoRow, InviteBanner } from "@/components/games/DetailParts";
import { useAppNavigate, useGoBack } from "@/routes/navigation";
import { paths } from "@/routes/paths";

function formatDateFull(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-PK", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}
function formatTime(dateStr: string, timeStr: string) {
  return new Date(`${dateStr}T${timeStr}+05:00`).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
}
function formatDateRangeFull(gameDate: string, endDate: string) {
  const fmt = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-PK", { month: "long", day: "numeric", year: "numeric" });
  };
  return `${fmt(gameDate)} – ${fmt(endDate)}`;
}

function PlayerAvatar({ userId, name, avatar, isCreator, isManual, onRemove, onPressAvatar }: { userId?: string | null; name: string | null; avatar: string | null; isCreator: boolean; isManual?: boolean; onRemove?: () => void; onPressAvatar?: () => void }) {
  return (
    <div className="flex w-16 flex-col items-center">
      <div className="relative">
        <button type="button" onClick={onPressAvatar} disabled={!onPressAvatar} aria-label={name ?? "Player"}>
          <PlayerRatingWrap userId={userId} size={48}>{isManual ? <img src={manualAvatar} alt="" className="h-12 w-12 rounded-full bg-gray-200 object-cover" /> : <Avatar url={avatar} name={name} size={48} />}</PlayerRatingWrap>
        </button>
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label={`Remove ${name ?? "player"}`} className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-danger">
            <Ionicon name="close" size={11} color="white" />
          </button>
        )}
      </div>
      {isCreator && <span className="mt-1 rounded-full bg-brand px-1.5 py-0.5 text-xs font-medium text-white">Host</span>}
      <span className="mt-1 w-full truncate text-center text-xs text-muted">{(name ?? "Player").split(" ")[0]}</span>
    </div>
  );
}

// 38px glass button over the hero (the app's BrandIconButton on a photo).
function HeroButton({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-white/[0.12] bg-[rgba(11,11,20,0.55)] backdrop-blur-sm transition hover:bg-[rgba(11,11,20,0.75)]"
    >
      <Ionicon name={icon} size={19} color="#FFFFFF" />
    </button>
  );
}

// Port of GameDetailScreen: hero (sport + tournament badges, status,
// invite shortcuts, chat), host/team invite banners, collapsible details,
// description, players (flat games) or teams (team-based games and
// tournaments), join requests, host, host actions (Book Venue / Cancel) and
// the joiner's Request / Leave / Withdraw bar.
export default function GameDetailPage() {
  const { gameId = "" } = useParams();
  const navigate = useAppNavigate();
  const goBack = useGoBack(paths.games());
  const userId = useAuthStore((s) => s.session?.user.id);
  const [codeCopied, setCodeCopied] = useState(false);
  const [modal, setModal] = useState<null | "invite" | "squadFill" | "manual" | "inviteSquad">(null);
  const [addingManual, setAddingManual] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [seasonOpen, setSeasonOpen] = useState(false);
  const [seasonDraft, setSeasonDraft] = useState("");
  const updateGame = useUpdateGame();

  const squadFillSlots = useSquadFillGameSlots(gameId);
  const sendSquadInvite = useSendGameSquadInvite(gameId);
  const { data: squadInvites } = useGameSquadInvitesForGame(gameId);
  const { data: game, isLoading, error } = useGameDetail(gameId);
  const { data: tournamentTeams } = useTournamentTeams(game?.number_of_teams != null ? gameId : "");
  const { data: chatUnread } = useGameChatUnreadCount(game?.id, userId);
  const joinGame = useJoinGame();
  const leaveGame = useLeaveGame();
  const cancelGame = useCancelGame();
  const { data: gameMatches } = useTournamentMatches(gameId);
  const approvePlayer = useApprovePlayer(gameId);
  const addManualPlayer = useAddManualGamePlayer(gameId);
  const rejectPlayer = useRejectPlayer(gameId);
  const removePlayer = useRemovePlayer(gameId);
  const { data: myGameInvite } = useMyPendingGameInvite(gameId, userId);
  const createInvite = useCreateGameInvite(gameId);
  const acceptInvite = useAcceptGameInvite(gameId);
  const declineInvite = useDeclineGameInvite(gameId);
  const { data: myTeamInvite } = useMyPendingTeamInvite(gameId, userId);
  const acceptTeamInvite = useAcceptTeamInvite(gameId);
  const declineTeamInvite = useDeclineTeamInvite(gameId);
  const { isDismissed, dismiss } = useDismissedInvites();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 pt-4 lg:px-8 lg:pt-6">
        <SkeletonDetailHeader />
      </div>
    );
  }
  if (error || !game) {
    return (
      <div className="flex flex-col items-center px-6 pt-32 text-center">
        <p className="mb-2 text-base font-semibold text-ink">Game not found</p>
        <button type="button" onClick={goBack} className="font-medium text-primary hover:underline">
          Go back
        </button>
      </div>
    );
  }

  // Every team-based game (a tournament, or a game with Team A / Team B)
  // lives on the tabbed page its card opens; links that land here go there.
  if (game.number_of_teams != null) return <Navigate to={paths.tournamentMatches(gameId)} replace />;

  const joined = game.game_players.filter((p) => p.status === "JOINED");
  const emptySlots = Math.max(0, game.max_players - joined.length);
  const isFull = game.status === "FULL" || joined.length >= game.max_players;
  const isCreator = game.creator_id === userId || (!!userId && (game.co_host_ids ?? []).includes(userId));
  const hostIds = [...new Set([game.creator_id, ...(game.co_host_ids ?? [])])];
  const hosts = game.hosts?.length ? game.hosts : game.profiles ? [game.profiles] : [];
  const hasJoined = !!userId && game.game_players.some((p) => p.user_id === userId && p.status === "JOINED");
  const hasRequested = !!userId && game.game_players.some((p) => p.user_id === userId && p.status === "PENDING");
  const hasEnded = new Date(`${game.end_date ?? game.game_date}T${game.end_time}+05:00`).getTime() < Date.now();
  const isOpen = (game.status === "OPEN" || game.status === "FULL") && !hasEnded;
  const isCancelled = game.status === "CANCELLED";
  const pending = game.game_players.filter((p) => p.status === "PENDING");
  const isTournament = game.game_type === "TOURNAMENT";
  const isTeamBased = game.number_of_teams != null;
  const onTeam = (approvedOnly: boolean) =>
    isTeamBased && !!userId && (tournamentTeams ?? []).some((t) => (approvedOnly ? t.status === "APPROVED" : t.status !== "REJECTED") && t.tournament_team_members.some((m) => m.user_id === userId && m.status === "JOINED"));
  const isTeamMember = onTeam(false);
  const isApprovedParticipant = onTeam(true);
  const hasLinkedVenue = !!game.venue_id;
  const hasCustomVenue = !!game.custom_venue_name;
  const isVenueBooked = hasLinkedVenue ? !!game.booking_id || game.venue_contacted : hasCustomVenue;
  const showBookVenue = isTeamBased && isCreator && (hasLinkedVenue || hasCustomVenue);
  const showsBottomBar = isOpen && !isCreator && !isTeamBased;
  const skillLabel = !game.skill_level ? "Any Level" : { BEGINNER: "Beginner", INTERMEDIATE: "Intermediate", ADVANCED: "Advanced", PRO: "Pro" }[game.skill_level] ?? "Pro";
  const skillColor = game.skill_level ? GAME_SKILL_COLORS[game.skill_level] : colors.muted;
  const genderLabel = game.gender === "male" ? "Male Only" : game.gender === "female" ? "Female Only" : "Everyone";
  const genderColor = game.gender === "male" ? "#2563EB" : game.gender === "female" ? "#EC4899" : colors.primary;
  const sportIcon = game.sports?.name ? getSportIcon(game.sports.name) : null;
  const busy = joinGame.isPending || leaveGame.isPending || cancelGame.isPending;
  const approving = approvePlayer.isPending || rejectPlayer.isPending || removePlayer.isPending;
  const noun = isTournament ? "tournament" : "game";
  const Noun = isTournament ? "Tournament" : "Game";
  const err = (fallback: string) => (e: unknown) => Alert.alert("Error", getFriendlyErrorMessage(e, fallback));
  // Shared base for a "Set Location"/"Set Season" edit — UpdateGameParams
  // requires every field, so only the one being set changes.
  const buildUpdateBase = () => ({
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
        ...buildUpdateBase(),
        venueId: r.kind === "venue" ? r.venueId : null,
        customVenueName: r.kind === "manual" ? r.name : null,
        customVenueLat: r.kind === "manual" ? r.lat : null,
        customVenueLng: r.kind === "manual" ? r.lng : null,
      },
      { onError: err("Could not set the location.") }
    );
  const saveSeason = () => {
    updateGame.mutate({ ...buildUpdateBase(), season: seasonDraft.trim() || null }, { onError: err("Could not set the season.") });
    setSeasonOpen(false);
  };
  // Delete stays available until scoring starts on any match — not tied to
  // whether the venue was booked.
  const canDelete = isCreator && gameMatches !== undefined && canHostDeleteGame(game.status, gameMatches);
  // "Request to Join" sends the request straight away — no extra sheet.
  const requestToJoin = () => {
    if (!userId || joinGame.isPending) return;
    joinGame.mutate({ gameId: game.id, userId, skillLevel: null, location: "" }, { onError: err("Could not send request. Try again.") });
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(game.game_code);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 1500);
    } catch {
      // clipboard blocked — the code is on screen
    }
  };

  const confirm = (title: string, message: string, cancel: string, ok: string, run: () => void) =>
    Alert.alert(title, message, [
      { text: cancel, style: "cancel" },
      { text: ok, style: "destructive", onPress: run },
    ]);

  const statusTag = isCancelled
    ? { label: "Cancelled", bg: "#E11D48" }
    : hasEnded
      ? { label: "Ended", bg: "#5E5E73" }
      : isFull
        ? { label: "Full", bg: "#B45309" }
        : { label: "Open", bg: "#15803D" };
  const heroChips: { label: string; bg?: string; blaze?: boolean; outline?: boolean }[] = [
    { label: dayLabel(game.game_date), bg: timeBadgeColor(game.start_time) },
    statusTag,
    ...(game.sports?.name ? [{ label: game.sports.name, bg: "rgba(11,11,20,0.7)", outline: true }] : []),
    ...(isTournament ? [{ label: "Tournament", blaze: true }] : []),
  ];

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      {/* Hero (brandbook): court illustration with the sport cut-out, glass
          buttons, tag chips and the condensed title. */}
      <header className="relative overflow-hidden rounded-b-[26px] bg-obsidian lg:rounded-hero">
        {game.cover_url ? <CoverImageBackdrop uri={game.cover_url} /> : <BrandCourtArt sport={game.sports?.name} />}
        <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(11,11,20,0.25) 0%, rgba(11,11,20,0.35) 45%, rgba(11,11,20,0.92) 100%)" }} />
        <div className="relative flex min-h-[calc(env(safe-area-inset-top)+250px)] flex-col justify-between px-4 pb-5 pt-[calc(env(safe-area-inset-top)+10px)] sm:min-h-[300px] lg:min-h-[340px] lg:px-8 lg:pb-8 lg:pt-6">
          <div className="flex items-center gap-2">
            <HeroButton icon="chevron-back" label="Back" onClick={goBack} />
            <span className="flex-1" />
            {isCreator && !isTeamBased && !isCancelled && !hasEnded && (
              <>
                <HeroButton icon="person-add-outline" label="Invite players" onClick={() => setModal("invite")} />
                <HeroButton icon="people-outline" label="Invite a group" onClick={() => setModal("inviteSquad")} />
              </>
            )}
            {(isCreator || hasJoined || isApprovedParticipant) && (
              <button
                type="button"
                aria-label="Open chat"
                onClick={() => navigate(paths.gameChat(game.id), { state: { gameTitle: game.title, isTournament, sportName: game.sports?.name } })}
                className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-white/[0.12] bg-[rgba(11,11,20,0.55)] backdrop-blur-sm transition hover:bg-[rgba(11,11,20,0.75)]"
              >
                <ChatIcon size={20} unreadCount={chatUnread} />
              </button>
            )}
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              {heroChips.map((c) => (
                <span
                  key={c.label}
                  className={`flex h-5 items-center rounded-tag px-[7px] font-display text-[12px] font-extrabold tracking-[0.09em] ${c.blaze ? "bg-brand text-obsidian" : "text-white"} ${c.outline ? "border border-white/25" : ""}`}
                  style={c.blaze ? undefined : { backgroundColor: c.bg }}
                >
                  {c.label}
                </span>
              ))}
            </div>
            <h1 className="line-clamp-2 pt-1 font-display text-[36px] font-black leading-[0.95] text-[#F4F3F0] sm:text-[46px] lg:text-[58px]">{game.title}</h1>
          </div>
        </div>
      </header>

      <div className="pb-10">
        {myGameInvite && !isDismissed(myGameInvite.id) && (
          <InviteBanner
            text={`${myGameInvite.profiles?.full_name ?? "The host"} invited you to ${isTournament ? "this tournament" : "this game"}`}
            sub={isTeamBased ? "Accept to let them know you're in, then join a team below." : "Accept to join instantly — no approval needed."}
            onDismiss={() => dismiss(myGameInvite.id)}
            busy={declineInvite.isPending || acceptInvite.isPending}
            accepting={acceptInvite.isPending}
            onAccept={() => acceptInvite.mutate(myGameInvite.id, { onError: err("Could not accept invite.") })}
            onDecline={() => confirm("Decline Invite", `Decline the invite to "${game.title}"?`, "Cancel", "Decline", () => declineInvite.mutate(myGameInvite.id, { onError: err("Could not decline invite.") }))}
          />
        )}
        {myTeamInvite && !isDismissed(myTeamInvite.id) && (
          <InviteBanner
            text={`${myTeamInvite.profiles?.full_name ?? "A host"} invited you to join team "${myTeamInvite.tournament_teams?.name ?? "a team"}" in this ${noun}`}
            sub="Accept to join the team instantly — no approval needed."
            onDismiss={() => dismiss(myTeamInvite.id)}
            busy={declineTeamInvite.isPending || acceptTeamInvite.isPending}
            accepting={acceptTeamInvite.isPending}
            onAccept={() => acceptTeamInvite.mutate(myTeamInvite.id, { onError: err("Could not accept invite.") })}
            onDecline={() =>
              confirm("Decline Invite", `Decline the invite to join team "${myTeamInvite.tournament_teams?.name ?? ""}"?`, "Cancel", "Decline", () =>
                declineTeamInvite.mutate(myTeamInvite.id, { onError: err("Could not decline invite.") })
              )
            }
          />
        )}

        <div className="mt-5 grid gap-6 px-3.5 lg:grid-cols-2 lg:px-0">
          <div className="self-start rounded-card border border-border bg-surface px-4 shadow-card">
            <button type="button" onClick={() => setDetailsExpanded((v) => !v)} aria-expanded={detailsExpanded} className="flex w-full items-center gap-3 py-4 text-left">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-light">
                <Ionicon name="document-text-outline" size={19} color={colors.primaryDark} />
              </span>
              <span className="flex-1">
                <span className="flex items-center gap-1.5 text-base font-bold text-ink">
                  {Noun} Details
                  <BlinkingEyeIcon size={16} />
                </span>
                <span className="mt-0.5 block text-xs text-muted">View {isTournament ? "complete tournament information" : "complete game information"}</span>
              </span>
              <Ionicon name={detailsExpanded ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
            </button>
            {detailsExpanded && (
              <div className="border-t border-border pb-1">
                {(isCreator || hasJoined || isTeamMember) && (
                  <InfoRow
                    icon="pricetag-outline"
                    label={`${Noun} ID`}
                    value={game.game_code}
                    action={
                      <button type="button" onClick={copyCode} className="rounded-[10px]">
                        <BrandPill label={codeCopied ? "Copied" : "Copy"} kind="soft" />
                      </button>
                    }
                  />
                )}
                {isTournament && game.end_date && game.end_date !== game.game_date ? (
                  <>
                    <InfoRow icon="calendar-outline" label="Dates" value={formatDateRangeFull(game.game_date, game.end_date)} />
                    {game.daily_hours ? (
                      <InfoRow
                        icon="time-outline"
                        label="Daily Time"
                        value={`${formatTime(game.game_date, game.start_time)} – ${formatTime(game.game_date, `${addMinutesWithOverflow(game.start_time.slice(0, 5), game.daily_hours * 60).time}:00`)}`}
                      />
                    ) : (
                      <InfoRow icon="time-outline" label="Daily Start Time" value={formatTime(game.game_date, game.start_time)} />
                    )}
                  </>
                ) : (
                  <>
                    <InfoRow icon="calendar-outline" label="Date" value={formatDateFull(game.game_date)} badge={{ label: dayLabel(game.game_date), color: timeBadgeColor(game.start_time) }} />
                    <InfoRow icon="time-outline" label="Time" value={`${formatTime(game.game_date, game.start_time)} – ${formatTime(game.game_date, game.end_time)}`} />
                  </>
                )}
                {game.venues || game.custom_venue_name ? (
                  <InfoRow
                    icon="location-outline"
                    label="Venue"
                    value={game.venues ? `${game.venues.name}${game.venues.city ? `, ${game.venues.city}` : ""}` : (game.custom_venue_name as string)}
                    onPress={isTournament && isCreator ? () => setLocationOpen(true) : undefined}
                  />
                ) : (
                  isTournament && (
                    <InfoRow icon="location-outline" label="Venue" value="Set Location" valueColor={isCreator ? colors.primary : colors.muted} onPress={isCreator ? () => setLocationOpen(true) : undefined} />
                  )
                )}
                {isTournament && (
                  <InfoRow
                    icon="calendar-number-outline"
                    label="Season"
                    value={game.season ? `Season ${game.season}` : "Set Season"}
                    valueColor={game.season ? undefined : isCreator ? colors.primary : colors.muted}
                    onPress={isCreator ? () => (setSeasonDraft(game.season ?? String(new Date().getFullYear())), setSeasonOpen(true)) : undefined}
                  />
                )}
                <InfoRow icon="speedometer-outline" label="Skill Level" value={skillLabel} pillColor={skillColor} />
                <InfoRow icon="people-outline" label="Open To" value={genderLabel} pillColor={genderColor} />
                {!isTeamBased && <InfoRow icon="person-outline" label="Team Size" value={`${Math.floor(game.max_players / 2)} players per team (2 teams)`} />}
                <InfoRow
                  icon="cash-outline"
                  label={isTournament ? "Entry Fee Per Team" : "Entry Fee Per Person"}
                  value={game.entry_fee > 0 ? `Rs ${game.entry_fee.toLocaleString()} (pay at venue)` : "Free"}
                  pillColor={game.entry_fee > 0 ? undefined : colors.primary}
                  divider={false}
                />
              </div>
            )}
          </div>

          {/* Payment details + receipts (only when the host added payment details). */}
          <PaymentSection
            entityType="game"
            entityId={game.id}
            viewerKey={[
              hasJoined,
              hasRequested,
              ...(tournamentTeams ?? []).flatMap((t) => t.tournament_team_members.filter((m) => m.user_id === userId).map((m) => `${t.id}:${m.status}`)),
            ].join("|")}
            className="self-start"
          />

          {!!game.description && (
            <div className="self-start rounded-card border border-border bg-surface p-3.5 shadow-card">
              <p className="font-display text-[17px] font-black text-ink">About</p>
              <p className="mt-1.5 whitespace-pre-line text-[13px] leading-[19px] text-ink">{game.description}</p>
            </div>
          )}
        </div>

        {isTeamBased ? (
          <div className="lg:mt-2">
            <TournamentTeamsSection game={game} isGameHost={isCreator} />
          </div>
        ) : (
          <>
            <section className="mt-6 px-3.5 lg:px-0">
              <h2 className="mb-3 flex items-center gap-[7px]">
                <Ionicon name="people" size={18} color={colors.primaryDark} />
                <span className="section-title">Players</span>
              </h2>
              <div className="mb-3 rounded-card border border-border bg-surface p-3.5 shadow-card">
              <div className="flex items-center justify-between">
                <span className="font-display text-[26px] font-black text-ink">
                  {joined.length} / {game.max_players}
                </span>
                {emptySlots > 0 ? <BrandPill label={`${emptySlots} spot${emptySlots !== 1 ? "s" : ""} left`} kind="soft" /> : <BrandPill label="Full" kind="mute" />}
              </div>
              <div className="mb-3.5 mt-2.5 h-1.5 overflow-hidden rounded-[3px] bg-surface-raised">
                <div className="h-full bg-brand" style={{ width: `${Math.min(100, Math.round((joined.length / Math.max(1, game.max_players)) * 100))}%` }} />
              </div>
              <div className="flex flex-wrap gap-3">
                {joined.map((p) => (
                  <PlayerAvatar
                    key={p.id}
                    userId={p.user_id}
                    name={p.profiles?.full_name ?? p.manual_name ?? null}
                    avatar={p.profiles?.avatar ?? null}
                    isManual={!p.user_id}
                    isCreator={!!p.user_id && hostIds.includes(p.user_id)}
                    onRemove={
                      isCreator && (!p.user_id || !hostIds.includes(p.user_id)) && !approving
                        ? () =>
                            confirm(
                              "Remove Player",
                              `Remove ${p.profiles?.full_name ?? p.manual_name ?? "this player"} from the game? They won't be able to rejoin without sending a new request.`,
                              "Cancel",
                              "Remove",
                              () => removePlayer.mutate(p.id, { onError: err("Could not remove player.") })
                            )
                        : undefined
                    }
                    onPressAvatar={p.user_id ? () => navigate(paths.player(p.user_id as string)) : undefined}
                  />
                ))}
                {Array.from({ length: Math.min(emptySlots, 8) }).map((_, i) => (
                  <div key={`e${i}`} className="flex w-16 flex-col items-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-border">
                      <Ionicon name="add" size={20} color={colors.border} />
                    </span>
                    <span className="mt-1 text-xs text-border">Open</span>
                  </div>
                ))}
              </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                {emptySlots > 0 && !isCancelled && !hasEnded && (
                  <BrandButton small kind="out" icon="people-outline" label="Fill Open Spots With My Group" onClick={() => setModal("squadFill")} className="sm:flex-1" />
                )}
                {isCreator && emptySlots > 0 && !isCancelled && !hasEnded && (
                  <BrandButton small kind="out" icon="add" label="Add Player Manually" onClick={() => setModal("manual")} className="sm:flex-1" />
                )}
              </div>
            </section>

            {isCreator && pending.length > 0 && (
              <section className="mt-6 px-3.5 lg:px-0">
                <h2 className="mb-1 text-sm font-semibold text-ink">Join Requests ({pending.length})</h2>
                <p className="mb-2 text-xs text-muted">Approve players before they're added to the game.</p>
                {pending.map((p) => {
                  const name = p.profiles?.full_name ?? null;
                  const skill = p.skill_level ? p.skill_level.charAt(0).toUpperCase() + p.skill_level.slice(1).toLowerCase() : null;
                  return (
                    <div key={p.id} className="flex items-center gap-3 border-b border-border py-3">
                      <button type="button" onClick={() => p.user_id && navigate(paths.player(p.user_id))} disabled={!p.user_id}>
                        <PlayerRatingWrap userId={p.user_id} size={40}>
                          <Avatar url={p.profiles?.avatar} name={name} size={40} />
                        </PlayerRatingWrap>
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{name ?? "Player"}</p>
                        {/* Skill level and location are no longer asked for — shown
                            only on older requests that still carry them. */}
                        {skill || p.location ? <p className="mt-0.5 truncate text-xs text-muted">{[skill, p.location].filter(Boolean).join(" · ")}</p> : null}
                      </div>
                      <button
                        type="button"
                        disabled={approving}
                        onClick={() => confirm("Reject Request", `Reject ${name ?? "this player"}'s request to join?`, "Cancel", "Reject", () => rejectPlayer.mutate(p.id, { onError: err("Could not reject request.") }))}
                        className="rounded-[10px] border-2 border-border px-3 py-1.5 font-display text-[13px] font-extrabold tracking-[0.05em] text-muted hover:border-danger/50"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={approving || isFull || isCancelled || hasEnded}
                        onClick={() => approvePlayer.mutate(p.id, { onError: err(`Could not approve ${name ?? "player"}.`) })}
                        className="rounded-[10px] bg-brand px-3 py-1.5 font-display text-[13px] font-extrabold tracking-[0.05em] text-obsidian disabled:opacity-50"
                      >
                        Approve
                      </button>
                    </div>
                  );
                })}
                {isFull && <p className="mt-2 text-xs text-orange-600">Game is full — reject remaining requests or remove a player to approve more.</p>}
                {!isFull && (isCancelled || hasEnded) && <p className="mt-2 text-xs text-orange-600">This game has ended — you can no longer approve new players, but you can still reject requests.</p>}
              </section>
            )}
          </>
        )}

        <div className="mt-6 flex items-center gap-3 px-3.5 lg:px-0">
          <div className="flex items-center gap-1.5">
            {hosts.map((host) => (
              <button key={host.id} type="button" onClick={() => navigate(paths.player(host.id))} aria-label={host.full_name ?? "Host"}>
                <PlayerRatingWrap userId={host.id} size={40}>
                  <Avatar url={host.avatar} name={host.full_name} size={40} />
                </PlayerRatingWrap>
              </button>
            ))}
          </div>
          <p className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold text-ink">
            <span className="text-muted">Hosted by: </span>
            {hosts.map((h) => h.full_name ?? "Unknown").join(", ") || "Unknown"}
          </p>
        </div>

        {((isCreator && isOpen && showBookVenue) || canDelete) && (
          <div className="mt-4 px-3.5 lg:max-w-md lg:px-0">
            {cancelGame.isPending ? (
              <div className="flex justify-center">
                <Spinner />
              </div>
            ) : (
              <>
                {isOpen && showBookVenue && (
                  <BrandButton
                    kind={isVenueBooked ? "mute" : "soft"}
                    icon={isVenueBooked ? undefined : "calendar-outline"}
                    label={isVenueBooked ? "Venue Booked" : "Book Venue"}
                    disabled={isVenueBooked}
                    onClick={() => !isVenueBooked && navigate(paths.venue(game.venue_id!, { forGameId: game.id }))}
                    className="mb-3"
                  />
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() =>
                      confirm(`Delete ${Noun}`, `This will delete the ${noun} for all ${isTournament ? "teams" : "players"}. This cannot be undone.`, "Keep", `Delete ${Noun}`, () =>
                        cancelGame.mutate(game.id, { onSuccess: goBack, onError: err("Could not delete.") })
                      )
                    }
                    className="press flex h-12 w-full items-center justify-center rounded-btn border-2 border-[rgba(225,29,72,0.5)] font-display text-[17px] font-extrabold tracking-[0.06em] text-[#F43F5E] hover:bg-[rgba(225,29,72,0.08)]"
                  >
                    Delete This {Noun}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {showsBottomBar && (
        <StickyActionBar>
          {busy ? (
            <div className="flex justify-center py-2">
              <Spinner />
            </div>
          ) : hasJoined ? (
            <button
              type="button"
              onClick={() => userId && confirm("Leave Game", "Are you sure you want to leave?", "Stay", "Leave", () => leaveGame.mutate({ gameId: game.id, userId }, { onError: err("Could not leave. Try again.") }))}
              className="press flex h-12 w-full items-center justify-center rounded-btn border-2 border-[rgba(225,29,72,0.5)] font-display text-[17px] font-extrabold tracking-[0.06em] text-[#F43F5E] hover:bg-[rgba(225,29,72,0.08)]"
            >
              Leave Game
            </button>
          ) : hasRequested ? (
            <div className="flex flex-col gap-2">
              <BrandButton kind="soft" label="Request Sent — Awaiting Host Approval" disabled />
              <button
                type="button"
                onClick={() =>
                  userId &&
                  confirm("Cancel Request", "Withdraw your request to join this game?", "Keep Request", "Withdraw", () =>
                    leaveGame.mutate({ gameId: game.id, userId }, { onError: err("Could not withdraw. Try again.") })
                  )
                }
                className="press flex h-12 w-full items-center justify-center rounded-btn border-2 border-[rgba(225,29,72,0.5)] font-display text-[17px] font-extrabold tracking-[0.06em] text-[#F43F5E] hover:bg-[rgba(225,29,72,0.08)]"
              >
                Cancel Request
              </button>
            </div>
          ) : isFull ? (
            <BrandButton kind="mute" label="Game is Full" disabled />
          ) : (
            <BrandButton icon="flash" label={game.entry_fee > 0 ? `Request to Join · Rs ${game.entry_fee.toLocaleString()}` : "Request to Join"} onClick={requestToJoin} />
          )}
        </StickyActionBar>
      )}

      {isTournament && isCreator && (
        <>
          <LocationChoiceModal open={locationOpen} onClose={() => setLocationOpen(false)} sportId={game.sport_id} onConfirm={saveLocation} />
          <Modal
            open={seasonOpen}
            onClose={() => setSeasonOpen(false)}
            title="Season / Year"
            maxWidth={380}
            footer={
              <div className="flex justify-end gap-5">
                <button type="button" onClick={() => setSeasonOpen(false)} className="text-sm font-bold text-muted hover:text-ink">
                  Cancel
                </button>
                <button type="button" onClick={saveSeason} className="text-sm font-bold text-primary hover:underline">
                  Save
                </button>
              </div>
            }
          >
            <FieldInput value={seasonDraft} onChange={(e) => setSeasonDraft(e.target.value)} placeholder="e.g. 2026" maxLength={20} aria-label="Season / Year" autoFocus />
          </Modal>
        </>
      )}

      {!isTeamBased && (
        <>
          <InviteUsersModal
            open={modal === "invite"}
            onClose={() => setModal(null)}
            title={`Invite Players · ${game.title}`}
            excludeIds={[...hostIds, ...game.game_players.map((p) => p.user_id).filter((id): id is string => !!id)]}
            onInvite={async (user) => {
              if (!userId) return;
              await createInvite.mutateAsync({ invitedUserId: user.id, invitedBy: userId });
            }}
          />
          <SquadFillModal
            open={modal === "squadFill"}
            onClose={() => setModal(null)}
            userId={userId}
            requiredCount={emptySlots}
            submitting={squadFillSlots.isPending}
            title="Fill Open Spots With Your Squad"
            onSubmit={(squadId, memberUserIds) => squadFillSlots.mutate({ squadId, memberUserIds }, { onSuccess: () => setModal(null), onError: err("Could not join the game.") })}
          />
        </>
      )}
      {isCreator && !isTeamBased && (
        <>
          <AddManualMemberModal
            open={modal === "manual"}
            onClose={() => setModal(null)}
            submitting={addingManual}
            maxPlayers={emptySlots}
            onSubmit={async (players) => {
              // No bulk insert: add one by one and report partial success.
              setAddingManual(true);
              let added = 0;
              try {
                for (const player of players) {
                  await addManualPlayer.mutateAsync(player);
                  added++;
                }
                setModal(null);
              } catch (e) {
                if (added > 0) {
                  Alert.alert("Some Players Weren't Added", `Added ${added} of ${players.length} player(s). ${getFriendlyErrorMessage(e, "Could not add the rest.")}`);
                  setModal(null);
                } else Alert.alert("Error", getFriendlyErrorMessage(e, "Could not add the player(s)."));
              } finally {
                setAddingManual(false);
              }
            }}
          />
          <InviteSquadModal
            open={modal === "inviteSquad"}
            onClose={() => setModal(null)}
            submitting={sendSquadInvite.isPending}
            title="Invite a Group"
            alreadyInvitedSquadIds={(squadInvites ?? []).map((i) => i.squad_id)}
            onInvite={(squadId, squadName) =>
              userId &&
              sendSquadInvite.mutate({ squadId, invitedBy: userId }, { onSuccess: () => Alert.alert("Invited", `Invite sent to "${squadName}".`), onError: err("Could not send invite.") })
            }
          />
        </>
      )}
    </div>
  );
}
