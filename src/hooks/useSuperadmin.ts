import { useState } from "react";
import { Alert } from "react-native";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchAllVenues,
  lookupProfileByEmail,
  assignVenueAdmin,
  removeVenueAdmin,
  deleteVenue,
  fetchVenueAdmins,
  grantVenueAdmin,
  revokeVenueAdminAccess,
  fetchAllUsers,
  setUserActive,
} from "../lib/api/superadmin";
import { createVenue, type CreateVenueInput } from "../lib/api/venuesAdmin";
import { fetchAllGames, deleteGame } from "../lib/api/games";
import { fetchAllSquads, disbandSquad, type SquadGroupType } from "../lib/api/squads";
import { fetchAllEvents, disbandEvent } from "../lib/api/events";
import {
  fetchContentReports,
  removeReportedContent,
  ejectReportedUser,
  dismissReport,
} from "../lib/api/moderation";

export function useAllVenues(search?: string) {
  return useQuery({
    queryKey: ["allVenues", search],
    queryFn: () => fetchAllVenues(search),
  });
}

export function useCreateVenue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateVenueInput) => createVenue(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["allVenues"] }),
  });
}

export function useLookupProfileByEmail() {
  return useMutation({
    mutationFn: (email: string) => lookupProfileByEmail(email),
  });
}

export function useAssignVenueAdmin(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (profileId: string) => assignVenueAdmin(venueId, profileId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["allVenues"] });
      qc.invalidateQueries({ queryKey: ["venue", venueId] });
    },
  });
}

export function useRemoveVenueAdmin(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => removeVenueAdmin(venueId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["allVenues"] });
      qc.invalidateQueries({ queryKey: ["venue", venueId] });
    },
  });
}

export function useVenueAdmins(venueId: string) {
  return useQuery({
    queryKey: ["venueAdmins", venueId],
    queryFn: () => fetchVenueAdmins(venueId),
    enabled: !!venueId,
  });
}

export function useGrantVenueAdmin(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => grantVenueAdmin(venueId, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["venueAdmins", venueId] });
      qc.invalidateQueries({ queryKey: ["myVenues"] });
    },
  });
}

export function useRevokeVenueAdminAccess(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => revokeVenueAdminAccess(venueId, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["venueAdmins", venueId] });
      qc.invalidateQueries({ queryKey: ["myVenues"] });
    },
  });
}

export function useDeleteVenue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (venueId: string) => deleteVenue(venueId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["allVenues"] }),
  });
}

export function useAllGames(search?: string) {
  return useQuery({
    queryKey: ["allGames", search],
    queryFn: () => fetchAllGames(search),
  });
}

export function useDeleteGameAsSuperadmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (gameId: string) => deleteGame(gameId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["allGames"] }),
  });
}

export function useAllSquads(search?: string, groupType?: SquadGroupType) {
  return useQuery({
    queryKey: ["allSquads", search, groupType],
    queryFn: () => fetchAllSquads(search, groupType),
  });
}

export function useDisbandSquadAsSuperadmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (squadId: string) => disbandSquad(squadId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["allSquads"] }),
  });
}

export function useAllEvents(search?: string) {
  return useQuery({
    queryKey: ["allEvents", search],
    queryFn: () => fetchAllEvents(search),
  });
}

export function useDisbandEventAsSuperadmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (eventId: string) => disbandEvent(eventId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["allEvents"] }),
  });
}

export function useContentReports() {
  return useQuery({
    queryKey: ["contentReports"],
    queryFn: fetchContentReports,
  });
}

export function useRemoveReportedContent(reviewerId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reportId: string) => removeReportedContent(reportId, reviewerId as string),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["contentReports"] }),
  });
}

export function useEjectUser(reviewerId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reportId, userId }: { reportId: string; userId: string }) =>
      ejectReportedUser(reportId, userId, reviewerId as string),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["contentReports"] }),
  });
}

export function useDismissReport(reviewerId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reportId: string) => dismissReport(reportId, reviewerId as string),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["contentReports"] }),
  });
}

export function useAllUsers(search?: string) {
  return useQuery({
    queryKey: ["allUsers", search],
    queryFn: () => fetchAllUsers(search),
  });
}

export function useSetUserActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) => setUserActive(userId, isActive),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["allUsers"] }),
  });
}

// "Delete all" at the top of a superadmin list (Games, Groups, Events — not
// Venues): permanently deletes EVERY entry of that tab, whatever the search
// box says, using the exact same per-item delete as each card's trash icon
// (so the same cascades/RLS apply). Asks twice before doing anything.
type DeleteAllKind = "games" | "groups" | "teams" | "clubs" | "trainingCamps" | "events";
const DELETE_ALL: Record<DeleteAllKind, { noun: string; queryKey: string; fetchIds: () => Promise<string[]>; remove: (id: string) => Promise<void> }> = {
  games: { noun: "games and tournaments", queryKey: "allGames", fetchIds: async () => (await fetchAllGames()).map((g) => g.id), remove: deleteGame },
  groups: { noun: "groups", queryKey: "allSquads", fetchIds: async () => (await fetchAllSquads()).map((g) => g.id), remove: disbandSquad },
  teams: { noun: "teams", queryKey: "allSquads", fetchIds: async () => (await fetchAllSquads(undefined, "team")).map((g) => g.id), remove: disbandSquad },
  clubs: { noun: "clubs", queryKey: "allSquads", fetchIds: async () => (await fetchAllSquads(undefined, "club")).map((g) => g.id), remove: disbandSquad },
  trainingCamps: { noun: "training camps", queryKey: "allSquads", fetchIds: async () => (await fetchAllSquads(undefined, "training_camp")).map((g) => g.id), remove: disbandSquad },
  events: { noun: "events", queryKey: "allEvents", fetchIds: async () => (await fetchAllEvents()).map((g) => g.id), remove: disbandEvent },
};

export function useDeleteAllAsSuperadmin(kind: DeleteAllKind) {
  const qc = useQueryClient();
  const [running, setRunning] = useState(false);
  const cfg = DELETE_ALL[kind];

  const run = async (ids: string[]) => {
    setRunning(true);
    let failed = 0;
    try {
      // A few at a time — fast, without flooding the server.
      for (let i = 0; i < ids.length; i += 5) {
        const results = await Promise.allSettled(ids.slice(i, i + 5).map((id) => cfg.remove(id)));
        failed += results.filter((r) => r.status === "rejected").length;
      }
    } finally {
      setRunning(false);
      qc.invalidateQueries({ queryKey: [cfg.queryKey] });
    }
    const deleted = ids.length - failed;
    Alert.alert(
      "Delete All",
      failed === 0 ? `Deleted all ${deleted} ${cfg.noun}.` : `Deleted ${deleted} ${cfg.noun}. ${failed} could not be deleted — try again.`
    );
  };

  const start = async () => {
    if (running) return;
    let ids: string[];
    try {
      ids = await cfg.fetchIds();
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : `Could not load ${cfg.noun}.`);
      return;
    }
    if (ids.length === 0) {
      Alert.alert("Delete All", `There are no ${cfg.noun} to delete.`);
      return;
    }
    Alert.alert(
      "Delete All",
      `Permanently delete all ${ids.length} ${cfg.noun} from the app? This removes them for everyone.`,
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Delete All",
          style: "destructive",
          onPress: () =>
            Alert.alert("Are you sure?", `All ${ids.length} ${cfg.noun} will be deleted. This cannot be undone.`, [
              { text: "Keep", style: "cancel" },
              { text: "Delete", style: "destructive", onPress: () => void run(ids) },
            ]),
        },
      ]
    );
  };

  return { start, running };
}
