import { useState } from "react";
import { colors } from "@app/constants/theme";
import { recordManualPlayerIdentity } from "@app/lib/api/manualPlayers";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { MAX_PLAYERS_PER_TEAM_CRICKET_FOOTBALL } from "@app/lib/gameFormHelpers";
import { entryCollides, type NamedEntry } from "@app/lib/matchNameValidation";
import { Alert } from "@/lib/alert";
import type { MatchSport } from "@/lib/matchSport";
import { AddManualMemberModal, type ManualPlayerInput } from "../games/GameModals";
import { Ionicon } from "../icons/Icon";
import AddMatchTeamModal, { AddedTeamChip, AddPlayerManuallyButton, AddTeamButton } from "./AddMatchTeamModal";

// One side's roster on the cricket and football New Match forms: Add Player
// Manually (name, or Gmail + name so the stats follow the player), Add Team
// (the side takes that team's name), and the players as removable chips.
export default function MatchRosterField({
  sport,
  players,
  onPlayersChange,
  otherTeamPlayers,
  locked,
  addedTeamName,
  onTeamChange,
}: {
  sport: MatchSport;
  players: NamedEntry[];
  onPlayersChange: (p: NamedEntry[]) => void;
  otherTeamPlayers: NamedEntry[];
  locked?: boolean;
  addedTeamName: string | null;
  /** A team was added to this side (its name) or removed again (null). */
  onTeamChange: (teamName: string | null) => void;
}) {
  const [modal, setModal] = useState<"manual" | "team" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const addManualPlayers = (entries: ManualPlayerInput[]) => {
    const next = [...players];
    const skipped: string[] = [];
    for (const e of entries) {
      if (entryCollides({ name: e.name, sourceId: null }, [...next, ...otherTeamPlayers])) {
        skipped.push(e.name);
        continue;
      }
      next.push({ name: e.name, sourceId: null });
      if (e.email)
        recordManualPlayerIdentity(e.name, e.email).catch((err) => Alert.alert("Gmail Not Saved", `${e.name} was added, but their Gmail couldn't be saved. ${getFriendlyErrorMessage(err, "")}`.trim()));
    }
    onPlayersChange(next);
    setModal(null);
    setError(skipped.length > 0 ? `Already in the match: ${skipped.join(", ")}` : null);
  };

  return (
    <>
      {!locked && <AddPlayerManuallyButton onPress={() => setModal("manual")} />}
      {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
      {!locked &&
        (addedTeamName ? (
          <AddedTeamChip
            name={addedTeamName}
            onRemove={() => {
              onTeamChange(null);
              onPlayersChange([]);
            }}
          />
        ) : (
          <AddTeamButton onPress={() => setModal("team")} />
        ))}
      {players.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {players.map((p, i) => (
            <span key={`${p.name}-${i}`} className="flex items-center gap-1.5 rounded-full bg-primary-light py-1.5 pl-3 pr-2 text-sm font-medium text-primary">
              {p.name}
              {!locked && (
                <button type="button" aria-label={`Remove ${p.name}`} onClick={() => onPlayersChange(players.filter((_, idx) => idx !== i))}>
                  <Ionicon name="close-circle" size={16} color={colors.primary} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      <AddManualMemberModal
        open={modal === "manual"}
        onClose={() => setModal(null)}
        submitting={false}
        maxPlayers={Math.max(1, MAX_PLAYERS_PER_TEAM_CRICKET_FOOTBALL - players.length)}
        onSubmit={addManualPlayers}
      />
      <AddMatchTeamModal
        sport={sport}
        open={modal === "team"}
        onClose={() => setModal(null)}
        excludedUserIds={otherTeamPlayers.map((p) => p.sourceId).filter((id): id is string => !!id)}
        onAdd={(team) => {
          onTeamChange(team.name);
          onPlayersChange(team.players.map((p) => ({ name: p.name, sourceId: p.userId })));
        }}
      />
    </>
  );
}
