import { useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useFollowingList } from "@app/hooks/usePlayerFollows";
import { Ionicon } from "@/components/icons/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { TeamRatingWrap } from "@/components/ui/RatingBadge";
import PlainHeader from "@/components/ui/PlainHeader";
import Spinner from "@/components/ui/Spinner";
import GeneratedEntityVisual from "@/components/GeneratedEntityVisual";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

type Tab = "players" | "teams" | "clubs";
const TABS: { key: Tab; label: string }[] = [
  { key: "players", label: "Players" },
  { key: "teams", label: "Teams" },
  { key: "clubs", label: "Clubs" },
];

function Row({ divider, onOpen, visual, title, subtitle }: { divider: boolean; onOpen: () => void; visual: React.ReactNode; title: string; subtitle: string }) {
  return (
    <button type="button" onClick={onOpen} className={`flex w-full items-center gap-[11px] bg-surface px-3.5 py-[11px] md:rounded-[18px] md:border md:border-border md:px-4 md:py-4 md:shadow-card text-left transition-colors hover:bg-gray-50 ${divider ? "border-t border-border" : ""}`}>
      {visual}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-bold text-ink md:text-[15px]">{title}</span>
        <span className="mt-px block truncate text-[11.5px] text-muted md:text-[12.5px]">{subtitle}</span>
      </span>
      <Ionicon name="chevron-forward" size={16} color={colors.muted} />
    </button>
  );
}

// Port of FollowingListScreen: every player, team and club a player follows,
// in three tabs. Same list styling as Friends.
export default function FollowingListPage() {
  const { userId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const name = searchParams.get("name");
  const navigate = useAppNavigate();
  const [tab, setTab] = useState<Tab>("players");
  const { data, isLoading } = useFollowingList(userId);

  const counts: Record<Tab, number> = { players: data?.players.length ?? 0, teams: data?.teams.length ?? 0, clubs: data?.clubs.length ?? 0 };
  const total = counts.players + counts.teams + counts.clubs;
  const squads = tab === "teams" ? data?.teams ?? [] : data?.clubs ?? [];

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <PlainHeader wide title="Following" subtitle={name ? `${name} · ${total} following` : `${total} following`} backFallback={paths.player(userId)} crumbs={[{ label: "Home", to: paths.home }]} />
      <div className="px-3.5 pb-16 pt-5 lg:px-0">
        <div className="mb-3.5 flex gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              aria-pressed={tab === t.key}
              className={`flex-1 rounded-full py-2.5 text-xs font-bold md:flex-none md:px-6 md:text-[13px] ${tab === t.key ? "font-sans-only bg-brand text-white" : "border border-border bg-surface text-ink-secondary hover:text-ink"}`}
            >
              {t.label} · {counts[t.key]}
            </button>
          ))}
        </div>
        {isLoading ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : counts[tab] === 0 ? (
          <div className="mt-12 flex flex-col items-center gap-3 text-center">
            <Ionicon name="heart-outline" size={48} color={colors.border} />
            <p className="text-[19px] font-black text-ink">Not following any {tab}</p>
            <p className="px-8 text-sm text-muted">Tap Follow on a {tab === "players" ? "player's profile" : tab === "teams" ? "team's page" : "club's page"} to see it here.</p>
          </div>
        ) : tab === "players" ? (
          <div className="overflow-hidden rounded-[18px] border border-border md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:rounded-none md:border-0 xl:grid-cols-3">
            {data!.players.map((p, i) => (
              <Row
                key={p.userId}
                divider={i > 0}
                onOpen={() => navigate(paths.player(p.userId))}
                visual={<Avatar url={p.avatar} name={p.fullName ?? "Player"} size={38} />}
                title={p.fullName ?? "Player"}
                subtitle={p.userCode ? `Player · ID ${p.userCode}` : "Player"}
              />
            ))}
          </div>
        ) : (
          <div className="overflow-hidden rounded-[18px] border border-border md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:rounded-none md:border-0 xl:grid-cols-3">
            {squads.map((s, i) => (
              <Row
                key={s.squadId}
                divider={i > 0}
                onOpen={() => navigate(paths.squad(s.squadId))}
                visual={
                  <TeamRatingWrap teamName={s.groupType === "team" ? s.name : null} sportName={s.sportName} size={38}>
                    <GeneratedEntityVisual id={s.squadId} name={s.name} sport={s.sportName} kind={s.groupType === "club" ? "squad" : "team"} imageUrl={s.iconUrl} size={38} className="shrink-0 overflow-hidden rounded-xl" />
                  </TeamRatingWrap>
                }
                title={s.name}
                subtitle={[s.groupType === "club" ? "Club" : "Team", s.sportName].filter(Boolean).join(" · ")}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
