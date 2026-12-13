import { useEffect, useState } from "react";
import { Modal, View, Text, Pressable, Alert, ActivityIndicator, KeyboardAvoidingView, ScrollView, Dimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow, cardShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import { SectionLabel } from "./GameFormControls";
import FieldInput from "./FieldInput";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter } from "../lib/nameValidation";
import { isValidGmail, normalizeGmail, GMAIL_REQUIREMENT_HINT } from "../lib/gmail";

// One player from this sheet — `email` is set only for "Add with Gmail".
export type ManualPlayerInput = { name: string; email: string | null };

type Mode = "choose" | "name" | "gmail";

// A percentage maxHeight ("85%") resolves against the KeyboardAvoidingView's
// own auto-sized height (it isn't flex:1), which Yoga computes differently
// depending on how much content is inside — with just one name row the
// sheet's intrinsic height collapses almost to nothing instead of the
// intended 85% of the screen, clipping the field and hiding the "Add
// Another Player" button below the fold. An explicit pixel value sidesteps
// that (same fix as InviteUsersModal/PollCreateModal).
const MODAL_MAX_HEIGHT = Dimensions.get("window").height * 0.85;

// Same bottom-sheet shape as RenameTeamModal/CreateTeamModal — host-only,
// for players who don't have (or don't want to create) an app account.
// They land on the roster immediately (no approval step, same as any other
// host-initiated add) with no user_id at all, shown with the app's default
// avatar everywhere a real member would show their photo/initials.
//
// Multiple players can be queued in one go (one name field per player) —
// blank rows are silently ignored at submit time, so the host can leave a
// trailing empty row without it blocking the add. `onSubmit` is handed every
// non-blank, trimmed name; the caller adds them one by one server-side
// (there's no bulk-insert RPC) and reports back how many actually landed.
//
// It opens on a two-option chooser: "Add by Name" (the original name-only
// flow) or "Add with Gmail" (Gmail + name per player, Gmail only). A Gmail
// lets the player's stats follow them once they sign in with that Gmail.
export default function AddManualMemberModal({
  visible,
  onClose,
  onSubmit,
  submitting,
  maxPlayers,
  nameOptionSubtitle,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (players: ManualPlayerInput[]) => void;
  submitting: boolean;
  // The team's remaining open roster slots, when known — caps how many name
  // rows the host can add at once. Null/undefined means no known cap.
  maxPlayers?: number | null;
  // Overrides the "Add by Name" option's subtitle (team details page only).
  nameOptionSubtitle?: string;
}) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>("choose");
  const [names, setNames] = useState<string[]>([""]);
  const [emails, setEmails] = useState<string[]>([""]);

  useEffect(() => {
    if (visible) {
      setMode("choose");
      setNames([""]);
      setEmails([""]);
    }
  }, [visible]);

  const canAddRow = maxPlayers == null || names.length < maxPlayers;
  const isGmail = mode === "gmail";
  // A row counts once its name is typed (and, for Gmail, its Gmail too).
  const filledRows = names
    .map((n, i) => ({ name: n.trim(), email: (emails[i] ?? "").trim() }))
    .filter((r) => (isGmail ? r.name.length > 0 || r.email.length > 0 : r.name.length > 0));

  const updateName = (index: number, value: string) => {
    setNames((prev) => prev.map((n, i) => (i === index ? value : n)));
  };
  const updateEmail = (index: number, value: string) => {
    setEmails((prev) => prev.map((n, i) => (i === index ? value : n)));
  };

  const removeRow = (index: number) => {
    setNames((prev) => prev.filter((_, i) => i !== index));
    setEmails((prev) => prev.filter((_, i) => i !== index));
  };

  const addRow = () => {
    setNames((prev) => [...prev, ""]);
    setEmails((prev) => [...prev, ""]);
  };

  const handleSave = () => {
    if (filledRows.length === 0) return;
    const invalid = filledRows.find((r) => !isValidName(r.name));
    if (invalid) {
      Alert.alert("Invalid Name", `Player name must be ${NAME_REQUIREMENT_HINT}.`);
      return;
    }
    if (isGmail) {
      const badEmail = filledRows.find((r) => !isValidGmail(r.email));
      if (badEmail) {
        Alert.alert("Invalid Gmail", `${badEmail.name || "Each player"} needs ${GMAIL_REQUIREMENT_HINT}.`);
        return;
      }
      const normalized = filledRows.map((r) => normalizeGmail(r.email));
      if (new Set(normalized).size !== normalized.length) {
        Alert.alert("Duplicate Gmail", "Each player needs a different Gmail address.");
        return;
      }
    }
    onSubmit(
      filledRows.map((r) => ({
        name: capitalizeFirstLetter(r.name),
        email: isGmail ? normalizeGmail(r.email) : null,
      }))
    );
  };

  const title = mode === "gmail" ? "Add with Gmail" : "Add Players Manually";

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <KeyboardAvoidingView behavior="padding">
          <View
            className="bg-sheet rounded-t-[26px] px-5 pt-5"
            style={{ paddingBottom: 32 + insets.bottom, maxHeight: MODAL_MAX_HEIGHT, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
          >
            <View className="flex-row items-center justify-between mb-1" style={{ gap: 10 }}>
              {mode !== "choose" && (
                <Pressable onPress={() => setMode("choose")} hitSlop={8} accessibilityLabel="Back" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="chevron-back" size={16} color={colors.ink} />
                </Pressable>
              )}
              <Text className="text-ink flex-1" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase", paddingTop: 2 }}>{title}</Text>
              <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={16} color={colors.ink} />
            </Pressable>
            </View>

            {mode === "choose" ? (
              <>
                <Text className="text-muted text-sm mb-3">How do you want to add players?</Text>
                <ManualOptionCard
                  icon="person-add-outline"
                  title="Add by Name"
                  subtitle={nameOptionSubtitle ?? "Just type the player's name — they're added to the team right away."}
                  onPress={() => setMode("name")}
                />
                <ManualOptionCard
                  icon="logo-google"
                  title="Add with Gmail"
                  subtitle="Enter the player's Gmail and name to keep their stats. When they sign in with that Gmail, their profile and team stats are already there."
                  onPress={() => setMode("gmail")}
                />
              </>
            ) : (
              <>
            <Text className="text-muted text-sm mb-2">
              {isGmail
                ? "Only Gmail addresses are accepted. The player is added to the team right away."
                : "For players who don't have an app account — they're added to the team right away."}
            </Text>

            <ScrollView bounces={false} style={{ maxHeight: 320 }} contentContainerStyle={{ paddingTop: 4 }} keyboardShouldPersistTaps="handled">
              {names.map((name, i) => (
                <View key={i} className="mb-3">
                  <View className="flex-row items-center justify-between">
                    <SectionLabel title={isGmail ? `Player ${i + 1}` : `Player ${i + 1} Name`} required={i === 0} />
                    {names.length > 1 && (
                      <Pressable onPress={() => removeRow(i)} hitSlop={8}>
                        <Ionicons name="close-circle" size={22} color={colors.muted} />
                      </Pressable>
                    )}
                  </View>
                  {isGmail && (
                    <View className="mb-2">
                      <FieldInput
                        value={emails[i] ?? ""}
                        onChangeText={(t) => updateEmail(i, t)}
                        placeholder="e.g. player@gmail.com"
                        maxLength={120}
                        autoFocus={i === 0}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        left={<Ionicons name="mail-outline" size={17} color={colors.muted} style={{ marginRight: 8 }} />}
                      />
                      {(emails[i] ?? "").trim().length > 0 && !isValidGmail(emails[i] ?? "") && (
                        <Text className="text-xs mt-1" style={{ color: colors.danger }}>
                          Enter a valid Gmail address (only @gmail.com).
                        </Text>
                      )}
                    </View>
                  )}
                  <FieldInput
                    value={name}
                    onChangeText={(t) => updateName(i, t)}
                    placeholder="e.g. Imran Khan"
                    maxLength={60}
                    autoFocus={!isGmail && i === 0}
                    left={isGmail ? <Ionicons name="person-outline" size={17} color={colors.muted} style={{ marginRight: 8 }} /> : undefined}
                  />
                </View>
              ))}

              {canAddRow && (
                <Pressable
                  onPress={addRow}
                  className="flex-row items-center justify-center rounded-xl py-2.5 mb-2"
                  style={{ gap: 6, borderWidth: 1.5, borderColor: colors.primary }}
                >
                  <Ionicons name="add" size={16} color={colors.primary} />
                  <Text className="text-primary text-sm font-bold">Add Another Player</Text>
                </Pressable>
              )}
            </ScrollView>

            <Pressable
              onPress={handleSave}
              disabled={filledRows.length === 0 || submitting}
              style={filledRows.length > 0 ? primaryButtonShadow : undefined}
            >
              {filledRows.length > 0 ? (
                <GradientFill className="rounded-xl py-4 items-center mt-4">
                  {submitting ? (
                    <ActivityIndicator color="white" />
                  ) : (
                    <Text className="font-semibold text-base text-jazba-white">
                      Add {filledRows.length > 1 ? `${filledRows.length} Players` : "Player"}
                    </Text>
                  )}
                </GradientFill>
              ) : (
                <View className="rounded-xl py-4 items-center mt-4 bg-gray-200">
                  <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 18.5, letterSpacing: 0.8, textTransform: "uppercase" }}>Add Player</Text>
                </View>
              )}
            </Pressable>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function ManualOptionCard({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      className="flex-row items-center bg-surface rounded-2xl px-4 py-3.5 mb-3"
      style={{ gap: 12, borderWidth: 1, borderColor: colors.border, ...cardShadow }}
    >
      <View className="items-center justify-center rounded-full" style={{ width: 40, height: 40, backgroundColor: colors.primaryLight }}>
        <Ionicons name={icon} size={20} color={colors.primaryDark} />
      </View>
      <View className="flex-1">
        <Text className="text-ink font-bold text-base">{title}</Text>
        <Text className="text-muted text-xs mt-0.5">{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}
