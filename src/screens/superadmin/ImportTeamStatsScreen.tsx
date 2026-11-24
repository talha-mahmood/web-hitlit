import { useEffect, useMemo, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, Pressable, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { colors, cardShadow } from "../../constants/theme";
import type { SuperAdminStackParamList } from "../../navigation/SuperAdminNavigator";
import { SuperAdminSectionPills, SuperAdminSignOutPill } from "../../components/SuperAdminSectionSwitcher";
import FieldInput from "../../components/FieldInput";
import GradientFill from "../../components/GradientFill";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import { useUnreadNotificationCount } from "../../hooks/useNotifications";
import { useAuthStore } from "../../store/authStore";
import { useSports } from "../../hooks/useSports";
import { useImportedTeamStatsRows, useSaveImportedTeamStats } from "../../hooks/useImportedTeamStats";
import { readWorkbookRows } from "../../lib/importedCricketStats";
import {
  lookupTeamForImport,
  parseTeamStatsRows,
  TEAM_STAT_FIELDS,
  TEAM_STAT_GROUPS,
  type ImportTargetTeam,
  type ImportedTeamStats,
} from "../../lib/importedTeamStats";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";

type Nav = NativeStackNavigationProp<SuperAdminStackParamList, "ImportTeamStats">;

const SPORT_OPTIONS = [
  { key: "hard ball", label: "Hard Ball" },
  { key: "tape ball", label: "Tape Ball" },
] as const;

const EXCEL_MIME_TYPES = [
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "text/csv",
  "text/comma-separated-values",
];

function FieldLabel({ children }: { children: string }) {
  return <Text className="text-muted text-xs font-semibold mb-1.5">{children}</Text>;
}

function formatValue(value: number, percent?: boolean): string {
  if (percent) return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

// One group of the sheet (Team Results / Team Score / Toss / Result
// Insights) exactly as read — "Statistic | Value" rows.
function PreviewGroup({ title, stats }: { title: string; stats: ImportedTeamStats }) {
  const fields = TEAM_STAT_FIELDS.filter((f) => f.group === title);
  return (
    <View className="mt-5">
      <Text className="text-ink font-bold text-sm mb-2">{title}</Text>
      <View className="flex-row py-2 px-3 rounded-lg" style={{ backgroundColor: colors.surfaceOverlay }}>
        <Text className="text-muted text-xs font-bold flex-1">Statistic</Text>
        <Text className="text-muted text-xs font-bold">Value</Text>
      </View>
      {fields.map((f) => (
        <View key={f.key} className="flex-row items-center py-2 px-3" style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text className="text-xs flex-1" style={{ color: colors.ink }}>{f.label}</Text>
          <Text className="text-xs font-bold" style={{ color: colors.ink }}>{formatValue(stats[f.key], f.percent)}</Text>
        </View>
      ))}
    </View>
  );
}

// Super Admin → Import Team: enter a team's Team ID, pick Hard Ball or Tape
// Ball, upload the team's Excel stats sheet. The Team Results / Team Score /
// Toss / Result Insights numbers are read from the sheet and saved as that
// team's career stats for that sport — shown on the team's Statistics →
// TEAM → Overview tab. Same flow as Import Profile for players.
export default function ImportTeamStatsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const viewerId = useAuthStore((s) => s.session?.user.id);
  const { data: unreadCount } = useUnreadNotificationCount(viewerId);
  const { data: sports } = useSports();

  const [teamIdInput, setTeamIdInput] = useState("");
  const [team, setTeam] = useState<ImportTargetTeam | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const [sportKey, setSportKey] = useState<(typeof SPORT_OPTIONS)[number]["key"] | null>(null);
  const [sportOpen, setSportOpen] = useState(false);

  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ImportedTeamStats | null>(null);
  const [sheetTeamName, setSheetTeamName] = useState<string | undefined>(undefined);
  const [parsing, setParsing] = useState(false);

  const { data: existingRows } = useImportedTeamStatsRows(team?.id);
  const save = useSaveImportedTeamStats();

  const sport = useMemo(
    () => (sportKey ? (sports ?? []).find((s) => s.name.trim().toLowerCase() === sportKey) : undefined),
    [sports, sportKey]
  );
  const sportLabel = SPORT_OPTIONS.find((o) => o.key === sportKey)?.label;

  // A found Hard Ball / Tape Ball team starts on its own sport.
  useEffect(() => {
    const teamSport = team?.sports?.name?.trim().toLowerCase();
    const match = SPORT_OPTIONS.find((o) => o.key === teamSport);
    if (match) setSportKey(match.key);
  }, [team?.id, team?.sports?.name]);

  const handleFindTeam = async () => {
    const term = teamIdInput.trim();
    if (!term) {
      setLookupError("Enter the team's Team ID.");
      return;
    }
    setLookingUp(true);
    setLookupError(null);
    setTeam(null);
    try {
      const found = await lookupTeamForImport(term);
      if (!found) setLookupError("No team found with this Team ID.");
      else setTeam(found);
    } catch (err) {
      setLookupError(getFriendlyErrorMessage(err, "Could not look up this team."));
    } finally {
      setLookingUp(false);
    }
  };

  const handlePickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        // Android file managers often report .xlsx as a generic type, so
        // accept anything there and check the extension below.
        type: Platform.OS === "android" ? "*/*" : EXCEL_MIME_TYPES,
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!/\.(xlsx|xls|csv)$/i.test(asset.name ?? "")) {
        Alert.alert("Unsupported file", "Please choose an Excel file (.xlsx, .xls or .csv).");
        return;
      }
      setParsing(true);
      setParsed(null);
      setSheetTeamName(undefined);
      setFileName(asset.name);
      const bytes = await new File(asset.uri).bytes();
      const rows = await readWorkbookRows(bytes);
      const { stats, found, teamName } = parseTeamStatsRows(rows);
      if (!found.includes("matches") && !found.includes("won")) {
        setFileName(null);
        Alert.alert(
          "Couldn't read this sheet",
          "No team statistics were found. The sheet needs Statistic / Value rows like Matches, Won, Win %, Lost, Tie, Draw, NR, Scored - High, Scored - Low, Conceded - High, Conceded - Low, Toss Won, Bat First, Bowl First, Bat First - Matches, Bat First - Won, Bat First - Win %, Bowl First - Matches, Bowl First - Won and Bowl First - Win %."
        );
        return;
      }
      setParsed(stats);
      setSheetTeamName(teamName);
    } catch (err) {
      setFileName(null);
      Alert.alert("Couldn't read this file", getFriendlyErrorMessage(err, "Please check the file and try again."));
    } finally {
      setParsing(false);
    }
  };

  const doSave = () => {
    if (!team || !sport || !parsed) return;
    save.mutate(
      { squadId: team.id, sportId: sport.id, stats: parsed, sourceFileName: fileName, importedBy: viewerId ?? null },
      {
        onSuccess: () => {
          Alert.alert("Team stats imported", `${sportLabel} stats saved to ${team.name}.`);
          setFileName(null);
          setParsed(null);
          setSheetTeamName(undefined);
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not import these stats.")),
      }
    );
  };

  const handleImport = () => {
    if (!team) return Alert.alert("Missing team", "Find the team by Team ID first.");
    if (!sportKey) return Alert.alert("Missing sports type", "Select Hard Ball or Tape Ball.");
    if (!sport) return Alert.alert("Sport not found", `"${sportLabel}" isn't set up as a sport in the app.`);
    if (!parsed) return Alert.alert("Missing file", "Upload the team's Excel sheet.");
    const alreadyImported = (existingRows ?? []).some((r) => r.sport_id === sport.id);
    if (alreadyImported) {
      Alert.alert(
        "Replace imported stats?",
        `${team.name} already has imported ${sportLabel} stats. They'll be replaced with this sheet.`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Replace", style: "destructive", onPress: doSave },
        ]
      );
      return;
    }
    doSave();
  };

  // Whitespace-insensitive: "Lahore  Lions" (double space) is the same name.
  const normalizeName = (n: string) => n.replace(/\s+/g, " ").trim().toLowerCase();
  const nameMismatch = !!team?.name && !!sheetTeamName && normalizeName(team.name) !== normalizeName(sheetTeamName);
  const teamSportIsOther = !!team && !!sport && !!team.sport_id && team.sport_id !== sport.id;

  return (
    <KeyboardAvoidingView className="flex-1 bg-app" behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 16 }}>
        <View className="flex-row items-center" style={{ gap: 8, minHeight: 40 }}>
          <View className="flex-1">
            <Text className="font-bold" style={{ fontSize: 10.5, letterSpacing: 1.5, color: colors.blaze }}>SUPERADMIN</Text>
            <Text numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, color: "#FFFFFF", textTransform: "uppercase" }}>Import Team</Text>
          </View>
          <BrandIconButton icon="notifications-outline" accessibilityLabel="Notifications" badge={unreadCount || null} onPress={() => navigation.navigate("AdminNotifications")} />
          <SuperAdminSignOutPill />
        </View>
        <SuperAdminSectionPills active="importTeam" />
      </BrandHeader>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 20, paddingBottom: 120 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Team */}
        <View className="bg-surface rounded-2xl p-4 mb-4" style={cardShadow}>
          <FieldLabel>Team ID</FieldLabel>
          <View className="flex-row items-center" style={{ gap: 8 }}>
            <FieldInput
              value={teamIdInput}
              onChangeText={(t) => {
                setTeamIdInput(t);
                setTeam(null);
                setLookupError(null);
              }}
              placeholder="e.g. 446BK7"
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={handleFindTeam}
              containerStyle={{ flex: 1 }}
            />
            <Pressable onPress={handleFindTeam} disabled={lookingUp}>
              <GradientFill className="rounded-xl items-center justify-center px-4" style={{ height: 46 }}>
                {lookingUp ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Text className="text-xs font-bold text-jazba-white">Find</Text>
                )}
              </GradientFill>
            </Pressable>
          </View>
          {lookupError ? (
            <Text className="text-xs mt-2" style={{ color: colors.danger }}>{lookupError}</Text>
          ) : null}
          {team ? (
            <View className="flex-row items-center rounded-xl p-3 mt-3" style={{ backgroundColor: colors.primaryLight, gap: 10 }}>
              <GeneratedEntityVisual id={team.id} name={team.name} sport={team.sports?.name} kind="team" imageUrl={team.icon_url} size={36} />
              <View className="flex-1">
                <Text className="text-ink font-semibold text-sm" numberOfLines={1}>{team.name}</Text>
                <Text className="text-xs mt-0.5" style={{ color: colors.primaryDark }} numberOfLines={1}>
                  {team.squad_code}
                  {team.sports?.name ? ` · ${team.sports.name}` : ""}
                </Text>
              </View>
              <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
            </View>
          ) : null}
        </View>

        {/* Sports type */}
        <View className="bg-surface rounded-2xl p-4 mb-4" style={cardShadow}>
          <FieldLabel>Sports Type</FieldLabel>
          <Pressable
            onPress={() => setSportOpen((o) => !o)}
            className="flex-row items-center px-3.5"
            style={{ minHeight: 46, borderRadius: 13, borderWidth: sportOpen ? 2 : 1, borderColor: sportOpen ? colors.primary : colors.border, backgroundColor: colors.surface }}
          >
            {sportKey ? <MaterialCommunityIcons name="cricket" size={18} color={colors.primary} style={{ marginRight: 8 }} /> : null}
            <Text className="flex-1 text-sm" style={{ color: sportKey ? colors.ink : colors.muted }}>
              {sportLabel ?? "Select sports type"}
            </Text>
            <Ionicons name={sportOpen ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
          </Pressable>
          {sportOpen ? (
            <View className="mt-2 rounded-xl overflow-hidden" style={{ borderWidth: 1, borderColor: colors.border }}>
              {SPORT_OPTIONS.map((o, i) => {
                const selected = o.key === sportKey;
                return (
                  <Pressable
                    key={o.key}
                    onPress={() => {
                      setSportKey(o.key);
                      setSportOpen(false);
                    }}
                    className="flex-row items-center px-3.5 py-3"
                    style={{
                      backgroundColor: selected ? colors.primaryLight : colors.surface,
                      borderTopWidth: i > 0 ? 1 : 0,
                      borderTopColor: colors.border,
                    }}
                  >
                    <MaterialCommunityIcons name="cricket" size={18} color={selected ? colors.primary : colors.muted} />
                    <Text className="flex-1 ml-2.5 text-sm font-semibold" style={{ color: selected ? colors.primary : colors.ink }}>
                      {o.label}
                    </Text>
                    {selected ? <Ionicons name="checkmark" size={18} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {teamSportIsOther ? (
            <View className="flex-row items-center rounded-xl px-3 py-2 mt-2" style={{ backgroundColor: colors.warningLight, gap: 6 }}>
              <Ionicons name="warning-outline" size={14} color={colors.warning} />
              <Text className="text-xs flex-1" style={{ color: colors.ink }}>
                {team?.name} is a {team?.sports?.name ?? "different sport"} team — its Statistics tab shows {team?.sports?.name ?? "that sport"} stats only.
              </Text>
            </View>
          ) : null}
        </View>

        {/* Excel file */}
        <View className="bg-surface rounded-2xl p-4 mb-4" style={cardShadow}>
          <FieldLabel>Excel Sheet</FieldLabel>
          <Pressable
            onPress={handlePickFile}
            disabled={parsing}
            className="items-center justify-center rounded-xl py-6 px-4"
            style={{ borderWidth: 1.5, borderStyle: "dashed", borderColor: parsed ? colors.primary : colors.border, backgroundColor: parsed ? colors.primaryLight : colors.surface }}
          >
            {parsing ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <>
                <MaterialCommunityIcons name={parsed ? "file-excel" : "file-upload-outline"} size={30} color={parsed ? colors.primary : colors.muted} />
                <Text className="text-sm font-semibold mt-2 text-center" style={{ color: parsed ? colors.ink : colors.muted }} numberOfLines={1}>
                  {parsed && fileName ? fileName : "Tap to upload Excel file"}
                </Text>
                <Text className="text-xs mt-1" style={{ color: colors.muted }}>
                  {parsed ? "Tap to choose a different file" : ".xlsx, .xls or .csv"}
                </Text>
              </>
            )}
          </Pressable>
        </View>

        {/* Preview */}
        {parsed ? (
          <View className="bg-surface rounded-2xl p-4 mb-4" style={cardShadow}>
            <View className="flex-row items-center mb-3" style={{ gap: 6 }}>
              <Ionicons name="stats-chart" size={15} color={colors.primary} />
              <Text className="text-ink font-semibold">Data Found In Sheet</Text>
            </View>
            {sheetTeamName ? (
              <Text className="text-xs mb-1" style={{ color: colors.muted }}>
                Team in sheet: <Text className="text-ink font-semibold">{sheetTeamName}</Text>
              </Text>
            ) : null}
            {nameMismatch ? (
              <View className="flex-row items-center rounded-xl px-3 py-2 mb-2 mt-1" style={{ backgroundColor: colors.warningLight, gap: 6 }}>
                <Ionicons name="warning-outline" size={14} color={colors.warning} />
                <Text className="text-xs flex-1" style={{ color: colors.ink }}>
                  Team name in sheet doesn't match {team?.name}. Double-check the Team ID.
                </Text>
              </View>
            ) : null}
            <View className="flex-row mt-2" style={{ gap: 8 }}>
              {[
                { label: "Matches", value: formatValue(parsed.matches) },
                { label: "Won", value: formatValue(parsed.won) },
                { label: "Win %", value: formatValue(parsed.winPercent, true) },
              ].map((t) => (
                <View key={t.label} className="flex-1 items-center rounded-xl py-3" style={{ backgroundColor: colors.surfaceOverlay }}>
                  <Text className="text-ink font-extrabold" style={{ fontSize: 18 }}>{t.value}</Text>
                  <Text className="text-xs mt-0.5" style={{ color: colors.muted }}>{t.label}</Text>
                </View>
              ))}
            </View>
            {TEAM_STAT_GROUPS.map((g) => (
              <PreviewGroup key={g} title={g} stats={parsed} />
            ))}
          </View>
        ) : null}

        <Pressable onPress={handleImport} disabled={save.isPending} style={{ opacity: team && sportKey && parsed ? 1 : 0.6 }}>
          <GradientFill className="flex-row items-center justify-center rounded-2xl py-3.5" style={{ gap: 8 }}>
            {save.isPending ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <>
                <Ionicons name="cloud-upload-outline" size={18} color="white" />
                <Text className="text-sm font-bold text-jazba-white">Import Stats</Text>
              </>
            )}
          </GradientFill>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
