import { SunsetBackdrop } from "../GradientFill";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import GeneratedEntityVisual from "../GeneratedEntityVisual";
import LocationChoiceModal from "../LocationChoiceModal";
import { BrandButton, BrandInputBox, BrandLabel, BrandSeg, BrandSegRow, BrandSheet } from "../BrandForm";
import { OnPrimaryContext } from "../../lib/fontPolyfill";
import { colors } from "../../constants/theme";
import { DAYS, isTimeSlotPast, formatTime12, addMinutesWithOverflow, diffMinutes, addDays } from "../../lib/gameFormHelpers";
import CalendarPickerModal from "../CalendarPickerModal";
import SelectTimeRangeModal from "../SelectTimeRangeModal";
import { useSendTeamChallenge } from "../../hooks/useSquads";
import type { SquadListItem } from "../../lib/api/squads";
import type { TeamChallengeFormat } from "../../lib/api/teamChallenges";
import { challengeFormatsForSport } from "../../lib/teamChallengeFormats";

// Racquet sports are always played 1-a-side (Singles) or 2-a-side
// (Doubles) — a free-form "enter a number" field doesn't make sense there,
// so those sports get a plain 1/2 picker instead of the numeric text input
// every other (team-size) sport still uses.
const RACQUET_SPORTS = new Set(["padel", "tennis", "badminton", "pickleball", "table tennis"]);
import { getFriendlyErrorMessage } from "../../lib/friendlyError";


function requestKey() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === "x" ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function formatDateDisplay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function displayError(error: unknown) {
  return getFriendlyErrorMessage(error, "We couldn't send this challenge. Please try again.");
}

export default function TeamChallengeComposerModal({
  visible,
  senderTeams,
  opponent,
  initialFormat,
  onClose,
  onSent,
}: {
  visible: boolean;
  senderTeams: SquadListItem[];
  opponent: SquadListItem | null;
  initialFormat?: TeamChallengeFormat | null;
  onClose: () => void;
  onSent: () => void;
}) {
  const teamIds = useMemo(() => senderTeams.map((team) => team.id).sort(), [senderTeams]);
  const sendChallenge = useSendTeamChallenge(teamIds);
  const [senderSquadId, setSenderSquadId] = useState(senderTeams[0]?.id ?? "");
  const [venue, setVenue] = useState("");
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [date, setDate] = useState(DAYS[0]?.iso ?? "");
  const [time, setTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [format, setFormat] = useState<TeamChallengeFormat>("5v5");
  const [totalPlayers, setTotalPlayers] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(requestKey);
  const sportName = opponent?.sports?.name ?? "";
  const formats = useMemo(() => challengeFormatsForSport(sportName), [sportName]);
  const isRacquetSport = RACQUET_SPORTS.has(sportName.trim().toLowerCase());
  const matchingSenderTeams = useMemo(
    () => senderTeams.filter((team) => team.sport_id === opponent?.sport_id),
    [senderTeams, opponent?.sport_id]
  );

  useEffect(() => {
    if (!visible) return;
    setSenderSquadId(matchingSenderTeams[0]?.id ?? "");
    setVenue("");
    setLocationModalVisible(false);
    setDate(DAYS[0]?.iso ?? "");
    setTime("");
    setEndTime("");
    setDatePickerVisible(false);
    setTimePickerVisible(false);
    setFormat(initialFormat && formats.some((option) => option.value === initialFormat) ? initialFormat : formats[0]?.value ?? "5v5");
    setTotalPlayers("");
    setIdempotencyKey(requestKey());
    sendChallenge.reset();
  }, [visible, matchingSenderTeams, formats, initialFormat, sendChallenge.reset]);

  const totalPlayersValue = Number(totalPlayers);
  const totalPlayersValid = totalPlayers.length > 0 && Number.isInteger(totalPlayersValue) && totalPlayersValue >= 1 && totalPlayersValue <= 20;
  const valid = Boolean(
    opponent && matchingSenderTeams.some((team) => team.id === senderSquadId) && senderSquadId !== opponent.id && formats.some((option) => option.value === format) && venue.trim().length >= 2 &&
    date && time && endTime && endTime !== time && !isTimeSlotPast(date, time) && totalPlayersValid
  );
  const timeIsPast = !!date && !!time && isTimeSlotPast(date, time);

  async function submit() {
    if (!valid || !opponent) return;
    try {
      await sendChallenge.mutateAsync({
        senderSquadId,
        receiverSquadId: opponent.id,
        venue: venue.trim(),
        scheduledAt: new Date(`${date}T${time}:00+05:00`).toISOString(),
        // Same rule as Create Game: the match only runs into the next day
        // when the Start→End window itself crosses midnight.
        scheduledEndAt: (() => {
          const overflow = addMinutesWithOverflow(time, diffMinutes(time, endTime)).daysOverflow;
          const endDate = overflow > 0 ? addDays(date, overflow) : date;
          return new Date(`${endDate}T${endTime}:00+05:00`).toISOString();
        })(),
        matchFormat: format,
        sportId: opponent.sport_id!,
        idempotencyKey,
        totalPlayers: totalPlayersValue,
      });
      onSent();
    } catch {
      // Keep the form and idempotency key intact so retrying after a transient
      // network error cannot create a second challenge.
    }
  }

  const inputStyle = {
    minHeight: 52,
    paddingHorizontal: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    color: colors.ink,
    fontSize: 15,
  } as const;

  const seg = (selected: boolean) => ({
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 11,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: selected ? colors.primary : colors.surface,
    borderWidth: selected ? 0 : 1,
    borderColor: colors.border,
  });
  const segText = (selected: boolean) => ({ fontSize: 12, color: selected ? colors.onPrimary : colors.inkSecondary });

  // Location — the same picker as Create Game (a venue from the app, or a
  // place on the map); the picked place's name is sent as the venue text.
  const openLocationModal = () => {
    Keyboard.dismiss();
    setLocationModalVisible(true);
  };

  // Brandbook "Send Challenge" bottom sheet — same fields and submit logic.
  return (
    <>
    <BrandSheet
      visible={visible}
      onClose={onClose}
      title="Send Challenge"
      subtitle={`Challenge ${opponent?.name ?? "Team"}`}
      footer={
        <View>
          {sendChallenge.error ? <Text className="mb-2 text-sm" style={{ color: colors.danger }}>{displayError(sendChallenge.error)}</Text> : null}
          <View className="flex-row" style={{ gap: 8 }}>
            <BrandButton label="Cancel" kind="out" onPress={onClose} disabled={sendChallenge.isPending} style={{ flex: 1 }} />
            <BrandButton label={sendChallenge.isPending ? "Sending…" : "Send Challenge"} onPress={submit} disabled={!valid} loading={sendChallenge.isPending} style={{ flex: 1 }} />
          </View>
        </View>
      }
    >
      {senderTeams.length > 1 ? (
        <>
          <BrandLabel>Challenge from</BrandLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {matchingSenderTeams.map((team) => {
              const selected = team.id === senderSquadId;
              return (
                <OnPrimaryContext.Provider key={team.id} value={selected}>
                  <Pressable onPress={() => setSenderSquadId(team.id)} style={seg(selected)}>
                    {selected ? <SunsetBackdrop radius={11} /> : null}
                    <Text className="font-bold" style={segText(selected)} numberOfLines={1}>{team.name}</Text>
                  </Pressable>
                </OnPrimaryContext.Provider>
              );
            })}
          </ScrollView>
        </>
      ) : matchingSenderTeams[0] ? (
        <>
          <BrandLabel>Sending as</BrandLabel>
          <BrandInputBox>
            <Text className="text-ink" style={{ fontSize: 13.5 }} numberOfLines={1}>{matchingSenderTeams[0].name}</Text>
          </BrandInputBox>
        </>
      ) : null}

      <BrandLabel style={{ marginTop: 14 }}>Location</BrandLabel>
      <BrandInputBox icon="location-outline" onPress={openLocationModal}>
        <Text numberOfLines={1} style={{ fontSize: 13.5, color: venue ? colors.ink : colors.muted }}>
          {venue || "Tap to set location"}
        </Text>
      </BrandInputBox>

      {/* Date + Time — same fields as Create Game. */}
      <BrandLabel style={{ marginTop: 14 }}>Date</BrandLabel>
      <BrandInputBox icon="calendar-outline" onPress={() => { Keyboard.dismiss(); setDatePickerVisible(true); }}>
        <Text numberOfLines={1} className="text-ink" style={{ fontSize: 13.5 }}>
          {date ? formatDateDisplay(date) : "Select Date"}
        </Text>
      </BrandInputBox>

      <BrandLabel style={{ marginTop: 14 }}>Time</BrandLabel>
      <BrandInputBox icon="time-outline" onPress={() => { Keyboard.dismiss(); setTimePickerVisible(true); }} active={timeIsPast}>
        <Text numberOfLines={1} style={{ fontSize: 13.5, color: time ? colors.ink : colors.muted }}>
          {time && endTime ? `${formatTime12(time)} – ${formatTime12(endTime)}` : "Select Time"}
        </Text>
      </BrandInputBox>
      {timeIsPast ? (
        <Text className="mt-1.5 text-xs" style={{ color: colors.danger }}>That time has already passed. Pick a later time.</Text>
      ) : time && endTime && time === endTime ? (
        <Text className="mt-1.5 text-xs" style={{ color: colors.danger }}>End time must be different from the start time.</Text>
      ) : null}

      <BrandLabel style={{ marginTop: 14 }}>{`${sportName} format`}</BrandLabel>
      <BrandSegRow>
        {formats.map(({ value, label }) => (
          <BrandSeg key={value} label={label} selected={format === value} onPress={() => setFormat(value)} style={{ flexGrow: 1 }} />
        ))}
      </BrandSegRow>

      <BrandLabel style={{ marginTop: 14 }}>Total players</BrandLabel>
      {isRacquetSport ? (
        <BrandSegRow>
          {["1", "2"].map((value) => (
            <BrandSeg key={value} label={value} selected={totalPlayers === value} onPress={() => setTotalPlayers(value)} style={{ flex: 1 }} />
          ))}
        </BrandSegRow>
      ) : (
        <>
          <BrandInputBox active={totalPlayers.length > 0 && !totalPlayersValid}>
            <TextInput
              value={totalPlayers}
              onChangeText={(value) => setTotalPlayers(value.replace(/[^0-9]/g, "").slice(0, 2))}
              placeholder="e.g. 11"
              placeholderTextColor={colors.muted}
              style={{ color: colors.ink, fontSize: 13.5, paddingVertical: 12 }}
              keyboardType="number-pad"
              maxLength={2}
              returnKeyType="done"
            />
          </BrandInputBox>
          {totalPlayers.length > 0 && !totalPlayersValid ? (
            <Text className="mt-1.5 text-xs" style={{ color: colors.danger }}>Enter a number from 1 to 20</Text>
          ) : null}
        </>
      )}
      {/* Pickers live INSIDE the sheet so iOS opens them on top of it (a
          second Modal next to an open one is refused on iPhone). */}
      <CalendarPickerModal
        visible={datePickerVisible}
        onClose={() => setDatePickerVisible(false)}
        value={date || todayIso()}
        title="Select Date"
        minDateIso={todayIso()}
        onConfirm={(iso) => setDate(iso)}
      />
      <SelectTimeRangeModal
        visible={timePickerVisible}
        onClose={() => setTimePickerVisible(false)}
        initialStartTime={time || "17:00"}
        initialEndTime={endTime || (time ? addMinutesWithOverflow(time, 120).time : "19:00")}
        description="Set the challenge match's start time and end time."
        onConfirm={(start, end) => {
          setTime(start);
          setEndTime(end);
          setTimePickerVisible(false);
        }}
      />
      <LocationChoiceModal
        visible={locationModalVisible}
        onClose={() => setLocationModalVisible(false)}
        sportId={opponent?.sport_id ?? null}
        onConfirm={(result) => setVenue((result.kind === "venue" ? result.label : result.name).slice(0, 160))}
      />
    </BrandSheet>
    </>
  );
}
