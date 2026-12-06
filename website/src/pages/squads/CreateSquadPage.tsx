import { useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { colors } from "@app/constants/theme";
import { useSports } from "@app/hooks/useSports";
import { useCreateSquad } from "@app/hooks/useSquads";
import type { SquadGroupType } from "@app/lib/api/squads";
import type { AddTeamReturnTo } from "@app/navigation/addTeamTypes";
import { useAuthStore } from "@app/store/authStore";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter } from "@app/lib/nameValidation";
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
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

const GROUP_TYPES = new Set<SquadGroupType>(["group", "club", "training_camp", "team"]);

// Port of CreateSquadScreen (the simplified single-screen form): name,
// Team/Club, sport chips, location, and — for a training camp — its type and
// start/end dates. Skill level, gender and the icon are set later from the
// group's own page. Query params mirror the app's route params:
// ?type=team|club|training_camp, &lockType=1, &sport=<id>, &lockSport=1. A
// tournament "Add Team" round trip carries `returnTo` in history state and
// lands back on Add Team with the new squad.
export default function CreateSquadPage() {
  const navigate = useAppNavigate();
  const [params] = useSearchParams();
  const returnTo = (useLocation().state as { returnTo?: AddTeamReturnTo } | null)?.returnTo;
  const userId = useAuthStore((s) => s.session?.user.id);
  const createSquad = useCreateSquad();
  const { data: sports } = useSports();

  const presetType = params.get("type") as SquadGroupType | null;
  const lockType = params.get("lockType") === "1";
  const lockSport = params.get("lockSport") === "1";
  const [groupType, setGroupType] = useState<SquadGroupType>(presetType && GROUP_TYPES.has(presetType) ? presetType : "team");
  const isTrainingCampLocked = lockType && groupType === "training_camp";
  const noun = isTrainingCampLocked ? "Training Camp" : groupType === "club" ? "Club" : "Team";
  const [sportId, setSportId] = useState<string | null>(params.get("sport"));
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
    if (!isTrainingCampLocked && !sportId) return Alert.alert("Missing Info", "Please select a sport.");
    if (isTrainingCampLocked && !trainingCampType.trim()) return Alert.alert("Missing Info", "Please enter the training camp type.");
    if (isTrainingCampLocked && !endDate) return Alert.alert("Missing Info", "Please select an end date.");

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
        sportId,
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
      if (returnTo) navigate(paths.addTeam(returnTo.gameId), { replace: true, state: { addTeam: { ...returnTo, squadId: squad.id } } });
      else navigate(paths.squad(squad.id), { replace: true });
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, `Could not create ${noun.toLowerCase()}. Please try again.`));
    } finally {
      setSubmitting(false);
    }
  };


  return (
    <div className="mx-auto max-w-3xl lg:px-8 lg:pt-6">
      <PlainHeader title={`Create ${noun}`} backFallback={paths.squads} />

      <form className="px-5 pb-16 pt-5 lg:px-0" onSubmit={(e) => (e.preventDefault(), void handleCreate())}>
        <FieldLabel label={`${noun} Name`} required />
        <UnderlineRow>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekend Warriors" aria-label={`${noun} name`} className={inputCls} />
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
              <input value={trainingCampType} onChange={(e) => setTrainingCampType(e.target.value)} placeholder="e.g. Football Academy, Fitness Bootcamp" aria-label="Training camp type" className={inputCls} />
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
                  <CompactChip key={s.id} mci icon={getSportIcon(s.name).icon} label={s.name} selected={sportId === s.id} onClick={() => setSportId(s.id)} />
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-4">
          <FieldLabel label="Location" />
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
