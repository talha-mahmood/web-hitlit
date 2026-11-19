import { useState, type ReactNode } from "react";
import { Modal, View, Text, Pressable, ScrollView, TextInput, Alert, ActivityIndicator } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, primaryButtonShadow } from "../../constants/theme";
import GradientFill from "../../components/GradientFill";
import { getSportIcon } from "../../lib/sportIcons";
import LocationChoiceModal, { type LocationChoiceResult } from "../../components/LocationChoiceModal";
import CalendarPickerModal from "../../components/CalendarPickerModal";
import { useSports } from "../../hooks/useSports";
import { useCreateGame } from "../../hooks/useGames";
import { useAuthStore } from "../../store/authStore";
import { isCricketFamily } from "../../lib/api/sports";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter } from "../../lib/nameValidation";
import { NUMBER_OF_TEAMS_OPTIONS, PLAYERS_PER_TEAM_OPTIONS, addMinutesWithOverflow, addDays } from "../../lib/gameFormHelpers";
import { distributeTeamsIntoGroups } from "../../lib/tournamentFixtures";
import { createTournamentTeamPlaceholders } from "../../lib/api/tournamentTeams";
import { createPools } from "../../lib/api/tournamentPools";
import { generateMatches, generatePoolMatches } from "../../lib/api/tournamentMatches";
import { supabase } from "../../lib/supabase";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { saveGeneratedVisualAsset } from "../../services/assets/assetGenerator";
import { useSelectPulse } from "../../lib/useSelectPulse";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";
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

export default function CreateTournamentModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const createGame = useCreateGame();
  const { data: sports } = useSports();

  const [title, setTitle] = useState("");
  const [sportId, setSportId] = useState<string | null>(null);
  const [location, setLocation] = useState<LocationChoiceResult | null>(null);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState<string | null>(null);
  const [startDatePickerVisible, setStartDatePickerVisible] = useState(false);
  const [endDatePickerVisible, setEndDatePickerVisible] = useState(false);
  const [tournamentFormat, setTournamentFormat] = useState<TournamentFormat | null>(null);
  const [numberOfTeams, setNumberOfTeams] = useState<number | null>(null);
  const [playersPerTeam, setPlayersPerTeam] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedSportName = sports?.find((s) => s.id === sportId)?.name ?? null;
  const isCricketSport = isCricketFamily(selectedSportName);
  const isFootballSport = (selectedSportName ?? "").toLowerCase().includes("football");
  const playersPerTeamOptions = isCricketSport
    ? PLAYERS_PER_TEAM_OPTIONS.filter((n) => n !== 1)
    : !isFootballSport && selectedSportName
      ? PLAYERS_PER_TEAM_OPTIONS.slice(0, 2)
      : PLAYERS_PER_TEAM_OPTIONS;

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
    setSubmitting(true);

    // Daily timing isn't collected in this simplified form — default to a
    // 2-hour single-day window, or (when an End Date was actually chosen)
    // the same multi-day convention CreateGameScreen's tournament form uses:
    // the final day closes at 23:59:59 rather than a fixed hour.
    const defaultStartTime = "09:00";
    const isMultiDay = !!endDate && endDate !== startDate;
    const singleDayEnd = !isMultiDay ? addMinutesWithOverflow(defaultStartTime, 120) : null;
    const endDateValue = isMultiDay
      ? endDate
      : singleDayEnd!.daysOverflow > 0
        ? addDays(startDate, singleDayEnd!.daysOverflow)
        : null;
    const endTimeValue = isMultiDay ? "23:59:59" : `${singleDayEnd!.time}:00`;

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
        startTime: `${defaultStartTime}:00`,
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
        dailyHours: null,
        poolQualifiersPerGroup: tournamentFormat === "POOL" ? 2 : null,
        season: null,
      });

      navigation.replace("TournamentMatches", { gameId: game.id });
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

      try {
        const publicUrl = await saveGeneratedVisualAsset(
          { id: game.id, name: game.title, sport: selectedSportName, kind: "tournament" },
          { bucket: "game-icons", folder: game.id }
        );
        await supabase.from("games").update({ icon_url: publicUrl }).eq("id", game.id);
      } catch {
        // Use the same deterministic local design if storage is unavailable.
      }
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

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
        <View className="flex-row items-center px-4 py-3" style={{ gap: 12 }}>
          <Pressable onPress={handleClose} hitSlop={8}>
            <Ionicons name="chevron-back" size={24} color={colors.ink} />
          </Pressable>
          <Text className="font-extrabold flex-1" style={{ color: colors.ink, fontSize: 18 }}>
            Create Tournament
          </Text>
        </View>

        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <FieldLabel label="Tournament Name" required />
          <UnderlineRow>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Summer Premier League"
              placeholderTextColor={colors.muted}
              style={{ color: colors.ink, fontSize: 16, fontWeight: "600", padding: 0 }}
            />
          </UnderlineRow>

          <View style={{ marginTop: 18 }}>
            <FieldLabel label="Sport Type" required />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {(sports ?? []).map((s) => {
                const ic = getSportIcon(s.name);
                return (
                  <CompactChip
                    key={s.id}
                    icon={ic.icon}
                    iconSet="mci"
                    label={s.name}
                    selected={sportId === s.id}
                    onPress={() => setSportId(s.id)}
                  />
                );
              })}
            </ScrollView>
          </View>

          <View style={{ marginTop: 16 }}>
            <FieldLabel label="Location" />
            <UnderlineRow>
              <TapField value={locationLabel} placeholder="Tap to set location" onPress={() => setLocationModalVisible(true)} />
            </UnderlineRow>
          </View>

          <View className="flex-row" style={{ gap: 16, marginTop: 16 }}>
            <View style={{ flex: 1 }}>
              <FieldLabel label="Start Date" />
              <UnderlineRow>
                <TapField value={formatDateDisplay(startDate)} placeholder="Select" onPress={() => setStartDatePickerVisible(true)} />
              </UnderlineRow>
            </View>
            <View style={{ flex: 1 }}>
              <FieldLabel label="End Date" required />
              <UnderlineRow>
                <TapField value={endDate ? formatDateDisplay(endDate) : null} placeholder="Select" onPress={() => setEndDatePickerVisible(true)} />
              </UnderlineRow>
            </View>
          </View>

          <View style={{ marginTop: 18 }}>
            <FieldLabel label="Tournament Type" required />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {FORMAT_OPTIONS.map((f) => (
                <CompactChip
                  key={f.value}
                  icon={f.icon}
                  iconSet="ion"
                  label={f.label}
                  selected={tournamentFormat === f.value}
                  onPress={() => setTournamentFormat(f.value)}
                />
              ))}
            </ScrollView>
          </View>

          <View style={{ marginTop: 18 }}>
            <FieldLabel label="Total Teams" required />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {NUMBER_OF_TEAMS_OPTIONS.filter((n) => (tournamentFormat === "POOL" ? n >= 4 : true)).map((n) => (
                <CountChip key={n} n={n} selected={numberOfTeams === n} onPress={() => setNumberOfTeams(n)} />
              ))}
            </ScrollView>
          </View>

          <View style={{ marginTop: 18 }}>
            <FieldLabel label="Team Size" required />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {playersPerTeamOptions.map((n) => (
                <CountChip key={n} n={n} suffix="p" selected={playersPerTeam === n} onPress={() => setPlayersPerTeam(n)} />
              ))}
            </ScrollView>
          </View>

          <Pressable
            onPress={handleCreate}
            disabled={submitting}
            style={[{ marginTop: 22 }, primaryButtonShadow]}
          >
            <GradientFill className="items-center justify-center rounded-2xl" style={{ height: 54 }}>
              {submitting ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text className="text-jazba-white font-bold" style={{ fontSize: 16 }}>
                  Create Tournament
                </Text>
              )}
            </GradientFill>
          </Pressable>
        </ScrollView>
      </View>

      <LocationChoiceModal
        visible={locationModalVisible}
        onClose={() => setLocationModalVisible(false)}
        sportId={sportId}
        onConfirm={(result) => setLocation(result)}
      />
      <CalendarPickerModal
        visible={startDatePickerVisible}
        onClose={() => setStartDatePickerVisible(false)}
        value={startDate}
        title="Select Start Date"
        onConfirm={(iso) => {
          setStartDate(iso);
          if (endDate && endDate < iso) setEndDate(null);
        }}
      />
      <CalendarPickerModal
        visible={endDatePickerVisible}
        onClose={() => setEndDatePickerVisible(false)}
        value={endDate ?? startDate}
        title="Select End Date"
        minDateIso={startDate}
        onConfirm={(iso) => setEndDate(iso)}
      />
    </Modal>
  );
}
