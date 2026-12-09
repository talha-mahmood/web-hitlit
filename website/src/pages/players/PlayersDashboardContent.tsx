import { useMemo, useState } from "react";
import { colors } from "@app/constants/theme";
import { useSports } from "@app/hooks/useSports";
import { useTopPlayers } from "@app/hooks/usePlayers";
import type { TopPlayer } from "@app/lib/api/players";
import { computeRankingRating, getRatingTierInfo } from "@app/lib/playerRating";
import { Ionicon } from "@/components/icons/Icon";
import { Avatar } from "@/components/ui/Avatar";
import FieldInput from "@/components/ui/FieldInput";
import Spinner from "@/components/ui/Spinner";
import { SelectSportSheet } from "@/components/filters/FilterSheets";
import { useIncrementalList } from "@app/hooks/useIncrementalList";
import ListLoadingFooter from "@/components/ui/ListLoadingFooter";

const AVATAR_COLORS = ["#2F5BFF", "#C2370A", "#15803D", "#6D28D9", "#B45309", "#0369A1", "#BE185D"];

// Brandbook player row: avatar (or coloured initials), name, a short sub
// line and the condensed rating with its tier flame on the right.
function PlayerRow({ player, rank, onPress, divider }: { player: TopPlayer; rank: number; onPress: () => void; divider: boolean }) {
  const rating = computeRankingRating(player);
  const tier = getRatingTierInfo(rating);
  const name = player.fullName ?? "Player";
  const initials = (player.fullName ?? "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
  const avatarBg = AVATAR_COLORS[(player.fullName ?? "").length % 7];
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={`${name}, rank ${rank < 10 ? `0${rank}` : rank}`}
      className={`flex w-full items-center gap-[11px] bg-surface px-3.5 py-[11px] text-left transition-colors hover:bg-gray-50 md:gap-4 md:px-6 md:py-4 ${divider ? "border-t border-border" : ""}`}
    >
      {/* Desktop leaderboard: explicit rank column. */}
      <span aria-hidden className={`hidden w-9 shrink-0 font-display text-[22px] font-black italic md:block ${rank <= 3 ? "text-primary" : "text-muted"}`}>{rank < 10 ? `0${rank}` : rank}</span>
      {player.avatar ? (
        <Avatar url={player.avatar} name={name} size={38} />
      ) : (
        <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white" style={{ backgroundColor: avatarBg }}>
          {initials}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-bold text-ink md:text-[15.5px]">{name}</span>
        <span className="mt-px block truncate text-[11.5px] text-muted md:mt-0.5 md:text-[12.5px]">
          {player.gamesPlayedTotal} games · {tier.label} · {player.followerCount} follower{player.followerCount === 1 ? "" : "s"}
        </span>
      </span>
      <Ionicon name="flame" size={13} color={tier.color} />
      <span className="min-w-[30px] text-right font-display text-[21px] font-black italic text-ink md:min-w-[44px] md:text-[26px]">{rating}</span>
    </button>
  );
}

// Port of PlayersDashboardContent ("Top Players"): ranked by rating, then
// matches, then games; search by name or player ID keeps each player's real
// overall rank; sport filter sheet.
export default function PlayersDashboardContent({ onPressPlayer }: { onPressPlayer: (userId: string, sport?: { id: string; name: string }) => void }) {
  const [sportId, setSportId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sportSheetOpen, setSportSheetOpen] = useState(false);
  const { data: sports } = useSports();
  const { data: players, isLoading } = useTopPlayers(sportId ?? undefined);

  const selectedSport = useMemo(() => {
    const match = sportId ? (sports ?? []).find((s) => s.id === sportId) : undefined;
    return match ? { id: match.id, name: match.name } : undefined;
  }, [sportId, sports]);

  const ranked = useMemo(
    () =>
      [...(players ?? [])].sort(
        (a, b) => computeRankingRating(b) - computeRankingRating(a) || b.matchesPlayedTotal - a.matchesPlayedTotal || b.gamesPlayedTotal - a.gamesPlayedTotal
      ),
    [players]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const withRank = ranked.map((player, i) => ({ player, rank: i + 1 }));
    return q ? withRank.filter(({ player }) => (player.fullName ?? "").toLowerCase().includes(q) || (player.userCode ?? "").toLowerCase().includes(q)) : withRank;
  }, [ranked, search]);
  // Rows appear 10 at a time as the list is scrolled.
  const listPage = useIncrementalList(visible);

  return (
    <div className="mx-auto w-full px-3.5 pb-10 pt-1 lg:px-0">
      {/* Search with the sport filter on its right. */}
      <div className="mb-2.5 flex items-center gap-2.5 pt-3.5 lg:mb-4">
        <div className="min-w-0 flex-1 lg:w-[420px] lg:flex-none">
        <FieldInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search players by name or ID"
          type="search"
          aria-label="Search players"
          left={<span className="mr-2"><Ionicon name="search-outline" size={18} color={colors.muted} /></span>}
          right={
            search ? (
              <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
                <Ionicon name="close-circle" size={18} color={colors.muted} />
              </button>
            ) : undefined
          }
        />
        </div>
        <button
          type="button"
          onClick={() => setSportSheetOpen(true)}
          aria-label="Filter by sport"
          className="flex h-[34px] max-w-[140px] shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 shadow-card hover:bg-gray-50"
        >
          <Ionicon name="options-outline" size={14} color={colors.primaryDark} />
          <span className="truncate text-[12.5px] font-bold text-ink-secondary">{selectedSport?.name ?? "Sport"}</span>
        </button>
      </div>

      {visible.length === 0 ? (
        isLoading ? (
          <div className="mt-10 flex justify-center">
            <Spinner />
          </div>
        ) : (
          <div className="mt-16 flex flex-col items-center gap-3 text-center">
            <Ionicon name="trophy-outline" size={48} color={colors.border} />
            <p className="text-base font-semibold text-ink">{search.trim() ? "No players found" : "No players yet"}</p>
            <p className="px-8 text-sm text-muted">
              {search.trim() ? "Try a different name." : sportId ? "No one has played this sport yet — be the first!" : "Play a game to show up on the leaderboard."}
            </p>
          </div>
        )
      ) : (
        // Rows read as one grouped white card (brandbook).
        <div className="overflow-hidden rounded-[18px] border border-border md:rounded-[22px] md:shadow-card">
          {listPage.visible.map(({ player, rank }, i) => (
            <PlayerRow key={player.userId} player={player} rank={rank} divider={i > 0} onPress={() => onPressPlayer(player.userId, selectedSport)} />
          ))}
        </div>
      )}
      <ListLoadingFooter hasMore={listPage.hasMore} onLoadMore={listPage.loadMore} count={listPage.visible.length} />

      <SelectSportSheet
        open={sportSheetOpen}
        onClose={() => setSportSheetOpen(false)}
        sports={sports ?? []}
        selectedSportId={sportId ?? undefined}
        onApply={(id) => {
          setSportId(id ?? null);
          setSportSheetOpen(false);
        }}
      />
    </div>
  );
}
