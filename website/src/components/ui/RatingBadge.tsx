import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { computeRankingRating, formatRating } from "@app/lib/playerRating";
import { fetchTeamRatingRecord, loadPlayerRatingRecord, type RatingRecord } from "@app/lib/ratingLoaders";

// Port of the app's RatingBadge: the yellow rating circle on the bottom-right
// of player and team icons. Player ratings are fetched in one batch per page.
function ratingLabel(record: RatingRecord | null | undefined): string | null {
  if (!record) return null;
  return formatRating(computeRankingRating({ matchesWonTotal: record.won, matchesPlayedTotal: record.played }));
}

export function usePlayerRatingBadgeLabel(userId: string | null | undefined): string | null {
  const { data } = useQuery({
    queryKey: ["playerRatingBadge", userId],
    queryFn: () => loadPlayerRatingRecord(userId as string),
    enabled: !!userId,
    staleTime: 5 * 60_000,
  });
  return ratingLabel(data);
}

export function useTeamRatingBadgeLabel(teamName: string | null | undefined, sportName: string | null | undefined): string | null {
  const { data } = useQuery({
    queryKey: ["teamRatingBadge", teamName?.trim().toLowerCase(), sportName ?? null],
    queryFn: () => fetchTeamRatingRecord((teamName as string).trim(), sportName ?? null),
    enabled: !!teamName?.trim(),
    staleTime: 5 * 60_000,
  });
  return ratingLabel(data);
}

function Badge({ label, iconSize }: { label: string; iconSize: number }) {
  const d = Math.round(Math.min(44, Math.max(15, iconSize * 0.4)));
  return (
    <span
      title={`Rating ${label}`}
      className="font-sans-only pointer-events-none absolute z-[2] flex items-center justify-center rounded-full bg-ember font-extrabold leading-none text-[#111111]"
      style={{ right: -Math.round(d * 0.12), bottom: -Math.round(d * 0.06), width: d, height: d, fontSize: Math.max(7, d * 0.4) }}
    >
      {label}
    </span>
  );
}

export function PlayerRatingWrap({ userId, size, children, className }: { userId: string | null | undefined; size: number; children: ReactNode; className?: string }) {
  const label = usePlayerRatingBadgeLabel(userId);
  return (
    <span className={`relative inline-flex shrink-0 ${className ?? ""}`}>
      {children}
      {label ? <Badge label={label} iconSize={size} /> : null}
    </span>
  );
}

export function TeamRatingWrap({ teamName, sportName, size, children, className }: { teamName: string | null | undefined; sportName: string | null | undefined; size: number; children: ReactNode; className?: string }) {
  const label = useTeamRatingBadgeLabel(teamName, sportName);
  return (
    <span className={`relative inline-flex shrink-0 ${className ?? ""}`}>
      {children}
      {label ? <Badge label={label} iconSize={size} /> : null}
    </span>
  );
}
