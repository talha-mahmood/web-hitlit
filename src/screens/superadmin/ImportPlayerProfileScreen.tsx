import { useMemo, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, Pressable, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, Alert } from "react-native";
import Image from "../../components/images/OptimizedImage";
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
import { useUnreadNotificationCount } from "../../hooks/useNotifications";
import { useAuthStore } from "../../store/authStore";
import { useSports } from "../../hooks/useSports";
import { useImportedCricketStatsRows, useSaveImportedCricketStats } from "../../hooks/useImportedCricketStats";
import {
  lookupPlayerForImport,
  parseCricketStatsRows,
  readWorkbookRows,
  importedTotals,
  IMPORT_FORMATS,
  type ImportTargetPlayer,
  type ImportedCricketStats,
} from "../../lib/importedCricketStats";
import { FORMAT_LABEL } from "../../lib/playerCricketStats";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";

type Nav = NativeStackNavigationProp<SuperAdminStackParamList, "ImportPlayerProfile">;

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

const PREVIEW_LABEL_WIDTH = 52;
const PREVIEW_COL_WIDTH = 50;

// One of the sheet's tables (Batting / Bowling / Fielding) exactly as read —
// every column, scrolls sideways when it's wider than the card.
function PreviewTable({ title, headers, rows }: { title: string; headers: string[]; rows: { label: string; values: (string | number)[] }[] }) {
  return (
    <View className="mt-5">
      <Text className="text-ink font-bold text-sm mb-2">{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled>
        <View>
          <View className="flex-row py-2 rounded-lg" style={{ backgroundColor: colors.surfaceOverlay }}>
            <View style={{ width: PREVIEW_LABEL_WIDTH }} />
            {headers.map((h) => (
              <Text key={h} className="text-muted text-xs font-bold text-center" style={{ width: PREVIEW_COL_WIDTH }}>
                {h}
              </Text>
            ))}
          </View>
          {rows.map((row) => (
            <View key={row.label} className="flex-row items-center py-2" style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Text className="text-xs font-bold text-center" style={{ width: PREVIEW_LABEL_WIDTH, color: colors.ink }}>
                {row.label}
              </Text>
              {row.values.map((v, i) => (
                <Text key={i} className="text-xs text-center" style={{ width: PREVIEW_COL_WIDTH, color: colors.ink }}>
                  {v}
                </Text>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

// Super Admin → Import Profile: enter a player's user ID, pick Hard Ball or
// Tape Ball, upload the player's Excel stats sheet. The Batting / Bowling /
// Fielding tables are read from the sheet and saved as that player's career
// stats for that sport — shown on their Player Profile, Player Overview and
// Statistics tabs (Matches/Tournaments/etc. stay empty, there are no match
// records behind these numbers).
export default function ImportPlayerProfileScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const viewerId = useAuthStore((s) => s.session?.user.id);
  const { data: unreadCount } = useUnreadNotificationCount(viewerId);
  const { data: sports } = useSports();

  const [userIdInput, setUserIdInput] = useState("");
  const [player, setPlayer] = useState<ImportTargetPlayer | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const [sportKey, setSportKey] = useState<(typeof SPORT_OPTIONS)[number]["key"] | null>(null);
  const [sportOpen, setSportOpen] = useState(false);

  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ImportedCricketStats | null>(null);
  const [parsing, setParsing] = useState(false);

  const { data: existingRows } = useImportedCricketStatsRows(player?.id);
  const save = useSaveImportedCricketStats();

  const sport = useMemo(
    () => (sportKey ? (sports ?? []).find((s) => s.name.trim().toLowerCase() === sportKey) : undefined),
    [sports, sportKey]
  );
  const sportLabel = SPORT_OPTIONS.find((o) => o.key === sportKey)?.label;

  const handleFindPlayer = async () => {
    const term = userIdInput.trim();
    if (!term) {
      setLookupError("Enter the player's user ID.");
      return;
    }
    setLookingUp(true);
    setLookupError(null);
    setPlayer(null);
    try {
      const found = await lookupPlayerForImport(term);
      if (!found) setLookupError("No player found with this user ID.");
      else setPlayer(found);
    } catch (err) {
      setLookupError(getFriendlyErrorMessage(err, "Could not look up this player."));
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
      setFileName(asset.name);
      const bytes = await new File(asset.uri).bytes();
      const rows = await readWorkbookRows(bytes);
      const { stats, tablesFound } = parseCricketStatsRows(rows);
      if (!tablesFound.includes("batting") && !tablesFound.includes("bowling")) {
        setFileName(null);
        Alert.alert(
          "Couldn't read this sheet",
          "No Batting or Bowling table was found. The sheet needs tables with headers like Mat, Inn, Run, Ball, HS, Avg, SR (batting), Wkt, Eco, BB (bowling) and Cat, Stu, Ro (fielding), with T10 / T20 / Club / OD rows."
        );
        return;
      }
      setParsed(stats);
    } catch (err) {
      setFileName(null);
      Alert.alert("Couldn't read this file", getFriendlyErrorMessage(err, "Please check the file and try again."));
    } finally {
      setParsing(false);
    }
  };

  const doSave = () => {
    if (!player || !sport || !parsed) return;
    save.mutate(
      { userId: player.id, sportId: sport.id, stats: parsed, sourceFileName: fileName, importedBy: viewerId ?? null },
      {
        onSuccess: () => {
          Alert.alert("Profile imported", `${sportLabel} stats saved to ${player.full_name ?? "this player"}'s profile.`);
          setFileName(null);
          setParsed(null);
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not import these stats.")),
      }
    );
  };

  const handleImport = () => {
    if (!player) return Alert.alert("Missing player", "Find the player by user ID first.");
    if (!sportKey) return Alert.alert("Missing sports type", "Select Hard Ball or Tape Ball.");
    if (!sport) return Alert.alert("Sport not found", `"${sportLabel}" isn't set up as a sport in the app.`);
    if (!parsed) return Alert.alert("Missing file", "Upload the player's Excel sheet.");
    const alreadyImported = (existingRows ?? []).some((r) => r.sport_id === sport.id);
    if (alreadyImported) {
      Alert.alert(
        "Replace imported stats?",
        `${player.full_name ?? "This player"} already has imported ${sportLabel} stats. They'll be replaced with this sheet.`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Replace", style: "destructive", onPress: doSave },
        ]
      );
      return;
    }
    doSave();
  };

  const totals = importedTotals(parsed);
  const sheetName = parsed?.profile.name;
  // Whitespace-insensitive: "Waqas  Khan" (double space) is the same name.
  const normalizeName = (n: string) => n.replace(/\s+/g, " ").trim().toLowerCase();
  const nameMismatch =
    !!player?.full_name && !!sheetName && normalizeName(player.full_name) !== normalizeName(sheetName);

  return (
    <KeyboardAvoidingView className="flex-1 bg-app" behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 16 }}>
        <View className="flex-row items-center" style={{ gap: 8, minHeight: 40 }}>
          <View className="flex-1">
            <Text className="font-bold" style={{ fontSize: 10.5, letterSpacing: 1.5, color: colors.blaze }}>SUPERADMIN</Text>
            <Text numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, color: "#FFFFFF", textTransform: "uppercase" }}>Import Profile</Text>
          </View>
          <BrandIconButton icon="notifications-outline" accessibilityLabel="Notifications" badge={unreadCount || null} onPress={() => navigation.navigate("AdminNotifications")} />
          <SuperAdminSignOutPill />
        </View>
        <SuperAdminSectionPills active="import" />
      </BrandHeader>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 20, paddingBottom: 120 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Player */}
        <View className="bg-surface rounded-2xl p-4 mb-4" style={cardShadow}>
          <FieldLabel>Player User ID</FieldLabel>
          <View className="flex-row items-center" style={{ gap: 8 }}>
            <FieldInput
              value={userIdInput}
              onChangeText={(t) => {
                setUserIdInput(t);
                setPlayer(null);
                setLookupError(null);
              }}
              placeholder="e.g. AB3K9Z"
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={handleFindPlayer}
              containerStyle={{ flex: 1 }}
            />
            <Pressable onPress={handleFindPlayer} disabled={lookingUp}>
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
          {player ? (
            <View className="flex-row items-center rounded-xl p-3 mt-3" style={{ backgroundColor: colors.primaryLight, gap: 10 }}>
              {player.avatar ? (
                <Image source={{ uri: player.avatar }} style={{ width: 36, height: 36, borderRadius: 18 }} />
              ) : (
                <GradientFill className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 18 }}>
                  <Text className="text-jazba-white font-bold text-sm">{(player.full_name ?? "?").charAt(0).toUpperCase()}</Text>
                </GradientFill>
              )}
              <View className="flex-1">
                <Text className="text-ink font-semibold text-sm" numberOfLines={1}>{player.full_name ?? "Unnamed"}</Text>
                <Text className="text-xs mt-0.5" style={{ color: colors.primaryDark }}>{player.user_code}</Text>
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
            {sheetName ? (
              <Text className="text-xs mb-1" style={{ color: colors.muted }}>
                Player in sheet: <Text className="text-ink font-semibold">{sheetName}</Text>
                {parsed.profile.role ? ` · ${parsed.profile.role}` : ""}
              </Text>
            ) : null}
            {nameMismatch ? (
              <View className="flex-row items-center rounded-xl px-3 py-2 mb-2 mt-1" style={{ backgroundColor: colors.warningLight, gap: 6 }}>
                <Ionicons name="warning-outline" size={14} color={colors.warning} />
                <Text className="text-xs flex-1" style={{ color: colors.ink }}>
                  Name in sheet doesn't match {player?.full_name}. Double-check the user ID.
                </Text>
              </View>
            ) : null}
            <View className="flex-row mt-2" style={{ gap: 8 }}>
              {[
                { label: "Matches", value: totals.matches },
                { label: "Runs", value: totals.runs },
                { label: "Wickets", value: totals.wickets },
              ].map((t) => (
                <View key={t.label} className="flex-1 items-center rounded-xl py-3" style={{ backgroundColor: colors.surfaceOverlay }}>
                  <Text className="text-ink font-extrabold" style={{ fontSize: 18 }}>{t.value}</Text>
                  <Text className="text-xs mt-0.5" style={{ color: colors.muted }}>{t.label}</Text>
                </View>
              ))}
            </View>
            <PreviewTable
              title="Batting Summary"
              headers={["Mat", "Inn", "Run", "Ball", "HS", "Avg", "SR", "100s", "50s", "30s", "6s", "4s"]}
              rows={IMPORT_FORMATS.map((fmt) => {
                const b = parsed.formats[fmt]?.batting;
                return {
                  label: FORMAT_LABEL[fmt],
                  values: b
                    ? [b.matches, b.innings, b.runs, b.balls, b.highScore, b.average.toFixed(1), b.strikeRate.toFixed(1), b.hundreds, b.fifties, b.thirties, b.sixes, b.fours]
                    : [0, 0, 0, 0, 0, "0.0", "0.0", 0, 0, 0, 0, 0],
                };
              })}
            />
            <PreviewTable
              title="Bowling Summary"
              headers={["Mat", "Inn", "Ball", "Run", "Mai", "Wkt", "Avg", "Eco", "BB", "3w", "5w"]}
              rows={IMPORT_FORMATS.map((fmt) => {
                const w = parsed.formats[fmt]?.bowling;
                return {
                  label: FORMAT_LABEL[fmt],
                  values: w
                    ? [w.matches, w.innings, w.balls, w.runs, w.maidens, w.wickets, w.average.toFixed(1), w.economy.toFixed(1), w.hasBest ? `${w.bestWickets}-${w.bestRuns}` : "0", w.threeWickets, w.fiveWickets]
                    : [0, 0, 0, 0, 0, 0, "0.0", "0.0", "0", 0, 0],
                };
              })}
            />
            <PreviewTable
              title="Fielding Summary"
              headers={["Cat", "Stu", "Ro"]}
              rows={IMPORT_FORMATS.map((fmt) => {
                const f = parsed.formats[fmt]?.fielding;
                return { label: FORMAT_LABEL[fmt], values: [f?.catches ?? 0, f?.stumpings ?? 0, f?.runouts ?? 0] };
              })}
            />
          </View>
        ) : null}

        <Pressable onPress={handleImport} disabled={save.isPending} style={{ opacity: player && sportKey && parsed ? 1 : 0.6 }}>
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
