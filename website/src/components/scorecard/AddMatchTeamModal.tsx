import { useEffect, useMemo, useState } from "react";
import { colors } from "@app/constants/theme";
import { useMyOwnedSquads } from "@app/hooks/useSquadTeamFill";
import type { SquadListItem } from "@app/lib/api/squads";
import { useAuthStore } from "@app/store/authStore";
import { squadMatchesSport, type MatchSport } from "@/lib/matchSport";
import { Ionicon } from "../icons/Icon";
import { Avatar } from "../ui/Avatar";
import { BrandButton } from "../ui/Button";
import Modal from "../ui/Modal";
import { PlayerRatingWrap } from "../ui/RatingBadge";
import Spinner from "../ui/Spinner";

export type AddedMatchTeam = {
  squadId: string;
  name: string;
  players: { userId: string; name: string }[];
};

// Port of AddMatchTeamModal: pick one of your own teams of this sport, then
// its lineup. The match's team takes that team's name, so the match shows up
// in that team's Matches and Statistics.
//   requiredSize set   → pick exactly that many players (doubles = 2)
//   requiredSize unset → every member starts selected; untick who isn't playing
export function AddTeamButton({ onPress, label = "Add Team" }: { onPress: () => void; label?: string }) {
  return (
    <button type="button" onClick={onPress} className="press mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-brand py-3 text-xs font-bold text-white">
      <Ionicon name="people-outline" size={15} color="white" />
      {label}
    </button>
  );
}

export function AddPlayerManuallyButton({ onPress }: { onPress: () => void }) {
  return (
    <button type="button" onClick={onPress} className="flex w-full items-center justify-center gap-1.5 rounded-full border-[1.5px] border-primary py-3 text-xs font-bold text-primary hover:bg-primary-light">
      <Ionicon name="person-add-outline" size={15} color={colors.primary} />
      Add Player Manually
    </button>
  );
}

export function AddedTeamChip({ name, onRemove }: { name: string; onRemove: () => void }) {
  return (
    <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-primary-light px-3 py-2.5">
      <Ionicon name="shield-checkmark" size={16} color={colors.primaryDark} />
      <p className="min-w-0 flex-1 truncate text-xs font-semibold text-primary-dark">Team added: {name}</p>
      <button type="button" onClick={onRemove} aria-label="Remove team" className="text-xs font-bold text-danger hover:underline">
        Remove
      </button>
    </div>
  );
}

export default function AddMatchTeamModal({
  open,
  onClose,
  sport,
  requiredSize,
  excludedUserIds = [],
  excludedSquadId,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  // Unset: teams of any sport are listed.
  sport?: MatchSport;
  requiredSize?: number;
  // Players already on the other side of this match.
  excludedUserIds?: string[];
  // The team already added to the other side.
  excludedSquadId?: string | null;
  onAdd: (team: AddedMatchTeam) => void;
}) {
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: ownedSquads, isLoading } = useMyOwnedSquads(userId);
  const [selected, setSelected] = useState<SquadListItem | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setSelected(null);
    setPicked(new Set());
  }, [open]);

  const excluded = useMemo(() => new Set(excludedUserIds), [excludedUserIds]);
  const teams = (ownedSquads ?? []).filter((s) => s.group_type === "team" && squadMatchesSport(s, sport) && s.id !== excludedSquadId);
  const membersOf = (s: SquadListItem) => s.squad_members.filter((m) => m.status === "ACTIVE" && !excluded.has(m.user_id));

  const selectTeam = (s: SquadListItem) => {
    setSelected(s);
    setPicked(requiredSize ? new Set() : new Set(membersOf(s).map((m) => m.user_id)));
  };
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (!requiredSize || next.size < requiredSize) next.add(id);
      return next;
    });

  const members = selected ? membersOf(selected) : [];
  const canConfirm = requiredSize ? picked.size === requiredSize : picked.size > 0;
  const confirm = () => {
    if (!selected || !canConfirm) return;
    onAdd({
      squadId: selected.id,
      name: selected.name,
      players: members.filter((m) => picked.has(m.user_id)).map((m) => ({ userId: m.user_id, name: m.profiles?.full_name?.trim() || "Player" })),
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2.5">
          {selected && (
            <button type="button" onClick={() => setSelected(null)} aria-label="Back to teams" className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-surface-raised">
              <Ionicon name="arrow-back" size={18} color={colors.ink} />
            </button>
          )}
          <span className="truncate">{selected ? (requiredSize ? "Select Your Lineup" : "Confirm Your Team") : "Add Team"}</span>
        </span>
      }
      subtitle={
        selected
          ? requiredSize
            ? `${selected.name}: select exactly ${requiredSize} player${requiredSize === 1 ? "" : "s"} (${picked.size}/${requiredSize})`
            : `${selected.name}: ${picked.size} player${picked.size === 1 ? "" : "s"} selected`
          : "Select one of your teams"
      }
      footer={selected ? <BrandButton label="Confirm Team" disabled={!canConfirm} onClick={confirm} /> : undefined}
    >
      {!selected ? (
        isLoading ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : teams.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-border p-6">
            <Ionicon name="people-outline" size={28} color={colors.border} />
            <p className="mt-2 text-center text-sm text-muted">You don't have a team for this sport yet. Create one from Community → Teams.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2 pb-2">
            {teams.map((s) => {
              const count = membersOf(s).length;
              const need = requiredSize ?? 1;
              const enough = count >= need;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={!enough}
                  onClick={() => selectTeam(s)}
                  className={`flex items-center gap-2.5 rounded-xl border border-border px-3 py-2.5 text-left ${enough ? "hover:border-primary/50" : "cursor-not-allowed opacity-50"}`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-light text-xs font-bold text-primary">{s.name.charAt(0).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{s.name}</span>
                    <span className="mt-0.5 block text-xs text-muted">{enough ? `${count} player${count === 1 ? "" : "s"}` : `Needs ${need} available player${need === 1 ? "" : "s"}`}</span>
                  </span>
                  <Ionicon name="chevron-forward" size={18} color={colors.muted} />
                </button>
              );
            })}
          </div>
        )
      ) : (
        <div className="flex flex-col gap-2 pb-2">
          {members.map((m) => {
            const on = picked.has(m.user_id);
            const name = m.profiles?.full_name ?? "Member";
            return (
              <button key={m.id} type="button" aria-pressed={on} onClick={() => toggle(m.user_id)} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left ${on ? "border-primary" : "border-border hover:border-primary/40"}`}>
                <PlayerRatingWrap userId={m.user_id} size={36}>
                  <Avatar url={m.profiles?.avatar} name={name} size={36} />
                </PlayerRatingWrap>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{name}</span>
                <Ionicon name={on ? "checkmark-circle" : "ellipse-outline"} size={22} color={on ? colors.primary : colors.border} />
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
