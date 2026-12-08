import { useEffect, useState } from "react";
import { colors } from "@app/constants/theme";
import { MCIcon } from "@/components/icons/Icon";
import { BrandButton } from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";

export const DESCRIPTION_MAX_LENGTH = 500;

// Port of the app's EditDescriptionModal — the host-only "Description" sheet
// on a Game/Tournament, Event or Team/Club/Training Camp page (the create
// forms don't collect one, so like "Select Time" the host fills it in
// afterwards). Same sheet shape as Select Time. Saving an empty box clears it.
export default function EditDescriptionModal({
  open,
  onClose,
  initialDescription,
  description = "Add any additional details (meeting point, rules, prizes, etc.).",
  submitting = false,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  initialDescription: string;
  description?: string;
  submitting?: boolean;
  onConfirm: (description: string) => void;
}) {
  const [text, setText] = useState(initialDescription);

  useEffect(() => {
    if (open) setText(initialDescription);
    // Only reset when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-card bg-primary-light">
            <MCIcon name="text-box-edit-outline" size={22} color={colors.primaryDark} />
          </span>
          Description
        </span>
      }
      subtitle={description}
      footer={
        <div className="flex gap-3">
          <BrandButton kind="out" label="Cancel" onClick={onClose} className="flex-1" />
          <BrandButton label={submitting ? "Saving…" : "Save"} disabled={submitting} onClick={() => onConfirm(text.trim())} className="flex-1" />
        </div>
      }
    >
      <div className="relative pb-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, DESCRIPTION_MAX_LENGTH))}
          placeholder="Meeting point, rules, prizes, what to bring…"
          maxLength={DESCRIPTION_MAX_LENGTH}
          autoFocus
          aria-label="Description"
          className="block h-[120px] w-full resize-none rounded-2xl border-[1.5px] border-border bg-surface px-4 pb-5 pt-3 text-ink outline-none placeholder:text-muted focus:border-primary focus:bg-primary-light"
        />
        <span className="absolute bottom-4 right-3 text-xs text-muted">
          {text.length}/{DESCRIPTION_MAX_LENGTH}
        </span>
      </div>
    </Modal>
  );
}
