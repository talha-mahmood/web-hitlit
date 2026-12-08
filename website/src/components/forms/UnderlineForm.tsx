import type { ReactNode } from "react";
import { colors } from "@app/constants/theme";
import { Ionicon, MCIcon } from "@/components/icons/Icon";

// The app's compact single-screen create forms (Create Team/Club/Training
// Camp, Host Event). Same boxed-form kit as Create Game / Create Tournament
// (the app's BrandLabel + BrandInputBox): small muted caps labels over 46px
// rounded input boxes. The names are kept from the old underlined style.

export function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <p className="mb-[7px] text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">
      {label}
      {required && <span className="text-primary-dark"> *</span>}
    </p>
  );
}

export function UnderlineRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[46px] items-center rounded-[13px] border border-border bg-surface px-[13px] transition-colors focus-within:border-2 focus-within:border-primary focus-within:px-3">
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export const underlineInputCls = "w-full bg-transparent p-0 text-base font-semibold text-ink outline-none placeholder:font-normal placeholder:text-muted";

// A tappable underlined value (e.g. "Tap to set location").
export function TapField({ value, placeholder, onClick }: { value: string | null; placeholder: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`block w-full truncate text-left text-base ${value ? "font-semibold text-ink" : "text-muted"}`}>
      {value ?? placeholder}
    </button>
  );
}

export function CompactChip({ icon, mci, label, selected, onClick }: { icon: string; mci?: boolean; label: string; selected: boolean; onClick: () => void }) {
  const tone = selected ? colors.primaryDark : colors.muted;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex shrink-0 items-center gap-1.5 rounded-xl border-[1.5px] px-3.5 py-2.5 text-sm font-semibold transition ${selected ? "border-primary bg-primary-light text-primary-dark" : "border-border bg-surface text-ink hover:border-primary/40"}`}
    >
      {mci ? <MCIcon name={icon} size={14} color={tone} /> : <Ionicon name={icon} size={14} color={tone} />}
      {label}
    </button>
  );
}

// Start / End date pair (the app's two CalendarPickerModals): start can't be
// in the past, end can't precede start, and moving start past end clears end.
export function DateRangeFields({ startDate, endDate, onStart, onEnd }: { startDate: string; endDate: string | null; onStart: (iso: string) => void; onEnd: (iso: string | null) => void }) {
  return (
    <div className="flex gap-4">
      <div className="flex-1">
        <FieldLabel label="Start Date" />
        <UnderlineRow>
          <input type="date" value={startDate} min={todayIso()} onChange={(e) => e.target.value && onStart(e.target.value)} aria-label="Start date" className={underlineInputCls} />
        </UnderlineRow>
      </div>
      <div className="flex-1">
        <FieldLabel label="End Date" required />
        <UnderlineRow>
          <input type="date" value={endDate ?? ""} min={startDate} onChange={(e) => onEnd(e.target.value || null)} aria-label="End date" className={underlineInputCls} />
        </UnderlineRow>
      </div>
    </div>
  );
}

export function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
