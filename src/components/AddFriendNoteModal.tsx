import { useState } from "react";
import { Modal, View, Text, Pressable, ActivityIndicator, KeyboardAvoidingView, TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import { SectionLabel } from "./GameFormControls";

// Same bottom-sheet shape as JoinRequestModal — the established pattern for
// a one-off "send a request" dialog in this app.
export default function AddFriendNoteModal({
  visible,
  onClose,
  onSubmit,
  submitting,
  recipientName,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (note: string) => void;
  submitting: boolean;
  recipientName?: string;
}) {
  const insets = useSafeAreaInsets();
  const [note, setNote] = useState("");

  const handleSend = () => {
    onSubmit(note.trim());
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <KeyboardAvoidingView behavior="padding">
          <View
            className="bg-sheet rounded-t-[26px] px-5 pt-3"
            style={{ paddingBottom: 32 + insets.bottom, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
          >
            <View
              style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: "center", marginBottom: 14 }}
            />
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={{ position: "absolute", top: 14, right: 16, zIndex: 1, width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}
            >
              <Ionicons name="close" size={16} color={colors.ink} />
            </Pressable>

            <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: colors.primaryLight,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="person-add" size={24} color={colors.primaryDark} />
              </View>
              <View style={{ flex: 1, marginLeft: 14, marginRight: 24 }}>
                <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase", paddingTop: 2 }}>Add Friend</Text>
                <Text style={{ color: colors.muted, fontSize: 13.5, marginTop: 4, lineHeight: 19 }}>
                  {recipientName ? `Send ${recipientName} a friend request.` : "Send a friend request."}
                </Text>
              </View>
            </View>

            <SectionLabel title="Add a note (optional)" />
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Say hi, or let them know how you know each other..."
              placeholderTextColor={colors.muted}
              className="border border-border rounded-2xl px-4 py-3 text-ink"
              style={{ minHeight: 80, maxHeight: 140, textAlignVertical: "top" }}
              maxLength={200}
              multiline
            />

            <Pressable onPress={handleSend} disabled={submitting} className="mt-6" style={primaryButtonShadow}>
              <GradientFill className="flex-row items-center justify-center py-4" style={{ borderRadius: 28 }}>
                {submitting ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <>
                    <Ionicons name="send" size={17} color="white" style={{ marginRight: 8 }} />
                    <Text className="font-bold text-base text-jazba-white">Send Request</Text>
                  </>
                )}
              </GradientFill>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
