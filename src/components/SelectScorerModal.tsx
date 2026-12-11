import { useEffect, useState } from "react";
import { Modal, View, Text, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import FieldInput from "./FieldInput";
import SheetKeyboardAvoidingView from "./SheetKeyboardAvoidingView";
import { useUserSearch } from "../hooks/useInvites";

export type ScorerCandidate = { id: string; name: string; teamName: string };

// Bottom sheet the host uses to assign a scorer to one match's card. The
// game/tournament's own members are listed; the search box (name or player
// ID) also finds any other player in the app, so anyone can be the scorer.
// Tapping one immediately assigns them and closes the sheet, same
// single-tap-to-pick pattern as this app's other simple pickers. The sheet
// rises above the keyboard so the search box stays visible while typing.
export default function SelectScorerModal({
  visible,
  onClose,
  members,
  currentScorerId,
  onSelect,
  submitting,
  contextLabel = "tournament",
}: {
  visible: boolean;
  onClose: () => void;
  members: ScorerCandidate[];
  currentScorerId: string | null;
  onSelect: (userId: string) => void;
  submitting?: boolean;
  contextLabel?: "game" | "tournament";
}) {
  const insets = useSafeAreaInsets();
  const [pickingId, setPickingId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);
  useEffect(() => {
    if (!visible) {
      setSearchInput("");
      setTerm("");
    }
  }, [visible]);
  const { data: searchResults, isFetching: searching } = useUserSearch(term, []);
  const lowered = term.toLowerCase();
  const memberIds = new Set(members.map((m) => m.id));
  const listedMembers = lowered ? members.filter((m) => m.name.toLowerCase().includes(lowered)) : members;
  const otherPlayers: ScorerCandidate[] = lowered
    ? (searchResults ?? [])
        .filter((u) => !memberIds.has(u.id))
        .map((u) => ({ id: u.id, name: u.full_name ?? "Player", teamName: u.user_code ? `Player ID: ${u.user_code}` : "Player" }))
    : [];

  const renderCandidate = (member: ScorerCandidate) => {
    const isCurrent = member.id === currentScorerId;
    const isPicking = submitting && pickingId === member.id;
    return (
      <Pressable
        key={member.id}
        onPress={() => {
          setPickingId(member.id);
          onSelect(member.id);
        }}
        disabled={submitting}
        className="flex-row items-center rounded-2xl px-4 py-3 mb-2"
        style={{
          gap: 10,
          borderWidth: 1.5,
          borderColor: isCurrent ? colors.primary : colors.border,
          backgroundColor: isCurrent ? colors.primaryLight : colors.surface,
        }}
      >
        {isCurrent ? (
          <GradientFill className="items-center justify-center rounded-full" style={{ width: 36, height: 36 }}>
            <Text className="font-bold text-sm" style={{ color: "white" }}>
              {member.name.charAt(0).toUpperCase()}
            </Text>
          </GradientFill>
        ) : (
          <View
            className="items-center justify-center rounded-full"
            style={{ width: 36, height: 36, backgroundColor: colors.surfaceOverlay }}
          >
            <Text className="font-bold text-sm" style={{ color: colors.muted }}>
              {member.name.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
        <View className="flex-1">
          <Text className={isCurrent ? "font-bold" : "font-semibold"} style={{ fontSize: 14, color: isCurrent ? colors.primaryDark : colors.ink }} numberOfLines={1}>
            {member.name}
          </Text>
          <Text className="text-muted text-xs" numberOfLines={1}>
            {member.teamName}
          </Text>
        </View>
        {isPicking ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : isCurrent ? (
          <GradientFill
            className="items-center justify-center rounded-full"
            style={{ width: 22, height: 22 }}
          >
            <Ionicons name="checkmark" size={14} color="white" />
          </GradientFill>
        ) : null}
      </Pressable>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <SheetKeyboardAvoidingView style={{ flex: 1 }}>
        <View className="flex-1 bg-black/40 justify-end">
          <View
            className="bg-sheet rounded-t-[26px]"
            style={{ paddingBottom: 20 + insets.bottom, maxHeight: "80%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
          >
            <View className="items-center pt-2.5 pb-1">
              <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border }} />
            </View>

            <View className="flex-row items-start justify-between px-5 pt-3 pb-3">
              <View className="flex-1">
                <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase" }}>
                  Select Scorer
                </Text>
                <Text className="text-muted" style={{ fontSize: 13.5, marginTop: 2 }}>
                  Pick a {contextLabel} member, or search any player in the app
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                className="items-center justify-center"
                style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised }}
                hitSlop={6}
              >
                <Ionicons name="close" size={18} color={colors.ink} />
              </Pressable>
            </View>

            <View style={{ paddingHorizontal: 20, paddingBottom: 10 }}>
              <FieldInput
                value={searchInput}
                onChangeText={setSearchInput}
                placeholder="Search by name or player ID"
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                left={<Ionicons name="search-outline" size={18} color={colors.muted} style={{ marginRight: 8 }} />}
              />
            </View>

            <ScrollView
              contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 4 }}
              bounces={false}
              keyboardShouldPersistTaps="handled"
            >
              {listedMembers.length > 0 ? (
                listedMembers.map(renderCandidate)
              ) : !lowered ? (
                <Text className="text-muted text-sm text-center py-6">
                  No {contextLabel} members yet — search any player above.
                </Text>
              ) : null}
              {lowered ? (
                <>
                  <Text className="text-muted text-xs font-bold mt-2 mb-2" style={{ letterSpacing: 0.6, textTransform: "uppercase" }}>
                    All Players
                  </Text>
                  {searching && otherPlayers.length === 0 ? (
                    <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />
                  ) : otherPlayers.length === 0 ? (
                    <Text className="text-muted text-sm text-center py-4">No players found.</Text>
                  ) : (
                    otherPlayers.map(renderCandidate)
                  )}
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </SheetKeyboardAvoidingView>
    </Modal>
  );
}
