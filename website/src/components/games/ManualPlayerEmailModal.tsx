import { useEffect, useState } from "react";
import { colors } from "@app/constants/theme";
import { useManualPlayerEmail, useSetManualPlayerEmail } from "@app/hooks/useManualPlayers";
import type { ManualMemberKind } from "@app/lib/api/manualPlayers";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { GMAIL_REQUIREMENT_HINT, isValidGmail, normalizeGmail } from "@app/lib/gmail";
import { Alert } from "@/lib/alert";
import { SectionLabel } from "../forms/FormControls";
import { Ionicon } from "../icons/Icon";
import { BrandButton } from "../ui/Button";
import FieldInput from "../ui/FieldInput";
import Modal from "../ui/Modal";
import Spinner from "../ui/Spinner";

// Port of ManualPlayerEmailModal: the host taps a manually added player and
// attaches their Gmail, so the player's matches and stats are on their own
// profile once they sign in with it.
export default function ManualPlayerEmailModal({
  open,
  onClose,
  kind,
  memberId,
  name,
  onRemove,
  removing,
}: {
  open: boolean;
  onClose: () => void;
  kind: ManualMemberKind;
  memberId: string | null;
  name: string;
  onRemove?: () => void;
  removing?: boolean;
}) {
  const { data: savedEmail, isLoading } = useManualPlayerEmail(kind, open ? memberId : null);
  const saveEmail = useSetManualPlayerEmail();
  const [email, setEmail] = useState("");
  useEffect(() => {
    if (open) setEmail(savedEmail ?? "");
  }, [open, savedEmail]);

  const trimmed = email.trim();
  const valid = isValidGmail(trimmed);
  const unchanged = !!savedEmail && normalizeGmail(trimmed) === savedEmail;
  const save = () => {
    if (!memberId || unchanged || saveEmail.isPending) return;
    if (!valid) return Alert.alert("Invalid Gmail", `Please enter ${GMAIL_REQUIREMENT_HINT}.`);
    saveEmail.mutate(
      { kind, memberId, email: normalizeGmail(trimmed) },
      {
        onSuccess: () => {
          onClose();
          Alert.alert("Gmail Saved", `When ${name} signs in with this Gmail, their profile and team stats will already be there.`);
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save the Gmail.")),
      }
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={name}
      subtitle="Added manually. Enter this player's Gmail so their matches and stats follow them when they sign in with it."
      footer={
        <>
          <BrandButton label={savedEmail ? "Update Gmail" : "Save Gmail"} disabled={!valid || unchanged} loading={saveEmail.isPending} onClick={save} />
          {onRemove && (
            <button type="button" onClick={onRemove} disabled={removing} className="mt-2 flex w-full justify-center py-2.5 text-sm font-semibold text-danger hover:underline">
              {removing ? <Spinner size={18} color={colors.danger} /> : "Remove Player"}
            </button>
          )}
        </>
      }
    >
      <form className="pb-2" onSubmit={(e) => (e.preventDefault(), save())}>
        <SectionLabel title="Player Gmail" required />
        {isLoading ? (
          <div className="flex justify-center py-3">
            <Spinner />
          </div>
        ) : (
          <FieldInput
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="e.g. player@gmail.com"
            maxLength={120}
            inputMode="email"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            aria-label="Player Gmail"
            left={<Ionicon name="mail-outline" size={17} color={colors.muted} style={{ marginRight: 8 }} />}
          />
        )}
        {trimmed.length > 0 && !valid && <p className="mt-1 text-xs text-danger">Enter a valid Gmail address (only @gmail.com).</p>}
      </form>
    </Modal>
  );
}
