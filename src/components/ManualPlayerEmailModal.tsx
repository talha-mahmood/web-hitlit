import { useEffect, useState } from "react";
import { Modal, View, Text, Pressable, Alert, ActivityIndicator, KeyboardAvoidingView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import { SectionLabel } from "./GameFormControls";
import FieldInput from "./FieldInput";
import { isValidGmail, normalizeGmail, GMAIL_REQUIREMENT_HINT } from "../lib/gmail";
import { getFriendlyErrorMessage } from "../lib/friendlyError";
import { useManualPlayerEmail, useSetManualPlayerEmail } from "../hooks/useManualPlayers";
import type { ManualMemberKind } from "../lib/api/manualPlayers";

// Opened by tapping a manually added player (added by name only). The host
// can attach that player's Gmail — once the player signs in with it, every
// match/stat recorded for them so far shows up on their own profile, the
// same as a player who joined by request. Same bottom-sheet look as
// AddManualMemberModal.
export default function ManualPlayerEmailModal({
  visible,
  onClose,
  kind,
  memberId,
  name,
  onRemove,
  removing,
}: {
  visible: boolean;
  onClose: () => void;
  kind: ManualMemberKind;
  memberId: string | null;
  name: string;
  onRemove?: () => void;
  removing?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { data: savedEmail, isLoading } = useManualPlayerEmail(kind, visible ? memberId : null);
  const setEmail = useSetManualPlayerEmail();
  const [email, setEmailDraft] = useState("");

  useEffect(() => {
    if (visible) setEmailDraft(savedEmail ?? "");
  }, [visible, savedEmail]);

  const trimmed = email.trim();
  const valid = isValidGmail(trimmed);
  const unchanged = !!savedEmail && normalizeGmail(trimmed) === savedEmail;

  const handleSave = () => {
    if (!memberId) return;
    if (!valid) {
      Alert.alert("Invalid Gmail", `Please enter ${GMAIL_REQUIREMENT_HINT}.`);
      return;
    }
    setEmail.mutate(
      { kind, memberId, email: normalizeGmail(trimmed) },
      {
        onSuccess: () => {
          onClose();
          Alert.alert("Gmail Saved", `When ${name} signs in with this Gmail, their profile and team stats will already be there.`);
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save the Gmail.")),
      }
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <KeyboardAvoidingView behavior="padding">
          <View
            className="bg-sheet rounded-t-[26px] px-5 pt-5"
            style={{ paddingBottom: 32 + insets.bottom, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
          >
            <View className="flex-row items-center justify-between mb-1">
              <Text className="text-ink flex-1" numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase", paddingTop: 2 }}>
                {name}
              </Text>
              <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="close" size={16} color={colors.ink} />
              </Pressable>
            </View>
            <Text className="text-muted text-sm mb-3">
              Added manually. Enter this player's Gmail so their matches and stats follow them when they sign in with it.
            </Text>

            <SectionLabel title="Player Gmail" required />
            {isLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />
            ) : (
              <FieldInput
                value={email}
                onChangeText={setEmailDraft}
                placeholder="e.g. player@gmail.com"
                maxLength={120}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                left={<Ionicons name="mail-outline" size={17} color={colors.muted} style={{ marginRight: 8 }} />}
              />
            )}
            {trimmed.length > 0 && !valid && (
              <Text className="text-xs mt-1" style={{ color: colors.danger }}>
                Enter a valid Gmail address (only @gmail.com).
              </Text>
            )}

            <Pressable
              onPress={handleSave}
              disabled={!valid || unchanged || setEmail.isPending}
              style={valid && !unchanged ? primaryButtonShadow : undefined}
            >
              {valid && !unchanged ? (
                <GradientFill className="rounded-xl py-4 items-center mt-4">
                  {setEmail.isPending ? (
                    <ActivityIndicator color="white" />
                  ) : (
                    <Text className="font-semibold text-base text-jazba-white">{savedEmail ? "Update Gmail" : "Save Gmail"}</Text>
                  )}
                </GradientFill>
              ) : (
                <View className="rounded-xl py-4 items-center mt-4 bg-gray-200">
                  <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 18.5, letterSpacing: 0.8, textTransform: "uppercase" }}>
                    {savedEmail ? "Update Gmail" : "Save Gmail"}
                  </Text>
                </View>
              )}
            </Pressable>

            {onRemove && (
              <Pressable onPress={onRemove} disabled={removing} className="items-center py-3 mt-2">
                {removing ? (
                  <ActivityIndicator color={colors.danger} />
                ) : (
                  <Text className="font-semibold text-sm" style={{ color: colors.danger }}>Remove Player</Text>
                )}
              </Pressable>
            )}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
