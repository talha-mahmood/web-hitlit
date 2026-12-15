import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchGames,
  fetchGameDetail,
  createGame,
  updateGame,
  joinGame,
  leaveGame,
  cancelGame,
  addManualGamePlayer,
  approvePlayer,
  rejectPlayer,
  removePlayer,
  fetchFavoriteGameIds,
  setFavoriteGame,
  linkGameBooking,
  markGameVenueContacted,
} from "../lib/api/games";
import { useAuthStore } from "../store/authStore";
import { gamesPlaceholder } from "../lib/listCache";
import { supabase } from "../lib/supabase";
import { uniqueChannelName } from "../lib/realtimeChannel";
import type { Database } from "../types/database.types";

export function useGames(
  filters: {
    sportId?: string;
    search?: string;
    gameType?: Database["public"]["Enums"]["game_type_type"];
  } = {}
) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["games", filters],
    queryFn: () => fetchGames(filters),
    staleTime: 30_000,
    // Every filter combo is its own query key with no data of its own yet —
    // without this, changing a filter would flash the list behind a loading
    // state instead of just quietly swapping it once the new results land.
    // Shown straight away from Home's all-sports list filtered on the device
    // (lib/listCache.ts); otherwise the last list is kept.
    placeholderData: (prev) => gamesPlaceholder(qc, filters) ?? prev,
  });

  // A game being created, cancelled, or expiring off the list (cron
  // hard-delete) should show up immediately for anyone browsing — without
  // this the list only updates on pull-to-refresh or the 30s staleTime.
  // A tournament's "teams left" count on its card is also derived from
  // tournament_teams, so a team being approved/rejected/removed anywhere
  // needs to invalidate the list too, not just changes to games itself.
  useEffect(() => {
    const channel = supabase
      .channel(uniqueChannelName("games:list"))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "games" },
        () => {
          qc.invalidateQueries({ queryKey: ["games"] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tournament_teams" },
        () => {
          qc.invalidateQueries({ queryKey: ["games"] });
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc]);

  return query;
}

export function useGameDetail(gameId: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["game", gameId],
    queryFn: () => fetchGameDetail(gameId),
    staleTime: 30_000,
    retry: 1,
  });

  // A join request, approval, the game itself being cancelled/edited/
  // expiring, etc. — all row changes made by someone else's device or the
  // cron job. Without this the viewer only sees it after manually leaving
  // and re-entering the screen (staleTime alone doesn't trigger a refetch).
  useEffect(() => {
    const channel = supabase
      .channel(uniqueChannelName(`game_players:${gameId}`))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "game_players", filter: `game_id=eq.${gameId}` },
        () => {
          qc.invalidateQueries({ queryKey: ["game", gameId] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "games", filter: `id=eq.${gameId}` },
        () => {
          qc.invalidateQueries({ queryKey: ["game", gameId] });
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [gameId, qc]);

  return query;
}

export function useCreateGame() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createGame,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useUpdateGame() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateGame,
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["game", data.id] });
      qc.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useJoinGame() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      gameId,
      userId,
      skillLevel,
      location,
    }: {
      gameId: string;
      userId: string;
      skillLevel: Database["public"]["Enums"]["skill_level_type"] | null;
      location: string;
    }) => joinGame(gameId, userId, skillLevel, location),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["game", vars.gameId] });
      qc.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useLeaveGame() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ gameId, userId }: { gameId: string; userId: string }) =>
      leaveGame(gameId, userId),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["game", vars.gameId] });
      qc.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useCancelGame() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (gameId: string) => cancelGame(gameId),
    onSuccess: (_, gameId) => {
      qc.invalidateQueries({ queryKey: ["game", gameId] });
      qc.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useAddManualGamePlayer(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: string | { name: string; email?: string | null }) =>
      typeof input === "string" ? addManualGamePlayer(gameId, input) : addManualGamePlayer(gameId, input.name, input.email),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["game", gameId] });
      qc.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useApprovePlayer(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (gamePlayerId: string) => approvePlayer(gamePlayerId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["game", gameId] });
      qc.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useRejectPlayer(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (gamePlayerId: string) => rejectPlayer(gamePlayerId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["game", gameId] });
    },
  });
}

export function useRemovePlayer(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (gamePlayerId: string) => removePlayer(gamePlayerId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["game", gameId] });
      qc.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useLinkGameBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ gameId, bookingId }: { gameId: string; bookingId: string }) =>
      linkGameBooking(gameId, bookingId),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["game", vars.gameId] });
    },
  });
}

export function useMarkGameVenueContacted() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (gameId: string) => markGameVenueContacted(gameId),
    onSuccess: (_, gameId) => {
      qc.invalidateQueries({ queryKey: ["game", gameId] });
    },
  });
}

export function useFavoriteGameIds(userId: string | undefined) {
  return useQuery({
    queryKey: ["favoriteGames", userId],
    queryFn: () => fetchFavoriteGameIds(userId as string),
    enabled: !!userId,
  });
}

export function useToggleFavoriteGame() {
  const userId = useAuthStore((s) => s.session?.user.id);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ gameId, isFavorite }: { gameId: string; isFavorite: boolean }) =>
      setFavoriteGame(userId as string, gameId, isFavorite),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["favoriteGames", userId] });
    },
  });
}
