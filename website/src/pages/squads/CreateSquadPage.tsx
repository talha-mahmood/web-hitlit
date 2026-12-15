import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearchParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useSports } from "@app/hooks/useSports";
import { useCreateSquad } from "@app/hooks/useSquads";
import type { SquadGroupType } from "@app/lib/api/squads";
import type { AddTeamReturnTo } from "@app/navigation/addTeamTypes";
import { useSportFilterStore } from "@app/store/sportFilterStore";
import { useAuthStore } from "@app/store/authStore";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter, NAME_MAX_LENGTH, TITLE_MAX_LENGTH } from "@app/lib/nameValidation";
import { supabase } from "@app/lib/supabase";
import { EMPTY_PAYMENT_DETAILS, savePaymentDetailsAfterCreate, type PaymentDetailsInput } from "@app/lib/api/paymentReceipts";
import { getSportIcon } from "@app/lib/sportIcons";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { reverseGeocodeViaNominatim } from "@app/lib/locationPicker";
import { addMinutesWithOverflow, addDays } from "@app/lib/gameFormHelpers";
import { Alert } from "@/lib/alert";
import { Ionicon } from "@/components/icons/Icon";
import { CompactChip, DateRangeFields, FieldLabel, TapField, UnderlineRow, todayIso, underlineInputCls as inputCls } from "@/components/forms/UnderlineForm";
import Modal from "@/components/ui/Modal";
import PlainHeader from "@/components/ui/PlainHeader";
import { BrandButton } from "@/components/ui/Button";
import LocationMapPicker from "@/components/maps/LocationMapPicker";
import CreateImagePickerCard, { uploadCreatedImage, type CreateImageAsset } from "@/components/create/CreateImagePickerCard";
import PaymentDetailsField, { EntryFeeField } from "@/components/create/PaymentDetailsField";
import { BrandSquadTile } from "@/components/home/BrandVisuals";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

const GROUP_TYPES = new Set<SquadGroupType>(["group", "club", "training_camp", "team"]);

// Port of CreateSquadScreen (the simplified single-screen form): name,
// Team/Club, sport chips (clubs can also type in an "Other" sport), location,
// a banner image (required), the optional entry fee and payment
// details (clubs and camps only) and — for a training camp — its type and
// start/end dates. Skill level and gender are set later from the group's
// own page. Query params mirror the app's route params:
// ?type=team|club|training_camp, &lockType=1, &sport=<id>, &lockSport=1. A
// tournament "Add Team" round trip carries `returnTo` in history state and
// lands back on Add Team with the new squad.
export default function CreateSquadPage() {
  const navigate = useAppNavigate();
  const [params] = useSearchParams();
  const returnTo = (useLocation().state as { returnTo?: AddTeamReturnTo } | null)?.returnTo;
  const userId = useAuthStore((s) => s.session?.user.id);
  const createSquad = useCreateSquad();
  const queryClient = useQueryClient();
  const { data: sports } = useSports();

  const presetType = params.get("type") as SquadGroupType | null;
  const lockType = params.get("lockType") === "1";
  const lockSport = params.get("lockSport") === "1";
  const [groupType, setGroupType] = useState<SquadGroupType>(presetType && GROUP_TYPES.has(presetType) ? presetType : "team");
  const isTrainingCampLocked = lockType && groupType === "training_camp";
  const noun = isTrainingCampLocked ? "Training Camp" : groupType === "club" ? "Club" : "Team";
  const [sportId, setSportId] = useState<string | null>(() => params.get("sport") ?? useSportFilterStore.getState().sportId);
  // Clubs can be for a sport the app doesn't list (MMA, boxing, kabaddi…) —
  // "Other" lets the creator type it in instead of picking a sport chip.
  const [useCustomSport, setUseCustomSport] = useState(false);
  const [customSport, setCustomSport] = useState("");
  const customSportActive = groupType === "club" && !lockSport && useCustomSport;
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsInput>(EMPTY_PAYMENT_DETAILS);
  const [imageAsset, setImageAsset] = useState<CreateImageAsset | null>(null);
  const [name, setName] = useState("");
  const [trainingCampType, setTrainingCampType] = useState("");
  const [location, setLocation] = useState<string | null>(null);
  const [locationOpen, setLocationOpen] = useState(false);
  const [confirmingLocation, setConfirmingLocation] = useState(false);
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const selectedSportName = sports?.find((s) => s.id === sportId)?.name ?? null;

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
    if (!isValidName(name)) return Alert.alert("Invalid Name", `${noun} name must be ${NAME_REQUIREMENT_HINT}.`);
    if (customSportActive && !customSport.trim()) return Alert.alert("Missing Info", "Please enter the sport.");
    if (!isTrainingCampLocked && !customSportActive && !sportId) return Alert.alert("Missing Info", "Please select a sport.");
    if (isTrainingCampLocked && !trainingCampType.trim()) return Alert.alert("Missing Info", "Please enter the training camp type.");
    if (isTrainingCampLocked && !endDate) return Alert.alert("Missing Info", "Please select an end date.");
    if (!location?.trim()) return Alert.alert("Missing Info", `Please set the location of your ${noun.toLowerCase()}.`);
    if (!imageAsset) return Alert.alert("Missing Info", `Please upload a banner image for your ${noun.toLowerCase()}.`);

    setSubmitting(true);
    // Daily timing isn't collected here — a 2-hour single-day window, or the
    // multi-day convention (last day closes 23:59:59); dailyHours stays null
    // until the host sets a real time on the camp's page.
    const defaultStartTime = "09:00";
    const isMultiDay = isTrainingCampLocked && !!endDate && endDate !== startDate;
    const singleDayEnd = isTrainingCampLocked && !isMultiDay ? addMinutesWithOverflow(defaultStartTime, 120) : null;
    const endDateValue = !isTrainingCampLocked ? null : isMultiDay ? endDate : singleDayEnd!.daysOverflow > 0 ? addDays(startDate, singleDayEnd!.daysOverflow) : null;
    const endTimeValue = !isTrainingCampLocked ? null : isMultiDay ? "23:59:59" : `${singleDayEnd!.time}:00`;

    try {
      const squad = await createSquad.mutateAsync({
        ownerId: userId,
        name: capitalizeFirstLetter(name),
        sportId: customSportActive ? null : sportId,
        customSportName: customSportActive ? capitalizeFirstLetter(customSport.trim()) : null,
        skillLevel: null,
        location: location?.trim() ?? "",
        description: "",
        gender: "mixed",
        groupType,
        startDate: isTrainingCampLocked ? startDate : null,
        endDate: endDateValue,
        startTime: isTrainingCampLocked ? `${defaultStartTime}:00` : null,
        endTime: endTimeValue,
        dailyHours: null,
        trainingCampType: isTrainingCampLocked ? trainingCampType.trim() : null,
      });
      // The cover uploads once the group exists (the squad-icons bucket checks
      // ownership via this row). A failed upload doesn't undo the create.
      if (imageAsset) {
        try {
          const coverUrl = await uploadCreatedImage(imageAsset, "squad-icons", squad.id);
          const { error: coverError } = await supabase.from("squads").update({ cover_url: coverUrl }).eq("id", squad.id);
          if (coverError) throw new Error(coverError.message);
          queryClient.invalidateQueries({ queryKey: ["squads"] });
          queryClient.invalidateQueries({ queryKey: ["myOwnedSquads"] });
          queryClient.invalidateQueries({ queryKey: ["squad", squad.id] });
        } catch (coverErr) {
          Alert.alert("Image not uploaded", getFriendlyErrorMessage(coverErr, `Your ${noun.toLowerCase()} was created, but the cover image couldn't be uploaded.`));
        }
      }
      if (groupType !== "team") {
        await savePaymentDetailsAfterCreate("squad", squad.id, groupType === "training_camp" || groupType === "club" ? paymentDetails : { ...paymentDetails, refreshDay: "" }, noun.toLowerCase());
      }
      if (returnTo) navigate(paths.addTeam(returnTo.gameId), { replace: true, state: { addTeam: { ...returnTo, squadId: squad.id } } });
      else navigate(paths.squad(squad.id), { replace: true });
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, `Could not create ${noun.toLowerCase()}. Please try again.`));
    } finally {
      setSubmitting(false);
    }
  };


  return (
    <div className="mx-auto max-w-5xl lg:px-8 lg:pt-6">
      <PlainHeader wide title={`Create ${noun}`} backFallback={paths.squads} />

      <form className="px-5 pb-16 pt-5 lg:px-0" onSubmit={(e) => (e.preventDefault(), void handleCreate())}>
        <div className="mb-[18px]">
          <CreateImagePickerCard
            asset={imageAsset}
            onChange={setImageAsset}
            title={name.trim() || `Your ${noun}`}
            preview={<BrandSquadTile id={name.trim() || "new-squad"} sport={customSportActive ? customSport : selectedSportName} size={64} />}
            required
          />
        </div>
        <FieldLabel label={`${noun} Name`} required />
        <UnderlineRow>
          <input maxLength={TITLE_MAX_LENGTH} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekend Warriors" aria-label={`${noun} name`} className={inputCls} />
        </UnderlineRow>

        {!isTrainingCampLocked && !lockType && (
          <div className="mt-[18px]">
            <FieldLabel label="Group Type" />
            <div className="flex gap-2">
              <CompactChip icon="shirt-outline" label="Team" selected={groupType === "team"} onClick={() => setGroupType("team")} />
              <CompactChip icon="people-outline" label="Club" selected={groupType === "club"} onClick={() => setGroupType("club")} />
            </div>
          </div>
        )}

        {isTrainingCampLocked && (
          <div className="mt-[18px]">
            <FieldLabel label="Training Camp Type" required />
            <UnderlineRow>
              <input maxLength={NAME_MAX_LENGTH} value={trainingCampType} onChange={(e) => setTrainingCampType(e.target.value)} placeholder="e.g. Football Academy, Fitness Bootcamp" aria-label="Training camp type" className={inputCls} />
            </UnderlineRow>
          </div>
        )}

        {!isTrainingCampLocked && (
          <div className="mt-[18px]">
            <FieldLabel label="Sport Type" required />
            {lockSport ? (
              <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5">
                <Ionicon name="football" size={16} color={colors.primary} />
                <span className="text-sm font-semibold text-ink">{selectedSportName ?? "Sport"}</span>
                <span className="ml-auto text-[11px] text-muted">Fixed</span>
              </div>
            ) : (
              <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:px-0">
                {(sports ?? []).map((s) => (
                  <CompactChip
                    key={s.id}
                    mci
                    icon={getSportIcon(s.name).icon}
                    label={s.name}
                    selected={!customSportActive && sportId === s.id}
                    onClick={() => {
                      setSportId(s.id);
                      setUseCustomSport(false);
                    }}
                  />
                ))}
                {groupType === "club" && <CompactChip mci icon="plus-circle-outline" label="Other" selected={customSportActive} onClick={() => setUseCustomSport(true)} />}
              </div>
            )}
            {customSportActive && (
              <div className="mt-3">
                <UnderlineRow>
                  <input value={customSport} onChange={(e) => setCustomSport(e.target.value)} placeholder="Enter sport, e.g. MMA, Boxing" maxLength={40} aria-label="Sport" autoFocus className={inputCls} />
                </UnderlineRow>
              </div>
            )}
          </div>
        )}

        <div className="mt-4">
          <FieldLabel label="Location" required />
          <UnderlineRow>
            <TapField value={location} placeholder="Tap to set location" onClick={() => setLocationOpen(true)} />
          </UnderlineRow>
        </div>

        {isTrainingCampLocked && (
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
        )}

        {/* Entry fee + payment details: clubs and training camps only, not teams. */}
        {groupType !== "team" && (
          <div className="mt-1.5">
            <EntryFeeField value={paymentDetails} onChange={setPaymentDetails} />
            <PaymentDetailsField value={paymentDetails} onChange={setPaymentDetails} allowMonthlyRefresh={groupType === "training_camp" || groupType === "club"} />
          </div>
        )}

        <BrandButton type="submit" label={`Create ${noun}`} loading={submitting} className="mt-7 !h-[54px]" />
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
