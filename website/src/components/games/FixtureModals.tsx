import { useEffect, useState } from "react";
import { colors } from "@app/constants/theme";
import { DAYS, TIME_SLOTS, isTimeSlotPast, formatTime12 } from "@app/lib/gameFormHelpers";
import { useUserSearch } from "@app/hooks/useInvites";
import { LocationChoiceModal, SelectTimeRangeModal } from "./HubModals";
import { Ionicon } from "../icons/Icon";
import FieldInput from "../ui/FieldInput";
import Modal from "../ui/Modal";
import Spinner from "../ui/Spinner";

export type ScorerCandidate = { id: string; name: string; teamName: string };

// Port of SelectScorerModal: the game's or tournament's own members, plus a
// search (name or player ID) that finds any player in the app.
export function SelectScorerModal({
  open,
  onClose,
  members,
  currentScorerId,
  onSelect,
  submitting,
  contextLabel = "tournament",
}: {
  open: boolean;
  onClose: () => void;
  members: ScorerCandidate[];
  currentScorerId: string | null;
  onSelect: (userId: string) => void;
  submitting?: boolean;
  contextLabel?: "game" | "tournament";
}) {
  const [pickingId, setPickingId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    if (!submitting) setPickingId(null);
  }, [submitting]);
  useEffect(() => {
    const t = setTimeout(() => setTerm(input.trim()), 300);
    return () => clearTimeout(t);
  }, [input]);
  useEffect(() => {
    if (open) return;
    setInput("");
    setTerm("");
  }, [open]);
  const { data: results, isFetching } = useUserSearch(term, []);
  const lowered = term.toLowerCase();
  const memberIds = new Set(members.map((m) => m.id));
  const listed = lowered ? members.filter((m) => m.name.toLowerCase().includes(lowered)) : members;
  const others: ScorerCandidate[] = lowered
    ? (results ?? []).filter((u) => !memberIds.has(u.id)).map((u) => ({ id: u.id, name: u.full_name ?? "Player", teamName: u.user_code ? `Player ID: ${u.user_code}` : "Player" }))
    : [];
  const row = (m: ScorerCandidate) => {
    const isCurrent = m.id === currentScorerId;
    return (
      <button
        key={m.id}
        type="button"
        disabled={submitting}
        onClick={() => (setPickingId(m.id), onSelect(m.id))}
        className={`mb-2 flex w-full items-center gap-2.5 rounded-card border-[1.5px] px-4 py-3 text-left transition ${isCurrent ? "border-primary bg-primary-light" : "border-border bg-surface hover:border-primary/40"}`}
      >
        <span className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${isCurrent ? "bg-brand text-white" : "bg-gray-100 text-muted"}`}>{m.name.charAt(0).toUpperCase()}</span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-sm ${isCurrent ? "font-bold text-primary-dark" : "font-semibold text-ink"}`}>{m.name}</span>
          <span className="block truncate text-xs text-muted">{m.teamName}</span>
        </span>
        {submitting && pickingId === m.id ? <Spinner size={18} /> : isCurrent ? <Ionicon name="checkmark-circle" size={20} color={colors.primary} /> : null}
      </button>
    );
  };
  return (
    <Modal open={open} onClose={onClose} title="Select Scorer" subtitle={`Pick a ${contextLabel} member, or search any player in the app`}>
      <div className="mb-3">
        <FieldInput
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search by name or player ID"
          aria-label="Search by name or player ID"
          autoComplete="off"
          spellCheck={false}
          left={<Ionicon name="search-outline" size={18} color={colors.muted} style={{ marginRight: 8 }} />}
        />
      </div>
      {listed.length > 0 ? listed.map(row) : !lowered ? <p className="py-6 text-center text-sm text-muted">No {contextLabel} members yet — search any player above.</p> : null}
      {lowered && (
        <>
          <p className="mb-2 mt-2 text-xs font-bold uppercase tracking-[0.05em] text-muted">All Players</p>
          {isFetching && others.length === 0 ? (
            <div className="flex justify-center py-3">
              <Spinner />
            </div>
          ) : others.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted">No players found.</p>
          ) : (
            others.map(row)
          )}
        </>
      )}
    </Modal>
  );
}

// Port of SetMatchTimeModal: date chips, then the same Time field as Create
// Game (start/end on the Select Time picker; the match keeps its start time)
// and the same Location picker as Create Tournament for the optional venue —
// only the picked place's name is kept on the match card; nothing is booked.
export function SetMatchTimeModal({
  open,
  onClose,
  initialIso,
  initialVenueName,
  onConfirm,
  submitting,
  sportId,
}: {
  open: boolean;
  onClose: () => void;
  initialIso: string | null;
  initialVenueName?: string | null;
  onConfirm: (iso: string, venueName: string | null) => void;
  submitting?: boolean;
  // Narrows the "App's Venue" list to this sport, same as Create Tournament.
  sportId?: string | null;
}) {
  const [dateIso, setDateIso] = useState(DAYS[0].iso);
  const [timeValue, setTimeValue] = useState<string | null>(null);
  // Shown with the start time in the Time field; the match keeps its start time only.
  const [endTimeValue, setEndTimeValue] = useState<string | null>(null);
  const [venueName, setVenueName] = useState("");
  const [timeOpen, setTimeOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialIso) {
      const d = new Date(initialIso);
      setDateIso(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
      setTimeValue(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
      setEndTimeValue(`${String((d.getHours() + 1) % 24).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
    } else {
      setDateIso(DAYS[0].iso);
      setTimeValue(null);
      setEndTimeValue(null);
    }
    setTimeOpen(false);
    setVenueName(initialVenueName ?? "");
  }, [open, initialIso, initialVenueName]);

  const canConfirm = !!timeValue && !isTimeSlotPast(dateIso, timeValue);
  const boxCls = "flex min-h-[46px] w-full items-center gap-[9px] rounded-[13px] border border-border bg-surface px-[13px] text-left transition hover:border-primary/50";
  const labelCls = "mb-[7px] text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Set Match Time & Venue"
      subtitle="Shown on the match card — doesn't book the venue"
      footer={
        <button
          type="button"
          disabled={!canConfirm || submitting}
          onClick={() => canConfirm && onConfirm(`${dateIso}T${timeValue}:00+05:00`, venueName.trim() || null)}
          className={`flex h-12 w-full items-center justify-center rounded-btn font-display text-[17px] font-extrabold tracking-[0.06em] ${canConfirm ? "press bg-brand text-obsidian shadow-cta" : "cursor-not-allowed bg-surface-raised text-muted"}`}
        >
          {submitting ? "Saving…" : "Save"}
        </button>
      }
    >
      <p className="mb-2 text-xs font-bold text-ink">Date</p>
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {DAYS.filter((d) => TIME_SLOTS.some((t) => !isTimeSlotPast(d.iso, t.value))).map((d) => {
          const selected = dateIso === d.iso;
          return (
            <button
              key={d.iso}
              type="button"
              onClick={() => {
                setDateIso(d.iso);
                if (timeValue && isTimeSlotPast(d.iso, timeValue)) {
                  setTimeValue(null);
                  setEndTimeValue(null);
                }
              }}
              className={`flex shrink-0 flex-col items-center rounded-card border-[1.5px] px-3 py-2.5 ${selected ? "border-transparent bg-brand text-white" : "border-border text-ink"}`}
            >
              <span className={`text-xs ${selected ? "text-white" : "text-muted"}`}>{d.day}</span>
              <span className="mt-0.5 text-base font-bold">{d.label}</span>
            </button>
          );
        })}
      </div>
      <p className={`${labelCls} mt-3.5`}>
        Time <span className="text-primary-dark">*</span>
      </p>
      <button type="button" onClick={() => setTimeOpen(true)} className={boxCls}>
        <Ionicon name="time-outline" size={17} color={colors.primaryDark} />
        <span className={`truncate text-[13.5px] ${timeValue ? "text-ink" : "text-muted"}`}>
          {timeValue ? (endTimeValue ? `${formatTime12(timeValue)} – ${formatTime12(endTimeValue)}` : formatTime12(timeValue)) : "Select Time"}
        </span>
      </button>
      {timeValue && isTimeSlotPast(dateIso, timeValue) ? <p className="mt-1.5 text-xs text-danger">This time has already passed — pick a later time.</p> : null}
      <p className={`${labelCls} mt-3.5`}>Venue (optional)</p>
      <div className={boxCls}>
        <button type="button" onClick={() => setLocationOpen(true)} className="flex min-w-0 flex-1 items-center gap-[9px] self-stretch text-left">
          <Ionicon name="location-outline" size={17} color={colors.primaryDark} />
          <span className={`truncate text-[13.5px] ${venueName.trim() ? "text-ink" : "text-muted"}`}>{venueName.trim() || "Tap to set location"}</span>
        </button>
        {venueName.trim() ? (
          <button type="button" onClick={() => setVenueName("")} aria-label="Clear venue">
            <Ionicon name="close-circle" size={18} color={colors.muted} />
          </button>
        ) : null}
      </div>
      <div className="pb-2" />
      <SelectTimeRangeModal
        open={timeOpen}
        onClose={() => setTimeOpen(false)}
        initialStartTime={timeValue ?? "09:00"}
        initialEndTime={endTimeValue ?? "10:00"}
        onConfirm={(start, end) => {
          setTimeValue(start);
          setEndTimeValue(end);
          setTimeOpen(false);
        }}
      />
      <LocationChoiceModal
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
        sportId={sportId ?? null}
        onConfirm={(result) => setVenueName((result.kind === "venue" ? result.label : result.name).slice(0, 80))}
      />
    </Modal>
  );
}
