import { useMemo, useState } from "react";
import { useConfirmCancelChallengeTo, useTeamChallenges } from "@app/hooks/useSquads";
import { useMyOwnedSquads } from "@app/hooks/useSquadTeamFill";
import type { SquadListItem } from "@app/lib/api/squads";
import { challengeFormatsForSport } from "@app/lib/teamChallengeFormats";
import { Alert } from "@/lib/alert";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";
import { TeamChallengeComposerModal, TeamManagerRequiredModal } from "./ChallengeModals";

// The Challenge button on team cards (Home and the Teams list): which teams
// can be challenged, pending challenges, and the pop-ups. Render `modals`
// once on the page. `enabled` is off where no card shows a Challenge button.
export function useChallengeFlow(userId: string | undefined, enabled = true) {
  const navigate = useAppNavigate();
  const { data: ownedSquads = [] } = useMyOwnedSquads(enabled ? userId : undefined);
  const managedTeams = useMemo(() => ownedSquads.filter((t) => t.group_type === "team" && challengeFormatsForSport(t.sports?.name).length > 0), [ownedSquads]);
  const managerIds = useMemo(() => managedTeams.map((t) => t.id).sort(), [managedTeams]);
  const { data: challenges = [] } = useTeamChallenges(managerIds);
  const confirmCancel = useConfirmCancelChallengeTo(managerIds, challenges);
  // Teams a team of mine already challenged and that haven't answered yet.
  const pendingIds = useMemo(
    () => new Set(challenges.filter((c) => c.status === "pending" && managerIds.includes(c.sender_squad_id)).map((c) => c.receiver_squad_id)),
    [challenges, managerIds]
  );
  // Challenges other teams sent mine that still need an answer.
  const incomingCount = useMemo(() => challenges.filter((c) => c.status === "pending" && managerIds.includes(c.receiver_squad_id)).length, [challenges, managerIds]);

  const [opponent, setOpponent] = useState<SquadListItem | null>(null);
  const [dialog, setDialog] = useState<"composer" | "needsTeam" | null>(null);
  const close = () => {
    setDialog(null);
    setOpponent(null);
  };

  /** The Challenge props of a team's card (none when it can't be challenged). */
  const cardProps = (team: SquadListItem) => {
    const canChallenge =
      enabled &&
      team.group_type === "team" &&
      challengeFormatsForSport(team.sports?.name).length > 0 &&
      team.squad_owner_id !== userId &&
      !managerIds.includes(team.id) &&
      !team.squad_members.some((m) => m.status === "ACTIVE" && m.user_id === userId);
    if (!canChallenge) return {};
    return {
      onChallenge: () => {
        setOpponent(team);
        setDialog(managedTeams.some((t) => t.sport_id === team.sport_id) ? "composer" : "needsTeam");
      },
      challengePending: pendingIds.has(team.id),
      onCancelChallenge: () => confirmCancel(team.id, team.name),
    };
  };

  const modals = (
    <>
      <TeamManagerRequiredModal
        open={dialog === "needsTeam"}
        onClose={close}
        onCreateTeam={() => {
          const sportId = opponent?.sport_id ?? undefined;
          close();
          navigate(paths.createSquadWith({ presetType: "team", lockType: true, presetSportId: sportId, lockSport: !!sportId }));
        }}
      />
      <TeamChallengeComposerModal
        open={dialog === "composer"}
        senderTeams={managedTeams}
        opponent={opponent}
        onClose={close}
        onSent={() => {
          close();
          Alert.alert("Challenge sent", "The other team’s managers have been notified.");
        }}
      />
    </>
  );
  return { cardProps, incomingCount, modals };
}
