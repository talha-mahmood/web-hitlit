import { useEffect, useState } from "react";
import { colors } from "@app/constants/theme";
import { useVenues } from "@app/hooks/useVenues";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { reverseGeocodeViaNominatim } from "@app/lib/locationPicker";
import { Alert } from "@/lib/alert";
import { Ionicon, MCIcon } from "../icons/Icon";
import Modal from "../ui/Modal";
import { BrandButton } from "../ui/Button";
import VenueSearchField from "../forms/VenueSearchField";
import LocationMapPicker from "../maps/LocationMapPicker";
import GeneratedEntityVisual from "../GeneratedEntityVisual";

// Web ports of the pop-ups the app's Tournament Hub opens: LocationChoiceModal
// ("Set Location"), SelectTimeRangeModal ("Select Time"), the Select Level /
// Select Gender pickers and the full-screen Statistics list.

export type LocationChoiceResult = { kind: "venue"; venueId: string; label: string } | { kind: "manual"; name: string; lat: number | null; lng: number | null };

function ChoiceRow({ icon, title, subtitle, onClick }: { icon: string; title: string; subtitle: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-card border-[1.5px] border-border bg-surface px-4 py-4 text-left hover:border-primary/50">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-primary-light">
        <Ionicon name={icon} size={19} color={colors.primaryDark} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-ink">{title}</span>
        <span className="mt-0.5 block text-xs text-muted">{subtitle}</span>
      </span>
      <Ionicon name="chevron-forward" size={18} color={colors.muted} />
    </button>
  );
}

export function LocationChoiceModal({ open, onClose, sportId, onConfirm }: { open: boolean; onClose: () => void; sportId: string | null; onConfirm: (r: LocationChoiceResult) => void }) {
  const [mode, setMode] = useState<"choose" | "venue" | "manual">("choose");
  const { data: venues, isLoading: venuesLoading } = useVenues({ sportId: sportId ?? undefined });
  const [venueId, setVenueId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [manual, setManual] = useState<{ name: string; lat: number; lng: number } | null>(null);

  const close = () => {
    setMode("choose");
    setVenueId(null);
    setManual(null);
    onClose();
  };

  const confirmMap = async (lat: number, lng: number) => {
    setConfirming(true);
    try {
      setManual({ name: await reverseGeocodeViaNominatim(lat, lng), lat, lng });
    } catch (e) {
      Alert.alert("Error", getFriendlyErrorMessage(e, "Could not look up an address for this location."));
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={mode === "choose" ? close : () => setMode("choose")}
      title={mode === "choose" ? "Location" : mode === "venue" ? "App's Venue" : "Manual Location"}
      maxWidth={mode === "manual" ? 640 : 520}
      footer={
        mode === "venue" ? (
          <BrandButton
            label="Confirm Venue"
            disabled={!venueId}
            onClick={() => {
              if (!venueId) return;
              const v = venues?.find((x) => x.id === venueId);
              onConfirm({ kind: "venue", venueId, label: v ? `${v.name}${v.city ? `, ${v.city}` : ""}` : "Venue selected" });
              close();
            }}
          />
        ) : mode === "manual" ? (
          <BrandButton
            label="Confirm Location"
            disabled={!manual}
            onClick={() => {
              if (!manual) return;
              onConfirm({ kind: "manual", name: manual.name, lat: manual.lat, lng: manual.lng });
              close();
            }}
          />
        ) : undefined
      }
    >
      {mode === "choose" && (
        <div className="flex flex-col gap-3 pb-2">
          <ChoiceRow icon="map-outline" title="Manual Location" subtitle="Drop a pin or search any place" onClick={() => setMode("manual")} />
          <ChoiceRow icon="list-outline" title="App's Venue" subtitle="Choose from venues already in the app" onClick={() => setMode("venue")} />
        </div>
      )}
      {mode === "venue" && (
        <div className="pb-2">
          <VenueSearchField venues={venues} loading={venuesLoading} selectedVenueId={venueId} onSelect={(id) => setVenueId(id || null)} />
        </div>
      )}
      {mode === "manual" && (
        <div className="pb-2">
          <LocationMapPicker onConfirm={confirmMap} confirming={confirming} selectedLabel={manual?.name ?? null} />
        </div>
      )}
    </Modal>
  );
}

// ── Select Time ─────────────────────────────────────────────────────────────

// Any minute can be set, as with the app's wheel: the arrows move by five
// minutes and the number itself can be typed.
const parse12 = (time: string) => {
  const h = parseInt(time.slice(0, 2), 10) || 0;
  const m = parseInt(time.slice(3, 5), 10) || 0;
  return { hour: h % 12 === 0 ? 12 : h % 12, minute: m, pm: h >= 12 };
};
const to24 = (t: { hour: number; minute: number; pm: boolean }) =>
  `${String(t.pm ? (t.hour === 12 ? 12 : t.hour + 12) : t.hour === 12 ? 0 : t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`;

// The number in a column, editable: applied as soon as it is in range.
function TypedNumber({ label, value, min, max, onType }: { label: string; value: string; min: number; max: number; onType: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      value={draft ?? value}
      inputMode="numeric"
      aria-label={label}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const text = e.target.value.replace(/[^0-9]/g, "").slice(0, 2);
        setDraft(text);
        if (text !== "" && Number(text) >= min && Number(text) <= max) onType(Number(text));
      }}
      onBlur={() => setDraft(null)}
      className="h-10 w-full rounded-full bg-surface text-center font-display text-[24px] font-black text-ink outline-none focus:ring-2 focus:ring-primary"
    />
  );
}

function StepColumn({ label, value, onUp, onDown, typed }: { label: string; value: string; onUp: () => void; onDown: () => void; typed?: { min: number; max: number; onType: (n: number) => void } }) {
  return (
    <div className="flex flex-1 flex-col items-center">
      <button type="button" aria-label={`${label} up`} onClick={onUp} className="flex h-7 w-full items-center justify-center hover:opacity-70">
        <Ionicon name="chevron-up" size={16} color={colors.primaryDark} />
      </button>
      {typed ? (
        <TypedNumber label={label} value={value} {...typed} />
      ) : (
        <span className="flex h-10 w-full items-center justify-center rounded-full bg-surface font-display text-[24px] font-black text-ink">{value}</span>
      )}
      <button type="button" aria-label={`${label} down`} onClick={onDown} className="flex h-7 w-full items-center justify-center hover:opacity-70">
        <Ionicon name="chevron-down" size={16} color={colors.primaryDark} />
      </button>
    </div>
  );
}

function TimeCard({ label, hour, minute, pm, onHour, onMinute, onPm }: { label: string; hour: number; minute: number; pm: boolean; onHour: (h: number) => void; onMinute: (minute: number) => void; onPm: (pm: boolean) => void }) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-2 text-[15px] font-extrabold text-ink">
        <Ionicon name="time-outline" size={16} color={colors.ink} />
        {label}
      </p>
      <div className="flex items-center gap-1 rounded-card bg-primary-light px-2 py-1">
        <StepColumn label={`${label} hour`} value={String(hour)} onUp={() => onHour(hour === 12 ? 1 : hour + 1)} onDown={() => onHour(hour === 1 ? 12 : hour - 1)} typed={{ min: 1, max: 12, onType: onHour }} />
        <span className="font-display text-[22px] font-black text-ink">:</span>
        <StepColumn label={`${label} minute`} value={String(minute).padStart(2, "0")} onUp={() => onMinute((Math.floor(minute / 5) * 5 + 5) % 60)} onDown={() => onMinute((Math.ceil(minute / 5) * 5 + 55) % 60)} typed={{ min: 0, max: 59, onType: onMinute }} />
        <StepColumn label={`${label} AM/PM`} value={pm ? "PM" : "AM"} onUp={() => onPm(!pm)} onDown={() => onPm(!pm)} />
      </div>
    </div>
  );
}

export function SelectTimeRangeModal({
  open,
  onClose,
  initialStartTime,
  initialEndTime,
  description = "Set your start time and end time.",
  submitting,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  initialStartTime: string;
  initialEndTime: string;
  description?: string;
  submitting?: boolean;
  onConfirm: (startTime: string, endTime: string) => void;
}) {
  const [start, setStart] = useState(() => parse12(initialStartTime));
  const [end, setEnd] = useState(() => parse12(initialEndTime));
  useEffect(() => {
    if (!open) return;
    setStart(parse12(initialStartTime));
    setEnd(parse12(initialEndTime));
    // Reset only when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-card bg-primary-light">
            <MCIcon name="calendar-check" size={22} color={colors.primaryDark} />
          </span>
          Select Time
        </span>
      }
      subtitle={description}
      footer={
        <div className="flex gap-3">
          <BrandButton kind="out" label="Cancel" onClick={onClose} className="flex-1" />
          <BrandButton label={submitting ? "Saving…" : "Save"} disabled={submitting} onClick={() => onConfirm(to24(start), to24(end))} className="flex-1" />
        </div>
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        <TimeCard label="Start Time" hour={start.hour} minute={start.minute} pm={start.pm} onHour={(hour) => setStart((s) => ({ ...s, hour }))} onMinute={(minute) => setStart((s) => ({ ...s, minute }))} onPm={(pm) => setStart((s) => ({ ...s, pm }))} />
        <TimeCard label="End Time" hour={end.hour} minute={end.minute} pm={end.pm} onHour={(hour) => setEnd((s) => ({ ...s, hour }))} onMinute={(minute) => setEnd((s) => ({ ...s, minute }))} onPm={(pm) => setEnd((s) => ({ ...s, pm }))} />
      </div>
    </Modal>
  );
}

// ── Select Level / Select Gender ────────────────────────────────────────────

export function OptionPickerModal<T extends string>({ open, onClose, title, options, value, onChange }: { open: boolean; onClose: () => void; title: string; options: { label: string; value: T }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth={420}>
      <div className="flex flex-wrap gap-2 pb-3">
        {options.map((o) => {
          const sel = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={sel}
              onClick={() => onChange(o.value)}
              className={`h-10 rounded-[12px] px-4 text-sm font-bold ${sel ? "bg-brand font-sans-only text-obsidian" : "border-[1.5px] border-border bg-surface text-ink hover:border-primary/50"}`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

// ── Statistics ──────────────────────────────────────────────────────────────

export type StatRow = { id: string; name: string; team: string; value: string };
export type StatCategory = { key: string; label: string; rows: StatRow[] };

export function StatAvatar({ seed, size = 40 }: { seed: string; size?: number }) {
  return <GeneratedEntityVisual id={seed} name={seed} kind="player" size={size} style={{ borderRadius: size / 2 }} />;
}

export function StatisticsDetailModal({ open, onClose, categories, onShare }: { open: boolean; onClose: () => void; categories: StatCategory[]; onShare: (c: StatCategory) => void }) {
  const [activeKey, setActiveKey] = useState(categories[0]?.key ?? "");
  const active = categories.find((c) => c.key === activeKey) ?? categories[0];
  return (
    <Modal open={open} onClose={onClose} title="Statistics" maxWidth={640}>
      <div className="-mx-5 border-b border-border">
        <div className="no-scrollbar flex gap-5 overflow-x-auto px-5">
          {categories.map((c) => {
            const sel = c.key === active?.key;
            return (
              <button key={c.key} type="button" onClick={() => setActiveKey(c.key)} className={`shrink-0 pb-2.5 pt-1 font-display text-[15px] font-extrabold tracking-[0.05em] ${sel ? "text-ink" : "text-muted hover:text-ink"}`}>
                {c.label}
                <span className={`mt-1.5 block h-[3px] rounded-sm ${sel ? "bg-brand" : "bg-transparent"}`} />
              </button>
            );
          })}
        </div>
      </div>
      {active && (
        <div className="flex justify-end pt-3">
          <button type="button" onClick={() => onShare(active)} className="flex items-center gap-1.5 rounded-[10px] bg-primary-light px-3 py-1.5 font-display text-[13px] font-extrabold tracking-[0.05em] text-primary-dark">
            <Ionicon name="share-social-outline" size={14} color={colors.primaryDark} />
            Share
          </button>
        </div>
      )}
      {!active || active.rows.length === 0 ? (
        <p className="py-12 text-center text-[13px] text-muted">No data to show.</p>
      ) : (
        <div className="pb-2">
          {active.rows.map((r, i) => (
            <div key={r.id} className="flex items-center gap-3 border-b border-border py-3 last:border-b-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-light text-[11px] font-bold text-primary-dark">{i + 1}</span>
              <StatAvatar seed={r.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-ink">{r.name}</span>
                <span className="block truncate text-[11px] uppercase text-muted">{r.team}</span>
              </span>
              <span className="font-display text-[20px] font-black text-ink">{r.value}</span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
