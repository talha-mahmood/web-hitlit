import { useQuery } from "@tanstack/react-query";
import { colors } from "@app/constants/theme";
import type { SquadDetail } from "@app/lib/api/squads";
import { computeRankingRating, formatRating, getRatingTierInfo } from "@app/lib/playerRating";
import { fetchTeamRatingRecord } from "@app/lib/ratingLoaders";
import { Ionicon, MCIcon } from "@/components/icons/Icon";

// Port of SquadTeamRatingCard: the team's rating, worked out like a player's
// and sharing its record with the rating badge on the team's icon.
export default function SquadTeamRatingCard({ squad }: { squad: SquadDetail }) {
  const { data, isLoading } = useQuery({
    queryKey: ["teamRatingBadge", squad.name.trim().toLowerCase(), squad.sports?.name ?? null],
    queryFn: () => fetchTeamRatingRecord(squad.name.trim(), squad.sports?.name ?? null),
    staleTime: 5 * 60_000,
  });
  if (isLoading) return null;
  const rating = computeRankingRating({ matchesWonTotal: data?.won ?? 0, matchesPlayedTotal: data?.played ?? 0 });
  const tier = getRatingTierInfo(rating);
  return (
    <div className="relative mt-3 rounded-[18px] border border-border bg-surface p-4 shadow-card">
      <span className="absolute right-3.5 top-4 rounded-[10px] px-3 py-1.5 font-display text-[13px] font-extrabold uppercase italic tracking-[0.05em]" style={{ backgroundColor: tier.bg, color: tier.color }}>
        {tier.label}
      </span>
      <p className="mb-2 text-xs font-bold tracking-wide text-muted">Team Rating</p>
      <div className="mb-2 flex items-center gap-2.5">
        <span className="relative flex h-[52px] w-[52px] items-center justify-center">
          <MCIcon name="hexagon" size={52} color={tier.bg} className="absolute" />
          <Ionicon name="trophy" size={22} color={tier.color} style={{ position: "relative" }} />
        </span>
        <span className="text-[25px] font-extrabold leading-[29px] text-ink">{formatRating(rating)}</span>
        <Ionicon name="star" size={16} color="#FACC15" style={{ marginTop: -13 }} />
      </div>
      <p className="mb-2 flex items-center gap-1 text-xs text-muted">
        {tier.nextLabel ? `${formatRating(tier.remaining)} ${tier.remaining === 10 ? "point" : "points"} to ${tier.nextLabel}` : "Top tier"}
        <Ionicon name="information-circle-outline" size={13} color={colors.muted} />
      </p>
      <div className="h-2 rounded bg-surface-raised">
        <div className="h-2 rounded" style={{ width: `${tier.progress * 100}%`, backgroundColor: tier.color }} />
      </div>
    </div>
  );
}
