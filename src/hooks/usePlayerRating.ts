import { useQuery } from "@tanstack/react-query";
import { fetchPlayerPublicProfile } from "../lib/api/players";
import { computeRankingRating, formatRating } from "../lib/playerRating";

// A player's profile rating on the 10.0 scale ("3.5") — the same number
// their profile shows. Shares PlayerProfileScreen's cached query.
export function usePlayerRatingLabel(userId: string | null | undefined): string | null {
  const { data } = useQuery({
    queryKey: ["playerPublicProfile", userId, "all"],
    queryFn: () => fetchPlayerPublicProfile(userId as string),
    enabled: !!userId,
    staleTime: 60_000,
  });
  return data ? formatRating(computeRankingRating(data)) : null;
}
