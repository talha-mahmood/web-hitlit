import { useEffect, useState, type ReactNode } from "react";
import { useSportFilterStore } from "../../store/sportFilterStore";
import { Modal, View, Text, Pressable, ScrollView, TextInput, Alert, ActivityIndicator, Keyboard } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, primaryButtonShadow } from "../../constants/theme";
import { BrandButton, BrandInputBox, BrandLabel, BrandSeg, BrandSegRow, BrandSheet, BrandStepper } from "../../components/BrandForm";
import GradientFill from "../../components/GradientFill";
import { getSportIcon } from "../../lib/sportIcons";
import { useSelectPulse } from "../../lib/useSelectPulse";
import LocationChoiceModal, { type LocationChoiceResult } from "../../components/LocationChoiceModal";
import CalendarPickerModal from "../../components/CalendarPickerModal";
import { useSports } from "../../hooks/useSports";
import { useCreateGame } from "../../hooks/useGames";
import { useAuthStore } from "../../store/authStore";
import { isCricketFamily } from "../../lib/api/sports";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter, TITLE_MAX_LENGTH } from "../../lib/nameValidation";
import { PLAYERS_PER_TEAM_OPTIONS, MAX_PLAYERS_PER_TEAM_CRICKET_FOOTBALL, addMinutesWithOverflow, addDays, diffMinutes, dailyHoursForWindow, isTimeSlotPast, formatTime12 } from "../../lib/gameFormHelpers";
import SelectTimeRangeModal from "../../components/SelectTimeRangeModal";
import { addHostToFirstTeam, createTournamentTeamPlaceholders } from "../../lib/api/tournamentTeams";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { squadFillTournamentTeam } from "../../lib/api/squadTeamFill";
import AddMatchTeamModal, { AddTeamButton, AddedTeamChip, type AddedMatchTeam } from "../../components/AddMatchTeamModal";
import type { MatchSport } from "../../components/AddPlayersFromGroupModal";
import type { ImagePickerAsset } from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import CreateImagePickerCard, { uploadCreatedImage } from "../../components/CreateImagePickerCard";
import { BrandGameTile } from "../../components/BrandSportVisual";
import { supabase } from "../../lib/supabase";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";
import PaymentDetailsField, { EntryFeeField } from "../../components/PaymentDetailsField";
import { EMPTY_PAYMENT_DETAILS, savePaymentDetailsAfterCreate, type PaymentDetailsInput } from "../../lib/api/paymentReceipts";

type Nav = NativeStackNavigationProp<GamesStackParamList>;

// Same compact, single-screen, no-vertical-scroll field style Create
// Tournament uses — duplicated here rather than shared, to keep that
// already-stable popup completely untouched.

function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <Text className="font-semibold mb-2" style={{ color: colors.primary, fontSize: 13, letterSpacing: 0.2 }}>
      {label}
      {required && <Text style={{ color: "#EF4444" }}> *</Text>}
    </Text>
  );
}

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
export default function CreateGameModal({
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
  const [date, setDate] = useState("");
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  // Start/End time ("HH:MM") — picked with the same Select Time wheel as the
  // game's own detail page; required.
  const [startTime, setStartTime] = useState<string | null>(null);
  const [endTime, setEndTime] = useState<string | null>(null);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [playersPerTeam, setPlayersPerTeam] = useState<number | null>(null);
  // "Create as": a Player (the host starts out on Team A — the default) or
  // only the Host (manages the game, isn't put on a team).
  const [createAs, setCreateAs] = useState<"player" | "team">("player");
  // Create as a Team: the host's own team, claimed into Team A once the game
  // exists — same as "Add Team" on a tournament's Join tab.
  const [hostTeam, setHostTeam] = useState<AddedMatchTeam | null>(null);
  const [addTeamOpen, setAddTeamOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsInput>(EMPTY_PAYMENT_DETAILS);

  const selectedSportName = sports?.find((s) => s.id === sportId)?.name ?? null;
  const isCricketSport = isCricketFamily(selectedSportName);
  const isFootballSport = (selectedSportName ?? "").toLowerCase().includes("football");
  const matchSport: MatchSport | undefined = isCricketSport
    ? "cricket"
    : (["football", "badminton", "padel", "tennis", "pickleball", "table tennis"] as const).find(
        (s) => s === (selectedSportName ?? "").trim().toLowerCase()
      );
  // The picked lineup is for this sport and exactly this team size — start
  // over if either changes.
  useEffect(() => {
    setHostTeam(null);
  }, [sportId, playersPerTeam]);
  const playersPerTeamOptions = isCricketSport
    ? PLAYERS_PER_TEAM_OPTIONS.filter((n) => n !== 1 && n <= MAX_PLAYERS_PER_TEAM_CRICKET_FOOTBALL)
    : !isFootballSport && selectedSportName
      ? PLAYERS_PER_TEAM_OPTIONS.slice(0, 2)
      : PLAYERS_PER_TEAM_OPTIONS.filter((n) => n <= MAX_PLAYERS_PER_TEAM_CRICKET_FOOTBALL);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  // Close the Game Name keyboard before the Location popup opens — opening
  // it while the keyboard is still up makes the popup's keyboard-avoiding
  // layout resize back and forth (visible blinking).
  const openLocationModal = () => {
    if (!Keyboard.isVisible()) {
      setLocationModalVisible(true);
      return;
    }
    let opened = false;
    const open = () => {
      if (opened) return;
      opened = true;
      sub.remove();
      setLocationModalVisible(true);
    };
    const sub = Keyboard.addListener("keyboardDidHide", open);
    setTimeout(open, 350);
    Keyboard.dismiss();
  };

  const locationLabel = location?.kind === "venue" ? location.label : location?.kind === "manual" ? location.name : null;

  const handleCreate = async () => {
    if (!userId) return;
    if (!isValidName(title)) {
      Alert.alert("Invalid Name", `Game name must be ${NAME_REQUIREMENT_HINT}.`);
      return;
    }
    if (!sportId) {
      Alert.alert("Missing Info", "Please select a sport.");
      return;
    }
    const perTeam = playersPerTeam ?? 0;
    if (perTeam < 1) {
      Alert.alert("Missing Info", "Please select a team size.");
      return;
    }
    if (!date) {
      Alert.alert("Missing Info", "Please select a date.");
      return;
    }
    if (!startTime || !endTime) {
      Alert.alert("Missing Info", "Please select a time.");
      return;
    }
    if (isTimeSlotPast(date, startTime)) {
      Alert.alert("Invalid Time", "That start time has already passed. Please pick a later time.");
      return;
    }
    setSubmitting(true);

    // Same as saving "Select Time" on the game's detail page: End Time is
    // stored as picked, and the game only runs into the next day if the
    // Start→End window itself crosses midnight.
    const dailyHoursValue = dailyHoursForWindow(startTime, endTime);
    const dayEnd = addMinutesWithOverflow(startTime, diffMinutes(startTime, endTime));
    const endDateValue = dayEnd.daysOverflow > 0 ? addDays(date, dayEnd.daysOverflow) : null;
    const endTimeValue = `${endTime}:00`;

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
        gameDate: date,
        endDate: endDateValue,
        startTime: `${startTime}:00`,
        endTime: endTimeValue,
        maxPlayers: perTeam * 2,
        skillLevel: null,
        visibility: "public",
        gender: "mixed",
        description: "",
        entryFee: 0,
        gameType: "REGULAR",
        numberOfTeams: 2,
        playersPerTeam: perTeam,
        tournamentFormat: null,
        dailyHours: dailyHoursValue,
        poolQualifiersPerGroup: null,
        joinMode: createAs,
      });

      // Optional custom image — uploaded once the game exists (game-icons
      // RLS checks the creator via this row). No image → icon_url stays
      // null and the generated visual shows. A failed upload doesn't undo
      // the create; it can be added later from Edit.
      if (imageAsset) {
        try {
          const iconUrl = await uploadCreatedImage(imageAsset, "game-icons", game.id);
          const { error: iconError } = await supabase.from("games").update({ cover_url: iconUrl }).eq("id", game.id);
          if (iconError) throw new Error(iconError.message);
          queryClient.invalidateQueries({ queryKey: ["games"] });
          queryClient.invalidateQueries({ queryKey: ["game", game.id] });
        } catch (iconErr) {
          Alert.alert("Image not uploaded", getFriendlyErrorMessage(iconErr, "Your game was created, but the cover image couldn't be uploaded."));
        }
      }

      await savePaymentDetailsAfterCreate("game", game.id, paymentDetails, "game");

      if (openedOver === "home") navigation.navigate("TournamentMatches", { gameId: game.id });
      else navigation.replace("TournamentMatches", { gameId: game.id });
      navigatedAway = true;
      onClose();

      const gameTeams = await createTournamentTeamPlaceholders(game.id, ["Team A", "Team B"]);
      // Created as a Player: the host starts out on Team A and players join
      // one by one. Created as a Team: both slots start empty and whole teams
      // claim them with "Add Team", like a tournament.
      if (createAs === "player") await addHostToFirstTeam(gameTeams, userId);
      else if (hostTeam) {
        const teamA = gameTeams.find((t) => t.name === "Team A") ?? gameTeams[0];
        if (teamA) {
          await squadFillTournamentTeam(
            teamA.id,
            hostTeam.squadId,
            hostTeam.players.map((p) => p.userId),
            hostTeam.name
          );
        }
      }
      queryClient.invalidateQueries({ queryKey: ["tournamentTeams", game.id] });
    } catch (err) {
      Alert.alert(
        "Error",
        navigatedAway
          ? getFriendlyErrorMessage(err, "The game was created, but finishing setup (teams) failed. You can keep going from its page.")
          : getFriendlyErrorMessage(err, "Could not create game. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const sizeIdx = playersPerTeam == null ? -1 : playersPerTeamOptions.indexOf(playersPerTeam);

  return (
    <>
      <BrandSheet
        visible={visible}
        onClose={handleClose}
        title="Create Game"
        footer={<BrandButton label="Create Game" onPress={handleCreate} loading={submitting} />}
      >
        <View style={{ marginBottom: 14 }}>
          <CreateImagePickerCard
            asset={imageAsset}
            onChange={setImageAsset}
            title={title.trim() || "Your Game"}
            preview={<BrandGameTile id={title.trim() || "new-game"} sport={sports?.find((s) => s.id === sportId)?.name} size={64} />}
          />
        </View>
        <BrandLabel required>Game Name</BrandLabel>
        <BrandInputBox>
          <TextInput maxLength={TITLE_MAX_LENGTH}
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Sunday Evening Football"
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
        <BrandInputBox icon="location-outline" onPress={openLocationModal}>
          <Text numberOfLines={1} style={{ fontSize: 13.5, color: locationLabel ? colors.ink : colors.muted }}>
            {locationLabel ?? "Tap to set location"}
          </Text>
        </BrandInputBox>

        <BrandLabel required style={{ marginTop: 14 }}>Date</BrandLabel>
        <BrandInputBox icon="calendar-outline" onPress={() => setDatePickerVisible(true)}>
          <Text numberOfLines={1} style={{ fontSize: 13.5, color: date ? colors.ink : colors.muted }}>
            {date ? formatDateDisplay(date) : "Select date"}
          </Text>
        </BrandInputBox>

        <BrandLabel required style={{ marginTop: 14 }}>Time</BrandLabel>
        <BrandInputBox icon="time-outline" onPress={() => setTimePickerVisible(true)}>
          <Text numberOfLines={1} style={{ fontSize: 13.5, color: startTime && endTime ? colors.ink : colors.muted }}>
            {startTime && endTime ? `${formatTime12(startTime)} – ${formatTime12(endTime)}` : "Select Time"}
          </Text>
        </BrandInputBox>

        <BrandStepper
          label="Team Size"
          style={{ marginTop: 10, paddingLeft: 0 }}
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

        <BrandLabel style={{ marginTop: 14 }}>Create As</BrandLabel>
        <BrandSegRow>
          <BrandSeg label="Create as a Player" selected={createAs === "player"} onPress={() => setCreateAs("player")} style={{ flexGrow: 1 }} />
          <BrandSeg label="Create as a Team" selected={createAs === "team"} onPress={() => setCreateAs("team")} style={{ flexGrow: 1 }} />
        </BrandSegRow>
        <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 6 }}>
          {createAs === "player"
            ? "Players join Team A / Team B one by one. You'll be added to Team A."
            : "Teams join by adding one of their teams."}
        </Text>
        {createAs === "team" &&
          (hostTeam ? (
            <AddedTeamChip name={hostTeam.name} onRemove={() => setHostTeam(null)} />
          ) : (
            <AddTeamButton
              onPress={() => {
                if (!sportId || !playersPerTeam) {
                  Alert.alert("Missing Info", "Please select a sport and team size first.");
                  return;
                }
                setAddTeamOpen(true);
              }}
            />
          ))}

        <EntryFeeField value={paymentDetails} onChange={setPaymentDetails} perTeam={createAs === "team"} />
        <PaymentDetailsField value={paymentDetails} onChange={setPaymentDetails} />

        {/* Pickers live INSIDE the sheet so iOS opens them on top of it (a
          second Modal next to an open one is refused on iPhone). */}
        <AddMatchTeamModal
          visible={addTeamOpen}
          onClose={() => setAddTeamOpen(false)}
          sport={matchSport}
          requiredSize={playersPerTeam ?? undefined}
          onAdd={setHostTeam}
        />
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
          description="Set your game's start time and end time."
          onConfirm={(start, end) => {
            setStartTime(start);
            setEndTime(end);
            setTimePickerVisible(false);
          }}
        />
        <CalendarPickerModal
          visible={datePickerVisible}
          onClose={() => setDatePickerVisible(false)}
          value={date || todayIso()}
          title="Select Date"
          minDateIso={todayIso()}
          onConfirm={(iso) => setDate(iso)}
        />
      </BrandSheet>
    </>
  );
}
