import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";
import { getFriendlyErrorMessage } from "../lib/friendlyError";
import { fetchMyOwnedSquads, fetchMySquads } from "../lib/api/squads";
import {
  squadFillTournamentTeam,
  squadAddMembersToTeam,
  squadFillGameSlots,
  sendGameSquadInvite,
  cancelGameSquadInvite,
  fetchGameSquadInvitesForGame,
  fetchPendingSquadInvites,
  respondToSquadInvite,
  acceptSquadTeamInvite,
} from "../lib/api/squadTeamFill";

export function useMyOwnedSquads(ownerId: string | undefined) {
  return useQuery({
    queryKey: ["myOwnedSquads", ownerId],
    queryFn: () => fetchMyOwnedSquads(ownerId as string),
    enabled: !!ownerId,
  });
}

// Owned + member-of squads — used by "Fill with my Squad" (unlike Create
// Team's squad picker above, which only offers squads the user owns or hosts).
export function useMySquads(userId: string | undefined) {
  return useQuery({
    queryKey: ["mySquads", userId],
    queryFn: () => fetchMySquads(userId as string),
    enabled: !!userId,
  });
}

export function useSquadFillTournamentTeam(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      teamId,
      squadId,
      memberUserIds,
      teamName,
    }: {
      teamId: string;
      squadId: string;
      memberUserIds: string[];
      teamName?: string;
    }) => squadFillTournamentTeam(teamId, squadId, memberUserIds, teamName),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tournamentTeams", gameId] }),
  });
}

export function useSquadAddMembersToTeam(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ teamId, squadId, memberUserIds }: { teamId: string; squadId: string; memberUserIds: string[] }) =>
      squadAddMembersToTeam(teamId, squadId, memberUserIds),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tournamentTeams", gameId] }),
  });
}

export function useSquadFillGameSlots(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ squadId, memberUserIds }: { squadId: string; memberUserIds: string[] }) =>
      squadFillGameSlots(gameId, squadId, memberUserIds),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["game", gameId] }),
  });
}

export function useSendGameSquadInvite(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ squadId, invitedBy, teamId }: { squadId: string; invitedBy: string; teamId?: string }) =>
      sendGameSquadInvite(gameId, squadId, invitedBy, teamId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["gameSquadInvites", gameId] }),
  });
}

export function useCancelGameSquadInvite(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (inviteId: string) => cancelGameSquadInvite(inviteId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gameSquadInvites", gameId] });
      qc.invalidateQueries({ queryKey: ["pendingSquadInvites"] });
    },
  });
}

// "Cancel invite?" confirmation, then the cancel itself — shared by every
// place a host sees a team they've invited (invite sheet, team card strip).
export function useConfirmCancelGameSquadInvite(gameId: string) {
  const cancel = useCancelGameSquadInvite(gameId);
  const confirm = (inviteId: string | undefined, squadName: string) => {
    if (!inviteId) return;
    Alert.alert("Cancel Invite", `Cancel the invite to "${squadName}"? Its members will no longer see it.`, [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel Invite",
        style: "destructive",
        onPress: () =>
          cancel.mutate(inviteId, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not cancel the invite.")),
          }),
      },
    ]);
  };
  return { confirm, isPending: cancel.isPending };
}

export function useGameSquadInvitesForGame(gameId: string) {
  return useQuery({
    queryKey: ["gameSquadInvites", gameId],
    queryFn: () => fetchGameSquadInvitesForGame(gameId),
    enabled: !!gameId,
  });
}

export function usePendingSquadInvites(squadId: string) {
  return useQuery({
    queryKey: ["pendingSquadInvites", squadId],
    queryFn: () => fetchPendingSquadInvites(squadId),
    enabled: !!squadId,
  });
}

export function useRespondToSquadInvite(squadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ inviteId, accept }: { inviteId: string; accept: boolean }) =>
      respondToSquadInvite(inviteId, accept),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pendingSquadInvites", squadId] }),
  });
}

export function useAcceptSquadTeamInvite(squadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ inviteId, memberUserIds, manualNames }: { inviteId: string; gameId: string; memberUserIds: string[]; manualNames: string[] }) =>
      acceptSquadTeamInvite(inviteId, memberUserIds, manualNames),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["pendingSquadInvites", squadId] });
      qc.invalidateQueries({ queryKey: ["tournamentTeams", vars.gameId] });
      qc.invalidateQueries({ queryKey: ["gameSquadInvites", vars.gameId] });
      qc.invalidateQueries({ queryKey: ["game", vars.gameId] });
    },
  });
}
