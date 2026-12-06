import { useState } from "react";
import { colors } from "@app/constants/theme";
import { Ionicon } from "@/components/icons/Icon";
import Modal from "@/components/ui/Modal";
import { BrandButton } from "@/components/ui/Button";

// Port of AddFriendNoteModal: the same one-off "send a request" sheet shape
// as Request to Join, with an optional note for the recipient.
export default function AddFriendNoteModal({
  open,
  onClose,
  onSubmit,
  submitting,
  recipientName,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (note: string) => void;
  submitting: boolean;
  recipientName?: string;
}) {
  const [note, setNote] = useState("");
  return (
    <Modal open={open} onClose={onClose}>
      <div className="relative pt-4">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-0 top-3 flex h-8 w-8 items-center justify-center rounded-[10px] bg-gray-100 hover:bg-gray-200">
          <Ionicon name="close" size={16} color={colors.ink} />
        </button>
        <div className="flex items-start">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-light">
            <Ionicon name="person-add" size={24} color={colors.primaryDark} />
          </span>
          <div className="ml-3.5 mr-8 flex-1">
            <h2 className="pt-0.5 font-display text-[25px] font-black uppercase italic leading-[27px] text-ink">Add Friend</h2>
            <p className="mt-1 text-[13.5px] leading-[19px] text-muted">{recipientName ? `Send ${recipientName} a friend request.` : "Send a friend request."}</p>
          </div>
        </div>

        <p className="mb-2 mt-5 text-[13px] font-bold text-ink">Add a note (optional)</p>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Say hi, or let them know how you know each other..."
          aria-label="Note"
          maxLength={200}
          rows={3}
          className="block max-h-[140px] min-h-[80px] w-full resize-none rounded-2xl border border-border bg-transparent px-4 py-3 text-ink outline-none placeholder:text-muted focus:border-primary"
        />

        <BrandButton label="Send Request" icon="send" loading={submitting} onClick={() => onSubmit(note.trim())} className="mt-6 !h-[54px]" />
      </div>
    </Modal>
  );
}
