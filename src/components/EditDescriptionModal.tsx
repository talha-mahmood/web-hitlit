import { useEffect, useState } from "react";
import { View, Text, Pressable, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { SunsetBackdrop } from "./GradientFill";
import SheetKeyboardAvoidingView from "./SheetKeyboardAvoidingView";
import FieldInput from "./FieldInput";
import { colors, cardShadow } from "../constants/theme";

export const DESCRIPTION_MAX_LENGTH = 500;

// Host-only "Description" sheet on a Game/Tournament, Event or
// Team/Club/Training Camp Home — the create popups don't collect one, so
// (like "Select Time") the host fills it in afterwards. Same bottom-sheet
// shape as SelectTimeRangeModal. Saving an empty box clears it.
export default function EditDescriptionModal({
  visible,
  onClose,
  initialDescription,
  description = "Add any additional details (meeting point, rules, prizes, etc.).",
  submitting = false,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  initialDescription: string;
  description?: string;
  submitting?: boolean;
  onConfirm: (description: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(initialDescription);

  useEffect(() => {
    if (visible) setText(initialDescription);
    // Only reset when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <SheetKeyboardAvoidingView style={{ flex: 1 }}>
        <View className="flex-1 justify-end" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
          <View
            className="rounded-t-3xl px-5 pt-3"
            style={{ paddingBottom: 24 + insets.bottom, backgroundColor: colors.surface, ...cardShadow, shadowOffset: { width: 0, height: -6 } }}
          >
            <View className="items-center">
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border }} />
            </View>
            <View className="flex-row items-start mt-4" style={{ gap: 12 }}>
              <View className="items-center justify-center rounded-2xl" style={{ width: 48, height: 48, backgroundColor: colors.primaryLight }}>
                <MaterialCommunityIcons name="text-box-edit-outline" size={22} color={colors.primaryDark} />
              </View>
              <View className="flex-1">
                <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 19 }}>Description</Text>
                <Text className="mt-0.5" style={{ color: colors.muted, fontSize: 13 }}>{description}</Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityLabel="Close"
                className="items-center justify-center rounded-full"
                style={{ width: 32, height: 32, backgroundColor: colors.surfaceOverlay }}
              >
                <Ionicons name="close" size={16} color={colors.ink} />
              </Pressable>
            </View>

            <View className="mt-5">
              <FieldInput
                value={text}
                onChangeText={(t) => setText(t.slice(0, DESCRIPTION_MAX_LENGTH))}
                placeholder="Meeting point, rules, prizes, what to bring…"
                multiline
                maxLength={DESCRIPTION_MAX_LENGTH}
                autoFocus
                style={{ height: 120, textAlignVertical: "top", paddingBottom: 20 }}
              />
              <Text className="text-muted text-xs" style={{ position: "absolute", right: 12, bottom: 8 }}>
                {text.length}/{DESCRIPTION_MAX_LENGTH}
              </Text>
            </View>

            <View className="flex-row mt-6" style={{ gap: 12 }}>
              <Pressable onPress={onClose} className="flex-1 items-center justify-center rounded-2xl" style={{ borderWidth: 1.5, borderColor: colors.border, paddingVertical: 15 }}>
                <Text className="font-bold text-sm" style={{ color: colors.ink }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => onConfirm(text.trim())}
                disabled={submitting}
                className="flex-1 items-center justify-center rounded-2xl"
                style={{ backgroundColor: colors.primary, paddingVertical: 15, opacity: submitting ? 0.7 : 1 }}
              >
                <SunsetBackdrop radius={16} />
                <Text className="text-[#0B0B14]" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 17, letterSpacing: 0.8, textTransform: "uppercase" }}>
                  {submitting ? "Saving…" : "Save"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </SheetKeyboardAvoidingView>
    </Modal>
  );
}
