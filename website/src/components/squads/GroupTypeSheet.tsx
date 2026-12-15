import { useEffect, useState } from "react";
import type { SquadGroupType } from "@app/lib/api/squads";
import Modal, { ClearApplyFooter } from "../ui/Modal";
import { Ionicon } from "../icons/Icon";

export const GROUP_TYPE_LABELS: Record<SquadGroupType, string> = {
  group: "Group",
  club: "Club",
  training_camp: "Training Camp",
  team: "Team",
};

const GROUP_TYPE_OPTIONS: SquadGroupType[] = ["team", "club"];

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
