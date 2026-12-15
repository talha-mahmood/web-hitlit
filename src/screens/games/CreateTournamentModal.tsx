import { useEffect, useState, type ReactNode } from "react";
import { useSportFilterStore } from "../../store/sportFilterStore";
import BrandHeader from "../../components/BrandHeader";
import { Modal, View, Text, Pressable, ScrollView, TextInput, Alert, ActivityIndicator } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, primaryButtonShadow } from "../../constants/theme";
import { BrandButton, BrandInputBox, BrandLabel, BrandSeg, BrandSegRow, BrandSheet, BrandStepper } from "../../components/BrandForm";
import GradientFill from "../../components/GradientFill";
import { getSportIcon } from "../../lib/sportIcons";
import LocationChoiceModal, { type LocationChoiceResult } from "../../components/LocationChoiceModal";
import CalendarPickerModal from "../../components/CalendarPickerModal";
import { useSports } from "../../hooks/useSports";
import { useCreateGame } from "../../hooks/useGames";
import { useAuthStore } from "../../store/authStore";
import { isCricketFamily } from "../../lib/api/sports";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter, TITLE_MAX_LENGTH } from "../../lib/nameValidation";
import { NUMBER_OF_TEAMS_OPTIONS, PLAYERS_PER_TEAM_OPTIONS, MAX_PLAYERS_PER_TEAM_CRICKET_FOOTBALL, addMinutesWithOverflow, addDays, diffMinutes, dailyHoursForWindow, isTimeSlotPast, formatTime12 } from "../../lib/gameFormHelpers";
import SelectTimeRangeModal from "../../components/SelectTimeRangeModal";
import { distributeTeamsIntoGroups } from "../../lib/tournamentFixtures";
import { createTournamentTeamPlaceholders } from "../../lib/api/tournamentTeams";
import { createPools } from "../../lib/api/tournamentPools";
import { generateMatches, generatePoolMatches } from "../../lib/api/tournamentMatches";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import type { ImagePickerAsset } from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import CreateImagePickerCard, { uploadCreatedImage } from "../../components/CreateImagePickerCard";
import { BrandGameTile } from "../../components/BrandSportVisual";
import { supabase } from "../../lib/supabase";
import { useSelectPulse } from "../../lib/useSelectPulse";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";
import PaymentDetailsField, { EntryFeeField } from "../../components/PaymentDetailsField";
import { EMPTY_PAYMENT_DETAILS, savePaymentDetailsAfterCreate, type PaymentDetailsInput } from "../../lib/api/paymentReceipts";
import type { Database } from "../../types/database.types";

type TournamentFormat = Database["public"]["Enums"]["tournament_format_type"];
type Nav = NativeStackNavigationProp<GamesStackParamList>;

// Same Knockout/League/Groups+Knockout/Manual definitions CreateGameScreen's
// own tournament form uses — duplicated here (rather than imported) to keep
// that already-stable screen completely untouched. The stored value stays
// "POOL" for Groups + Knockout, matching the DB enum everywhere else.
const FORMAT_OPTIONS: { value: TournamentFormat; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: "KNOCKOUT", label: "Knockout", icon: "trophy" },
  { value: "LEAGUE", label: "League", icon: "grid-outline" },
  { value: "POOL", label: "Groups + Knockout", icon: "people" },
  { value: "MANUAL", label: "Manual", icon: "construct-outline" },
];

// Default group count for a given team total — teams/3 clamped to a
// sensible 2-4 range; the host can rename/resize groups afterward from the
// Manage tab's existing Groups panel.
function recommendGroupCount(totalTeams: number): number {
  return Math.min(4, Math.max(2, Math.round(totalTeams / 3)));
}

function indexToLetters(i: number): string {
  let n = i;
  let out = "";
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

// Compact label above a field — matches the reference screenshot's layout
// (label above, plain field below, no boxed card) using this app's own
// brand color instead of the screenshot's literal accent color.
function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <Text className="font-semibold mb-2" style={{ color: colors.primary, fontSize: 13, letterSpacing: 0.2 }}>
      {label}
      {required && <Text style={{ color: "#EF4444" }}> *</Text>}
    </Text>
  );
}

// A single underlined row — no border box/fill, just a bottom rule — used
// for every field in this compact, single-screen layout (text fields and
// tap-to-open fields alike).
function UnderlineRow({ children }: { children: ReactNode }) {
  return (
    <View style={{ borderBottomWidth: 1.5, borderBottomColor: colors.border, paddingBottom: 8 }}>{children}</View>
  );
}

function TapField({ value, placeholder, onPress }: { value: string | null; placeholder: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      <Text style={{ color: value ? colors.ink : colors.muted, fontSize: 16, fontWeight: value ? "600" : "400" }} numberOfLines={1}>
        {value ?? placeholder}
      </Text>
    </Pressable>
  );
}

// Compact horizontal chip — used for Sport Type and Tournament Type so both
// fit in one scrolling row instead of a tall stacked list, keeping the
// whole form to a single screen with no vertical scroll.
function CompactChip({
  icon,
  iconSet,
  label,
  selected,
  onPress,
}: {
  icon: string;
  iconSet: "ion" | "mci";
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center rounded-xl px-3.5 py-2.5"
      style={{
        gap: 6,
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primaryLight : colors.surface,
      }}
    >
      {iconSet === "ion" ? (
        <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={14} color={selected ? colors.primaryDark : colors.muted} />
      ) : (
        <MaterialCommunityIcons name={icon as keyof typeof MaterialCommunityIcons.glyphMap} size={14} color={selected ? colors.primaryDark : colors.muted} />
      )}
      <Text className="text-sm font-semibold" style={{ color: selected ? colors.primaryDark : colors.ink }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function CountChip({ n, selected, onPress, suffix }: { n: number; selected: boolean; onPress: () => void; suffix?: string }) {
  const pulseStyle = useSelectPulse(selected);
  return (
    <Animated.View style={pulseStyle}>
      <Pressable
        onPress={onPress}
        style={{
          borderWidth: 1.5,
          borderRadius: 16,
          borderColor: selected ? colors.primary : colors.border,
        }}
      >
        {selected ? (
          <GradientFill className="w-12 py-2.5 rounded-2xl items-center">
            <Text className="text-sm font-medium text-jazba-white">{n}{suffix ?? ""}</Text>
          </GradientFill>
        ) : (
          <View className="w-12 py-2.5 rounded-2xl items-center" style={{ backgroundColor: colors.surface }}>
            <Text className="text-sm font-medium text-ink">{n}{suffix ?? ""}</Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function formatDateDisplay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// `openedOver`: "list" (default) — opened from the Games/Tournaments list,
// which the new game's page replaces; "home" — opened straight from Home's
// Create (+) button, so the new game's page is pushed on top of Home.
export default function CreateTournamentModal({
  visible,
  onClose,
  openedOver = "list",
}: {
  visible: boolean;
  onClose: () => void;
  openedOver?: "list" | "home";
}) {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const createGame = useCreateGame();
  const queryClient = useQueryClient();
  const [imageAsset, setImageAsset] = useState<ImagePickerAsset | null>(null);
  const { data: sports } = useSports();

  const [title, setTitle] = useState("");
  const [sportId, setSportId] = useState<string | null>(() => useSportFilterStore.getState().sportId);
  // Defaults to the app-wide sport pick (sportFilterStore) — also when it
  // changed since this sheet was first mounted.
  const globalSportId = useSportFilterStore((s) => s.sportId);
  useEffect(() => {
    if (visible && !sportId && globalSportId && (sports ?? []).some((s) => s.id === globalSportId)) setSportId(globalSportId);
  }, [visible, sportId, globalSportId, sports]);
  const [location, setLocation] = useState<LocationChoiceResult | null>(null);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  // Required — starts empty so the host has to pick the day.
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState<string | null>(null);
  const [startDatePickerVisible, setStartDatePickerVisible] = useState(false);
  const [endDatePickerVisible, setEndDatePickerVisible] = useState(false);
  // Start/End time ("HH:MM") — picked with the same Select Time wheel as the
  // tournament's own detail page; required.
  const [startTime, setStartTime] = useState<string | null>(null);
  const [endTime, setEndTime] = useState<string | null>(null);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [tournamentFormat, setTournamentFormat] = useState<TournamentFormat | null>(null);
  const [numberOfTeams, setNumberOfTeams] = useState<number | null>(null);
  const [playersPerTeam, setPlayersPerTeam] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsInput>(EMPTY_PAYMENT_DETAILS);

  const selectedSportName = sports?.find((s) => s.id === sportId)?.name ?? null;
  const isCricketSport = isCricketFamily(selectedSportName);
  const isFootballSport = (selectedSportName ?? "").toLowerCase().includes("football");
  const playersPerTeamOptions = isCricketSport
    ? PLAYERS_PER_TEAM_OPTIONS.filter((n) => n !== 1 && n <= MAX_PLAYERS_PER_TEAM_CRICKET_FOOTBALL)
    : !isFootballSport && selectedSportName
      ? PLAYERS_PER_TEAM_OPTIONS.slice(0, 2)
      : PLAYERS_PER_TEAM_OPTIONS.filter((n) => n <= MAX_PLAYERS_PER_TEAM_CRICKET_FOOTBALL);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const locationLabel = location?.kind === "venue" ? location.label : location?.kind === "manual" ? location.name : null;

  const handleCreate = async () => {
    if (!userId) return;
    if (!isValidName(title)) {
      Alert.alert("Invalid Name", `Tournament name must be ${NAME_REQUIREMENT_HINT}.`);
      return;
    }
    if (!sportId) {
      Alert.alert("Missing Info", "Please select a sport.");
      return;
    }
    if (!tournamentFormat) {
      Alert.alert("Missing Info", "Please select a tournament type.");
      return;
    }
    if (!startDate) {
      Alert.alert("Missing Info", "Please select a start date.");
      return;
    }
    if (!startTime || !endTime) {
      Alert.alert("Missing Info", "Please select a time.");
      return;
    }
    if (isTimeSlotPast(startDate, startTime)) {
      Alert.alert("Invalid Time", "That start time has already passed. Please pick a later time.");
      return;
    }
    if (!endDate) {
      Alert.alert("Missing Info", "Please select an end date.");
      return;
    }
    const teams = numberOfTeams ?? 0;
    const perTeam = playersPerTeam ?? 0;
    if (teams < 2 || perTeam < 1) {
      Alert.alert("Missing Info", "Please select total teams and team size.");
      return;
    }
    if (tournamentFormat === "POOL" && teams < 4) {
      Alert.alert("Missing Info", "Groups + Knockout needs at least 4 teams.");
      return;
    }
    if (!imageAsset) {
      Alert.alert("Missing Info", "Please upload a banner image for your tournament.");
      return;
    }
    setSubmitting(true);

    // Daily timing isn't collected in this simplified form, so the last day
    // always closes at 23:59:59 — for a single-day tournament too. (A fixed
    // 2-hour window used to auto-complete a same-day tournament at 11 am,
    // which dropped its Join/Manage tabs and locked every team slot before
    // the host had even finished setting it up.)
    // Same as saving "Select Time" on the tournament's detail page: End Time
    // is stored as picked; a multi-day tournament keeps its End Date, a
    // single-day one only runs into the next day if Start→End crosses
    // midnight.
    const dailyHoursValue = dailyHoursForWindow(startTime, endTime);
    const dayEnd = addMinutesWithOverflow(startTime, diffMinutes(startTime, endTime));
    const isMultiDay = !!endDate && endDate !== startDate;
    const endDateValue = isMultiDay ? endDate : dayEnd.daysOverflow > 0 ? addDays(startDate, dayEnd.daysOverflow) : null;
    const endTimeValue = `${endTime}:00`;

    const teamNames = Array.from({ length: teams }, (_, i) => `Team ${indexToLetters(i)}`);
    let navigatedAway = false;

    try {
      const game = await createGame.mutateAsync({
        creatorId: userId,
        title: capitalizeFirstLetter(title),
        sportId,
        venueId: location?.kind === "venue" ? location.venueId : null,
        customVenueName: location?.kind === "manual" ? location.name : null,
        customVenueLat: location?.kind === "manual" ? location.lat : null,
        customVenueLng: location?.kind === "manual" ? location.lng : null,
        gameDate: startDate,
        endDate: endDateValue,
        startTime: `${startTime}:00`,
        endTime: endTimeValue,
        maxPlayers: teams * perTeam,
        skillLevel: null,
        visibility: "public",
        gender: "mixed",
        description: "",
        entryFee: 0,
        gameType: "TOURNAMENT",
        numberOfTeams: teams,
        playersPerTeam: perTeam,
        tournamentFormat,
        dailyHours: dailyHoursValue,
        poolQualifiersPerGroup: tournamentFormat === "POOL" ? 2 : null,
        season: null,
      });

      // Optional custom image — see CreateGameModal. Uploaded once the
      // tournament exists; none picked → the generated visual shows.
      if (imageAsset) {
        try {
          const iconUrl = await uploadCreatedImage(imageAsset, "game-icons", game.id);
          const { error: iconError } = await supabase.from("games").update({ cover_url: iconUrl }).eq("id", game.id);
          if (iconError) throw new Error(iconError.message);
          queryClient.invalidateQueries({ queryKey: ["games"] });
          queryClient.invalidateQueries({ queryKey: ["game", game.id] });
        } catch (iconErr) {
          Alert.alert("Image not uploaded", getFriendlyErrorMessage(iconErr, "Your tournament was created, but the cover image couldn't be uploaded."));
        }
      }

      await savePaymentDetailsAfterCreate("game", game.id, paymentDetails, "tournament");

      if (openedOver === "home") navigation.navigate("TournamentMatches", { gameId: game.id });
      else navigation.replace("TournamentMatches", { gameId: game.id });
      navigatedAway = true;
      onClose();

      if (tournamentFormat === "POOL") {
        const groupCount = recommendGroupCount(teams);
        const groupNames = Array.from({ length: groupCount }, (_, i) => `Group ${indexToLetters(i)}`);
        const createdPools = await createPools(game.id, groupNames);
        const groupSizes = distributeTeamsIntoGroups(teams, createdPools.length);
        const poolIds: string[] = [];
        createdPools.forEach((pool, gi) => {
          for (let k = 0; k < groupSizes[gi]; k++) poolIds.push(pool.id);
        });
        const createdTeams = await createTournamentTeamPlaceholders(game.id, teamNames, poolIds);
        await generatePoolMatches(
          game.id,
          createdPools.map((pool) => ({
            poolId: pool.id,
            teams: createdTeams.filter((t) => t.pool_id === pool.id).map((t) => ({ id: t.id, name: t.name })),
          }))
        );
      } else if (tournamentFormat === "MANUAL") {
        await createTournamentTeamPlaceholders(game.id, teamNames);
      } else {
        const createdTeams = await createTournamentTeamPlaceholders(game.id, teamNames);
        await generateMatches(game.id, tournamentFormat, createdTeams.map((t) => ({ id: t.id, name: t.name })));
      }
      // The hub opened above before these teams/matches existed — refresh
      // it so Team A/B show without having to switch tabs.
      queryClient.invalidateQueries({ queryKey: ["tournamentTeams", game.id] });
      queryClient.invalidateQueries({ queryKey: ["tournamentMatches", game.id] });
      queryClient.invalidateQueries({ queryKey: ["tournamentPools", game.id] });
      queryClient.invalidateQueries({ queryKey: ["game", game.id] });
    } catch (err) {
      Alert.alert(
        "Error",
        navigatedAway
          ? getFriendlyErrorMessage(err, "The tournament was created, but finishing setup (teams/matches) failed. You can keep going from its detail page.")
          : getFriendlyErrorMessage(err, "Could not create tournament. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const teamOptions = NUMBER_OF_TEAMS_OPTIONS.filter((n) => (tournamentFormat === "POOL" ? n >= 4 : true));
  const teamsIdx = numberOfTeams == null ? -1 : teamOptions.indexOf(numberOfTeams);
  const sizeIdx = playersPerTeam == null ? -1 : playersPerTeamOptions.indexOf(playersPerTeam);

  return (
    <>
      <BrandSheet
        visible={visible}
        onClose={handleClose}
        title="Create Tournament"
        footer={<BrandButton label="Create Tournament" onPress={handleCreate} loading={submitting} />}
      >
        <View style={{ marginBottom: 14 }}>
          <CreateImagePickerCard
            asset={imageAsset}
            onChange={setImageAsset}
            title={title.trim() || "Your Tournament"}
            preview={<BrandGameTile id={title.trim() || "new-tournament"} sport={selectedSportName} size={64} />}
            required
          />
        </View>
        <BrandLabel required>Tournament Name</BrandLabel>
        <BrandInputBox>
          <TextInput maxLength={TITLE_MAX_LENGTH}
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Summer Premier League"
            placeholderTextColor={colors.muted}
            style={{ color: colors.ink, fontSize: 13.5, paddingVertical: 12 }}
          />
        </BrandInputBox>

        <BrandLabel required style={{ marginTop: 14 }}>Sport Type</BrandLabel>
        <BrandSegRow>
          {(sports ?? []).map((s) => (
            <BrandSeg key={s.id} label={s.name} selected={sportId === s.id} onPress={() => setSportId(s.id)} style={{ flexGrow: 1 }} />
          ))}
        </BrandSegRow>

        <BrandLabel style={{ marginTop: 14 }}>Location</BrandLabel>
        <BrandInputBox icon="location-outline" onPress={() => setLocationModalVisible(true)}>
          <Text numberOfLines={1} style={{ fontSize: 13.5, color: locationLabel ? colors.ink : colors.muted }}>
            {locationLabel ?? "Tap to set location"}
          </Text>
        </BrandInputBox>

        <View className="flex-row" style={{ gap: 8, marginTop: 14 }}>
          <View style={{ flex: 1 }}>
            <BrandLabel required>Start Date</BrandLabel>
            <BrandInputBox icon="calendar-outline" onPress={() => setStartDatePickerVisible(true)}>
              <Text numberOfLines={1} style={{ fontSize: 13.5, color: startDate ? colors.ink : colors.muted }}>
                {startDate ? formatDateDisplay(startDate) : "Select date"}
              </Text>
            </BrandInputBox>
          </View>
          <View style={{ flex: 1 }}>
            <BrandLabel required>End Date</BrandLabel>
            <BrandInputBox icon="calendar-outline" onPress={() => setEndDatePickerVisible(true)}>
              <Text numberOfLines={1} style={{ fontSize: 13.5, color: endDate ? colors.ink : colors.muted }}>
                {endDate ? formatDateDisplay(endDate) : "Select"}
              </Text>
            </BrandInputBox>
          </View>
        </View>

        <BrandLabel required style={{ marginTop: 14 }}>Time</BrandLabel>
        <BrandInputBox icon="time-outline" onPress={() => setTimePickerVisible(true)}>
          <Text numberOfLines={1} style={{ fontSize: 13.5, color: startTime && endTime ? colors.ink : colors.muted }}>
            {startTime && endTime ? `${formatTime12(startTime)} – ${formatTime12(endTime)}` : "Select Time"}
          </Text>
        </BrandInputBox>

        <BrandLabel required style={{ marginTop: 14 }}>Tournament Type</BrandLabel>
        <BrandSegRow>
          {FORMAT_OPTIONS.map((f) => (
            <BrandSeg
              key={f.value}
              label={f.label}
              selected={tournamentFormat === f.value}
              onPress={() => setTournamentFormat(f.value)}
              style={{ flexGrow: 1 }}
            />
          ))}
        </BrandSegRow>

        <BrandStepper
          label="Total Teams"
          style={{ marginTop: 10, paddingLeft: 0 }}
          value={numberOfTeams ?? "–"}
          minusDisabled={teamsIdx <= 0}
          plusDisabled={teamsIdx >= teamOptions.length - 1}
          onMinus={() => {
            if (teamsIdx > 0) setNumberOfTeams(teamOptions[teamsIdx - 1]);
          }}
          onPlus={() => {
            if (teamsIdx < teamOptions.length - 1) setNumberOfTeams(teamOptions[teamsIdx + 1]);
          }}
        />
        <BrandStepper
          label="Team Size"
          style={{ paddingLeft: 0 }}
          value={playersPerTeam ?? "–"}
          minusDisabled={sizeIdx <= 0}
          plusDisabled={sizeIdx >= playersPerTeamOptions.length - 1}
          onMinus={() => {
            if (sizeIdx > 0) setPlayersPerTeam(playersPerTeamOptions[sizeIdx - 1]);
          }}
          onPlus={() => {
            if (sizeIdx < playersPerTeamOptions.length - 1) setPlayersPerTeam(playersPerTeamOptions[sizeIdx + 1]);
          }}
        />

        <EntryFeeField value={paymentDetails} onChange={setPaymentDetails} perTeam />
        <PaymentDetailsField value={paymentDetails} onChange={setPaymentDetails} />

        {/* Pickers live INSIDE the sheet so iOS opens them on top of it (a
          second Modal next to an open one is refused on iPhone). */}
        <LocationChoiceModal
          visible={locationModalVisible}
          onClose={() => setLocationModalVisible(false)}
          sportId={sportId}
          onConfirm={(result) => setLocation(result)}
        />
        <SelectTimeRangeModal
          visible={timePickerVisible}
          onClose={() => setTimePickerVisible(false)}
          initialStartTime={startTime ?? "09:00"}
          initialEndTime={endTime ?? "10:00"}
          description="Set your tournament's start time and end time."
          onConfirm={(start, end) => {
            setStartTime(start);
            setEndTime(end);
            setTimePickerVisible(false);
          }}
        />
        <CalendarPickerModal
          visible={startDatePickerVisible}
          onClose={() => setStartDatePickerVisible(false)}
          value={startDate || todayIso()}
          title="Select Start Date"
          minDateIso={todayIso()}
          onConfirm={(iso) => {
            setStartDate(iso);
            if (endDate && endDate < iso) setEndDate(null);
          }}
        />
        <CalendarPickerModal
          visible={endDatePickerVisible}
          onClose={() => setEndDatePickerVisible(false)}
          value={endDate ?? (startDate || todayIso())}
          title="Select End Date"
          minDateIso={startDate || todayIso()}
          onConfirm={(iso) => setEndDate(iso)}
        />
      </BrandSheet>
    </>
  );
}
