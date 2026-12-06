import { useEffect, useState, type MouseEvent } from "react";
import type { SquadGroupType, SquadListItem } from "@app/lib/api/squads";
import Modal, { ClearApplyFooter } from "../ui/Modal";
import { Ionicon } from "../icons/Icon";
import { BrandGameTile, BrandPill } from "../home/BrandVisuals";

export const GROUP_TYPE_LABELS: Record<SquadGroupType, string> = {
  group: "Group",
  club: "Club",
  training_camp: "Training Camp",
  team: "Team",
};

const GROUP_TYPE_OPTIONS: SquadGroupType[] = ["team", "club"];

// Port of SquadsListScreen's SquadCard (brandbook list card): sport tile ·
// condensed name · type / sport / members line · status pill (Join /
// Requested open the join sheet; Joined / Full / gender-only are inert).
export default function SquadCard({
  squad,
  onPress,
  onJoinPress,
  currentUserId,
  myGender,
  index = 0,
}: {
  squad: SquadListItem;
  onPress: () => void;
  onJoinPress: () => void;
  currentUserId?: string;
  myGender?: string | null;
  index?: number;
}) {
  const active = squad.squad_members.filter((m) => m.status === "ACTIVE");
  const isFull = !!squad.max_players && active.length >= squad.max_players;
  const isClosedToJoins = isFull || squad.join_requests_blocked;
  const isMySquad = squad.squad_owner_id === currentUserId;
  const hasJoined = squad.squad_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE");
  const hasRequested = squad.squad_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  const isGenderRestricted = squad.gender !== "mixed" && (!myGender || myGender !== squad.gender) && !hasJoined && !hasRequested;
  const sportName = squad.sports?.name ?? "";
  const typeLabel = squad.group_type === "team" ? "Team" : squad.group_type === "club" ? "Club" : squad.group_type === "training_camp" ? "Training Camp" : "Squad";

  const stop = (fn: () => void) => (e: MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onPress}
      onKeyDown={(e) => e.key === "Enter" && onPress()}
      className="lift flex animate-fadeUp cursor-pointer items-center gap-3 rounded-[18px] border border-border bg-surface p-3 shadow-card"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      <BrandGameTile id={squad.id} sport={sportName} imageUrl={squad.icon_url} size={60} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px] font-black text-ink">{squad.name}</p>
        <p className="mt-0.5 truncate text-[11.5px] text-muted">
          {typeLabel}
          {squad.sports ? ` · ${squad.sports.name}` : ""} · {active.length}
          {squad.max_players ? `/${squad.max_players}` : ""}
        </p>
        <div className="mt-2 flex">
          {isClosedToJoins && !hasJoined ? (
            <BrandPill label="Full" kind="mute" />
          ) : !isMySquad && isGenderRestricted ? (
            <BrandPill label={squad.gender === "male" ? "Male Only" : "Female Only"} kind="mute" />
          ) : hasJoined || isMySquad ? (
            <BrandPill label="Joined" kind="soft" />
          ) : (
            <button type="button" onClick={stop(onJoinPress)} className="transition active:scale-95">
              <BrandPill label={hasRequested ? "Requested" : "Join"} kind={hasRequested ? "mute" : "soft"} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Port of SelectGroupTypeModal: Team / Club multi-select, picks stay
// local until Apply.
export function SelectGroupTypeSheet({ open, onClose, value, onApply }: { open: boolean; onClose: () => void; value: SquadGroupType[]; onApply: (types: SquadGroupType[]) => void }) {
  const [draft, setDraft] = useState<SquadGroupType[]>(value);
  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);
  const toggle = (t: SquadGroupType) => setDraft((prev) => (prev.includes(t) ? prev.filter((v) => v !== t) : [...prev, t]));

  return (
    <Modal open={open} onClose={onClose} title="Filter by Squad Type" subtitle="Pick any number of squad types" footer={<ClearApplyFooter onClear={() => onApply([])} onApply={() => onApply(draft)} />}>
      <div className="mb-5 flex flex-wrap gap-2">
        {GROUP_TYPE_OPTIONS.map((t) => {
          const selected = draft.includes(t);
          return (
            <button
              key={t}
              type="button"
              aria-pressed={selected}
              onClick={() => toggle(t)}
              className={`flex items-center gap-1.5 rounded-full border-[1.5px] px-3.5 py-[9px] text-[13.5px] ${selected ? "border-primary bg-brand font-bold text-obsidian" : "border-border bg-surface font-medium text-ink hover:border-primary/40"}`}
            >
              {selected && <Ionicon name="checkmark" size={13} color="#0B0B14" />}
              {GROUP_TYPE_LABELS[t]}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
