import { useState } from "react";
import { colors } from "@app/constants/theme";
import { LocationChoiceModal } from "../games/HubModals";
import { Ionicon } from "../icons/Icon";
import FieldInput from "../ui/FieldInput";

// Port of ScorecardVenueField: pick one of the app's venues or drop a map
// pin; the place's name becomes the match's venue. Read-only when it comes
// from a tournament fixture.
export default function ScorecardVenueField({ value, onChange, placeholder, locked, maxLength = 60 }: { value: string; onChange: (venue: string) => void; placeholder: string; locked?: boolean; maxLength?: number }) {
  const [open, setOpen] = useState(false);
  if (locked) return <FieldInput value={value} readOnly disabled placeholder={placeholder} aria-label="Venue" containerClassName="!bg-gray-100" />;
  return (
    <>
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-[46px] w-full items-center gap-2 rounded-[13px] border border-border bg-surface px-3.5 text-left transition hover:border-primary/50"
        >
          <Ionicon name="location-outline" size={17} color={value ? colors.primary : colors.muted} />
          <span className={`min-w-0 flex-1 truncate text-[13.5px] ${value ? "pr-7 text-ink" : "text-muted"}`}>{value || "Tap to set venue"}</span>
          {!value && <Ionicon name="chevron-forward" size={16} color={colors.muted} />}
        </button>
        {value && (
          <button type="button" onClick={() => onChange("")} aria-label="Clear venue" className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center">
            <Ionicon name="close-circle" size={18} color={colors.muted} />
          </button>
        )}
      </div>
      <LocationChoiceModal
        open={open}
        onClose={() => setOpen(false)}
        sportId={null}
        onConfirm={(r) => {
          onChange((r.kind === "venue" ? r.label : r.name).slice(0, maxLength));
          setOpen(false);
        }}
      />
    </>
  );
}
