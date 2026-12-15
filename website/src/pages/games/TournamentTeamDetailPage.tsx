import { useParams } from "react-router";
import { useGameDetail } from "@app/hooks/useGames";
import { useTournamentTeams } from "@app/hooks/useTournamentTeams";
import { soloAwareTeamName } from "@app/lib/api/tournamentMatches";
import Spinner from "@/components/ui/Spinner";
import PlainHeader from "@/components/ui/PlainHeader";
import GeneratedEntityVisual from "@/components/GeneratedEntityVisual";
import { MemberAvatar, TEAM_STATUS_META } from "@/components/games/TournamentTeamsSection";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

// Port of TournamentTeamDetailScreen: a team's roster, opened from the
// Tournament Hub's Teams row / tab for a team not filled by a squad.
export default function TournamentTeamDetailPage() {
  const { gameId = "", teamId = "" } = useParams();
  const navigate = useAppNavigate();
  const { data: game } = useGameDetail(gameId);
  const { data: teams, isLoading } = useTournamentTeams(gameId);
  const team = teams?.find((t) => t.id === teamId);
  const fallback = paths.tournamentMatches(gameId);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl lg:px-8 lg:pt-6">
        <PlainHeader wide title="Team Details" backFallback={fallback} />
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      </div>
    );
  }
  if (!team) {
    return (
      <div className="mx-auto max-w-5xl lg:px-8 lg:pt-6">
        <PlainHeader wide title="Team" backFallback={fallback} />
        <p className="px-6 py-16 text-center text-base font-semibold text-ink">Team not found</p>
      </div>
    );
  }

  const requiredSize = game?.players_per_team ?? 0;
  const joined = team.tournament_team_members.filter((m) => m.status === "JOINED");
  const badge = TEAM_STATUS_META[team.status];
  const displayName = soloAwareTeamName(
    team.name,
    team.tournament_team_members.map((m) => ({ status: m.status, full_name: m.profiles?.full_name ?? null }))
  );

  return (
    <div className="mx-auto max-w-5xl lg:px-8 lg:pt-6">
      <PlainHeader wide title="Team Details" backFallback={fallback} />
      <div className="w-full px-4 pb-10 pt-4 sm:px-6 lg:px-0 lg:pt-6">
        <div className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
          <div className="brand-banner flex items-center gap-3 px-4 py-4">
            <GeneratedEntityVisual id={team.id} name={team.name} kind="team" size={48} />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 font-display text-[22px] font-black leading-tight text-[#F4F3F0]">{displayName}</p>
              <p className="mt-0.5 text-xs text-white/75">
                {joined.length}/{requiredSize || "—"} players
              </p>
            </div>
            {badge && <span className="rounded-full bg-white/[0.18] px-3 py-1 text-xs font-bold text-[#F4F3F0]">{badge.label}</span>}
          </div>
          <div className="p-4">
            {joined.length > 0 ? (
              <div className="flex flex-wrap gap-2.5">
                {joined.map((m, i) => (
                  <MemberAvatar
                    key={m.id}
                    userId={m.user_id}
                    name={m.profiles?.full_name ?? m.manual_name ?? null}
                    avatar={m.profiles?.avatar ?? null}
                    isManual={!m.user_id}
                    colorIndex={i}
                    onPressAvatar={m.user_id ? () => navigate(paths.player(m.user_id as string)) : undefined}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-2 text-center text-sm text-muted">No players on this team yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
