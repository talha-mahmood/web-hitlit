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
import { useSelectPulse } from "../../lib/useSelectPulse";
import LocationChoiceModal, { type LocationChoiceResult } from "../../components/LocationChoiceModal";
import CalendarPickerModal from "../../components/CalendarPickerModal";
import { useSports } from "../../hooks/useSports";
import { useCreateGame } from "../../hooks/useGames";
import { useAuthStore } from "../../store/authStore";
import { isCricketFamily } from "../../lib/api/sports";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter } from "../../lib/nameValidation";
import { PLAYERS_PER_TEAM_OPTIONS, addMinutesWithOverflow, addDays } from "../../lib/gameFormHelpers";
import { createTournamentTeamPlaceholders } from "../../lib/api/tournamentTeams";
import { supabase } from "../../lib/supabase";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { saveGeneratedVisualAsset } from "../../services/assets/assetGenerator";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";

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

export default function CreateGameModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const createGame = useCreateGame();
  const { data: sports } = useSports();

  const [title, setTitle] = useState("");
  const [sportId, setSportId] = useState<string | null>(null);
  const [location, setLocation] = useState<LocationChoiceResult | null>(null);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [date, setDate] = useState(todayIso());
  const [datePickerVisible, setDatePickerVisible] = useState(false);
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
    setSubmitting(true);

    // Time-of-day isn't collected in this simplified form — default to a
    // 1-hour window; the host can set the real start/end time later from
    // the game's own "Select Time" on its detail page.
    const defaultStartTime = "09:00";
    const singleDayEnd = addMinutesWithOverflow(defaultStartTime, 60);
    const endDateValue = singleDayEnd.daysOverflow > 0 ? addDays(date, singleDayEnd.daysOverflow) : null;
    const endTimeValue = `${singleDayEnd.time}:00`;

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
        startTime: `${defaultStartTime}:00`,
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
        dailyHours: null,
        poolQualifiersPerGroup: null,
      });

      navigation.replace("TournamentMatches", { gameId: game.id });
      navigatedAway = true;
      onClose();

      await createTournamentTeamPlaceholders(game.id, ["Team A", "Team B"]);

      try {
        const publicUrl = await saveGeneratedVisualAsset(
          { id: game.id, name: game.title, sport: selectedSportName, kind: "game" },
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
          ? getFriendlyErrorMessage(err, "The game was created, but finishing setup (teams) failed. You can keep going from its page.")
          : getFriendlyErrorMessage(err, "Could not create game. Please try again.")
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
            Create Game
          </Text>
        </View>

        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <FieldLabel label="Game Name" required />
          <UnderlineRow>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Sunday Evening Football"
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

          <View style={{ marginTop: 16 }}>
            <FieldLabel label="Date" />
            <UnderlineRow>
              <TapField value={formatDateDisplay(date)} placeholder="Select" onPress={() => setDatePickerVisible(true)} />
            </UnderlineRow>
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
                  Create Game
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
        visible={datePickerVisible}
        onClose={() => setDatePickerVisible(false)}
        value={date}
        title="Select Date"
        onConfirm={(iso) => setDate(iso)}
      />
    </Modal>
  );
}
