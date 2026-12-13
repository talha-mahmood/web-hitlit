import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addManualSquadMember,
  fetchManualPlayerEmail,
  fetchSquadManualMembers,
  removeManualSquadMember,
  setManualPlayerEmail,
  type ManualMemberKind,
} from "../lib/api/manualPlayers";

export function useSquadManualMembers(squadId: string | undefined) {
  return useQuery({
    queryKey: ["squadManualMembers", squadId],
    queryFn: () => fetchSquadManualMembers(squadId!),
    enabled: !!squadId,
  });
}

export function useAddManualSquadMember(squadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, email }: { name: string; email?: string | null }) => addManualSquadMember(squadId, name, email),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["squadManualMembers", squadId] }),
  });
}

export function useRemoveManualSquadMember(squadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => removeManualSquadMember(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["squadManualMembers", squadId] }),
  });
}

export function useManualPlayerEmail(kind: ManualMemberKind, memberId: string | null) {
  return useQuery({
    queryKey: ["manualPlayerEmail", kind, memberId],
    queryFn: () => fetchManualPlayerEmail(kind, memberId!),
    enabled: !!memberId,
  });
}

export function useSetManualPlayerEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, memberId, email }: { kind: ManualMemberKind; memberId: string; email: string }) =>
      setManualPlayerEmail(kind, memberId, email),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ["manualPlayerEmail", v.kind, v.memberId] }),
  });
}
