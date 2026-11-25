import { useState } from "react";
import { Modal, View, Text, Pressable, ActivityIndicator, FlatList, KeyboardAvoidingView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import { useSquads } from "../hooks/useSquads";
import type { SquadGroupType } from "../lib/api/squads";
import SearchField from "./SearchField";

const GROUP_TYPE_LABEL: Record<string, string> = {
  team: "Team",
  club: "Club",
  training_camp: "Training Camp",
  group: "Group",
};

// Narrows the search to just that kind when the title names one specifically
// (e.g. tournament team registration genuinely only makes sense for Teams)
// — the generic "Invite a Group" case (GameDetailScreen's non-team-based
// game-slot fill) stays unfiltered, any kind is a valid invite there.
const NOUN_TO_GROUP_TYPE: Record<string, SquadGroupType> = { Team: "team", Club: "club" };

// Host-only: search squads and send an invite to one. Purely a
// notification — the squad owner still completes the actual join/fill
// themselves once they see it.
export default function InviteSquadModal({
  visible,
  onClose,
  submitting,
  alreadyInvitedSquadIds,
  onInvite,
  title = "Invite a Team",
  sportId,
  description,
  cancellableSquadIds,
  onCancelInvite,
}: {
  visible: boolean;
  onClose: () => void;
  submitting: boolean;
  alreadyInvitedSquadIds: string[];
  onInvite: (squadId: string, squadName: string) => void;
  title?: string;
  // Only teams of this sport (a team-slot invite from a game/tournament).
  sportId?: string | null;
  description?: string;
  // Squads whose invite is still pending — they get a Cancel button next to
  // "Invited" so the host can take the invite back.
  cancellableSquadIds?: string[];
  onCancelInvite?: (squadId: string, squadName: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const noun = title.replace(/^Invite an? /i, "");
  const nounLower = noun.toLowerCase();
  const { data: squads, isLoading } = useSquads({ search: search || undefined, groupType: NOUN_TO_GROUP_TYPE[noun], sportId: sportId ?? undefined });

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      {/* Top padding keeps the sheet below the status bar: once the
          keyboard pushes it up, the list shrinks instead of the heading and
          close button sliding under the phone's clock. */}
      <View className="flex-1 bg-black/40 justify-end" style={{ paddingTop: insets.top + 12 }}>
        {/* "padding" on both platforms, same as CreateTeamModal — this
            sheet is bottom-anchored (justify-end) with an auto-focused
            field, so padding pushes it up above the keyboard instead of
            leaving it hidden behind it. */}
        <KeyboardAvoidingView behavior="padding" style={{ flexShrink: 1 }}>
          {/* Shadow points up (negative height) since this sheet rises
              from the bottom of the screen, same as CreateTeamModal. */}
          <View
            className="bg-sheet rounded-t-[26px] px-5 pt-5"
            style={{ flexShrink: 1, paddingBottom: 32 + insets.bottom, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
          >
            <View className="flex-row items-center justify-between mb-1">
              {/* Upper-cased here rather than with textTransform — Android
                  measured the lower-case width and cut the last word off. */}
              <Text className="text-ink flex-1" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 30, paddingTop: 2 }} numberOfLines={1}>
                {title.toUpperCase()}
              </Text>
              <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={16} color={colors.ink} />
            </Pressable>
            </View>
            <Text className="text-muted text-sm mb-2">
              {description ??
                `Search for a ${nounLower} and invite it to join — its owner completes the actual join once they see the invite.`}
            </Text>

            <SearchField
              value={search}
              onChangeText={setSearch}
              prefix="Search by "
              variants={[`${nounLower} name`]}
              autoFocus
            />

            {isLoading ? (
              <ActivityIndicator color={colors.primary} className="mt-6 mb-6" />
            ) : (
              <FlatList
                data={squads ?? []}
                keyExtractor={(item) => item.id}
                style={{ maxHeight: 340, marginTop: 12, flexGrow: 0, flexShrink: 1 }}
                contentContainerStyle={{ gap: 8 }}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={
                  <Text className="text-muted text-sm text-center mt-4">No {nounLower}s found.</Text>
                }
                renderItem={({ item }) => {
                  const alreadyInvited = alreadyInvitedSquadIds.includes(item.id);
                  return (
                    <View className="flex-row items-center border border-border rounded-xl px-3 py-2.5" style={{ gap: 10 }}>
                      <View className="flex-1">
                        <Text className="text-ink text-sm font-medium" numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
                          {GROUP_TYPE_LABEL[item.group_type] ?? "Group"} · {item.squad_members.filter((m) => m.status === "ACTIVE").length} active members
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => onInvite(item.id, item.name)}
                        disabled={submitting || alreadyInvited}
                        style={alreadyInvited ? undefined : primaryButtonShadow}
                      >
                        {alreadyInvited ? (
                          <View className="rounded-lg px-3 py-2 bg-gray-100">
                            <Text className="text-xs font-semibold text-muted">Invited</Text>
                          </View>
                        ) : (
                          <GradientFill className="rounded-lg px-3 py-2">
                            <Text className="text-xs font-semibold text-jazba-white">Invite</Text>
                          </GradientFill>
                        )}
                      </Pressable>
                      {alreadyInvited && onCancelInvite && cancellableSquadIds?.includes(item.id) ? (
                        <Pressable
                          onPress={() => onCancelInvite(item.id, item.name)}
                          disabled={submitting}
                          accessibilityLabel={`Cancel invite to ${item.name}`}
                          className="rounded-lg px-3 py-2 border border-border"
                        >
                          <Text className="text-xs font-semibold" style={{ color: colors.danger }}>Cancel</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                }}
              />
            )}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
