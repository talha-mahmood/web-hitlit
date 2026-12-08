import { useEffect, useState } from "react";
import { colors } from "@app/constants/theme";
import { useFriendsList } from "@app/hooks/useFriends";
import { useAuthStore } from "@app/store/authStore";
import { Ionicon } from "../icons/Icon";
import { Avatar } from "../ui/Avatar";
import Modal from "../ui/Modal";
import Spinner from "../ui/Spinner";

// Port of AddPlayersFromFriendsModal ("Add Friends" on a scorecard's
// new-match screen): the friends twin of AddPlayersFromGroupModal — same
// sheet, rows, selection rules and onAdd shape, so a picked friend is treated
// exactly like a player picked from a team (account id + display name).
export default function AddPlayersFromFriendsModal({
  open,
  onClose,
  onAdd,
  excludedUserIds,
  maxSelect = Infinity,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (picked: { userId: string; name: string }[]) => void;
  excludedUserIds: string[];
  maxSelect?: number;
}) {
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: friends, isLoading } = useFriendsList(open ? userId : undefined);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) setSelectedIds(new Set());
  }, [open]);

  const excluded = new Set(excludedUserIds);
  const list = (friends ?? []).filter((f) => !!f.fullName?.trim());

  const toggle = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < maxSelect) next.add(id);
      return next;
    });

  const handleAdd = () => {
    const picked = list.filter((f) => selectedIds.has(f.userId)).map((f) => ({ userId: f.userId, name: f.fullName!.trim() }));
    if (picked.length === 0) return;
    onAdd(picked);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Friends"
      footer={
        !isLoading && list.length > 0 ? (
          <button
            type="button"
            onClick={handleAdd}
            disabled={selectedIds.size === 0}
            className={`w-full rounded-xl py-4 text-base font-semibold ${selectedIds.size > 0 ? "press bg-brand text-white shadow-cta" : "cursor-not-allowed bg-gray-200 text-muted"}`}
          >
            {selectedIds.size > 0 ? `Add ${selectedIds.size} Friend${selectedIds.size === 1 ? "" : "s"}` : "Add Friends"}
          </button>
        ) : undefined
      }
    >
      {isLoading ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : list.length === 0 ? (
        <p className="mb-2 mt-1 text-sm text-muted">You don't have any friends yet — add friends from a player's profile to add them here.</p>
      ) : (
        <>
          <p className="mb-2 text-xs font-semibold text-muted">
            {maxSelect === Infinity ? `Select friends to add (${selectedIds.size} selected)` : `Select up to ${maxSelect} (${selectedIds.size}/${maxSelect} selected)`}
          </p>
          <div className="flex flex-col gap-2">
            {list.map((f) => {
              const name = f.fullName!.trim();
              const alreadyAdded = excluded.has(f.userId);
              const selected = selectedIds.has(f.userId);
              return (
                <button
                  key={f.userId}
                  type="button"
                  disabled={alreadyAdded}
                  aria-pressed={selected}
                  onClick={() => !alreadyAdded && toggle(f.userId)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${selected ? "border-primary" : "border-border hover:border-primary/40"} ${alreadyAdded ? "opacity-50" : ""}`}
                >
                  <Avatar url={f.avatar} name={name} size={36} />
                  <span className="flex-1 truncate text-sm font-medium text-ink">{name}</span>
                  {alreadyAdded ? (
                    <span className="text-xs text-muted">Added</span>
                  ) : (
                    <Ionicon name={selected ? "checkmark-circle" : "ellipse-outline"} size={22} color={selected ? colors.primary : colors.border} />
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </Modal>
  );
}
