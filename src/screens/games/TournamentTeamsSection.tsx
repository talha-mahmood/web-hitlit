import { useState } from "react";
import { View, Text, Pressable, Alert } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import WaveDivider from "../../components/WaveDivider";
import {
  useTournamentTeams,
  useCreateTeam,
  useRequestToJoinTeam,
  useAddManualTeamMember,
  useLeaveTeam,
  useApproveTeam,
  useRejectPendingTeam,
  useRemoveTeamMember,
  useUpdateTeamName,
} from "../../hooks/useTournamentTeams";
import { useCreateTeamInvite, usePendingTeamInviteCount } from "../../hooks/useInvites";
import { useSendGameSquadInvite, useGameSquadInvitesForGame, useConfirmCancelGameSquadInvite } from "../../hooks/useSquadTeamFill";
import InviteSquadModal from "../../components/InviteSquadModal";
import { useTeamChatUnreadCount } from "../../hooks/useTeamMessages";
import { usePlayerTeamSquads } from "../../hooks/useSquads";
import { manualSportForName } from "../../lib/manualScore";
import { isCricketFamily } from "../../lib/api/sports";
import { LinkedMatchScoreDetails } from "../../components/MatchScoreDetails";
import { useSetMatchScorer, useTournamentMatches, useUpdateMatchSchedule } from "../../hooks/useTournamentMatches";
import { MatchRow, formatMatchSchedule } from "./TournamentMatchesScreen";
import SetMatchTimeModal from "../../components/SetMatchTimeModal";
import { useAuthStore } from "../../store/authStore";
import { useProfileNames } from "../../hooks/useProfileNames";
import { useProfileStore } from "../../store/profileStore";
import { colors, cardShadow } from "../../constants/theme";
import CreateTeamModal from "../../components/CreateTeamModal";
import RenameTeamModal from "../../components/RenameTeamModal";
import PaymentStar from "../../components/PaymentStar";
import { usePaymentStatusMap } from "../../hooks/usePaymentReceipts";
import { teamCaptainUserId } from "../../lib/api/tournamentTeams";
import InviteUsersModal from "../../components/InviteUsersModal";
import AddManualMemberModal from "../../components/AddManualMemberModal";
import SelectScorerModal, { type ScorerCandidate } from "../../components/SelectScorerModal";
import ChatIcon from "../../components/ChatIcon";
import { SkeletonCardRows } from "../../components/Skeleton";
import type { GameDetail } from "../../lib/api/games";
import type { TournamentTeam } from "../../lib/api/tournamentTeams";
import { soloAwareTeamName, type ScorecardPrefill, type ScorecardPrefillPlayer } from "../../lib/api/tournamentMatches";
import { disambiguateRoster } from "../../lib/matchNameValidation";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import GradientFill from "../../components/GradientFill";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import { TeamRatingWrap, PlayerRatingWrap } from "../../components/RatingBadge";
import { usesTournamentJoinFlow } from "../../lib/gameJoinMode";

type Nav = NativeStackNavigationProp<GamesStackParamList>;

// Only `label` is read now — the team card's own icon is the auto-generated
// visual (see GeneratedEntityVisual below), not a status-colored icon, so
// the rest of this metadata (bg/text/iconBg/iconColor) is no longer needed.
export const TEAM_STATUS_META: Record<string, { label: string }> = {
  FORMING: { label: "Recruiting" },
  PENDING_HOST_APPROVAL: { label: "Awaiting Approval" },
  APPROVED: { label: "Full" },
  REJECTED: { label: "Removed" },
};

// A rotating palette so a team's member circles aren't all the same flat
// green — purely cosmetic (index-based, not tied to any real per-user color).
const MEMBER_COLORS = ["#7C3AED", "#16A34A", "#D97706", "#DB2777", "#0891B2", "#4F46E5", "#65A30D", "#DC2626"];

export function MemberAvatar({
  userId,
  name,
  avatar,
  colorIndex,
  isManual,
  onRemove,
  onPressAvatar,
  paymentStatus,
}: {
  // The player shown (for their rating badge).
  userId?: string | null;
  name: string | null;
  avatar: string | null;
  colorIndex: number;
  // Host's decision on this player's payment receipt (green/red star).
  paymentStatus?: "pending" | "approved" | "rejected" | null;
  // A host-entered player with no app account — shown with the app's
  // default avatar image instead of a colored-initial circle, so it's
  // visually distinct from a real member.
  isManual?: boolean;
  onRemove?: () => void;
  onPressAvatar?: () => void;
}) {
  const initials = (name ?? "?").charAt(0).toUpperCase();
  const color = MEMBER_COLORS[colorIndex % MEMBER_COLORS.length];
  return (
    <View className="items-center" style={{ width: 56 }}>
      <View style={{ position: "relative" }}>
        <Pressable onPress={onPressAvatar} disabled={!onPressAvatar}>
          <PlayerRatingWrap userId={userId} size={40}>
          {isManual ? (
            <Image source={require("../../../assets/avatar.png")} className="w-10 h-10 rounded-full bg-gray-200" />
          ) : avatar ? (
            <Image source={{ uri: avatar }} className="w-10 h-10 rounded-full bg-primary-light" />
          ) : (
            <View
              className="w-10 h-10 rounded-full items-center justify-center"
              style={{ backgroundColor: color }}
            >
              <Text className="text-jazba-white font-bold text-sm">{initials}</Text>
            </View>
          )}
          </PlayerRatingWrap>
        </Pressable>
        <View
          style={{
            position: "absolute",
            bottom: -1,
            right: -1,
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: "#22C55E",
            borderWidth: 2,
            borderColor: "white",
          }}
        />
        <PaymentStar status={paymentStatus} size={12} style={{ right: undefined, left: -5, top: -5 }} />
        {onRemove && (
          <Pressable
            onPress={onRemove}
            hitSlop={8}
            className="absolute -top-1 -right-1 bg-danger rounded-full w-5 h-5 items-center justify-center border-2 border-white"
          >
            <Ionicons name="close" size={11} color="white" />
          </Pressable>
        )}
      </View>
      <Text className="text-muted text-xs mt-1 text-center" numberOfLines={1}>
        {(name ?? "Player").split(" ")[0]}
      </Text>
    </View>
  );
}

function TeamCard({
  team,
  requiredSize,
  userId,
  isHost,
  disabled,
  hasActiveTeamElsewhere,
  isVenueBooked,
  hasCustomVenue = false,
  onLeave,
  onApprove,
  onReject,
  onOpenChat,
  onInvitePlayer,
  onAddTeam,
  onInviteTeam,
  invitedTeamName,
  onCancelTeamInvite,
  onAddManually,
  onJoinTeam,
  onRemoveMember,
  genderMismatch,
  gameGenderLabel,
  noun,
  teamFlow = false,
  gameClosed = false,
}: {
  team: TournamentTeam;
  requiredSize: number;
  userId?: string;
  isHost: boolean;
  disabled: boolean;
  // True when the user already has a JOINED spot on a *different*
  // (non-rejected) team in this same tournament — until they leave it,
  // they can't join this team too.
  hasActiveTeamElsewhere: boolean;
  // Once the venue is actually booked, the roster is fully locked — a
  // joined member can no longer leave (see enforce_team_roster_rules).
  isVenueBooked: boolean;
  // Game uses a typed-in location rather than an app venue.
  hasCustomVenue?: boolean;
  onLeave: () => void;
  onApprove: () => void;
  onReject: () => void;
  onOpenChat: () => void;
  // "Invite a Player" — search one user, available to the host or anyone
  // already on this team, while it still has an open slot.
  onInvitePlayer?: () => void;
  // "Add Team" — claim this still-empty slot with one of my own team-type
  // groups, filled to the exact required headcount (AddTeamScreen). Only
  // offered while the team has zero joined members — the RPC it ends in
  // (squad_fill_tournament_team) only ever claims a genuinely empty team.
  onAddTeam?: () => void;
  // Host-only: invite another app team into this still-empty slot. Its
  // owner/host accepts from the team's page and goes through the same steps
  // as "Add Team" with their team already picked.
  onInviteTeam?: () => void;
  // Team already invited into this slot (waiting for a reply).
  invitedTeamName?: string | null;
  onCancelTeamInvite?: () => void;
  // Host-only: add a player with no app account — lands as JOINED
  // immediately, shown with the app's default avatar everywhere.
  onAddManually?: () => void;
  // A non-host, teamless user's plain individual join — see canJoinTeam.
  onJoinTeam?: () => void;
  // Host-only: pull one specific joined member off this team.
  onRemoveMember?: (memberId: string, name: string | null) => void;
  // True when this game/tournament is restricted to one gender and the
  // current user (or, more precisely, any squad they could use) doesn't
  // match it — hides "Create Team" in favor of an explanation.
  genderMismatch: boolean;
  gameGenderLabel: string;
  // This section is also reused for regular (non-tournament) games that
  // default to 2 teams — copy that mentions "the tournament" needs to say
  // "the game" there instead.
  noun: "tournament" | "game";
  // A game created "as a Team" (games.join_mode = 'team'): its cards work
  // like a tournament's — whole teams claim a slot with "Add Team".
  teamFlow?: boolean;
  // The game/tournament is completed — nobody can join or recruit any more,
  // so a still-FORMING team reads "Closed" instead of "Recruiting" and its
  // (now empty) join/progress area isn't rendered.
  gameClosed?: boolean;
}) {
  const navigation = useNavigation<Nav>();
  const joinedMembers = team.tournament_team_members.filter((m) => m.status === "JOINED");
  const myMembership = userId
    ? team.tournament_team_members.find((m) => m.user_id === userId)
    : undefined;
  const isTeamFull = requiredSize > 0 && joinedMembers.length >= requiredSize;
  // A team's roster fills up (see auto_approve_full_team) and moves to
  // either APPROVED (host filled it) or PENDING_HOST_APPROVAL (anyone else
  // did) — either way, FORMING is the only status where the roster is still
  // editable. REJECTED (the host pulled it back out from Approved) is
  // terminal — there's no resubmit path.
  const isRosterEditable = team.status === "FORMING";
  const isPendingApproval = team.status === "PENDING_HOST_APPROVAL";
  const playersNeeded = Math.max(requiredSize - joinedMembers.length, 0);
  const badge = gameClosed && team.status === "FORMING" ? { label: "Closed" } : TEAM_STATUS_META[team.status];
  // The "Create Team" squad-registration CTA only makes sense on a genuinely
  // empty team — the server only allows it there too.
  const isEmpty = joinedMembers.length === 0;
  const isJoinedMember = myMembership?.status === "JOINED";
  const { data: teamChatUnread } = useTeamChatUnreadCount(isJoinedMember ? team.id : undefined, userId);
  const { data: pendingInviteCount } = usePendingTeamInviteCount(team.id);
  const updateTeamName = useUpdateTeamName(team.game_id);
  const [renameOpen, setRenameOpen] = useState(false);
  // Payment receipt stars: in a tournament the team captain pays for the
  // whole team (star on the team icon); in a game every player pays for
  // themselves (star on each player's avatar).
  const paymentStatuses = usePaymentStatusMap("game", team.game_id);
  const captainId = teamCaptainUserId(team);
  const captainPays = noun === "tournament" || teamFlow;
  const teamPaymentStatus = captainPays && captainId ? paymentStatuses.get(captainId) : undefined;
  // Host-only, and only while this specific team still has open slots —
  // once it's full its roster (and name) is settled.
  const canEditTeamName = isHost && !isTeamFull;
  // A joined member can leave a team that's still FORMING, or even one
  // that's already PENDING_HOST_APPROVAL/APPROVED — but only before the
  // venue is actually booked (see enforce_team_roster_rules); once booked,
  // the roster is fully locked.
  // A typed-in (custom) location counts as "booked" the moment the game is
  // created, so for those games only the server's own lock applies: a
  // still-FORMING team stays open to leave/remove (enforce_team_roster_rules
  // only locks PENDING_HOST_APPROVAL/APPROVED teams).
  const rosterLockedByVenue = isVenueBooked && !(hasCustomVenue && team.status === "FORMING");
  const canLeaveTeam =
    (team.status === "FORMING" || team.status === "PENDING_HOST_APPROVAL" || team.status === "APPROVED") &&
    !rosterLockedByVenue;
  // "Invite a Player"/"Fill with my Squad" — recruiting into an open slot,
  // available to the host or anyone already on this specific team.
  const canManageRecruiting = isRosterEditable && !isTeamFull && (isHost || isJoinedMember);
  // A team claimed by a squad (see squad_fill_tournament_team / the
  // team-challenge auto-created game) is only ever open to that squad's own
  // members — mirrors the RLS check on tournament_team_members so the
  // button doesn't offer a join that the server would reject.
  const { data: myTeamSquads } = usePlayerTeamSquads(userId);
  const belongsToFillingSquad =
    !team.filled_by_squad_id || (myTeamSquads ?? []).some((s) => s.id === team.filled_by_squad_id);
  // "Join Team" — a non-host without a team of their own yet can join any
  // open (not full) team directly, same one-tap mechanic as the host's own
  // "Add Myself", just inline on the card instead of behind a picker.
  const canJoinTeam =
    isRosterEditable &&
    !isTeamFull &&
    !hasActiveTeamElsewhere &&
    !isJoinedMember &&
    !genderMismatch &&
    belongsToFillingSquad;
  // Host can pull a member off the roster only before the team is settled —
  // once it's APPROVED (host-filled, or explicitly approved — see
  // handleApprove), the roster is locked and the remove ("x") icon on each
  // member no longer shows, same as it already disappears once the venue
  // is booked.
  const canHostRemoveMembers =
    isHost &&
    (team.status === "FORMING" || team.status === "PENDING_HOST_APPROVAL") &&
    !rosterLockedByVenue;

  // Regular (non-tournament) games get their own "Join Team" + "Invite a
  // Player" pair on every team card, for the host and everyone else alike.
  const isGameCard = noun === "game" && !teamFlow;
  // "Join Team" (games only) — straight onto this team, same one-tap join
  // as before; hidden once the user is on a team already (leave it first).
  const showJoinTeam = isGameCard && canJoinTeam && !gameClosed && !!onJoinTeam;
  // "Invite a Player" — in a tournament, for a joined (non-host) team member
  // only (the host invites players from Add Team instead). In a game, the
  // host gets it on every team card too. Anyone else only on the team
  // they've joined — tournament_team_invites_insert_member only lets the
  // game's creator or a team's own joined members send a team invite.
  const showInvitePlayer = (isGameCard || !isHost) && canManageRecruiting && !gameClosed && !!onInvitePlayer;
  // On a game card it sits next to "Join Team"; "Add Team" goes on its own row.
  const inviteInJoinRow = isGameCard && showInvitePlayer;
  // "Add Team" — claim this still-empty slot with one of my own teams.
  // Shown to the host and to everyone else alike (it replaced the old
  // individual "Join Team" button), same flow for both.
  // Tournaments only — a regular game's team cards don't offer it.
  const showAddTeam =
    !isGameCard && isEmpty && !!onAddTeam && isRosterEditable && !isTeamFull && !gameClosed && (isHost ? canManageRecruiting : true);

  const chatButton = isJoinedMember ? (
    <Pressable
      onPress={onOpenChat}
      hitSlop={8}
      className="items-center justify-center rounded-full"
      style={{ width: 32, height: 32, backgroundColor: colors.surface, marginLeft: 8 }}
    >
      <ChatIcon size={16} unreadCount={teamChatUnread} />
    </Pressable>
  ) : null;

  return (
    <View className="border border-border rounded-2xl bg-surface" style={{ ...cardShadow, overflow: "hidden" }}>
      <View style={{ position: "relative" }}>
        <LinearGradient
          colors={colors.heroGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ padding: 16, paddingBottom: 28 }}
        >
          <View className="flex-row items-center" style={{ gap: 10 }}>
            {/* Same auto-generated visual shown on game/tournament/event
                listing cards — tappable straight to the real squad's detail
                page when this team was claimed by one (team.squad, set by
                "Add Team"/squad_fill_tournament_team), showing that squad's
                own name/sport/icon exactly as its own listing card does. */}
            <View>
            {team.squad ? (
              <Pressable onPress={() => navigation.navigate("SquadDetail", { squadId: team.squad!.id })} hitSlop={6}>
                <TeamRatingWrap teamName={team.squad.kind === "team" ? team.squad.name : null} sportName={team.squad.sport} size={40}>
                  <GeneratedEntityVisual
                    id={team.squad.id}
                    name={team.squad.name}
                    sport={team.squad.sport}
                    kind={team.squad.kind}
                    imageUrl={team.squad.imageUrl}
                    size={40}
                  />
                </TeamRatingWrap>
              </Pressable>
            ) : (
              <GeneratedEntityVisual id={team.id} name={team.name} kind="team" size={40} />
            )}
            {/* Top-right corner of the team icon. */}
            <PaymentStar status={teamPaymentStatus} size={13} style={{ top: -6, right: -6 }} />
            </View>
            <View className="flex-1">
              <View className="flex-row items-center" style={{ gap: 6 }}>
                <Text className="text-jazba-white font-bold text-base flex-shrink" numberOfLines={1}>{team.name}</Text>
                {canEditTeamName && (
                  <Pressable onPress={() => setRenameOpen(true)} hitSlop={8}>
                    <Ionicons name="pencil" size={14} color="rgba(255,255,255,0.85)" />
                  </Pressable>
                )}
              </View>
              <Text className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.75)" }}>
                {joinedMembers.length}/{requiredSize || "—"} players
                {!!pendingInviteCount && ` · ${pendingInviteCount} invited`}
              </Text>
            </View>
            {badge && (
              <View className="px-3 py-1 rounded-full" style={{ backgroundColor: "rgba(255,255,255,0.22)" }}>
                <Text className="text-xs font-bold text-jazba-white">{badge.label}</Text>
              </View>
            )}
            {chatButton}
          </View>
        </LinearGradient>
        <WaveDivider color={colors.surface} height={22} />
      </View>

      <View className="p-4" style={{ paddingTop: 4 }}>

      {joinedMembers.length > 0 && (
        <View className="flex-row flex-wrap mt-1" style={{ gap: 10 }}>
          {joinedMembers.map((m, i) => (
            <MemberAvatar
              key={m.id}
              userId={m.user_id}
              name={m.profiles?.full_name ?? m.manual_name ?? null}
              avatar={m.profiles?.avatar ?? null}
              isManual={!m.user_id}
              colorIndex={i}
              paymentStatus={!captainPays && m.user_id ? paymentStatuses.get(m.user_id) : undefined}
              onRemove={
                canHostRemoveMembers && m.user_id !== userId && onRemoveMember
                  ? () => onRemoveMember(m.id, m.profiles?.full_name ?? m.manual_name ?? null)
                  : undefined
              }
              onPressAvatar={
                m.user_id ? () => navigation.navigate("PlayerProfile", { userId: m.user_id as string }) : undefined
              }
            />
          ))}
        </View>
      )}

      {gameClosed && joinedMembers.length === 0 && (
        <Text className="text-muted text-xs mt-1">No players joined this team.</Text>
      )}

      {team.status === "REJECTED" && (
        <Text className="text-danger text-xs mt-2">Removed from the {noun} by the host.</Text>
      )}

      {/* Roster filled up but this team wasn't put together by the host —
          it needs the host's sign-off before it actually joins the
          tournament. The host sees Approve/Reject right here; everyone
          else just sees where things stand. */}
      {isPendingApproval && (
        <View className="mt-4">
          {isHost ? (
            <>
              <View
                className="flex-row items-center rounded-xl px-3 py-2.5"
                style={{ backgroundColor: colors.warningLight, gap: 8 }}
              >
                <Ionicons name="information-circle" size={16} color="#D97706" />
                <Text className="text-xs font-semibold flex-1" style={{ color: "#92400E" }}>
                  Waiting for your approval to join this team.
                </Text>
              </View>
              <View className="flex-row mt-3" style={{ gap: 10 }}>
                <Pressable
                  onPress={onReject}
                  disabled={disabled}
                  className="flex-1 flex-row items-center justify-center rounded-full border border-danger py-3"
                  style={{ gap: 6 }}
                >
                  <Ionicons name="close" size={16} color={colors.danger} />
                  <Text className="text-danger font-bold text-sm">Reject</Text>
                </Pressable>
                <Pressable onPress={onApprove} disabled={disabled} className="flex-1">
                  <GradientFill className="flex-row items-center justify-center rounded-full py-3" style={{ gap: 6 }}>
                    <Ionicons name="checkmark" size={16} color="white" />
                    <Text className="text-jazba-white font-bold text-sm">Approve</Text>
                  </GradientFill>
                </Pressable>
              </View>
            </>
          ) : (
            <View className="rounded-xl py-2.5 items-center bg-amber-50">
              <Text className="text-amber-700 text-xs font-semibold text-center">
                Sent to the host for approval
              </Text>
            </View>
          )}
        </View>
      )}

      {/* This team's own CTA. Individually joining always inserts the player
          straight in — there's no approval step for that — so a JOINED
          member just gets a progress readout, and anyone else can register a
          whole squad via Create Team. A team moves on automatically the
          instant it's full (see auto_approve_full_team). */}
      {isRosterEditable && !gameClosed && isJoinedMember && (
        <View className="mt-4">
          {isJoinedMember && (
            <View className={`rounded-xl py-2.5 items-center ${isTeamFull ? "bg-green-50" : "bg-gray-100"}`}>
              <Text className={`text-xs font-semibold ${isTeamFull ? "text-green-700" : "text-muted"}`}>
                {isTeamFull
                  ? `Team full — joining ${noun}…`
                  : `${joinedMembers.length}/${requiredSize || "—"} Players — Need ${playersNeeded} More`}
              </Text>
            </View>
          )}
          {/* The tournament host no longer gets a per-card "Create Team"
              here — no bulk squad-register button on every empty card. */}
        </View>
      )}

      {/* Leave Team is independent of isRosterEditable — a joined member can
          still back out of a PENDING_HOST_APPROVAL/APPROVED team too, as
          long as the venue isn't booked yet (see canLeaveTeam). */}
      {isJoinedMember && canLeaveTeam && (
        <Pressable
          onPress={onLeave}
          disabled={disabled}
          className="rounded-full border border-danger py-3 items-center mt-3"
        >
          <Text className="text-danger font-bold text-sm">Leave Team</Text>
        </Pressable>
      )}

      {/* Recruiting into this team's open slot — a single searched player
          (instant invite, approved from their Notifications), or (only
          while the team is still completely empty) claiming the whole slot
          at once with one of my own team-type groups. */}
      {(showJoinTeam || inviteInJoinRow) && (
        <View className="flex-row mt-3" style={{ gap: 8 }}>
          {showJoinTeam && (
            <Pressable onPress={onJoinTeam} disabled={disabled} className="flex-1">
              <GradientFill className="flex-row items-center justify-center rounded-full py-3" style={{ gap: 6 }}>
                <Ionicons name="enter-outline" size={15} color="white" />
                <Text className="text-jazba-white font-bold text-xs">Join Team</Text>
              </GradientFill>
            </Pressable>
          )}
          {inviteInJoinRow && (
            <Pressable
              onPress={onInvitePlayer}
              disabled={disabled}
              className="flex-1 flex-row items-center justify-center rounded-full border border-primary py-3"
              style={{ gap: 6 }}
            >
              <Ionicons name="person-add-outline" size={15} color={colors.primary} />
              <Text className="text-primary font-bold text-xs">Invite a Player</Text>
            </Pressable>
          )}
        </View>
      )}
      {((showInvitePlayer && !inviteInJoinRow) || showAddTeam) && (
        <View className="flex-row mt-3" style={{ gap: 8 }}>
          {showInvitePlayer && !inviteInJoinRow && (
            <Pressable
              onPress={onInvitePlayer}
              disabled={disabled}
              className="flex-1 flex-row items-center justify-center rounded-full border border-primary py-3"
              style={{ gap: 6 }}
            >
              <Ionicons name="person-add-outline" size={15} color={colors.primary} />
              <Text className="text-primary font-bold text-xs">Invite a Player</Text>
            </Pressable>
          )}
          {showAddTeam && (
            <Pressable onPress={onAddTeam} disabled={disabled} className="flex-1">
              <GradientFill className="flex-row items-center justify-center rounded-full py-3" style={{ gap: 6 }}>
                <Ionicons name="people-outline" size={15} color="white" />
                <Text className="text-jazba-white font-bold text-xs">Add Team</Text>
              </GradientFill>
            </Pressable>
          )}
        </View>
      )}
      {/* Host-only — invite a whole app team into this empty slot (next to
          "Add Team"), or the pending invite with a way to take it back. A
          regular game no longer offers "Invite Team", but an invite sent
          before that still shows here so it can be cancelled. */}
      {isHost && canManageRecruiting && isEmpty && (invitedTeamName || (onInviteTeam && !isGameCard)) && (
        invitedTeamName ? (
          <View className="flex-row items-center rounded-xl px-3 py-2.5 mt-2" style={{ backgroundColor: colors.primaryLight, gap: 8 }}>
            <Ionicons name="time-outline" size={16} color={colors.primaryDark} />
            <Text className="text-xs font-semibold flex-1" style={{ color: colors.primaryDark }} numberOfLines={2}>
              Invited "{invitedTeamName}" · waiting for their reply
            </Text>
            {onCancelTeamInvite ? (
              <Pressable
                onPress={onCancelTeamInvite}
                disabled={disabled}
                hitSlop={6}
                accessibilityLabel={`Cancel invite to ${invitedTeamName}`}
                className="rounded-full px-3 py-1.5"
                style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.danger }}
              >
                <Text className="text-xs font-bold" style={{ color: colors.danger }}>Cancel Invite</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <Pressable
            onPress={onInviteTeam}
            disabled={disabled}
            className="flex-row items-center justify-center rounded-full border border-primary py-3 mt-2"
            style={{ gap: 6 }}
          >
            <Ionicons name="people-outline" size={15} color={colors.primary} />
            <Text className="text-primary font-bold text-xs">Invite Team</Text>
          </Pressable>
        )
      )}
      {/* Host-only — a player without an app account, added straight to
          the roster (no approval, no invite to accept). */}
      {isHost && canManageRecruiting && onAddManually && (
        <Pressable
          onPress={onAddManually}
          disabled={disabled}
          className="flex-row items-center justify-center rounded-full border border-border py-3 mt-2"
          style={{ gap: 6 }}
        >
          <Ionicons name="person-add-outline" size={15} color={colors.muted} />
          <Text className="text-muted font-bold text-xs">Add Player Manually</Text>
        </Pressable>
      )}
      </View>
      {canEditTeamName && (
        <RenameTeamModal
          visible={renameOpen}
          initialName={team.name}
          onClose={() => setRenameOpen(false)}
          onSubmit={(name) =>
            updateTeamName.mutate(
              { teamId: team.id, name },
              {
                onSuccess: () => setRenameOpen(false),
                onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not rename team.")),
              }
            )
          }
          submitting={updateTeamName.isPending}
        />
      )}
    </View>
  );
}

// A regular (non-tournament) team-based game always starts with exactly two
// team slots — placeholders named "Team A"/"Team B" created the moment the
// game is created (see createTournamentTeamPlaceholders in
// CreateGameScreen) — so this card can show right away and just update live
// as each slot gets filled/renamed, well before there's a real match row to
// point "Go To Scorecard" at. That match row itself is created server-side
// (a trigger on tournament_teams) the moment both teams are approved,
// mirroring the tournament flow's "Generate Matches" step without needing
// the host to press anything.
// Also used on the Hub's MANAGE tab for a regular game (`inManageTab`) —
// there the game's one match is drawn with the tournament's own match card
// (MatchRow: Select Scorer / Go To Scorecard / Enter Score Manually / set
// time), exactly like a tournament's Manage tab, using this card's logic.
export function HeadToHeadMatchCard({
  game,
  isHost,
  teams,
  inManageTab = false,
}: {
  game: GameDetail;
  isHost: boolean;
  teams: TournamentTeam[];
  inManageTab?: boolean;
}) {
  const navigation = useNavigation<Nav>();
  const { data: matches } = useTournamentMatches(game.id);
  const setMatchScorer = useSetMatchScorer(game.id);
  const currentUserId = useAuthStore((state) => state.session?.user.id);
  const [showScorerModal, setShowScorerModal] = useState(false);
  const [showTimeModal, setShowTimeModal] = useState(false);
  const updateMatchSchedule = useUpdateMatchSchedule(game.id);

  const match = (matches ?? [])[0] ?? null;
  // Name of a scorer picked from outside the game (Select Scorer's search).
  const { data: outsideScorerNames } = useProfileNames([match?.scorer_user_id]);
  // A team with just one joined player is shown by that player's name.
  const displayName = (t: TournamentTeam | undefined, fallback: string) =>
    t
      ? soloAwareTeamName(
          t.name,
          t.tournament_team_members.map((m) => ({ status: m.status, full_name: m.profiles?.full_name }))
        )
      : fallback;
  const teamAName = displayName(teams[0], "Team A");
  const teamBName = displayName(teams[1], "Team B");
  const rawScorerCandidates: ScorerCandidate[] = teams.flatMap((team) =>
    team.tournament_team_members
      .filter((member) => member.status === "JOINED" && member.user_id)
      .map((member) => ({
        id: member.user_id as string,
        name: member.profiles?.full_name ?? "Player",
        teamName: team.name,
      }))
  );
  if (game.creator_id) {
    rawScorerCandidates.push({
      id: game.creator_id,
      name: game.profiles?.full_name ?? "Host",
      teamName: "Game Host",
    });
  }
  for (const host of game.hosts ?? []) {
    if (host.id !== game.creator_id) {
      rawScorerCandidates.push({ id: host.id, name: host.full_name ?? "Host", teamName: "Game Host" });
    }
  }
  const scorerCandidates = Array.from(new Map(rawScorerCandidates.map((candidate) => [candidate.id, candidate])).values())
    .map((candidate) => (candidate.id === game.creator_id || (game.co_host_ids ?? []).includes(candidate.id))
      ? { ...candidate, name: `${candidate.name} (Host)` }
      : candidate);
  const scorerNameById = new Map(scorerCandidates.map((candidate) => [candidate.id, candidate.name]));
  const isAssignedScorer = !!currentUserId && match?.scorer_user_id === currentUserId;
  const scorerName = match?.scorer_user_id
    ? scorerNameById.get(match.scorer_user_id) ?? outsideScorerNames?.get(match.scorer_user_id) ?? "Assigned scorer"
    : null;

  const sportName = (game.sports?.name ?? "").trim().toLowerCase();
  const isCricketSport = isCricketFamily(sportName);
  const linkedScorecardId = (() => {
    if (!match) return null;
    if (isCricketSport) return match.cricket_match_id;
    switch (sportName) {
      case "padel": return match.padel_match_id;
      case "tennis": return match.tennis_match_id;
      case "badminton": return match.badminton_match_id;
      case "pickleball": return match.pickleball_match_id;
      case "table tennis": return match.table_tennis_match_id;
      case "football": return match.football_match_id;
      default: return null;
    }
  })();
  const isLive = !!linkedScorecardId && match?.status !== "COMPLETED";
  // Like tournament matches, only the assigned scorer gets score-entry
  // actions. The host can assign or change that scorer until the match is
  // completed; the other game members can watch once a scorecard is linked.
  const canScore = isAssignedScorer && !!match?.team_a && !!match?.team_b && match.status !== "COMPLETED";
  const canSelectScorer = isHost && !!match?.team_a && !!match?.team_b && match.status !== "COMPLETED";

  const rosterByTeamId = new Map<string, ScorecardPrefillPlayer[]>();
  for (const t of teams) {
    rosterByTeamId.set(
      t.id,
      t.tournament_team_members
        .filter((m) => m.status === "JOINED")
        .map((m) => ({ name: m.profiles?.full_name ?? m.manual_name ?? "Player", userId: m.user_id }))
    );
  }

  // Manually-typed names (no account to tell them apart) can collide —
  // two different players both entered as "Ali" — and since the New Match
  // screen locks a prefilled roster's names, that collision would otherwise
  // leave the Start button permanently disabled with no way to fix it.
  // Suffix duplicates ("Ali (2)") here, before the roster ever reaches that
  // screen.
  const rawTeamAPlayers = match?.team_a ? rosterByTeamId.get(match.team_a.id) ?? [] : [];
  const rawTeamBPlayers = match?.team_b ? rosterByTeamId.get(match.team_b.id) ?? [] : [];
  const { teamANames, teamBNames } = disambiguateRoster(
    rawTeamAPlayers.map((p) => ({ name: p.name, sourceId: p.userId })),
    rawTeamBPlayers.map((p) => ({ name: p.name, sourceId: p.userId }))
  );
  const teamAPlayers = rawTeamAPlayers.map((p, i) => ({ ...p, name: teamANames[i] }));
  const teamBPlayers = rawTeamBPlayers.map((p, i) => ({ ...p, name: teamBNames[i] }));

  const handleEnterScoreManually = () => {
    const manualSport = manualSportForName(sportName);
    if (!match?.team_a || !match?.team_b || !manualSport) return;
    navigation.navigate("ManualScore", {
      sport: manualSport,
      allowDraw: true,
      prefill: {
        tournamentMatchId: match.id,
        gameId: game.id,
        teamAName: match.team_a.name,
        teamBName: match.team_b.name,
        teamAPlayers,
        teamBPlayers,
        venue: game.venues?.name ?? game.custom_venue_name ?? undefined,
      },
    });
  };

  // Opens that sport's own New Match screen with names/roster/venue
  // pre-filled and locked (or reopens Live Scoring if already started).
  const handleGoToScorecard = () => {
    if (!match?.team_a || !match?.team_b) return;
    const prefill: ScorecardPrefill = {
      tournamentMatchId: match.id,
      gameId: game.id,
      teamAName: match.team_a.name,
      teamBName: match.team_b.name,
      teamAPlayers,
      teamBPlayers,
      venue: game.venues?.name ?? game.custom_venue_name ?? undefined,
      sportId: game.sports?.id,
    };

    if (isCricketSport) {
      if (match.cricket_match_id) navigation.navigate("LiveScoring", { matchId: match.cricket_match_id });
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

  // Every signed-in game participant can open a linked scorecard. Each live
  // scoring screen independently checks its scorer id and hides write
  // controls from everyone else, while keeping the same live view/realtime.
  const handleWatchScorecard = () => {
    if (!linkedScorecardId) return;
    if (isCricketSport) {
      navigation.navigate("LiveScoring", { matchId: linkedScorecardId });
      return;
    }
    switch (sportName) {
      case "padel": navigation.navigate("PadelLiveScoring", { matchId: linkedScorecardId }); return;
      case "tennis": navigation.navigate("TennisLiveScoring", { matchId: linkedScorecardId }); return;
      case "badminton": navigation.navigate("BadmintonLiveScoring", { matchId: linkedScorecardId }); return;
      case "pickleball": navigation.navigate("PickleballLiveScoring", { matchId: linkedScorecardId }); return;
      case "table tennis": navigation.navigate("TableTennisLiveScoring", { matchId: linkedScorecardId }); return;
      case "football": navigation.navigate("FootballLiveScoring", { matchId: linkedScorecardId }); return;
    }
  };

  const handleSelectScorer = (scorerUserId: string) => {
    if (!match) return;
    setMatchScorer.mutate(
      { matchId: match.id, scorerUserId },
      {
        onSuccess: () => setShowScorerModal(false),
        onError: (error) => Alert.alert("Error", getFriendlyErrorMessage(error, "Could not assign scorer.")),
      }
    );
  };

  if (inManageTab) {
    const teamStatus = (id: string | undefined) => (id ? teams.find((t) => t.id === id)?.status : undefined);
    const handleViewDetails = () => {
      if (!match) return;
      const bothTeamsReady = teamStatus(match.team_a?.id) === "APPROVED" && teamStatus(match.team_b?.id) === "APPROVED";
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
    return (
      <View>
        <View className="h-px" style={{ backgroundColor: colors.border }} />
        <View className="pt-4 mb-3">
          <Text style={{ fontSize: 12, fontWeight: "700", color: colors.muted, letterSpacing: 0.3 }}>MATCHES</Text>
        </View>
        {match ? (
          <MatchRow
            match={match}
            matchNumber={1}
            isEligible={!!match.team_a && !!match.team_b}
            isHost={isHost}
            isAssignedScorer={isAssignedScorer}
            scorerName={scorerName}
            teamAStatus={teamStatus(match.team_a?.id)}
            teamBStatus={teamStatus(match.team_b?.id)}
            liveCricketMatchIds={new Set(isLive && match.cricket_match_id ? [match.cricket_match_id] : [])}
            onGoToScorecard={handleGoToScorecard}
            onEnterScoreManually={handleEnterScoreManually}
            onSelectScorer={() => setShowScorerModal(true)}
            onSetTime={isHost ? () => setShowTimeModal(true) : undefined}
            onViewDetails={handleViewDetails}
            onWatchScorecard={linkedScorecardId ? handleWatchScorecard : undefined}
          />
        ) : (
          <Text className="text-muted text-sm">The match shows here once both teams are set.</Text>
        )}
        <SelectScorerModal
          visible={showScorerModal}
          onClose={() => setShowScorerModal(false)}
          members={scorerCandidates}
          currentScorerId={match?.scorer_user_id ?? null}
          onSelect={handleSelectScorer}
          submitting={setMatchScorer.isPending}
          contextLabel="game"
        />
        <SetMatchTimeModal
          visible={showTimeModal}
          onClose={() => setShowTimeModal(false)}
          initialIso={match?.scheduled_at ?? null}
          initialVenueName={match?.venue_name ?? null}
          onConfirm={(iso, venueName) => {
            if (!match) return;
            updateMatchSchedule.mutate(
              { matchId: match.id, scheduledAt: iso, venueName },
              {
                onSuccess: () => setShowTimeModal(false),
                onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not set match time.")),
              }
            );
          }}
          submitting={updateMatchSchedule.isPending}
          sportId={game.sports?.id ?? null}
        />
      </View>
    );
  }

  return (
    <View className="mx-4 mt-4 border border-border rounded-2xl bg-surface p-4" style={cardShadow}>
      <Pressable
        onPress={linkedScorecardId ? handleWatchScorecard : undefined}
        disabled={!linkedScorecardId}
        accessibilityRole={linkedScorecardId ? "button" : undefined}
        accessibilityLabel={linkedScorecardId ? `${teamAName} versus ${teamBName}, ${isLive ? "live" : "completed"}. Open scorecard` : undefined}
      >
        <Text className="text-ink font-semibold text-sm mb-2">Match</Text>
        <View className="bg-gray-50 rounded-xl px-3 py-2.5">
          <View className="flex-row items-center justify-between">
            <Text className="text-ink text-sm font-medium flex-1" numberOfLines={1}>{teamAName}</Text>
            <Text className="text-muted text-xs mx-2">vs</Text>
            <Text className="text-ink text-sm font-medium flex-1 text-right" numberOfLines={1}>{teamBName}</Text>
          </View>
          <View className="flex-row items-center justify-between mt-2">
            <Text className="text-muted text-xs">{match?.scheduled_at ? new Date(match.scheduled_at).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" }) : "Head-to-head"}</Text>
            <View className="rounded-[10px] px-2.5 py-1" style={{ backgroundColor: match?.status === "COMPLETED" ? colors.primaryLight : isLive ? colors.dangerLight : colors.infoLight }}>
              <Text className="" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase", color: match?.status === "COMPLETED" ? colors.primaryDark : isLive ? "#DC2626" : "#2F5BFF" }}>
                {match?.status === "COMPLETED" ? "Completed" : isLive ? "LIVE" : "Upcoming"}
              </Text>
            </View>
          </View>
          {match?.status === "COMPLETED" && (match.is_draw || match.winner_team) ? (
            <Text className="text-primary text-xs font-semibold mt-1.5">
              {match.is_draw ? "Draw" : `${match.winner_team?.name} won`}
            </Text>
          ) : null}
          {match ? <LinkedMatchScoreDetails match={match} /> : null}
        </View>
      </Pressable>
      {canSelectScorer && (
        <Pressable
          onPress={() => setShowScorerModal(true)}
          disabled={setMatchScorer.isPending}
          className="mt-2 flex-row items-center justify-between border border-primary rounded-lg px-3 py-2"
        >
          <View className="flex-row items-center" style={{ gap: 7 }}>
            <Ionicons name="person-add-outline" size={15} color={colors.primary} />
            <Text className="text-primary text-xs font-semibold">
              {scorerName ? `Scorer: ${scorerName}` : "Select Scorer"}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={15} color={colors.primary} />
        </Pressable>
      )}
      {canScore && (
        <View className="mt-2" style={{ gap: 8 }}>
          <Pressable onPress={handleGoToScorecard}>
            <GradientFill className="rounded-lg py-2 items-center">
              <Text className="text-jazba-white text-xs font-semibold">Score this Match</Text>
            </GradientFill>
          </Pressable>
          <Pressable onPress={handleEnterScoreManually} className="border border-primary rounded-lg py-2 items-center">
            <Text className="text-primary text-xs font-semibold">Enter Score Manually</Text>
          </Pressable>
        </View>
      )}
      {linkedScorecardId && !isAssignedScorer && (
        <Pressable
          onPress={handleWatchScorecard}
          className="mt-2 rounded-lg border border-primary py-2 items-center"
          accessibilityRole="button"
          accessibilityLabel={`${isLive ? "Watch" : "View"} ${teamAName} versus ${teamBName} scorecard`}
        >
          <Text className="text-primary text-xs font-semibold">{isLive ? "Watch Live" : "View Scorecard"}</Text>
        </Pressable>
      )}
      <SelectScorerModal
        visible={showScorerModal}
        onClose={() => setShowScorerModal(false)}
        members={scorerCandidates}
        currentScorerId={match?.scorer_user_id ?? null}
        onSelect={handleSelectScorer}
        submitting={setMatchScorer.isPending}
        contextLabel="game"
      />
    </View>
  );
}

export default function TournamentTeamsSection({
  game,
  isGameHost,
  hideMatchesLink,
}: {
  game: GameDetail;
  isGameHost?: boolean;
  // The Tournament Hub's own "Join" tab reuses this whole section for its
  // team cards (join/leave/create/invite, exactly as they work here on
  // Game Details) but skips this "Matches List" card — tapping it is how
  // you get to the Hub in the first place, so showing it again from inside
  // the Hub would just push a second copy of the same screen.
  hideMatchesLink?: boolean;
}) {
  const navigation = useNavigation<Nav>();
  const userId = useAuthStore((s) => s.session?.user.id);
  const myGender = useProfileStore((s) => s.profile?.gender);
  const isHost = isGameHost ?? (game.creator_id === userId || (!!userId && (game.co_host_ids ?? []).includes(userId)));
  // A Male/Female Only game or tournament can only have its teams created by
  // a matching user (enforced server-side too — see tournament_teams and
  // squad_fill_tournament_team) — the squad used to fill a team has to match
  // as well, since a Mixed squad's own members aren't guaranteed to.
  const genderMismatch = game.gender !== "mixed" && (!myGender || myGender !== game.gender);
  const gameGenderLabel = game.gender === "male" ? "male" : "female";
  // This section is shared with regular (non-tournament) games that default
  // to 2 teams — everything below works the same either way, only the
  // player-facing copy needs to say "game" instead of "tournament" there.
  const isTournament = game.game_type === "TOURNAMENT";
  const noun: "tournament" | "game" = isTournament ? "tournament" : "game";
  // Once a game/tournament has run its course (set automatically once its
  // end time passes — see expire_games), the roster is frozen: no one, host
  // included, can join, invite, fill, or manually add a player anymore.
  const isCompleted = game.status === "COMPLETED";
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [invitePlayerTeamId, setInvitePlayerTeamId] = useState<string | null>(null);
  const [addManuallyTeamId, setAddManuallyTeamId] = useState<string | null>(null);
  const [addingManually, setAddingManually] = useState(false);
  const [inviteTeamSlotId, setInviteTeamSlotId] = useState<string | null>(null);

  const { data: teamsData, isLoading } = useTournamentTeams(game.id);
  const createTeam = useCreateTeam(game.id);
  const requestToJoinTeam = useRequestToJoinTeam(game.id);
  const leaveTeam = useLeaveTeam(game.id);
  const approveTeam = useApproveTeam(game.id);
  const rejectPendingTeam = useRejectPendingTeam(game.id);
  const removeTeamMember = useRemoveTeamMember(game.id);
  const createTeamInvite = useCreateTeamInvite(game.id);
  const sendSquadInvite = useSendGameSquadInvite(game.id);
  const { data: squadInvites } = useGameSquadInvitesForGame(game.id);
  const confirmCancelSquadInvite = useConfirmCancelGameSquadInvite(game.id);
  const addManualMember = useAddManualTeamMember(game.id);

  if (isLoading) {
    return <View className="mt-4"><SkeletonCardRows count={2} /></View>;
  }

  const teams = teamsData ?? [];
  const requiredSize = game.players_per_team ?? 0;
  const requiredTeams = game.number_of_teams ?? 0;

  // How many more players the "Add Players Manually" sheet can queue up for
  // whichever team it's currently open for — caps the modal's row count so
  // the host can't stage more names than the team actually has open slots.
  const addManuallyTeam = teams.find((t) => t.id === addManuallyTeamId) ?? null;
  const addManuallyRemainingSlots =
    addManuallyTeam && requiredSize > 0
      ? Math.max(0, requiredSize - addManuallyTeam.tournament_team_members.filter((m) => m.status === "JOINED").length)
      : null;

  // A rejected (host-removed) team doesn't count against the tournament's
  // team slots, and its members are free to form/join a different team —
  // there's no way back in for a removed team once it's gone.
  const activeTeams = teams.filter((t) => t.status !== "REJECTED");
  const myTeam = userId
    ? teams.find(
        (t) =>
          t.status !== "REJECTED" &&
          t.tournament_team_members.some((m) => m.user_id === userId && m.status === "JOINED")
      )
    : undefined;
  const canCreateTeam = !myTeam && requiredTeams > 0 && activeTeams.length < requiredTeams && !genderMismatch && !isCompleted;
  // Only reason the top "Create Team" button would otherwise be showing —
  // used to surface an explanation instead of just silently hiding it.
  const hiddenByGenderOnly = !myTeam && requiredTeams > 0 && activeTeams.length < requiredTeams && genderMismatch;
  const isPoolFormat = game.tournament_format === "POOL";
  // Same "Book Venue"/"Go To Scorecard" rule used everywhere else — a real
  // (dropdown-picked) venue counts as booked once there's either an actual
  // booking or the host has contacted the venue, a manually typed one is
  // treated as already settled the moment it's set. Once booked, a joined
  // member can no longer leave their team (see TeamCard's canLeaveTeam).
  const isVenueBooked = game.venue_id ? !!game.booking_id || game.venue_contacted : !!game.custom_venue_name;

  const disabled =
    createTeam.isPending ||
    requestToJoinTeam.isPending ||
    leaveTeam.isPending ||
    approveTeam.isPending ||
    rejectPendingTeam.isPending ||
    removeTeamMember.isPending;

  const invitePlayerTeam = invitePlayerTeamId ? teams.find((t) => t.id === invitePlayerTeamId) : undefined;
  // A squad can fill more than one team here (its owner just repeats
  // "Create Team" on another card with a different subset of members), but
  // never with the same player on two teams — this is every player already
  // JOINED anywhere else, so AddTeamScreen can hide them from the picker.
  const joinedElsewhereUserIds = activeTeams.flatMap((t) =>
    t.tournament_team_members
      .filter((m) => m.status === "JOINED" && m.user_id)
      .map((m) => m.user_id as string)
  );
  const handleLeave = (teamId: string) => {
    if (!userId) return;
    Alert.alert("Leave Team", "Are you sure you want to leave this team?", [
      { text: "Stay", style: "cancel" },
      {
        text: "Leave",
        style: "destructive",
        onPress: () =>
          leaveTeam.mutate(
            { teamId, userId },
            { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not leave.")) }
          ),
      },
    ]);
  };

  const handleApprove = (teamId: string) => {
    Alert.alert(
      "Approve Team",
      "Once approved, this team's roster will be locked — you won't be able to add or remove members anymore. Continue?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Approve",
          onPress: () =>
            approveTeam.mutate(teamId, {
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not approve this team.")),
            }),
        },
      ]
    );
  };

  const handleReject = (teamId: string) => {
    Alert.alert("Reject Team", "This will clear the pending roster and reopen this slot. Continue?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reject",
        style: "destructive",
        onPress: () =>
          rejectPendingTeam.mutate(teamId, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not reject this team.")),
          }),
      },
    ]);
  };

  const handleRemoveMember = (memberId: string, name: string | null) => {
    Alert.alert(
      "Remove Player",
      `Remove ${name ?? "this player"} from this team?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () =>
            removeTeamMember.mutate(memberId, {
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not remove this player.")),
            }),
        },
      ]
    );
  };

  // A plain "Join Team" tap, straight from that team's own card (no picker
  // needed — the card it's on is the team being joined).
  const handleJoinTeam = (teamId: string) => {
    if (!userId) return;
    requestToJoinTeam.mutate(
      { teamId, userId },
      { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not join this team.")) }
    );
  };

  return (
    <View>
      {hideMatchesLink ? null : isTournament ? (
        // Groups/Fixtures/Matches/Standings all live on their own screen —
        // a real tournament can have multiple rounds/pools, so this just
        // links out to it rather than trying to fit all of that here.
        <Pressable
          onPress={() => navigation.navigate("TournamentMatches", { gameId: game.id })}
          className="mx-4 mt-4 flex-row items-center border border-border rounded-2xl bg-surface p-4"
          style={{ ...cardShadow, gap: 12 }}
        >
          <View
            className="items-center justify-center rounded-full"
            style={{ width: 40, height: 40, backgroundColor: colors.primaryLight }}
          >
            <Ionicons name="list-outline" size={19} color={colors.primaryDark} />
          </View>
          <View className="flex-1">
            <Text className="text-ink font-bold text-base">
              {isPoolFormat ? "Groups & Matches List" : "Matches List"}
            </Text>
            <Text className="text-muted text-xs mt-0.5">View all upcoming and past matches</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
      ) : (
        // A regular game only ever has the one Team A vs Team B match, so
        // it's shown inline here instead of linking out to the tournament's
        // multi-round Matches screen.
        <HeadToHeadMatchCard game={game} isHost={isHost} teams={activeTeams} />
      )}

      <View className="mx-4 mt-4 flex-row items-center justify-between mb-3">
        <Text className="text-ink font-bold text-base">
          Teams ({activeTeams.length}/{requiredTeams || "—"})
        </Text>
        <View className="flex-row" style={{ gap: 8 }}>
          {canCreateTeam && (
            <Pressable onPress={() => setShowCreateModal(true)}>
              <GradientFill className="flex-row items-center rounded-[10px] px-3 py-1.5" style={{ gap: 4 }}>
                <Ionicons name="add" size={14} color="white" />
                <Text className="text-jazba-white" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase" }}>Create Team</Text>
              </GradientFill>
            </Pressable>
          )}
        </View>
      </View>

      {hiddenByGenderOnly && (
        <Text className="mx-4 -mt-2 mb-3 text-muted text-xs">
          This {noun} is open to {gameGenderLabel} players only, so you can't create or join a team here.
        </Text>
      )}

      <View className="mx-4" style={{ gap: 12 }}>
        {teams.length === 0 ? (
          <View className="border border-dashed border-border rounded-2xl p-6 items-center">
            <Ionicons name="people-outline" size={32} color={colors.border} />
            <Text className="text-muted text-sm text-center mt-2">
              No teams yet. Be the first to create one!
            </Text>
          </View>
        ) : (
          teams.map((team) => (
            <TeamCard
              key={team.id}
              team={team}
              requiredSize={requiredSize}
              userId={userId}
              isHost={isHost}
              disabled={disabled}
              hasActiveTeamElsewhere={!!myTeam && myTeam.id !== team.id}
              isVenueBooked={isVenueBooked}
              hasCustomVenue={!game.venue_id && !!game.custom_venue_name}
              gameClosed={isCompleted}
              onLeave={() => handleLeave(team.id)}
              onApprove={() => handleApprove(team.id)}
              onReject={() => handleReject(team.id)}
              onOpenChat={() => navigation.navigate("TeamChat", { teamId: team.id, teamName: team.name, sportName: game.sports?.name })}
              onInvitePlayer={userId && !isCompleted ? () => setInvitePlayerTeamId(team.id) : undefined}
              onAddTeam={
                userId && !isCompleted
                  ? () =>
                      navigation.navigate("AddTeam", {
                        gameId: game.id,
                        teamId: team.id,
                        requiredSize,
                        excludeUserIds: joinedElsewhereUserIds,
                        gameGender: game.gender,
                      })
                  : undefined
              }
              onInviteTeam={userId && !isCompleted ? () => setInviteTeamSlotId(team.id) : undefined}
              invitedTeamName={
                (squadInvites ?? []).find((i) => i.team_id === team.id && i.status === "pending")?.squads?.name ?? null
              }
              onCancelTeamInvite={() => {
                const invite = (squadInvites ?? []).find((i) => i.team_id === team.id && i.status === "pending");
                confirmCancelSquadInvite.confirm(invite?.id, invite?.squads?.name ?? "this team");
              }}
              onAddManually={userId && !isCompleted ? () => setAddManuallyTeamId(team.id) : undefined}
              onJoinTeam={userId && !isCompleted ? () => handleJoinTeam(team.id) : undefined}
              onRemoveMember={handleRemoveMember}
              genderMismatch={genderMismatch}
              gameGenderLabel={gameGenderLabel}
              noun={noun}
              teamFlow={!isTournament && usesTournamentJoinFlow(game)}
            />
          ))
        )}
      </View>

      <CreateTeamModal
        visible={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        submitting={createTeam.isPending}
        onSubmit={(name) => {
          if (!userId) return;
          createTeam.mutate(
            { creatorId: userId, name },
            {
              onSuccess: () => setShowCreateModal(false),
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not create team.")),
            }
          );
        }}
      />


      <InviteUsersModal
        visible={!!invitePlayerTeamId}
        onClose={() => setInvitePlayerTeamId(null)}
        title={`Invite a Player · ${invitePlayerTeam?.name ?? ""}`}
        excludeIds={joinedElsewhereUserIds}
        onInvite={async (user) => {
          if (!userId || !invitePlayerTeamId) return;
          await createTeamInvite.mutateAsync({ teamId: invitePlayerTeamId, invitedUserId: user.id, invitedBy: userId });
        }}
      />

      {isHost && (
        <InviteSquadModal
          visible={!!inviteTeamSlotId}
          onClose={() => setInviteTeamSlotId(null)}
          title="Invite a Team"
          sportId={game.sport_id}
          description={`Invite a ${game.sports?.name ? `${game.sports.name} ` : ""}team into ${
            teams.find((t) => t.id === inviteTeamSlotId)?.name ?? "this slot"
          }. Every member of the team is notified. Its owner accepts from the team's page and adds the team here, just like "Add Team".`}
          submitting={sendSquadInvite.isPending}
          alreadyInvitedSquadIds={(squadInvites ?? []).filter((i) => i.status !== "declined").map((i) => i.squad_id)}
          cancellableSquadIds={(squadInvites ?? []).filter((i) => i.status === "pending").map((i) => i.squad_id)}
          onCancelInvite={(squadId, squadName) =>
            confirmCancelSquadInvite.confirm((squadInvites ?? []).find((i) => i.squad_id === squadId && i.status === "pending")?.id, squadName)
          }
          onInvite={(squadId, squadName) => {
            if (!userId || !inviteTeamSlotId) return;
            sendSquadInvite.mutate(
              { squadId, invitedBy: userId, teamId: inviteTeamSlotId },
              {
                onSuccess: () => {
                  setInviteTeamSlotId(null);
                  Alert.alert("Invite sent", `"${squadName}" has been invited. Every member of the team is notified, and its owner can accept from the team's page.`);
                },
                onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send invite.")),
              }
            );
          }}
        />
      )}

      <AddManualMemberModal
        visible={!!addManuallyTeamId}
        onClose={() => setAddManuallyTeamId(null)}
        submitting={addingManually}
        maxPlayers={addManuallyRemainingSlots}
        onSubmit={async (names) => {
          if (!addManuallyTeamId) return;
          setAddingManually(true);
          let addedCount = 0;
          try {
            for (const name of names) {
              await addManualMember.mutateAsync({ teamId: addManuallyTeamId, name });
              addedCount++;
            }
            setAddManuallyTeamId(null);
          } catch (err) {
            if (addedCount > 0) {
              Alert.alert(
                "Some Players Weren't Added",
                `Added ${addedCount} of ${names.length} player(s). ${getFriendlyErrorMessage(err, "Could not add the rest.")}`
              );
              setAddManuallyTeamId(null);
            } else {
              Alert.alert("Error", getFriendlyErrorMessage(err, "Could not add the player(s)."));
            }
          } finally {
            setAddingManually(false);
          }
        }}
      />
    </View>
  );
}
