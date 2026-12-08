import { useState } from "react";
import { colors } from "@app/constants/theme";
import { hasBankOrWalletDetails, type PaymentDetailsInput } from "@app/lib/api/paymentReceipts";
import { Ionicon } from "@/components/icons/Icon";
import FieldInput from "@/components/ui/FieldInput";

// Port of the app's PaymentDetailsField.tsx: the optional "Individual Entry
// Fee" and the collapsed "Add Payment Details" dropdown on the create pages
// (game, tournament, event, club, training camp), and the inputs reused by
// the host's edit sheet on a details page. Every field is optional.

const capsLabel = "text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted";

function SubLabel({ title, icon }: { title: string; icon: string }) {
  return (
    <div className="mb-[7px] flex items-center gap-1.5">
      <Ionicon name={icon} size={14} color={colors.primaryDark} />
      <span className={capsLabel}>{title}</span>
    </div>
  );
}

const inputCls = "!py-2.5 text-[14px]";

export function EntryFeeInput({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <div>
      <div className="mb-[7px] flex items-center">
        <span className={capsLabel}>Individual Entry Fee (Rs)</span>
        <span className="ml-[5px] text-[10.5px] text-muted">· Optional</span>
      </div>
      <FieldInput
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, ""))}
        inputMode="numeric"
        placeholder="e.g. 500"
        maxLength={7}
        aria-label="Individual entry fee in rupees"
        className={inputCls}
        left={<span className="mr-2 text-muted">Rs</span>}
        right={
          value.length > 0 ? (
            <button type="button" onClick={() => onChange("")} aria-label="Clear entry fee">
              <Ionicon name="close" size={18} color={colors.muted} />
            </button>
          ) : undefined
        }
      />
      <p className="mt-1 text-[11.5px] text-muted">Amount each player pays. Leave empty if free.</p>
    </div>
  );
}

export function EntryFeeField({ value, onChange }: { value: PaymentDetailsInput; onChange: (next: PaymentDetailsInput) => void }) {
  return (
    <div className="mt-3.5">
      <EntryFeeInput value={value.entryFee} onChange={(entryFee) => onChange({ ...value, entryFee })} />
    </div>
  );
}

export function PaymentDetailsInputs({
  value,
  onChange,
  showEntryFee,
}: {
  value: PaymentDetailsInput;
  onChange: (next: PaymentDetailsInput) => void;
  showEntryFee?: boolean;
}) {
  const set = (key: keyof PaymentDetailsInput) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  return (
    <div>
      {showEntryFee && (
        <div className="mb-3.5">
          <EntryFeeInput value={value.entryFee} onChange={(entryFee) => onChange({ ...value, entryFee })} />
        </div>
      )}
      <SubLabel title="Bank Account" icon="business-outline" />
      <div className="flex flex-col gap-2">
        <FieldInput className={inputCls} value={value.bankName} onChange={set("bankName")} placeholder="Bank name (e.g. Meezan Bank)" maxLength={60} aria-label="Bank name" />
        <FieldInput className={inputCls} value={value.accountTitle} onChange={set("accountTitle")} placeholder="Account title" maxLength={60} aria-label="Bank account title" />
        <FieldInput
          className={`${inputCls} uppercase placeholder:normal-case`}
          value={value.accountNumber}
          onChange={set("accountNumber")}
          placeholder="Account number / IBAN"
          autoCorrect="off"
          maxLength={40}
          aria-label="Account number or IBAN"
        />
      </div>

      <div className="h-3.5" />
      <SubLabel title="Digital Wallet" icon="phone-portrait-outline" />
      <div className="flex flex-col gap-2">
        <FieldInput className={inputCls} value={value.walletName} onChange={set("walletName")} placeholder="Wallet (e.g. JazzCash, Easypaisa)" maxLength={40} aria-label="Wallet name" />
        <FieldInput className={inputCls} value={value.walletAccountTitle} onChange={set("walletAccountTitle")} placeholder="Account title" maxLength={60} aria-label="Wallet account title" />
        <FieldInput className={inputCls} value={value.walletNumber} onChange={set("walletNumber")} placeholder="Wallet number" inputMode="tel" maxLength={30} aria-label="Wallet number" />
      </div>
    </div>
  );
}

export default function PaymentDetailsField({ value, onChange }: { value: PaymentDetailsInput; onChange: (next: PaymentDetailsInput) => void }) {
  const [open, setOpen] = useState(() => hasBankOrWalletDetails(value));
  const filled = hasBankOrWalletDetails(value);

  return (
    <div className="mt-3.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`flex min-h-[54px] w-full items-center gap-2.5 rounded-[13px] border bg-surface px-3 text-left transition hover:border-primary/60 ${open ? "border-primary" : "border-border"}`}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-primary-light">
          <Ionicon name="card-outline" size={17} color={colors.primaryDark} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-bold text-ink">Add Payment Details</span>
          <span className="mt-px block truncate text-[11.5px] text-muted">
            {filled ? "Added · bank account / digital wallet" : "Optional · bank account or digital wallet"}
          </span>
        </span>
        <Ionicon name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
      </button>

      {open && (
        <div className="mt-2 rounded-[18px] border border-border bg-surface p-3.5 shadow-card">
          <PaymentDetailsInputs value={value} onChange={onChange} />
          <p className="mt-2.5 text-[11.5px] leading-4 text-muted">
            Players will see these details on the details page and can upload a payment receipt for you to approve.
          </p>
        </div>
      )}
    </div>
  );
}
