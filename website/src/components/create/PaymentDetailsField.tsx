import { useEffect, useState } from "react";
import { colors } from "@app/constants/theme";
import { hasBankOrWalletDetails, ordinalDay, parseRefreshDay, type PaymentDetailsInput } from "@app/lib/api/paymentReceipts";
import { Ionicon } from "@/components/icons/Icon";
import FieldInput from "@/components/ui/FieldInput";
import Modal from "@/components/ui/Modal";
import { BrandButton } from "@/components/ui/Button";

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

// `perTeam`: tournaments and "as a Team" games, where each team pays the fee.
export function EntryFeeInput({ value, onChange, perTeam }: { value: string; onChange: (next: string) => void; perTeam?: boolean }) {
  return (
    <div>
      <div className="mb-[7px] flex items-center">
        <span className={capsLabel}>{perTeam ? "Team" : "Individual"} Entry Fee (Rs)</span>
        <span className="ml-[5px] text-[10.5px] text-muted">· Optional</span>
      </div>
      <FieldInput
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, ""))}
        inputMode="numeric"
        placeholder="e.g. 500"
        maxLength={7}
        aria-label={`${perTeam ? "Team" : "Individual"} entry fee in rupees`}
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
      <p className="mt-1 text-[11.5px] text-muted">Amount each {perTeam ? "team" : "player"} pays. Leave empty if free.</p>
    </div>
  );
}

export function EntryFeeField({ value, onChange, perTeam }: { value: PaymentDetailsInput; onChange: (next: PaymentDetailsInput) => void; perTeam?: boolean }) {
  return (
    <div className="mt-3.5">
      <EntryFeeInput value={value.entryFee} onChange={(entryFee) => onChange({ ...value, entryFee })} perTeam={perTeam} />
    </div>
  );
}

// Day-of-month picker (1–31) for the monthly receipt refresh.
export function RefreshDayPickerSheet({ open, value, onClose, onSelect, saving }: { open: boolean; value: number | null; onClose: () => void; onSelect: (day: number) => void; saving?: boolean }) {
  const [picked, setPicked] = useState<number | null>(value);
  useEffect(() => {
    if (open) setPicked(value);
    // Reset only when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Refresh Date"
      subtitle="All payment receipts are cleared on this date every month, and members upload a new one."
      maxWidth={420}
      footer={<BrandButton label="Save" disabled={picked === null} loading={saving} onClick={() => picked !== null && onSelect(picked)} />}
    >
      <div className="grid grid-cols-7 justify-items-center gap-2">
        {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
          const sel = picked === day;
          return (
            <button
              key={day}
              type="button"
              aria-pressed={sel}
              aria-label={`Day ${day}`}
              onClick={() => setPicked(day)}
              className={`flex h-10 w-10 items-center justify-center rounded-[11px] font-sans-only text-[13.5px] font-bold ${sel ? "bg-brand text-obsidian" : "border border-border bg-surface text-ink hover:border-primary/50"}`}
            >
              {day}
            </button>
          );
        })}
      </div>
      <p className="mt-3 pb-2 text-[11.5px] leading-4 text-muted">In months without that date (e.g. 31st), receipts refresh on the month's last day.</p>
    </Modal>
  );
}

// "Refresh payment receipts monthly" toggle: turning it on asks for the day.
export function MonthlyRefreshInput({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const day = parseRefreshDay(value);
  const [pickerOpen, setPickerOpen] = useState(false);
  return (
    <div>
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-primary-light">
          <Ionicon name="refresh" size={17} color={colors.primaryDark} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-bold text-ink">Refresh payment receipts monthly</p>
          <p className="mt-px text-[11.5px] text-muted">{day ? `Every month on the ${ordinalDay(day)}` : "Members upload a new receipt every month"}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={!!day}
          aria-label="Refresh payment receipts monthly"
          onClick={() => (day ? onChange("") : setPickerOpen(true))}
          className={`relative h-[26px] w-[46px] shrink-0 rounded-full transition ${day ? "bg-primary" : "bg-border"}`}
        >
          <span className={`absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition-all ${day ? "left-[23px]" : "left-[3px]"}`} />
        </button>
      </div>
      {day ? (
        <button type="button" onClick={() => setPickerOpen(true)} className="ml-[42px] mt-2 text-[12.5px] font-bold text-primary-dark hover:underline">
          Change date
        </button>
      ) : null}
      <RefreshDayPickerSheet
        open={pickerOpen}
        value={day}
        onClose={() => setPickerOpen(false)}
        onSelect={(d) => {
          onChange(String(d));
          setPickerOpen(false);
        }}
      />
    </div>
  );
}

export function PaymentDetailsInputs({
  value,
  onChange,
  showEntryFee,
  allowMonthlyRefresh,
  perTeamFee,
}: {
  value: PaymentDetailsInput;
  onChange: (next: PaymentDetailsInput) => void;
  showEntryFee?: boolean;
  perTeamFee?: boolean;
  // Training camps and clubs only.
  allowMonthlyRefresh?: boolean;
}) {
  const set = (key: keyof PaymentDetailsInput) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  return (
    <div>
      {showEntryFee && (
        <div className="mb-3.5">
          <EntryFeeInput value={value.entryFee} onChange={(entryFee) => onChange({ ...value, entryFee })} perTeam={perTeamFee} />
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

      {allowMonthlyRefresh && (
        <div className="mt-4 border-t border-border pt-3.5">
          <MonthlyRefreshInput value={value.refreshDay} onChange={(refreshDay) => onChange({ ...value, refreshDay })} />
        </div>
      )}
    </div>
  );
}

export default function PaymentDetailsField({ value, onChange, allowMonthlyRefresh }: { value: PaymentDetailsInput; onChange: (next: PaymentDetailsInput) => void; allowMonthlyRefresh?: boolean }) {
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
          <PaymentDetailsInputs value={value} onChange={onChange} allowMonthlyRefresh={allowMonthlyRefresh} />
          <p className="mt-2.5 text-[11.5px] leading-4 text-muted">
            Players will see these details on the details page and can upload a payment receipt for you to approve.
          </p>
        </div>
      )}
    </div>
  );
}
