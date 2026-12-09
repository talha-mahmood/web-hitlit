import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateEvent } from "@app/hooks/useEvents";
import { useAuthStore } from "@app/store/authStore";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter, NAME_MAX_LENGTH, TITLE_MAX_LENGTH } from "@app/lib/nameValidation";
import { supabase } from "@app/lib/supabase";
import { EMPTY_PAYMENT_DETAILS, savePaymentDetailsAfterCreate, type PaymentDetailsInput } from "@app/lib/api/paymentReceipts";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { reverseGeocodeViaNominatim } from "@app/lib/locationPicker";
import { addMinutesWithOverflow, addDays } from "@app/lib/gameFormHelpers";
import { Alert } from "@/lib/alert";
import Modal from "@/components/ui/Modal";
import PlainHeader from "@/components/ui/PlainHeader";
import { BrandButton } from "@/components/ui/Button";
import LocationMapPicker from "@/components/maps/LocationMapPicker";
import CreateImagePickerCard, { uploadCreatedImage, type CreateImageAsset } from "@/components/create/CreateImagePickerCard";
import PaymentDetailsField, { EntryFeeField } from "@/components/create/PaymentDetailsField";
import { BrandGameTile } from "@/components/home/BrandVisuals";
import { DateRangeFields, FieldLabel, TapField, UnderlineRow, todayIso, underlineInputCls } from "@/components/forms/UnderlineForm";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

// Port of HostEventScreen (the simplified single-screen form): name, event
// type, start/end dates, location, an optional cover image and the optional
// entry fee / payment details. Daily time, gender and description are set
// later from the event's own page.
export default function HostEventPage() {
  const navigate = useAppNavigate();
  const userId = useAuthStore((s) => s.session?.user.id);
  const createEvent = useCreateEvent();
  const queryClient = useQueryClient();
  const [imageAsset, setImageAsset] = useState<CreateImageAsset | null>(null);
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsInput>(EMPTY_PAYMENT_DETAILS);
  const [name, setName] = useState("");
  const [eventType, setEventType] = useState("");
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState<string | null>(null);
  const [location, setLocation] = useState<string | null>(null);
  const [locationOpen, setLocationOpen] = useState(false);
  const [confirmingLocation, setConfirmingLocation] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const confirmMapLocation = async (lat: number, lng: number) => {
    setConfirmingLocation(true);
    try {
      setLocation(await reverseGeocodeViaNominatim(lat, lng));
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, "Could not look up an address for this location."));
    } finally {
      setConfirmingLocation(false);
    }
  };

  const handleCreate = async () => {
    if (!userId || submitting) return;
    if (!isValidName(name)) return Alert.alert("Invalid Name", `Event name must be ${NAME_REQUIREMENT_HINT}.`);
    if (!eventType.trim()) return Alert.alert("Missing Info", "Please enter the event type.");
    if (!endDate) return Alert.alert("Missing Info", "Please select an end date.");

    setSubmitting(true);
    // Daily timing isn't collected here — a 2-hour single-day window, or the
    // multi-day convention (last day closes 23:59:59); dailyHours stays null
    // until the host sets a real time on the event's page.
    const defaultStartTime = "09:00";
    const isMultiDay = endDate !== startDate;
    const singleDayEnd = !isMultiDay ? addMinutesWithOverflow(defaultStartTime, 120) : null;
    const endDateValue = isMultiDay ? endDate : singleDayEnd!.daysOverflow > 0 ? addDays(startDate, singleDayEnd!.daysOverflow) : null;
    const endTimeValue = isMultiDay ? "23:59:59" : `${singleDayEnd!.time}:00`;

    try {
      const event = await createEvent.mutateAsync({
        ownerId: userId,
        name: capitalizeFirstLetter(name),
        eventType: eventType.trim(),
        location: location?.trim() ?? "",
        description: "",
        gender: "mixed",
        eventDate: startDate,
        startTime: `${defaultStartTime}:00`,
        endDate: endDateValue,
        endTime: endTimeValue,
        dailyHours: null,
      });
      // The optional cover uploads once the event exists (event-icons RLS
      // checks the owner via this row). A failed upload doesn't undo the create.
      if (imageAsset) {
        try {
          const coverUrl = await uploadCreatedImage(imageAsset, "event-icons", event.id);
          const { error: coverError } = await supabase.from("events").update({ cover_url: coverUrl }).eq("id", event.id);
          if (coverError) throw new Error(coverError.message);
          queryClient.invalidateQueries({ queryKey: ["events"] });
          queryClient.invalidateQueries({ queryKey: ["event", event.id] });
        } catch (coverErr) {
          Alert.alert("Image not uploaded", getFriendlyErrorMessage(coverErr, "Your event was created, but the cover image couldn't be uploaded."));
        }
      }
      await savePaymentDetailsAfterCreate("event", event.id, paymentDetails, "event");
      navigate(paths.event(event.id), { replace: true });
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, "Could not create event. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl lg:px-8 lg:pt-6">
      <PlainHeader wide title="Host Event" backFallback={paths.events()} />

      <form className="px-5 pb-16 pt-5 lg:px-0" onSubmit={(e) => (e.preventDefault(), void handleCreate())}>
        <div className="mb-[18px]">
          <CreateImagePickerCard
            asset={imageAsset}
            onChange={setImageAsset}
            title={name.trim() || "Your Event"}
            preview={<BrandGameTile id={name.trim() || "new-event"} sport={eventType} size={64} />}
          />
        </div>
        <FieldLabel label="Event Name" required />
        <UnderlineRow>
          <input maxLength={TITLE_MAX_LENGTH} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sunday Sports Fest" aria-label="Event name" className={underlineInputCls} />
        </UnderlineRow>

        <div className="mt-4">
          <FieldLabel label="Event Type" required />
          <UnderlineRow>
            <input maxLength={NAME_MAX_LENGTH} value={eventType} onChange={(e) => setEventType(e.target.value)} placeholder="e.g. Cricket Tournament, Fitness Camp" aria-label="Event type" className={underlineInputCls} />
          </UnderlineRow>
        </div>

        <div className="mt-4">
          <DateRangeFields
            startDate={startDate}
            endDate={endDate}
            onStart={(iso) => {
              setStartDate(iso);
              if (endDate && endDate < iso) setEndDate(null);
            }}
            onEnd={setEndDate}
          />
        </div>

        <div className="mt-4">
          <FieldLabel label="Location" />
          <UnderlineRow>
            <TapField value={location} placeholder="Tap to set location" onClick={() => setLocationOpen(true)} />
          </UnderlineRow>
        </div>

        <div className="mt-1.5">
          <EntryFeeField value={paymentDetails} onChange={setPaymentDetails} />
          <PaymentDetailsField value={paymentDetails} onChange={setPaymentDetails} />
        </div>

        <BrandButton type="submit" label="Host Event" loading={submitting} className="mt-7 !h-[54px]" />
      </form>

      <Modal
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
        title="Set Location"
        maxWidth={420}
        footer={<BrandButton label="Confirm Location" disabled={!location} onClick={() => setLocationOpen(false)} />}
      >
        <LocationMapPicker onConfirm={confirmMapLocation} confirming={confirmingLocation} selectedLabel={location} />
      </Modal>
    </div>
  );
}
