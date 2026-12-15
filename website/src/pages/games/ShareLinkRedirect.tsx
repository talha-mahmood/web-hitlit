import { Navigate, useParams } from "react-router";
import { useGameDetail } from "@app/hooks/useGames";
import { useQuery } from "@tanstack/react-query";
import { playerCodeFromSlug, resolvePlayerIdByCode } from "@app/lib/playerShare/playerLinks";
import { EmptyNotice } from "./ShareLinkNotice";
import Spinner from "@/components/ui/Spinner";
import { paths } from "@/routes/paths";

// Share links (https://www.hitlit.pk/game|event|squad/<id>) open the app on a
// phone; in a browser they land here and forward to the matching page. A
// game goes where the app opens it: the Tournament Hub for a tournament or a
// team-based game, the game page otherwise.
export function GameShareRedirect() {
  const { id = "" } = useParams();
  const { data: game, isLoading } = useGameDetail(id);
  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }
  const toHub = !!game && (game.game_type === "TOURNAMENT" || game.number_of_teams != null);
  return <Navigate to={toHub ? paths.tournamentMatches(id) : paths.game(id)} replace />;
}

export function EventShareRedirect() {
  const { id = "" } = useParams();
  return <Navigate to={paths.event(id)} replace />;
}

export function SquadShareRedirect() {
  const { id = "" } = useParams();
  return <Navigate to={paths.squad(id)} replace />;
}

// /player/<name>-<PLAYERID>: only the ID after the last "-" identifies the
// player, so a link shared before a name change still opens.
export function PlayerShareRedirect() {
  const { slug = "" } = useParams();
  const code = playerCodeFromSlug(slug);
  const { data: userId, isLoading } = useQuery({
    queryKey: ["playerIdByCode", code],
    queryFn: () => resolvePlayerIdByCode(code as string),
    enabled: !!code,
  });
  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }
  if (!userId) return <EmptyNotice title="Player not found" body="This player profile link is no longer available." />;
  return <Navigate to={paths.player(userId)} replace />;
}

// A shared cricket match opens its Match Centre.
export function MatchShareRedirect() {
  const { id = "" } = useParams();
  return <Navigate to={paths.match("cricket", id)} replace />;
}
