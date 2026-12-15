import { useEffect } from "react";
import { Alert } from "react-native";
import { getFriendlyErrorMessage } from "../lib/friendlyError";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchSquads,
  fetchSquadDetail,
  createSquad,
  updateSquad,
  setSquadJoinBlocked,
  joinSquad,
  leaveSquad,
  disbandSquad,
  approveMember,
  rejectMember,
  removeMember,
  setMemberHost,
  lookupProfileByUserCode,
  addSquadMemberDirect,
  fetchPlayerTeamSquads,
  type SquadGroupType,
} from "../lib/api/squads";
import { supabase } from "../lib/supabase";
import { uniqueChannelName } from "../lib/realtimeChannel";
import { squadsPlaceholder } from "../lib/listCache";
import type { Database } from "../types/database.types";
import {
  cancelTeamChallenge,
  createTeamChallenge,
  fetchTeamChallenges,
  fetchTeamFixture,
  fetchTeamFixtures,
  respondToTeamChallenge,
  type CreateTeamChallengeInput,
} from "../lib/api/teamChallenges";

export function useSquads(filters: { search?: string; sportId?: string; groupType?: SquadGroupType } = {}) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["squads", filters],
    queryFn: () => fetchSquads(filters),
    staleTime: 30_000,
    // See useGames' identical comment — instant from Home's all-sports list.
    placeholderData: (prev) => squadsPlaceholder(qc, filters) ?? prev,
  });

  // A squad being created or disbanded should show up (or disappear)
  // immediately for anyone browsing — without this the list only updates
  // on pull-to-refresh or the 30s staleTime.
  useEffect(() => {
    const channel = supabase
      .channel(uniqueChannelName("squads:list"))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "squads" },
        () => {
          qc.invalidateQueries({ queryKey: ["squads"] });
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc]);

  return query;
}

export function useSquadDetail(squadId: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["squad", squadId],
    queryFn: () => fetchSquadDetail(squadId),
    staleTime: 30_000,
    retry: 1,
    enabled: !!squadId,
  });

  // A join request, approval, the squad itself being edited/disbanded, etc.
  // — all row changes made by someone else's device. Without this the
  // viewer only sees it after manually leaving and re-entering the screen.
  useEffect(() => {
    const channel = supabase
      .channel(uniqueChannelName(`squad_members:${squadId}`))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "squad_members", filter: `squad_id=eq.${squadId}` },
        () => {
          qc.invalidateQueries({ queryKey: ["squad", squadId] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "squads", filter: `id=eq.${squadId}` },
        () => {
          qc.invalidateQueries({ queryKey: ["squad", squadId] });
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [squadId, qc]);

  return query;
}

export function useCreateSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createSquad,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["squads"] });
      qc.invalidateQueries({ queryKey: ["myOwnedSquads"] });
    },
  });
}

export function useUpdateSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateSquad,
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["squad", data.id] });
      qc.invalidateQueries({ queryKey: ["squads"] });
    },
  });
}

export function useSetSquadJoinBlocked() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ squadId, blocked }: { squadId: string; blocked: boolean }) =>
      setSquadJoinBlocked(squadId, blocked),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["squad", vars.squadId] });
      qc.invalidateQueries({ queryKey: ["squads"] });
    },
  });
}

export function useJoinSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      squadId,
      userId,
      skillLevel,
      location,
    }: {
      squadId: string;
      userId: string;
      skillLevel: Database["public"]["Enums"]["skill_level_type"] | null;
      location: string;
    }) => joinSquad(squadId, userId, skillLevel, location),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["squad", vars.squadId] });
      qc.invalidateQueries({ queryKey: ["squads"] });
    },
  });
}

export function useLeaveSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ squadId, userId }: { squadId: string; userId: string }) =>
      leaveSquad(squadId, userId),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["squad", vars.squadId] });
      qc.invalidateQueries({ queryKey: ["squads"] });
    },
  });
}

export function useDisbandSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (squadId: string) => disbandSquad(squadId),
    onSuccess: (_, squadId) => {
      qc.invalidateQueries({ queryKey: ["squad", squadId] });
      qc.invalidateQueries({ queryKey: ["squads"] });
    },
  });
}

export function useApproveMember(squadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (squadMemberId: string) => approveMember(squadMemberId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["squad", squadId] });
      qc.invalidateQueries({ queryKey: ["squads"] });
    },
  });
}

export function useRejectMember(squadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (squadMemberId: string) => rejectMember(squadMemberId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["squad", squadId] });
    },
  });
}

export function useRemoveMember(squadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (squadMemberId: string) => removeMember(squadMemberId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["squad", squadId] });
      qc.invalidateQueries({ queryKey: ["squads"] });
    },
  });
}

export function usePlayerTeamSquads(userId: string | undefined, sportId?: string | null) {
  return useQuery({
    queryKey: ["playerTeamSquads", userId, sportId ?? null],
    queryFn: () => fetchPlayerTeamSquads(userId as string, sportId),
    enabled: !!userId,
    staleTime: 30_000,
  });
}

export function useLookupProfileByUserCode() {
  return useMutation({
    mutationFn: (userCode: string) => lookupProfileByUserCode(userCode),
  });
}

export function useAddSquadMemberDirect(squadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => addSquadMemberDirect(squadId, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["squad", squadId] });
      qc.invalidateQueries({ queryKey: ["squads"] });
    },
  });
}

export function useSetMemberHost(squadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ squadMemberId, isHost }: { squadMemberId: string; isHost: boolean }) =>
      setMemberHost(squadMemberId, isHost),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["squad", squadId] });
    },
  });
}

export function useTeamChallenges(managerSquadIds: string[]) {
  const stableIds = [...new Set(managerSquadIds)].sort();
  return useQuery({
    queryKey: ["teamChallenges", stableIds],
    queryFn: () => fetchTeamChallenges(stableIds),
    enabled: stableIds.length > 0,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

export function useTeamFixtures(squadIds: string[]) {
  const stableIds = [...new Set(squadIds)].sort();
  return useQuery({
    queryKey: ["teamFixtures", stableIds],
    queryFn: () => fetchTeamFixtures(stableIds),
    enabled: stableIds.length > 0,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

export function useTeamFixture(fixtureId: string) {
  return useQuery({
    queryKey: ["teamFixture", fixtureId],
    queryFn: () => fetchTeamFixture(fixtureId),
    enabled: !!fixtureId,
    staleTime: 10_000,
  });
}

export function useSendTeamChallenge(managerSquadIds: string[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTeamChallengeInput) => createTeamChallenge(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teamChallenges", [...new Set(managerSquadIds)].sort()] }),
  });
}

export function useRespondToTeamChallenge(managerSquadIds: string[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ challengeId, accept }: { challengeId: string; accept: boolean }) =>
      respondToTeamChallenge(challengeId, accept),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teamChallenges", [...new Set(managerSquadIds)].sort()] }),
  });
}

export function useCancelTeamChallenge(managerSquadIds: string[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (challengeId: string) => cancelTeamChallenge(challengeId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teamChallenges", [...new Set(managerSquadIds)].sort()] }),
  });
}

// "Cancel challenge?" confirmation for a team I manage that's still waiting
// on another team's reply — cancels every pending challenge from my teams to
// that team (normally just one; send_team_challenge blocks duplicates).
export function useConfirmCancelChallengeTo(managerSquadIds: string[], challenges: { id: string; status: string; sender_squad_id: string; receiver_squad_id: string }[]) {
  const cancel = useCancelTeamChallenge(managerSquadIds);
  return (receiverSquadId: string, receiverName: string) => {
    const ids = challenges
      .filter((c) => c.status === "pending" && c.receiver_squad_id === receiverSquadId && managerSquadIds.includes(c.sender_squad_id))
      .map((c) => c.id);
    if (ids.length === 0) return;
    Alert.alert("Cancel Challenge", `Cancel your challenge to "${receiverName}"?`, [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel",
        style: "destructive",
        onPress: async () => {
          try {
            for (const id of ids) await cancel.mutateAsync(id);
          } catch (err) {
            Alert.alert("Error", getFriendlyErrorMessage(err, "Could not cancel the challenge."));
          }
        },
      },
    ]);
  };
}
