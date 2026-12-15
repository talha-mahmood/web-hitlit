import { colors } from "@app/constants/theme";
import { AMENITY_OPTIONS } from "@app/lib/amenities";
import type { VenueFormState } from "@/lib/venueForm";
import { Ionicon, MCIcon } from "../icons/Icon";
import FieldInput from "../ui/FieldInput";
import { FieldLabel, SwitchRow, TextArea } from "./AdminParts";

// Port of VenueFormFields: every field of a venue's details (amenities are
// set once for the whole venue, not per court).
export default function VenueFormFields({
  value,
  onChange,
  showRating = true,
  showActive = true,
  requireContact = false,
}: {
  value: VenueFormState;
  onChange: (next: VenueFormState) => void;
  showRating?: boolean;
  showActive?: boolean;
  /** Marks Address / City / Contact Phone as required (venue owner request). */
  requireContact?: boolean;
}) {
  const req = requireContact ? " *" : "";
  const set = <K extends keyof VenueFormState>(key: K, v: VenueFormState[K]) => onChange({ ...value, [key]: v });
  const toggleAmenity = (label: string) => set("amenities", value.amenities.includes(label) ? value.amenities.filter((a) => a !== label) : [...value.amenities, label]);

  const text = (
    key: "name" | "address" | "city" | "mapsLink" | "startTime" | "endTime" | "contactPhone" | "whatsappNumber" | "rating",
    label: string,
    placeholder: string,
    opts: { maxLength?: number; inputMode?: "decimal" | "tel" | "url"; hint?: string; clean?: (v: string) => string } = {}
  ) => (
    <div className="mb-4">
      <FieldLabel hint={opts.hint}>{label}</FieldLabel>
      <FieldInput
        value={value[key]}
        onChange={(e) => set(key, opts.clean ? opts.clean(e.target.value) : e.target.value)}
        placeholder={placeholder}
        maxLength={opts.maxLength}
        inputMode={opts.inputMode}
        aria-label={label}
        containerClassName="!bg-surface"
      />
    </div>
  );

  return (
    <>
      {text("name", "Venue Name *", "e.g. Elite Sports Arena", { maxLength: 80 })}
      <FieldLabel>Description</FieldLabel>
      <TextArea value={value.description} onChange={(v) => set("description", v)} placeholder="Describe your venue..." maxLength={500} label="Description" />
      {text("address", `Address${req}`, "Street address", { maxLength: 200 })}
      {text("city", `City${req}`, "e.g. Karachi", { maxLength: 60 })}
      {text("mapsLink", "Google Maps Link", "https://maps.google.com/...", {
        inputMode: "url",
        hint: `Open this venue's pin in Google Maps, tap Share, and paste the link here. Shown to customers so they can open it directly, and also sets where this venue shows up in "Venues near you" distance sorting.`,
      })}
      <div className="grid grid-cols-2 gap-3">
        {text("startTime", "Opens (HH:MM)", "06:00", { maxLength: 5 })}
        {text("endTime", "Closes (HH:MM)", "23:00", { maxLength: 5 })}
      </div>
      {text("contactPhone", `Contact Phone${req}`, "e.g. 03001234567", { maxLength: 20, inputMode: "tel" })}
      {text("whatsappNumber", "WhatsApp Number", "e.g. 03001234567", { maxLength: 20, inputMode: "tel" })}
      {showRating &&
        text("rating", "Rating (optional)", "e.g. 4.5", {
          maxLength: 3,
          inputMode: "decimal",
          hint: "A number from 0 to 5, e.g. 4.5. Shown to customers on this venue's page.",
          clean: (v) => v.replace(/[^\d.]/g, ""),
        })}
      <FieldLabel>Amenities (optional)</FieldLabel>
      <div className="mb-4 grid grid-cols-2 gap-2.5">
        {AMENITY_OPTIONS.map(({ label, icon }) => {
          const selected = value.amenities.includes(label);
          return (
            <button
              key={label}
              type="button"
              aria-pressed={selected}
              onClick={() => toggleAmenity(label)}
              className={`flex items-center gap-2 rounded-xl border-[1.5px] px-3 py-2.5 text-left text-sm ${selected ? "border-primary bg-primary-light font-bold text-primary" : "border-border bg-surface font-medium text-ink"}`}
            >
              <MCIcon name={icon} size={20} color={selected ? colors.primary : colors.muted} />
              <span className="flex-1 truncate">{label}</span>
              {selected && <Ionicon name="checkmark-circle" size={16} color={colors.primary} />}
            </button>
          );
        })}
      </div>
      <FieldLabel>Rules &amp; Policies</FieldLabel>
      <TextArea
        value={value.rulesAndPolicies}
        onChange={(v) => set("rulesAndPolicies", v)}
        placeholder="e.g. Cancellations must be made 2 hours in advance. Proper sports shoes required."
        maxLength={1000}
        rows={4}
        label="Rules and policies"
      />
      {showActive && <SwitchRow title="Open for bookings" subtitle="Turn off to temporarily hide this venue from customers." value={value.isactive} onChange={(v) => set("isactive", v)} />}
    </>
  );
}
